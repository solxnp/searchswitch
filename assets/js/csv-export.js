/**
 * RFC-4180 + CWE-1236 formula-safe CSV export & URL query serializer for SearchSwitch.
 */

export function escapeCsvCell(value, formulaSafe = true) {
  let text = value === null || value === undefined ? '' : String(value);
  if (formulaSafe && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildComparisonCsv(comparison) {
  const headers = [
    'Provider',
    'Google SERP Parity',
    'Native RAG Markdown',
    'Recommended Tier',
    'Monthly Cost (USD)',
    '12-Month Cost (USD)',
    'Effective $/1K Queries',
    'Monthly Savings vs Legacy Google CSE (USD)',
    'Savings % vs Google CSE',
  ];
  const rows = [
    [
      'Legacy Google Custom Search JSON API (Discontinued 2027-01-01)',
      'Yes (Sunset)',
      'No',
      '100/day free + $5/1K (cap 10K/day)',
      comparison.legacy.monthlyUsd.toFixed(2),
      comparison.legacy.annualUsd.toFixed(2),
      comparison.legacy.effectivePer1kUsd.toFixed(2),
      '0.00',
      '0%',
    ],
    ...comparison.results.map((r) => [
      r.name,
      r.supportsGoogleSerp ? 'Yes' : 'Independent Index',
      r.supportsMarkdownRag ? 'Yes' : 'No',
      r.planLabel,
      r.monthlyUsd.toFixed(2),
      r.annualUsd.toFixed(2),
      r.effectivePer1kUsd.toFixed(2),
      r.savingsVsGoogleUsd.toFixed(2),
      `${r.savingsVsGooglePct}%`,
    ]),
  ];

  const csvBody = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell, true)).join(','))
    .join('\r\n');

  return `\uFEFF${csvBody}\r\n`;
}

export function serializeQueryParams(state) {
  const params = new URLSearchParams();
  params.set('q', String(state.monthlyQueries ?? 25000));
  params.set('w', state.workload === 'rag' ? 'rag' : 'serp');
  params.set('b', state.billingCycle === 'annual' ? 'annual' : 'monthly');
  if (state.googleOnly) params.set('g', '1');
  if (state.targetProvider) params.set('p', String(state.targetProvider));
  return params.toString();
}

export function parseQueryParams(searchStr) {
  const params = new URLSearchParams(searchStr || '');
  const out = {};
  if (params.has('q')) out.monthlyQueries = Number(params.get('q'));
  if (params.get('w') === 'rag' || params.get('w') === 'serp') out.workload = params.get('w');
  if (params.get('b') === 'annual' || params.get('b') === 'monthly') out.billingCycle = params.get('b');
  if (params.get('g') === '1') out.googleOnly = true;
  if (params.get('p')) out.targetProvider = params.get('p');
  return out;
}
