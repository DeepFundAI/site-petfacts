// 21 CFR § 501.105(i) Principal Display Panel (PDP) net-quantity height & dual-unit verifier
// Case-insensitive unit regexes explicitly accept ml/mL/ML/l/L/oz/OZ/lb/LB/g/G/kg/KG

const US_UNIT_RE = /\b\d+(?:\.\d+)?\s*(?:fl\.?\s*oz\.?|oz\.?|lb\.?|lbs\.?|pt\.?|qt\.?|gal\.?|ounces?|pounds?)\b/i;
const METRIC_UNIT_RE = /\b\d+(?:\.\d+)?\s*(?:m[lL]|[lL]|g|kg|grams?|kilograms?|milliliters?|liters?)\b/i;

export function lookupPdpTier(pdpAreaSqIn, rulesDict) {
  const area = Number(pdpAreaSqIn);
  const tiers = rulesDict.pdpTiers;
  if (!Number.isFinite(area) || area <= 0) return null;
  for (const t of tiers) {
    if (t.maxSqIn === null || area <= t.maxSqIn) return t;
  }
  return tiers[tiers.length - 1];
}

export function evaluateNetQuantity(netQtyText, pdpAreaRaw, rulesDict) {
  const errors = [];
  const warnings = [];
  const txt = String(netQtyText || '').trim();
  const areaStr = String(pdpAreaRaw ?? '').trim();
  const area = Number(areaStr);

  if (!txt) {
    errors.push({
      code: 'NET_QTY_REQUIRED',
      field: 'netQtyText',
      message: '21 CFR § 501.105: Net quantity of contents is required on the lower 30% of the PDP.'
    });
  } else {
    const hasUs = US_UNIT_RE.test(txt);
    const hasMetric = METRIC_UNIT_RE.test(txt);
    if (!hasUs) {
      errors.push({
        code: 'NET_QTY_US_UNIT_MISSING',
        field: 'netQtyText',
        message: '21 CFR § 501.105: Include US customary weight/volume (oz, lb, fl oz) alongside metric.'
      });
    }
    if (!hasMetric) {
      errors.push({
        code: 'NET_QTY_METRIC_UNIT_MISSING',
        field: 'netQtyText',
        message: '21 CFR § 501.105 / FPLA: Include metric unit (g, kg, mL/ml, L) alongside US customary.'
      });
    }
  }

  let tier = null;
  if (areaStr === '' || !Number.isFinite(area) || area <= 0) {
    errors.push({
      code: 'PDP_AREA_INVALID',
      field: 'pdpAreaSqIn',
      message: '21 CFR § 501.105(i): Enter a valid Principal Display Panel (PDP) area > 0 sq in.'
    });
  } else {
    tier = lookupPdpTier(area, rulesDict);
    if (area > 4000) {
      warnings.push({
        code: 'PDP_AREA_UNUSUALLY_LARGE',
        message: 'PDP area exceeds 4,000 sq in — verify panel dimensions in square inches.'
      });
    }
  }

  return {
    errors,
    warnings,
    tier,
    areaSqIn: Number.isFinite(area) && area > 0 ? Number(area.toFixed(2)) : null,
    summaryLine: tier
      ? `PDP ${Number(area.toFixed(1))} sq in (${tier.label}): Min Net Qty height ${tier.fraction} (${tier.minHeightPt} pt physical / >= ${tier.minCapsPt} pt Helvetica caps)`
      : ''
  };
}
