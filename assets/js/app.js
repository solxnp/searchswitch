import { compareAllProviders, clampNumber } from './pricing-engine.js';
import { generateDropInAdapter } from './code-migrator.js';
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

async function init() {
  const root = document.getElementById('searchswitch-app');
  if (!root) return;

  const dataBase = root.dataset.base || '.';
  const defaultProvider = root.dataset.provider || 'searchapi';
  const comparePair = (root.dataset.compare || '').split(',').filter(Boolean);

  const [pricingRes, affiliatesRes] = await Promise.all([
    fetch(`${dataBase}/data/pricing.json`),
    fetch(`${dataBase}/data/affiliates.json`),
  ]);
  const pricingData = await pricingRes.json();
  const affiliatesData = await affiliatesRes.json();

  const urlState = parseQueryParams(window.location.search);
  const state = {
    monthlyQueries: clampNumber(urlState.monthlyQueries, 1000, 1000000, 25000),
    workload: urlState.workload || 'serp',
    billingCycle: urlState.billingCycle || 'monthly',
    googleOnly: Boolean(urlState.googleOnly),
    targetProvider: urlState.targetProvider || defaultProvider,
    runtime: 'node',
    sampleQuery: 'shopify headless checkout',
    siteDomain: '',
    country: 'us',
    numResults: 10,
  };

  // Calculator inputs
  const qInput = document.getElementById('monthlyQueriesInput');
  const qRange = document.getElementById('monthlyQueriesRange');
  const workloadSelect = document.getElementById('workloadSelect');
  const billingSelect = document.getElementById('billingSelect');
  const googleOnlyCheck = document.getElementById('googleOnlyCheck');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const copyShareBtn = document.getElementById('copyShareBtn');

  // Code migrator inputs
  const providerSelect = document.getElementById('migratorProviderSelect');
  const queryInput = document.getElementById('migratorQueryInput');
  const siteInput = document.getElementById('migratorSiteInput');
  const countryInput = document.getElementById('migratorCountryInput');
  const numInput = document.getElementById('migratorNumInput');
  const copyCodeBtn = document.getElementById('copyCodeBtn');
  const runtimeButtons = Array.from(document.querySelectorAll('[data-runtime]'));

  if (qInput) qInput.value = String(state.monthlyQueries);
  if (qRange) qRange.value = String(Math.min(500000, state.monthlyQueries));
  if (workloadSelect) workloadSelect.value = state.workload;
  if (billingSelect) billingSelect.value = state.billingCycle;
  if (googleOnlyCheck) googleOnlyCheck.checked = state.googleOnly;
  if (providerSelect) providerSelect.value = state.targetProvider;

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
            <span style="font-size:12px;color:#64748b;">${escapeHtml(row.planLabel)}</span>
          </td>
          <td>${indexPill}</td>
          <td><strong>${fmtUsd(row.monthlyUsd)}</strong><br/><span style="font-size:11.5px;color:#64748b;">${fmtUsd(row.annualUsd)}/yr</span></td>
          <td>${fmtUsd(row.effectivePer1kUsd)}</td>
          <td>${savePill}</td>
          <td>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer sponsored">${escapeHtml(ctaLabel)}</a>
          </td>
        </tr>`;
      }).join('');
    }
  }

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

  copyCodeBtn?.addEventListener('click', async () => {
    const codeEl = document.getElementById('migratorCodeOutput');
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.textContent || '');
      const orig = copyCodeBtn.textContent;
      copyCodeBtn.textContent = 'Copied!';
      setTimeout(() => { copyCodeBtn.textContent = orig; }, 1600);
    } catch {
      copyCodeBtn.textContent = 'Select & Copy Manually';
    }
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

  copyShareBtn?.addEventListener('click', async () => {
    const qs = serializeQueryParams(state);
    const shareUrl = `${window.location.origin}${window.location.pathname}?${qs}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      const orig = copyShareBtn.textContent;
      copyShareBtn.textContent = 'Link Copied!';
      setTimeout(() => { copyShareBtn.textContent = orig; }, 1600);
    } catch {
      window.history.replaceState(null, '', `?${qs}`);
    }
  });

  renderCalculator();
  renderCodeMigrator();
}

init().catch((err) => {
  const tbody = document.getElementById('comparisonTableBody');
  if (tbody) tbody.textContent = `Unable to load pricing data: ${err.message}`;
});
