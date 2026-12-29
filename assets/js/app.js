import { compareAllProviders, clampNumber } from './pricing-engine.js';
import { generateDropInAdapter, getSupportedProviderIds } from './code-migrator.js';
import { buildComparisonCsv, parseQueryParams, serializeQueryParams } from './csv-export.js';
import { renderCostBarChartSvg } from './charts.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtUsd(n) {
  return `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function flashButtonLabel(btn, staticLabel, tempLabel, timerState, key) {
  if (!btn) return;
  if (timerState[key]) clearTimeout(timerState[key]);
  btn.textContent = tempLabel;
  timerState[key] = setTimeout(() => {
    btn.textContent = staticLabel;
    timerState[key] = null;
  }, 1600);
}

function renderPricingLoadError(message) {
  const kpiBest = document.getElementById('kpiBestProvider');
  const kpiBestSub = document.getElementById('kpiBestSub');
  const kpiSavings = document.getElementById('kpiMonthlySavings');
  const tbody = document.getElementById('comparisonTableBody');
  if (kpiBest) kpiBest.textContent = 'Unavailable';
  if (kpiBestSub) kpiBestSub.textContent = 'Pricing dataset failed to load';
  if (kpiSavings) kpiSavings.textContent = '—';
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="6">Unable to load pricing data (${escapeHtml(message)}). The offline Drop-In Code Migrator below remains fully functional.</td></tr>`;
  }
}

async function init() {
  const root = document.getElementById('searchswitch-app');
  if (!root) return;

  const dataBase = root.dataset.base || '.';
  const supportedProviders = new Set(getSupportedProviderIds());
  const defaultProvider = supportedProviders.has(root.dataset.provider) ? root.dataset.provider : 'searchapi';
  const comparePair = (root.dataset.compare || '').split(',').filter(Boolean);
  const timers = {};

  const urlState = parseQueryParams(window.location.search);
  const resolvedProvider = supportedProviders.has(urlState.targetProvider)
    ? urlState.targetProvider
    : defaultProvider;

  const state = {
    monthlyQueries: clampNumber(urlState.monthlyQueries, 0, 2000000, 25000),
    workload: urlState.workload || 'serp',
    billingCycle: urlState.billingCycle || 'monthly',
    googleOnly: Boolean(urlState.googleOnly),
    targetProvider: resolvedProvider,
    runtime: 'node',
    sampleQuery: 'shopify headless checkout',
    siteDomain: '',
    country: 'us',
    numResults: 10,
  };

  // Wire 100% offline Drop-In Code Migrator FIRST so network errors never break it
  const providerSelect = document.getElementById('migratorProviderSelect');
  const queryInput = document.getElementById('migratorQueryInput');
  const siteInput = document.getElementById('migratorSiteInput');
  const countryInput = document.getElementById('migratorCountryInput');
  const numInput = document.getElementById('migratorNumInput');
  const copyCodeBtn = document.getElementById('copyCodeBtn');
  const copyShareBtn = document.getElementById('copyShareBtn');
  const runtimeButtons = Array.from(document.querySelectorAll('[data-runtime]'));

  if (providerSelect) providerSelect.value = state.targetProvider;

  function renderCodeMigrator() {
    const codeEl = document.getElementById('migratorCodeOutput');
    if (!codeEl) return;
    const code = generateDropInAdapter({
      providerId: state.targetProvider,
      runtime: state.runtime,
      query: state.sampleQuery,
      siteDomain: state.siteDomain,
      country: state.country,
      num: state.numResults,
    });
    codeEl.textContent = code;
  }

  providerSelect?.addEventListener('change', () => {
    state.targetProvider = providerSelect.value;
    renderCodeMigrator();
  });
  queryInput?.addEventListener('input', () => {
    state.sampleQuery = queryInput.value;
    renderCodeMigrator();
  });
  siteInput?.addEventListener('input', () => {
    state.siteDomain = siteInput.value;
    renderCodeMigrator();
  });
  countryInput?.addEventListener('input', () => {
    state.country = countryInput.value;
    renderCodeMigrator();
  });
  numInput?.addEventListener('input', () => {
    state.numResults = Number(numInput.value) || 10;
    renderCodeMigrator();
  });

  runtimeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.runtime = btn.dataset.runtime || 'node';
      runtimeButtons.forEach((b) => b.classList.toggle('active', b === btn));
      renderCodeMigrator();
    });
  });

  const copyCodeStaticLabel = copyCodeBtn?.textContent || 'Copy Drop-In Adapter Code';
  copyCodeBtn?.addEventListener('click', async () => {
    const codeEl = document.getElementById('migratorCodeOutput');
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.textContent || '');
      flashButtonLabel(copyCodeBtn, copyCodeStaticLabel, 'Copied!', timers, 'copyCode');
    } catch {
      flashButtonLabel(copyCodeBtn, copyCodeStaticLabel, 'Select & Copy Manually', timers, 'copyCode');
    }
  });

  const copyShareStaticLabel = copyShareBtn?.textContent || 'Copy Shareable Scenario Link';
  copyShareBtn?.addEventListener('click', async () => {
    const qs = serializeQueryParams(state);
    const shareUrl = `${window.location.origin}${window.location.pathname}?${qs}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      flashButtonLabel(copyShareBtn, copyShareStaticLabel, 'Link Copied!', timers, 'copyShare');
    } catch {
      window.history.replaceState(null, '', `?${qs}`);
      flashButtonLabel(copyShareBtn, copyShareStaticLabel, 'URL Updated', timers, 'copyShare');
    }
  });

  renderCodeMigrator();

  // Load pricing & affiliates JSON with strict HTTP ok check
  let pricingData;
  let affiliatesData;
  try {
    const [pricingRes, affiliatesRes] = await Promise.all([
      fetch(`${dataBase}/data/pricing.json`),
      fetch(`${dataBase}/data/affiliates.json`),
    ]);
    if (!pricingRes.ok || !affiliatesRes.ok) {
      throw new Error(`HTTP ${pricingRes.status}/${affiliatesRes.status}`);
    }
    [pricingData, affiliatesData] = await Promise.all([
      pricingRes.json(),
      affiliatesRes.json(),
    ]);
  } catch (err) {
    renderPricingLoadError(err?.message || 'network error');
    return;
  }

  // Calculator inputs
  const qInput = document.getElementById('monthlyQueriesInput');
  const qRange = document.getElementById('monthlyQueriesRange');
  const workloadSelect = document.getElementById('workloadSelect');
  const billingSelect = document.getElementById('billingSelect');
  const googleOnlyCheck = document.getElementById('googleOnlyCheck');
  const exportCsvBtn = document.getElementById('exportCsvBtn');

  if (qInput) qInput.value = String(state.monthlyQueries);
  if (qRange) qRange.value = String(Math.min(500000, state.monthlyQueries));
  if (workloadSelect) workloadSelect.value = state.workload;
  if (billingSelect) billingSelect.value = state.billingCycle;
  if (googleOnlyCheck) googleOnlyCheck.checked = state.googleOnly;

  let lastComparison = null;

  function renderCalculator() {
    const comparison = compareAllProviders(pricingData, {
      monthlyQueries: state.monthlyQueries,
      workload: state.workload,
      billingCycle: state.billingCycle,
      googleOnly: state.googleOnly,
    });
    lastComparison = comparison;

    const filteredRows = comparePair.length === 2
      ? comparison.results.filter((r) => comparePair.includes(r.providerId))
      : comparison.results;

    const cheapest = filteredRows[0];
    const kpiLegacy = document.getElementById('kpiLegacyCost');
    const kpiBest = document.getElementById('kpiBestProvider');
    const kpiBestSub = document.getElementById('kpiBestSub');
    const kpiSavings = document.getElementById('kpiMonthlySavings');
    const kpiSavingsSub = document.getElementById('kpiSavingsSub');

    if (kpiLegacy) {
      kpiLegacy.textContent = `${fmtUsd(comparison.legacy.monthlyUsd)}/mo`;
    }
    if (kpiBest && cheapest) {
      kpiBest.textContent = `${cheapest.shortName} · ${fmtUsd(cheapest.monthlyUsd)}/mo`;
    }
    if (kpiBestSub && cheapest) {
      kpiBestSub.textContent = `${cheapest.planLabel} (${fmtUsd(cheapest.effectivePer1kUsd)}/1K)`;
    }
    if (kpiSavings && cheapest) {
      const saveYear = cheapest.savingsVsGoogleUsd * 12;
      kpiSavings.textContent = cheapest.savingsVsGoogleUsd >= 0
        ? `Save ${fmtUsd(saveYear)}/yr`
        : `+${fmtUsd(Math.abs(saveYear))}/yr vs CSE`;
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent = cheapest.savingsVsGoogleUsd >= 0
          ? `${cheapest.savingsVsGooglePct}% cheaper than discontinued Google CSE`
          : 'Legacy Google CSE free tier covered this low volume';
      }
    }

    const chartEl = document.getElementById('tcoChartWrap');
    if (chartEl) {
      chartEl.innerHTML = renderCostBarChartSvg({
        legacy: comparison.legacy,
        results: filteredRows,
      });
    }

    const tbody = document.getElementById('comparisonTableBody');
    if (tbody) {
      tbody.innerHTML = filteredRows.map((row, idx) => {
        const aff = affiliatesData.links[row.providerId] || {};
        const ctaUrl = aff.url || pricingData.providers[row.providerId]?.pricingUrl || '#';
        const ctaLabel = aff.ctaLabel || `Explore ${row.shortName}`;
        const savePill = row.savingsVsGoogleUsd > 0
          ? `<span class="pill pill-green">-${row.savingsVsGooglePct}% (${fmtUsd(row.savingsVsGoogleUsd)}/mo)</span>`
          : row.savingsVsGoogleUsd === 0
            ? `<span class="pill pill-slate">Parity</span>`
            : `<span class="pill pill-red">+${fmtUsd(Math.abs(row.savingsVsGoogleUsd))}/mo</span>`;

        const indexPill = row.supportsGoogleSerp
          ? `<span class="pill pill-green">Google SERP</span>`
          : `<span class="pill pill-amber">Own Index</span>`;

        return `<tr class="${idx === 0 ? 'row-highlight' : ''}">
          <td>
            <strong><a href="${escapeHtml(dataBase)}/migrate/${escapeHtml(row.providerId)}.html">${escapeHtml(row.name)}</a></strong><br/>
            <span class="sub-meta">${escapeHtml(row.planLabel)}</span>
          </td>
          <td>${indexPill}</td>
          <td><strong>${fmtUsd(row.monthlyUsd)}</strong><br/><span class="sub-meta-sm">${fmtUsd(row.annualUsd)}/yr</span></td>
          <td>${fmtUsd(row.effectivePer1kUsd)}</td>
          <td>${savePill}</td>
          <td>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer sponsored">${escapeHtml(ctaLabel)}</a>
          </td>
        </tr>`;
      }).join('');
    }
  }

  qInput?.addEventListener('input', () => {
    state.monthlyQueries = clampNumber(qInput.value, 0, 2000000, 25000);
    if (qRange) qRange.value = String(Math.min(500000, state.monthlyQueries));
    renderCalculator();
  });
  qRange?.addEventListener('input', () => {
    state.monthlyQueries = clampNumber(qRange.value, 0, 2000000, 25000);
    if (qInput) qInput.value = String(state.monthlyQueries);
    renderCalculator();
  });
  workloadSelect?.addEventListener('change', () => {
    state.workload = workloadSelect.value;
    renderCalculator();
  });
  billingSelect?.addEventListener('change', () => {
    state.billingCycle = billingSelect.value;
    renderCalculator();
  });
  googleOnlyCheck?.addEventListener('change', () => {
    state.googleOnly = googleOnlyCheck.checked;
    renderCalculator();
  });

  exportCsvBtn?.addEventListener('click', () => {
    if (!lastComparison) return;
    const csv = buildComparisonCsv(lastComparison);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `searchswitch-tco-${state.monthlyQueries}q-${state.workload}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  renderCalculator();
}

init().catch((err) => {
  renderPricingLoadError(err?.message || 'unexpected error');
});
