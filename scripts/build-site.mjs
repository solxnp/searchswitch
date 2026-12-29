#!/usr/bin/env node
/**
 * Build script for SearchSwitch (https://searchcalc.solxkit.com).
 * Generates 16 static SEO pages + sitemap.xml from data/pricing.json and data/affiliates.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pricing = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pricing.json'), 'utf8'));
const affiliates = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/affiliates.json'), 'utf8'));

const SITE_URL = pricing.siteUrl.replace(/\/+$/, '');
const LAST_VERIFIED = pricing.lastVerified;
const PROVIDERS = Object.values(pricing.providers);

const COMPARE_PAIRS = [
  ['searchapi', 'serpapi', 'SearchApi vs SerpApi (2027): Google CSE Migration TCO & Speed'],
  ['bright-data', 'serper', 'Bright Data SERP API vs Serper.dev (2027): PAYG vs Prepaid Credits'],
  ['firecrawl', 'tavily', 'Firecrawl vs Tavily (2027): AI Agent & RAG Search Cost Calculator'],
  ['scrapingbee', 'searchapi', 'ScrapingBee vs SearchApi (2027): Credit Burn vs Monthly SERP Tiers'],
  ['brave-search', 'serper', 'Brave Search API vs Serper.dev (2027): Independent Index vs Google SERP'],
];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderShell({ title, description, canonicalPath, base, bodyHtml, jsonLd = null }) {
  const canonical = `${SITE_URL}${canonicalPath}`;
  const ldScript = jsonLd
    ? `\n  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; form-action 'self'">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${esc(canonical)}">
  <link rel="icon" type="image/svg+xml" href="${esc(base)}/assets/favicon.svg">
  <link rel="stylesheet" href="${esc(base)}/assets/css/styles.css">${ldScript}
</head>
<body>
  <div class="shutdown-strip">
    Google Custom Search JSON API (<code>customsearch/v1</code>) officially shuts down on January 1, 2027. Compare replacement costs &amp; generate drop-in adapters below.
  </div>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${esc(base)}/index.html">
        <img src="${esc(base)}/assets/favicon.svg" alt="SearchSwitch" width="26" height="26">
        <span>SearchSwitch</span>
      </a>
      <nav class="nav-links" aria-label="Primary navigation">
        <a href="${esc(base)}/index.html#calculator">Cost Calculator</a>
        <a href="${esc(base)}/index.html#migrator">Drop-In Code Migrator</a>
        <a href="${esc(base)}/index.html#providers">All 8 Migrations</a>
        <a href="${esc(base)}/methodology.html">Methodology</a>
        <a href="${esc(base)}/disclosure.html">Affiliate Disclosure</a>
      </nav>
    </div>
  </header>
  <main class="container">
    ${bodyHtml}
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <div>
        <strong>SearchSwitch</strong> by SolxKit &middot; Independent Search API TCO &amp; Migration Hub &middot; Pricing verified ${esc(LAST_VERIFIED)}
      </div>
      <div class="footer-links">
        <a href="${esc(base)}/index.html">Calculator Hub</a>
        <a href="${esc(base)}/methodology.html">Methodology</a>
        <a href="${esc(base)}/disclosure.html">FTC Disclosure</a>
        <a href="${esc(base)}/sitemap.xml">Sitemap</a>
      </div>
    </div>
  </footer>
  <script type="module" src="${esc(base)}/assets/js/app.js"></script>
  <!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "4a81bf0c6f8843b5af100f5c91f4832d"}'></script><!-- End Cloudflare Web Analytics -->
</body>
</html>
`;
}

function renderCalculatorAndMigrator({ base, defaultProvider = 'searchapi', comparePair = [] }) {
  const providerOptions = PROVIDERS.map((p) =>
    `<option value="${esc(p.id)}"${p.id === defaultProvider ? ' selected' : ''}>${esc(p.name)} (${esc(p.badge)})</option>`
  ).join('');

  return `
  <div id="searchswitch-app" data-base="${esc(base)}" data-provider="${esc(defaultProvider)}" data-compare="${esc(comparePair.join(','))}">
    <section id="calculator" class="card">
      <h2>1. Live Monthly &amp; 12-Month Search API Cost Calculator</h2>
      <div class="controls-grid">
        <div class="field">
          <label for="monthlyQueriesInput">Monthly Search Queries</label>
          <input type="number" id="monthlyQueriesInput" min="0" max="2000000" step="1000" value="25000">
          <input type="range" id="monthlyQueriesRange" min="1000" max="500000" step="1000" value="25000" aria-label="Monthly search queries slider">
        </div>
        <div class="field">
          <label for="workloadSelect">Workload Type</label>
          <select id="workloadSelect">
            <option value="serp">Standard SERP / Site Search (JSON Snippets)</option>
            <option value="rag">AI Agent / RAG (Full Markdown / Advanced Depth)</option>
          </select>
        </div>
        <div class="field">
          <label for="billingSelect">Billing Cycle</label>
          <select id="billingSelect">
            <option value="monthly">Monthly Billing</option>
            <option value="annual">Annual Billing (where discounted)</option>
          </select>
        </div>
      </div>
      <div class="check-row">
        <label><input type="checkbox" id="googleOnlyCheck"> Only show true Google SERP index providers (exclude independent indices)</label>
      </div>

      <div class="kpi-grid">
        <div class="kpi kpi-warn">
          <div class="kpi-lbl">Legacy Google CSE Baseline</div>
          <div class="kpi-val" id="kpiLegacyCost">$110.00/mo</div>
          <div class="kpi-sub">Discontinued Jan 1, 2027 ($5/1K after 3K free)</div>
        </div>
        <div class="kpi kpi-good">
          <div class="kpi-lbl">Lowest Cost Replacement</div>
          <div class="kpi-val" id="kpiBestProvider">Calculating...</div>
          <div class="kpi-sub" id="kpiBestSub">Sorted strictly by calculated monthly TCO</div>
        </div>
        <div class="kpi">
          <div class="kpi-lbl">Projected 12-Month Savings</div>
          <div class="kpi-val" id="kpiMonthlySavings">—</div>
          <div class="kpi-sub" id="kpiSavingsSub">Compared against discontinued Google CSE</div>
        </div>
      </div>

      <div id="tcoChartWrap" aria-live="polite"></div>

      <div class="table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Provider &amp; Best-Fit Plan</th>
              <th>Index</th>
              <th>Monthly / 12-Mo</th>
              <th>Effective $/1K</th>
              <th>vs Old Google CSE</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="comparisonTableBody"></tbody>
        </table>
      </div>

      <div class="btn-row">
        <button type="button" id="exportCsvBtn" class="btn btn-outline">Export TCO Table (RFC-4180 CSV)</button>
        <button type="button" id="copyShareBtn" class="btn btn-outline">Copy Shareable Scenario Link</button>
      </div>
    </section>

    <section id="migrator" class="card">
      <h2>2. Instant Google CSE (<code>customsearch/v1</code>) Drop-In Code Migrator</h2>
      <p class="migrator-lead">
        Generate production code that normalizes your chosen provider back into Google Custom Search JSON API's exact <code>items[].{title, link, snippet, displayLink}</code> schema so your downstream parser keeps working without rewrites.
      </p>
      <div class="controls-grid">
        <div class="field">
          <label for="migratorProviderSelect">Target Search Provider</label>
          <select id="migratorProviderSelect">${providerOptions}</select>
        </div>
        <div class="field">
          <label for="migratorQueryInput">Sample Query (<code>q</code>)</label>
          <input type="text" id="migratorQueryInput" value="shopify headless checkout">
        </div>
        <div class="field">
          <label for="migratorSiteInput">Optional Site Filter (<code>siteSearch</code>)</label>
          <input type="text" id="migratorSiteInput" placeholder="e.g. docs.shopify.dev">
        </div>
        <div class="field">
          <label for="migratorCountryInput">Country (<code>gl</code>) &amp; Count (<code>num</code>)</label>
          <div class="pair-grid">
            <input type="text" id="migratorCountryInput" value="us" maxlength="2" aria-label="Country code">
            <input type="number" id="migratorNumInput" value="10" min="1" max="20" aria-label="Number of results">
          </div>
        </div>
      </div>

      <div class="runtime-tabs" role="tablist" aria-label="Code language">
        <button type="button" class="tab-btn active" data-runtime="node">Node.js (fetch)</button>
        <button type="button" class="tab-btn" data-runtime="python">Python (requests)</button>
        <button type="button" class="tab-btn" data-runtime="worker">Cloudflare Worker Drop-In Proxy</button>
      </div>

      <pre class="code-box"><code id="migratorCodeOutput"></code></pre>
      <div class="btn-row">
        <button type="button" id="copyCodeBtn" class="btn btn-primary">Copy Drop-In Adapter Code</button>
      </div>
    </section>
  </div>`;
}

// 1. Build Hub Page (index.html)
const hubFaqLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'SearchSwitch — Google Custom Search JSON API Shutdown Calculator & Code Migrator',
    url: `${SITE_URL}/`,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'All',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: 'Compare 2027 replacement pricing across SearchApi, Bright Data, ScrapingBee, Firecrawl, Serper, Brave Search, Tavily, and SerpApi and generate drop-in Google CSE adapters.',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'When does Google Custom Search JSON API shut down?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Google officially discontinues the Custom Search JSON API (customsearch/v1) on January 1, 2027. Existing REST calls will stop working after the cutoff.',
        },
      },
      {
        '@type': 'Question',
        name: 'How can I migrate off Google Custom Search JSON API without rewriting downstream parsers?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Use a lightweight adapter function or Cloudflare Worker proxy that maps organic results from SearchApi, Bright Data SERP API, ScrapingBee, or Serper back into Google CSE items[].{title, link, snippet, displayLink} JSON format.',
        },
      },
    ],
  },
];

const providerCardsHtml = PROVIDERS.map((p) => `
  <a class="link-card" href="./migrate/${esc(p.id)}.html">
    <strong>Migrate Google CSE &rarr; ${esc(p.name)}</strong>
    <p>${esc(p.badge)} &middot; ${esc(p.bestFor)}</p>
  </a>`).join('');

const compareCardsHtml = COMPARE_PAIRS.map(([a, b, heading]) => `
  <a class="link-card" href="./compare/${esc(a)}-vs-${esc(b)}.html">
    <strong>${esc(heading)}</strong>
    <p>Side-by-side 2027 pricing tiers, credit burn traps, and Google CSE migration tradeoffs.</p>
  </a>`).join('');

const hubBody = `
  <section class="hero">
    <span class="eyebrow">Jan 1, 2027 Shutdown &middot; Verified ${esc(LAST_VERIFIED)} &middot; 100% Client-Side</span>
    <h1>Google Custom Search JSON API Shutdown Calculator &amp; Drop-In Code Migrator</h1>
    <p class="hero-sub">
      Google is discontinuing <code>customsearch/v1</code> on January 1, 2027. Compare real monthly TCO across 8 verified search APIs and generate drop-in Node.js, Python, or Cloudflare Worker code in 30 seconds.
    </p>
    <div class="disclosure-bar">${esc(affiliates.disclosureText)} <a href="./disclosure.html">Read full FTC disclosure</a>.</div>
  </section>

  ${renderCalculatorAndMigrator({ base: '.', defaultProvider: 'searchapi' })}

  <section id="providers" class="card">
    <h2>Provider-by-Provider Google CSE Migration Guides</h2>
    <div class="grid-3">${providerCardsHtml}</div>
  </section>

  <section class="card">
    <h2>Head-to-Head Search API Comparisons (2027)</h2>
    <div class="grid-2">${compareCardsHtml}</div>
  </section>
`;

fs.writeFileSync(
  path.join(ROOT, 'index.html'),
  renderShell({
    title: 'Google Custom Search JSON API Shutdown Calculator & Migrator (2027) | SearchSwitch',
    description: 'Google Custom Search JSON API shuts down Jan 1, 2027. Compare live monthly costs across SearchApi, Bright Data, ScrapingBee, Firecrawl, Serper, Brave, Tavily & SerpApi and generate drop-in adapter code.',
    canonicalPath: '/',
    base: '.',
    bodyHtml: hubBody,
    jsonLd: hubFaqLd,
  })
);

// 2. Build 8 Individual Migration Pages
const migrateDir = path.join(ROOT, 'migrate');
fs.mkdirSync(migrateDir, { recursive: true });
for (const p of PROVIDERS) {
  const aff = affiliates.links[p.id] || {};
  const trapsHtml = (p.hiddenTraps || []).map((t) => `<li>${esc(t)}</li>`).join('');
  const body = `
    <section class="hero">
      <span class="eyebrow">Google CSE Migration Guide &middot; ${esc(p.category)}</span>
      <h1>Migrate Google Custom Search JSON API to ${esc(p.name)}</h1>
      <p class="hero-sub">${esc(p.bestFor)}</p>
      <div class="btn-row">
        <a class="btn btn-primary" href="${esc(aff.url || p.pricingUrl)}" target="_blank" rel="noopener noreferrer sponsored">${esc(aff.ctaLabel || `Explore ${p.name}`)}</a>
        <a class="btn btn-outline" href="${esc(p.docsUrl)}" target="_blank" rel="noopener noreferrer">Official API Docs</a>
        <a class="btn btn-outline" href="../index.html">&larr; Compare All 8 Providers</a>
      </div>
      <div class="disclosure-bar">${esc(affiliates.disclosureText)}</div>
    </section>

    <section class="card">
      <h2>Pricing Traps &amp; Migration Checklist for ${esc(p.name)}</h2>
      <div class="grid-2">
        <div>
          <h3>Key Billing &amp; Technical Gotchas</h3>
          <ul class="trap-list">${trapsHtml}</ul>
        </div>
        <div>
          <h3>Compatibility Snapshot</h3>
          <ul class="trap-list">
            <li><strong>Google SERP Parity:</strong> ${p.supportsGoogleSerp ? 'Yes — returns live Google Search results' : 'No — uses independent search index (rankings differ from Google)'}</li>
            <li><strong>Native RAG / Markdown Output:</strong> ${p.supportsMarkdownRag ? 'Supported' : 'Snippets only (pair with a scraper if full page body needed)'}</li>
            <li><strong>Typical Latency:</strong> ${Number.isFinite(p.latencyMs) ? `~${esc(p.latencyMs)} ms` : 'Varies by target'}</li>
            <li><strong>Pricing Verified:</strong> ${esc(LAST_VERIFIED)} (<a href="${esc(p.pricingUrl)}" target="_blank" rel="noopener noreferrer">Official pricing page</a>)</li>
          </ul>
        </div>
      </div>
    </section>

    ${renderCalculatorAndMigrator({ base: '..', defaultProvider: p.id })}
  `;
  fs.writeFileSync(
    path.join(migrateDir, `${p.id}.html`),
    renderShell({
      title: `Migrate Google Custom Search JSON API to ${p.name} (2027 Cost & Code) | SearchSwitch`,
      description: `Drop-in Node.js, Python, and Cloudflare Worker migration code plus 2027 monthly TCO calculator for replacing Google Custom Search JSON API with ${p.name}.`,
      canonicalPath: `/migrate/${p.id}.html`,
      base: '..',
      bodyHtml: body,
    })
  );
}

// 3. Build 5 Comparison Pages
const compareDir = path.join(ROOT, 'compare');
fs.mkdirSync(compareDir, { recursive: true });
for (const [idA, idB, heading] of COMPARE_PAIRS) {
  const pA = pricing.providers[idA];
  const pB = pricing.providers[idB];
  const affA = affiliates.links[idA] || {};
  const affB = affiliates.links[idB] || {};
  const body = `
    <section class="hero">
      <span class="eyebrow">Head-to-Head 2027 Search API Comparison</span>
      <h1>${esc(heading)}</h1>
      <p class="hero-sub">Compare real monthly costs, credit burn mechanics, and Google CSE drop-in migration effort between ${esc(pA.name)} and ${esc(pB.name)}.</p>
      <div class="disclosure-bar">${esc(affiliates.disclosureText)}</div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>${esc(pA.name)}</h2>
        <p class="compare-desc">${esc(pA.bestFor)}</p>
        <ul class="trap-list">${pA.hiddenTraps.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="btn-row">
          <a class="btn btn-primary btn-sm" href="${esc(affA.url || pA.pricingUrl)}" target="_blank" rel="noopener noreferrer sponsored">${esc(affA.ctaLabel || pA.shortName)}</a>
          <a class="btn btn-outline btn-sm" href="../migrate/${esc(pA.id)}.html">Migration Guide</a>
        </div>
      </div>
      <div class="card">
        <h2>${esc(pB.name)}</h2>
        <p class="compare-desc">${esc(pB.bestFor)}</p>
        <ul class="trap-list">${pB.hiddenTraps.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="btn-row">
          <a class="btn btn-primary btn-sm" href="${esc(affB.url || pB.pricingUrl)}" target="_blank" rel="noopener noreferrer sponsored">${esc(affB.ctaLabel || pB.shortName)}</a>
          <a class="btn btn-outline btn-sm" href="../migrate/${esc(pB.id)}.html">Migration Guide</a>
        </div>
      </div>
    </section>

    ${renderCalculatorAndMigrator({ base: '..', defaultProvider: idA, comparePair: [idA, idB] })}
  `;
  fs.writeFileSync(
    path.join(compareDir, `${idA}-vs-${idB}.html`),
    renderShell({
      title: `${heading} | SearchSwitch`,
      description: `Compare ${pA.name} vs ${pB.name} for replacing Google Custom Search JSON API in 2027: live monthly TCO calculator, hidden traps, and drop-in code.`,
      canonicalPath: `/compare/${idA}-vs-${idB}.html`,
      base: '..',
      bodyHtml: body,
    })
  );
}

// 4. Build methodology.html & disclosure.html
const sourceRows = PROVIDERS.map((p) =>
  `<li><strong>${esc(p.name)}</strong> (${esc(p.billingModel)}) — Verified ${esc(LAST_VERIFIED)}: <a href="${esc(p.pricingUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.pricingUrl)}</a></li>`
).join('');

fs.writeFileSync(
  path.join(ROOT, 'methodology.html'),
  renderShell({
    title: 'Pricing Methodology & Verified 2027 Sources | SearchSwitch',
    description: 'How SearchSwitch calculates monthly and 12-month search API TCO, credit burn multipliers, and legacy Google CSE baseline savings.',
    canonicalPath: '/methodology.html',
    base: '.',
    bodyHtml: `
      <section class="hero">
        <span class="eyebrow">Transparent Calculations &middot; Verified ${esc(LAST_VERIFIED)}</span>
        <h1>Pricing Methodology &amp; Public Sources</h1>
        <p class="hero-sub">${esc(pricing.methodologyNote)}</p>
      </section>
      <section class="card">
        <h2>Modeling Rules</h2>
        <ul class="trap-list">
          <li><strong>Legacy Google CSE Baseline:</strong> 100 free queries/day (~3,000/month) plus $5.00 per 1,000 paid queries up to the 10,000/day historical ceiling.</li>
          <li><strong>Credit Burn Multipliers:</strong> ScrapingBee Google Search burns 15 credits/request; Firecrawl burns 2 credits/search (or 7 credits when scraping top 5 pages to Markdown); Tavily burns 1 credit (basic) or 2 credits (advanced RAG).</li>
          <li><strong>Prepaid Credit Packs (Serper):</strong> Modeled as optimal 6-month pack purchase amortized evenly across 6 months to reflect 6-month credit expiration.</li>
          <li><strong>No Hidden Bias:</strong> Calculator tables are sorted strictly ascending by calculated monthly USD cost regardless of affiliate relationship.</li>
        </ul>
      </section>
      <section class="card">
        <h2>Official Pricing Sources Checked on ${esc(LAST_VERIFIED)}</h2>
        <ul class="trap-list">${sourceRows}</ul>
      </section>
    `,
  })
);

fs.writeFileSync(
  path.join(ROOT, 'disclosure.html'),
  renderShell({
    title: 'FTC Affiliate Disclosure & Privacy | SearchSwitch',
    description: 'Affiliate disclosure and 100% client-side privacy commitment for SearchSwitch.',
    canonicalPath: '/disclosure.html',
    base: '.',
    bodyHtml: `
      <section class="hero">
        <span class="eyebrow">FTC Transparency &middot; Cookie-Free Privacy</span>
        <h1>Affiliate Disclosure &amp; Privacy Policy</h1>
        <p class="hero-sub">${esc(affiliates.disclosureText)}</p>
      </section>
      <section class="card">
        <h2>How SearchSwitch Makes Money</h2>
        <p>SearchSwitch is free to use with no account required. Some outbound links to search API providers (such as SearchApi, Bright Data, ScrapingBee, and Firecrawl) include partner referral parameters. If you sign up for a paid plan through those links, SolxKit may receive a referral commission at zero extra cost to you.</p>
        <p>Providers without public affiliate programs (such as Serper, Brave Search API, Tavily, and SerpApi) are included on equal footing and ranked strictly by calculated monthly cost.</p>
      </section>
      <section class="card">
        <h2>Client-Side Privacy &amp; Cookie-Free Analytics</h2>
        <p>All pricing calculations, drop-in adapter code generation, and CSV exports run entirely inside your browser. SearchSwitch sets zero cookies and never transmits your sample search queries, domains, or API keys to any server.</p>
        <p>Aggregate, cookie-free pageviews and Web Vitals are measured via <strong>Cloudflare Web Analytics</strong> (no cookies, no PII, and no cross-site tracking).</p>
      </section>
    `,
  })
);

// 5. Build sitemap.xml
const urls = [
  { loc: `${SITE_URL}/`, priority: '1.0' },
  ...PROVIDERS.map((p) => ({ loc: `${SITE_URL}/migrate/${p.id}.html`, priority: '0.9' })),
  ...COMPARE_PAIRS.map(([a, b]) => ({ loc: `${SITE_URL}/compare/${a}-vs-${b}.html`, priority: '0.8' })),
  { loc: `${SITE_URL}/methodology.html`, priority: '0.6' },
  { loc: `${SITE_URL}/disclosure.html`, priority: '0.5' },
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>
    <loc>${esc(u.loc)}</loc>
    <lastmod>${esc(LAST_VERIFIED)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemapXml);

console.log(`Built ${urls.length} HTML pages + sitemap.xml cleanly for ${SITE_URL}.`);
