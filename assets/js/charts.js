/**
 * Inline SVG TCO Bar Chart Renderer (strictly escaped text, zero external chart libraries).
 */

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderCostBarChartSvg(comparison) {
  const rows = comparison.results;
  const legacyUsd = comparison.legacy.monthlyUsd;
  const maxVal = Math.max(10, legacyUsd, ...rows.map((r) => r.monthlyUsd));

  const width = 760;
  const rowH = 38;
  const topPad = 26;
  const bottomPad = 28;
  const leftLabelW = 165;
  const rightLabelW = 108;
  const barMaxW = width - leftLabelW - rightLabelW;
  const height = topPad + rows.length * rowH + bottomPad;

  const legacyX = leftLabelW + (legacyUsd / maxVal) * barMaxW;

  const barsSvg = rows.map((r, idx) => {
    const y = topPad + idx * rowH;
    const w = Math.max(3, (r.monthlyUsd / maxVal) * barMaxW);
    const label = escapeXml(r.shortName);
    const priceTxt = escapeXml(`$${r.monthlyUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo`);
    return `
      <g>
        <text x="${leftLabelW - 12}" y="${y + 20}" text-anchor="end" fill="#0f172a" font-size="13" font-weight="600">${label}</text>
        <rect x="${leftLabelW}" y="${y + 6}" width="${barMaxW}" height="20" rx="6" fill="#f1f5f9"/>
        <rect x="${leftLabelW}" y="${y + 6}" width="${w.toFixed(1)}" height="20" rx="6" fill="${escapeXml(r.color)}"/>
        <text x="${(leftLabelW + barMaxW + 10).toFixed(1)}" y="${y + 20}" fill="#0f172a" font-size="12.5" font-weight="700">${priceTxt}</text>
      </g>`;
  }).join('');

  const legacyLine = legacyUsd > 0 ? `
    <line x1="${legacyX.toFixed(1)}" y1="${topPad - 6}" x2="${legacyX.toFixed(1)}" y2="${height - bottomPad + 4}" stroke="#dc2626" stroke-width="2" stroke-dasharray="5 4"/>
    <text x="${Math.min(width - 12, Math.max(leftLabelW + 60, legacyX)).toFixed(1)}" y="14" text-anchor="middle" fill="#dc2626" font-size="11.5" font-weight="700">Old Google CSE: $${escapeXml(legacyUsd.toFixed(2))}/mo</text>
  ` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Monthly Search API Cost Comparison Chart" style="width:100%;height:auto;display:block;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;">
    ${barsSvg}
    ${legacyLine}
  </svg>`;
}
