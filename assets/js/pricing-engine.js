/**
 * SearchSwitch — Google Custom Search JSON API (Jan 1, 2027 Shutdown) TCO Pricing Engine.
 * Pure, deterministic, zero-dependency ES module usable in browser & Node tests.
 */

export function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Calculate legacy Google Custom Search JSON API monthly baseline
 * (100 free/day ~= 3,000/mo, $5.00 per 1,000 paid queries, hard cap 10,000/day = 300,000/mo).
 */
export function calculateLegacyGoogleCse(monthlyQueries, pricingData) {
  const q = Math.round(clampNumber(monthlyQueries, 0, 2000000, 10000));
  const legacy = pricingData.legacyGoogleCse || {
    freeQueriesPerMonth: 3000,
    pricePer1kUsd: 5.0,
    maxQueriesPerMonth: 300000,
  };
  const billable = Math.max(0, q - legacy.freeQueriesPerMonth);
  const monthlyUsd = (billable / 1000) * legacy.pricePer1kUsd;
  return {
    monthlyQueries: q,
    monthlyUsd: round2(monthlyUsd),
    annualUsd: round2(monthlyUsd * 12),
    effectivePer1kUsd: q > 0 ? round2((monthlyUsd / q) * 1000) : 0,
    exceededLegacyCap: q > legacy.maxQueriesPerMonth,
  };
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function pickBestCreditTier(tiers, requiredCredits, billingCycle) {
  const sorted = [...tiers].sort((a, b) => a.includedCredits - b.includedCredits);
  for (const tier of sorted) {
    if (requiredCredits <= tier.includedCredits) {
      const price = billingCycle === 'annual' && Number.isFinite(tier.annualMonthlyUsd)
        ? tier.annualMonthlyUsd
        : tier.monthlyPriceUsd;
      return {
        planLabel: tier.label,
        monthlyUsd: price,
        note: '',
        customQuote: false,
      };
    }
  }
  const top = sorted[sorted.length - 1];
  const topPrice = billingCycle === 'annual' && Number.isFinite(top.annualMonthlyUsd)
    ? top.annualMonthlyUsd
    : top.monthlyPriceUsd;
  const multiplier = Math.ceil(requiredCredits / Math.max(1, top.includedCredits));
  return {
    planLabel: `${top.label} × ${multiplier} (or Enterprise)`,
    monthlyUsd: topPrice * multiplier,
    note: 'Exceeds largest self-serve tier; estimated using linear scale or contact sales.',
    customQuote: true,
  };
}

/**
 * Calculate monthly & 12-month TCO for a single search provider.
 */
export function calculateProviderTco(provider, input) {
  const q = Math.round(clampNumber(input?.monthlyQueries, 0, 2000000, 10000));
  const workload = input?.workload === 'rag' ? 'rag' : 'serp';
  const billingCycle = input?.billingCycle === 'annual' ? 'annual' : 'monthly';

  let monthlyUsd = 0;
  let planLabel = '';
  let billingNote = '';
  let customQuote = false;
  let creditsNeeded = q;

  if (q === 0) {
    return {
      providerId: provider.id,
      name: provider.name,
      shortName: provider.shortName,
      category: provider.category,
      color: provider.color,
      badge: provider.badge,
      supportsGoogleSerp: Boolean(provider.supportsGoogleSerp),
      supportsMarkdownRag: Boolean(provider.supportsMarkdownRag),
      monthlyQueries: 0,
      creditsNeeded: 0,
      monthlyUsd: 0,
      annualUsd: 0,
      effectivePer1kUsd: 0,
      planLabel: 'No usage ($0)',
      billingNote: '',
      customQuote: false,
    };
  }

  switch (provider.billingModel) {
    case 'prepaid_packs': {
      // 6-month expiry credit packs: compute best amortized monthly cost over 6-month demand
      const sixMonthQueries = q * 6;
      const packs = [...provider.packs].sort((a, b) => a.queries - b.queries);
      let bestTotal6m = Infinity;
      let bestPackLabel = '';

      for (const pack of packs) {
        const packsNeeded = Math.max(1, Math.ceil(sixMonthQueries / pack.queries));
        const total6m = packsNeeded * pack.priceUsd;
        if (total6m < bestTotal6m) {
          bestTotal6m = total6m;
          bestPackLabel = packsNeeded === 1
            ? pack.label
            : `${pack.label} × ${packsNeeded} / 6 mo`;
        }
      }
      monthlyUsd = bestTotal6m / 6;
      planLabel = bestPackLabel;
      billingNote = 'Amortized monthly over 6-month prepaid credit pack expiry.';
      break;
    }

    case 'payg_with_scale_tier': {
      const billablePayg = Math.max(0, q - (provider.freeMonthlyAllowance || 0));
      const paygCost = (billablePayg / 1000) * provider.paygPer1kUsd;
      const st = provider.scaleTier;
      const scaleOverage = Math.max(0, q - st.includedQueries);
      const scaleCost = st.monthlyPriceUsd + (scaleOverage / 1000) * st.overagePer1kUsd;
      if (scaleCost < paygCost) {
        monthlyUsd = scaleCost;
        planLabel = st.label;
        billingNote = 'Scale tier beats Pay-As-You-Go at this volume.';
      } else {
        monthlyUsd = paygCost;
        planLabel = billablePayg === 0
          ? 'Free Monthly Allowance (≤5K/mo)'
          : `Pay-As-You-Go ($${provider.paygPer1kUsd.toFixed(2)}/1K)`;
        billingNote = provider.freeMonthlyAllowance > 0
          ? `Includes ${provider.freeMonthlyAllowance.toLocaleString('en-US')} free monthly requests.`
          : '';
      }
      break;
    }

    case 'payg_credit': {
      const billable = Math.max(0, q - (provider.freeMonthlyAllowance || 0));
      monthlyUsd = (billable / 1000) * provider.paygPer1kUsd;
      planLabel = billable === 0
        ? 'Free $5/mo Credit (≤1K/mo)'
        : `Prepaid Credits ($${provider.paygPer1kUsd.toFixed(2)}/1K)`;
      billingNote = 'Includes $5/mo recurring free credit (~1,000 searches).';
      break;
    }

    case 'monthly_tiers': {
      const sorted = [...provider.tiers].sort((a, b) => a.includedQueries - b.includedQueries);
      let chosen = null;
      for (const tier of sorted) {
        if (q <= tier.includedQueries) {
          chosen = tier;
          break;
        }
      }
      if (chosen) {
        monthlyUsd = billingCycle === 'annual' && Number.isFinite(chosen.annualMonthlyUsd)
          ? chosen.annualMonthlyUsd
          : chosen.monthlyPriceUsd;
        planLabel = chosen.label;
      } else {
        const top = sorted[sorted.length - 1];
        const base = billingCycle === 'annual' && Number.isFinite(top.annualMonthlyUsd)
          ? top.annualMonthlyUsd
          : top.monthlyPriceUsd;
        if (Number.isFinite(top.overagePer1kUsd)) {
          const extra = q - top.includedQueries;
          monthlyUsd = base + (extra / 1000) * top.overagePer1kUsd;
          planLabel = `${top.label} + Overage`;
        } else {
          const mult = Math.ceil(q / Math.max(1, top.includedQueries));
          monthlyUsd = base * mult;
          planLabel = `${top.label} × ${mult} (Enterprise)`;
          customQuote = true;
        }
        billingNote = 'Above standard self-serve tier; custom volume discount may apply.';
      }
      break;
    }

    case 'credit_tiers': {
      const rate = workload === 'rag' ? (provider.creditsPerRagSearch || provider.creditsPerSearch) : provider.creditsPerSearch;
      creditsNeeded = q * rate;
      const res = pickBestCreditTier(provider.tiers, creditsNeeded, billingCycle);
      monthlyUsd = res.monthlyUsd;
      planLabel = res.planLabel;
      billingNote = res.note || `${rate} credits/search (${creditsNeeded.toLocaleString('en-US')} credits/mo).`;
      customQuote = res.customQuote;
      break;
    }

    case 'credit_tiers_with_payg': {
      const rate = workload === 'rag' ? (provider.creditsPerRagSearch || provider.creditsPerSearch) : provider.creditsPerSearch;
      creditsNeeded = q * rate;
      const tierRes = pickBestCreditTier(provider.tiers, creditsNeeded, billingCycle);
      const paygBillable = Math.max(0, creditsNeeded - (provider.freeMonthlyAllowance || 0));
      const paygCost = paygBillable * provider.paygPerCreditUsd;
      if (paygCost < tierRes.monthlyUsd) {
        monthlyUsd = paygCost;
        planLabel = paygBillable === 0 ? 'Researcher Free (≤1K credits)' : `Pay-As-You-Go ($${provider.paygPerCreditUsd}/credit)`;
        billingNote = `PAYG beats monthly tier (${rate} credit${rate > 1 ? 's' : ''}/query).`;
      } else {
        monthlyUsd = tierRes.monthlyUsd;
        planLabel = tierRes.planLabel;
        billingNote = tierRes.note || `${rate} credit${rate > 1 ? 's' : ''}/query (${creditsNeeded.toLocaleString('en-US')} credits/mo).`;
        customQuote = tierRes.customQuote;
      }
      break;
    }

    default:
      throw new Error(`Unsupported billingModel: ${provider.billingModel}`);
  }

  const roundedMonthly = round2(monthlyUsd);
  return {
    providerId: provider.id,
    name: provider.name,
    shortName: provider.shortName,
    category: provider.category,
    color: provider.color,
    badge: provider.badge,
    supportsGoogleSerp: Boolean(provider.supportsGoogleSerp),
    supportsMarkdownRag: Boolean(provider.supportsMarkdownRag),
    monthlyQueries: q,
    creditsNeeded,
    monthlyUsd: roundedMonthly,
    annualUsd: round2(roundedMonthly * 12),
    effectivePer1kUsd: q > 0 ? round2((roundedMonthly / q) * 1000) : 0,
    planLabel,
    billingNote,
    customQuote,
  };
}

/**
 * Evaluate all providers sorted ascending by monthly TCO, with savings vs legacy Google CSE.
 */
export function compareAllProviders(pricingData, input = {}) {
  const googleOnly = Boolean(input.googleOnly);
  const ragOnly = input.workload === 'rag' && Boolean(input.ragNativeOnly);
  const legacy = calculateLegacyGoogleCse(input.monthlyQueries, pricingData);

  const list = Object.values(pricingData.providers)
    .filter((p) => (!googleOnly || p.supportsGoogleSerp) && (!ragOnly || p.supportsMarkdownRag))
    .map((p) => {
      const calc = calculateProviderTco(p, input);
      const savingsUsd = round2(legacy.monthlyUsd - calc.monthlyUsd);
      const savingsPct = legacy.monthlyUsd > 0
        ? Math.round((savingsUsd / legacy.monthlyUsd) * 100)
        : 0;
      return {
        ...calc,
        savingsVsGoogleUsd: savingsUsd,
        savingsVsGooglePct: savingsPct,
      };
    })
    .sort((a, b) => a.monthlyUsd - b.monthlyUsd || a.name.localeCompare(b.name));

  return {
    legacy,
    results: list,
  };
}
