import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  calculateLegacyGoogleCse,
  calculateProviderTco,
  compareAllProviders,
} from '../assets/js/pricing-engine.js';
import {
  generateDropInAdapter,
  getSupportedProviderIds,
} from '../assets/js/code-migrator.js';
import {
  buildComparisonCsv,
  escapeCsvCell,
  parseQueryParams,
  serializeQueryParams,
} from '../assets/js/csv-export.js';
import { renderCostBarChartSvg } from '../assets/js/charts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pricing = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pricing.json'), 'utf8'));
const affiliates = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/affiliates.json'), 'utf8'));

test('Legacy Google CSE baseline calculates 3K free + $5/1K and flags >300K/mo cap', () => {
  const low = calculateLegacyGoogleCse(2000, pricing);
  assert.equal(low.monthlyUsd, 0);
  assert.equal(low.exceededLegacyCap, false);

  const mid = calculateLegacyGoogleCse(25000, pricing);
  assert.equal(mid.monthlyUsd, 110);
  assert.equal(mid.annualUsd, 1320);

  const high = calculateLegacyGoogleCse(400000, pricing);
  assert.equal(high.exceededLegacyCap, true);
});

test('All 8 providers calculate accurate monthly TCO without NaN or negative values', () => {
  const cmp = compareAllProviders(pricing, { monthlyQueries: 25000, workload: 'serp', billingCycle: 'monthly' });
  assert.equal(cmp.results.length, 8);
  // 必须按月费升序排列
  for (let i = 1; i < cmp.results.length; i += 1) {
    assert.ok(cmp.results[i].monthlyUsd >= cmp.results[i - 1].monthlyUsd);
  }
  const byId = Object.fromEntries(cmp.results.map((r) => [r.providerId, r]));
  // Bright Data: 25,000 - 5,000 free = 20,000 * $1.50/1K = $30.00
  assert.equal(byId['bright-data'].monthlyUsd, 30);
  // SearchApi: 25,000 fits Production tier ($100/mo)
  assert.equal(byId.searchapi.monthlyUsd, 100);
  // ScrapingBee: 25,000 * 15 = 375,000 credits -> Startup 1M ($99/mo)
  assert.equal(byId.scrapingbee.monthlyUsd, 99);
  // Brave: 25,000 - 1,000 free = 24,000 * $5/1K = $120.00
  assert.equal(byId['brave-search'].monthlyUsd, 120);
  // SerpApi: 25,000 fits Big Data 30K ($275/mo)
  assert.equal(byId.serpapi.monthlyUsd, 275);
});

test('RAG workload increases credit burn for Firecrawl, Tavily, and ScrapingBee', () => {
  const serpFire = calculateProviderTco(pricing.providers.firecrawl, { monthlyQueries: 20000, workload: 'serp' });
  const ragFire = calculateProviderTco(pricing.providers.firecrawl, { monthlyQueries: 20000, workload: 'rag' });
  assert.equal(serpFire.creditsNeeded, 40000);
  assert.equal(ragFire.creditsNeeded, 140000);
  assert.ok(ragFire.monthlyUsd > serpFire.monthlyUsd);

  const serpTav = calculateProviderTco(pricing.providers.tavily, { monthlyQueries: 10000, workload: 'serp' });
  const ragTav = calculateProviderTco(pricing.providers.tavily, { monthlyQueries: 10000, workload: 'rag' });
  assert.equal(serpTav.creditsNeeded, 10000);
  assert.equal(ragTav.creditsNeeded, 20000);
  assert.ok(ragTav.monthlyUsd > serpTav.monthlyUsd);
});

test('googleOnly filter excludes independent-index providers and clamps invalid inputs safely', () => {
  const cmp = compareAllProviders(pricing, { monthlyQueries: NaN, googleOnly: true });
  assert.ok(cmp.results.every((r) => r.supportsGoogleSerp));
  assert.ok(!cmp.results.some((r) => r.providerId === 'brave-search' || r.providerId === 'tavily'));

  const zero = compareAllProviders(pricing, { monthlyQueries: 0 });
  assert.equal(zero.legacy.monthlyUsd, 0);
  for (const r of zero.results) {
    assert.equal(r.monthlyUsd, 0);
    assert.equal(Number.isNaN(r.effectivePer1kUsd), false);
  }
});

test('Drop-in code migrator covers all 8 providers x 3 runtimes and neutralizes unsafe input characters', () => {
  const ids = getSupportedProviderIds();
  assert.equal(ids.length, 8);
  for (const providerId of ids) {
    for (const runtime of ['node', 'python', 'worker']) {
      const code = generateDropInAdapter({
        providerId,
        runtime,
        query: 'test\n"evil`query',
        siteDomain: 'https://docs.shopify.dev/api',
        country: 'US!',
        num: 99,
      });
      assert.ok(code.includes('customsearch#search'), `${providerId}/${runtime} must preserve CSE kind`);
      assert.ok(code.includes('displayLink'), `${providerId}/${runtime} must emit displayLink`);
      assert.ok(code.includes('docs.shopify.dev'), `${providerId}/${runtime} must normalize site domain`);
      assert.ok(!code.includes('test\n"evil`query'), `${providerId}/${runtime} must strip raw newline/backtick injection`);
    }
  }
});

test('RFC-4180 CSV export neutralizes formula cells and round-trips query params', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');

  const cmp = compareAllProviders(pricing, { monthlyQueries: 50000 });
  const csv = buildComparisonCsv(cmp);
  assert.ok(csv.startsWith('\uFEFFProvider,'));
  assert.ok(csv.includes('Legacy Google Custom Search JSON API'));
  assert.ok(csv.includes('Bright Data SERP API'));

  const qs = serializeQueryParams({ monthlyQueries: 75000, workload: 'rag', billingCycle: 'annual', googleOnly: true, targetProvider: 'firecrawl' });
  const parsed = parseQueryParams(`?${qs}`);
  assert.deepEqual(parsed, { monthlyQueries: 75000, workload: 'rag', billingCycle: 'annual', googleOnly: true, targetProvider: 'firecrawl' });
});

test('SVG bar chart renders valid escaped markup without raw XSS injection', () => {
  const cmp = compareAllProviders(pricing, { monthlyQueries: 25000 });
  cmp.results[0].shortName = '<script>alert(1)</script>';
  const svg = renderCostBarChartSvg(cmp);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(!svg.includes('<script>alert(1)</script>'));
  assert.ok(svg.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('Static build produces all 16 HTML pages, valid internal links, canonical URLs, and strict CSP hygiene', () => {
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locMatches = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locMatches.length, 16);
  for (const loc of locMatches) {
    assert.ok(loc.startsWith('https://searchcalc.solxkit.com/'));
  }

  const htmlFiles = [
    'index.html',
    'methodology.html',
    'disclosure.html',
    ...Object.keys(pricing.providers).map((id) => `migrate/${id}.html`),
    'compare/searchapi-vs-serpapi.html',
    'compare/bright-data-vs-serper.html',
    'compare/firecrawl-vs-tavily.html',
    'compare/scrapingbee-vs-searchapi.html',
    'compare/brave-search-vs-serper.html',
  ];

  assert.equal(htmlFiles.length, 16);
  for (const rel of htmlFiles) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing built HTML: ${rel}`);
    const html = fs.readFileSync(full, 'utf8');
    assert.ok(html.includes('rel="canonical" href="https://searchcalc.solxkit.com/'), `${rel} missing canonical`);
    // 禁止除 application/ld+json 外的内联脚本
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const [, attrs, body] of scripts) {
      if (!attrs.includes('src=') && !attrs.includes('application/ld+json')) {
        assert.equal(body.trim(), '', `${rel} contains disallowed inline script`);
      }
    }
    // 校验所有站内相对 href/src 均指向真实文件
    const dir = path.dirname(full);
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const clean = target.split('#')[0].split('?')[0];
      if (!clean) continue;
      assert.ok(fs.existsSync(path.resolve(dir, clean)), `${rel} has broken local link: ${target}`);
    }
  }

  // 校验所有 provider 均有 affiliates.json 条目与有效 latencyMs
  for (const [id, prov] of Object.entries(pricing.providers)) {
    assert.ok(affiliates.links[id]?.url, `Missing affiliate link entry for ${id}`);
    assert.ok(Number.isFinite(prov.latencyMs) && prov.latencyMs > 0, `Missing valid latencyMs for ${id}`);
  }

  // 校验产物 HTML 无空延迟文案、无 undefined、无违规内联 style
  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!html.includes('~ ms'), `${rel} contains broken "~ ms" latency copy`);
    assert.ok(!html.includes('undefined'), `${rel} contains literal undefined`);
    assert.ok(!/\bstyle="/i.test(html), `${rel} contains inline style violating strict style-src 'self'`);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'), `${rel} missing meta CSP`);
  }
});

test('Regression: Serper mixed-pack DP, Bright Data Scale crossover, annual billing, and Worker non-numeric num', () => {
  // Serper 90K/mo = 540K/6mo -> 1 Standard (500K,$375) + 1 Starter (50K,$50) = $425 / 6 = $70.83/mo
  const serper90 = calculateProviderTco(pricing.providers.serper, { monthlyQueries: 90000 });
  assert.equal(serper90.monthlyUsd, 70.83);
  // Serper 500K/mo = 3M/6mo -> 1 Scale (2.5M,$1250) + 1 Standard (500K,$375) = $1625 / 6 = $270.83/mo
  const serper500 = calculateProviderTco(pricing.providers.serper, { monthlyQueries: 500000 });
  assert.equal(serper500.monthlyUsd, 270.83);

  // Bright Data 400K/mo -> Scale ($499 + 20K * $1.30 = $525) beats PAYG (395K * $1.50 = $592.50)
  const bd400 = calculateProviderTco(pricing.providers['bright-data'], { monthlyQueries: 400000 });
  assert.equal(bd400.monthlyUsd, 525);

  // Firecrawl annual billing discount on Standard tier ($83/mo vs $99/mo)
  const fcMonthly = calculateProviderTco(pricing.providers.firecrawl, { monthlyQueries: 25000, billingCycle: 'monthly' });
  const fcAnnual = calculateProviderTco(pricing.providers.firecrawl, { monthlyQueries: 25000, billingCycle: 'annual' });
  assert.equal(fcMonthly.monthlyUsd, 99);
  assert.equal(fcAnnual.monthlyUsd, 83);

  // Generated Worker code must guard against non-numeric ?num=abc producing NaN
  const workerCode = generateDropInAdapter({ providerId: 'searchapi', runtime: 'worker', num: 10 });
  assert.ok(workerCode.includes('Number.isFinite(rawNum)'));
});
