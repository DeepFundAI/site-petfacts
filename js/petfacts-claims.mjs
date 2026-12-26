// Compliance scanners (21 CFR § 501.4, prohibited drug/approval/Human Grade claims, >78% moisture, AAFCO adequacy verbatim)

const TWO_PERCENT_RE = /\bcontains?\s+2\s*%\s+or\s+less\b|\b2\s*%\s+or\s+less\s+of\b/i;
const HUMAN_GRADE_PARTIAL_RE = /\bmade\s+with\s+human[\s-]*grade\b|\bhuman[\s-]*grade\s+ingredients?\b/i;
const HUMAN_GRADE_RE = /\bhuman[\s-]*grade\b|\bhuman\s+quality\b/i;

export function buildAdequacyStatement(state, rulesDict) {
  const sp = rulesDict.species[state.species] || rulesDict.species.dog;
  const stageKey = state.adequacyStage || 'adult_maintenance';
  const methodKey = state.adequacyMethod || 'formulation';
  const brand = String(state.productName || 'This product').trim() || 'This product';

  if (stageKey === 'intermittent') {
    return 'This product is intended for intermittent or supplemental feeding only.';
  }
  const stageText =
    stageKey === 'adult_maintenance'
      ? 'maintenance'
      : stageKey === 'growth'
        ? 'growth'
        : 'all life stages';

  let largeSuffix = '';
  if (state.species === 'dog' && (stageKey === 'growth' || stageKey === 'all_life_stages')) {
    if (state.largeDogClause === 'including_large') {
      largeSuffix = ', including growth of large size dogs (70 lbs. or more as an adult)';
    } else if (state.largeDogClause === 'except_large') {
      largeSuffix = ', except for growth of large size dogs (70 lbs. or more as an adult)';
    }
  }

  if (methodKey === 'feeding_trial') {
    return `Animal feeding tests using AAFCO procedures substantiate that ${brand} provides complete and balanced nutrition for ${stageText}${largeSuffix}.`;
  }
  return `${brand} is formulated to meet the nutritional levels established by the ${sp.profileName} for ${stageText}${largeSuffix}.`;
}

export function scanComplianceClaims(state, rulesDict) {
  const errors = [];
  const warnings = [];
  const scanCorpus = [
    state.productName,
    state.intendedUse,
    state.ingredients,
    state.safeHandlingNote
  ].join(' | ');

  // 1. AAFCO Approved / Certified / Endorsed / FDA Approved -> HARD BLOCK
  for (const pat of rulesDict.prohibitedApprovalPatterns) {
    const m = scanCorpus.match(new RegExp(pat, 'i'));
    if (m) {
      errors.push({
        code: 'PROHIBITED_APPROVAL_CLAIM',
        field: 'productName',
        message: `HARD BLOCK: Prohibited phrase "${m[0]}". AAFCO never approves, certifies, or endorses pet foods, and FDA does not pre-approve commercial pet diets.`
      });
      break;
    }
  }

  // 2. Unapproved drug / disease claims (21 U.S.C. § 321(g)) -> HARD BLOCK
  let drugHit = '';
  for (const term of rulesDict.prohibitedDrugTerms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(scanCorpus)) { drugHit = term; break; }
  }
  if (!drugHit && Array.isArray(rulesDict.prohibitedDrugPatterns)) {
    for (const pat of rulesDict.prohibitedDrugPatterns) {
      const m = scanCorpus.match(new RegExp(pat, 'i'));
      if (m) { drugHit = m[0]; break; }
    }
  }
  if (drugHit) {
    errors.push({
      code: 'PROHIBITED_DRUG_CLAIM',
      field: 'productName',
      message: `HARD BLOCK (21 U.S.C. § 321(g)): Unapproved drug/disease claim "${drugHit}" detected. Pet food labels cannot claim to cure, treat, prevent, or mitigate disease.`
    });
  }

  // 3. Human Grade claims
  if (HUMAN_GRADE_PARTIAL_RE.test(scanCorpus)) {
    errors.push({
      code: 'HUMAN_GRADE_PARTIAL_BLOCKED',
      field: 'productName',
      message: 'HARD BLOCK (AAFCO Human Grade): Partial "made with human-grade ingredients" claims are prohibited. Every ingredient and the finished product must meet human-food standards.'
    });
  } else if (HUMAN_GRADE_RE.test(scanCorpus) && !state.humanGradeAttested) {
    errors.push({
      code: 'HUMAN_GRADE_ATTESTATION_REQUIRED',
      field: 'humanGradeAttested',
      message: 'HARD BLOCK (AAFCO Human Grade): Check the 21 CFR Part 117 FDA-registered human-food facility & 100% edible ingredient attestation to print a "Human Grade" claim.'
    });
  }

  // 4. 21 CFR § 501.4: NO "Contains 2% or less" exemption for animal food
  const ingText = String(state.ingredients || '').trim();
  if (!ingText) {
    errors.push({
      code: 'INGREDIENTS_REQUIRED',
      field: 'ingredients',
      message: '21 CFR § 501.4(a): Ingredient list in strict descending order of predominance by weight is required.'
    });
  } else if (TWO_PERCENT_RE.test(ingText)) {
    errors.push({
      code: 'TWO_PERCENT_EXEMPTION_FORBIDDEN',
      field: 'ingredients',
      message: 'HARD BLOCK (21 CFR § 501.4): Remove "Contains 2% or less". Unlike human food (21 CFR 101.4), animal food has NO 2% ordering exemption — list every ingredient in strict descending weight order.'
    });
  }

  // 5. Large-Size Dog Growth Clause (70 lbs. threshold)
  const stageInfo = rulesDict.adequacyStages[state.adequacyStage];
  if (state.species === 'dog' && stageInfo && stageInfo.needsLargeDogClause) {
    if (state.largeDogClause !== 'including_large' && state.largeDogClause !== 'except_large') {
      errors.push({
        code: 'LARGE_DOG_CLAUSE_REQUIRED',
        field: 'largeDogClause',
        message: 'AAFCO Dog Growth / All Life Stages Rule: Select either "including growth of large size dogs (70 lbs. or more)" OR "except for growth of large size dogs (70 lbs. or more)".'
      });
    }
  }

  // 6. Cat complete food Taurine hint
  if (state.species === 'cat' && stageInfo && stageInfo.isComplete) {
    const hasTaurineGuarantee = (state.optionalGuarantees || []).some(
      (g) => /taurine/i.test(String(g.name || ''))
    );
    if (!hasTaurineGuarantee) {
      warnings.push({
        code: 'CAT_TAURINE_RECOMMENDED',
        message: 'Cat complete diet note: Consider adding an optional Taurine (min %) guarantee for AAFCO feline profile transparency.'
      });
    }
  }

  return { errors, warnings };
}

export function checkMoistureRules(moisturePct, productName, rulesDict) {
  const errors = [];
  const warnings = [];
  const nameLower = String(productName || '').toLowerCase();
  const hasMoistureTerm = rulesDict.moistureTerms.some((t) => {
    const re = new RegExp(`\\b${t.replace(/\s+/g, '\\s+')}\\b`, 'i');
    return re.test(nameLower);
  });

  if (moisturePct > 78.0 && !hasMoistureTerm) {
    errors.push({
      code: 'MOISTURE_78_NAME_REQUIRED',
      field: 'productName',
      message: `HARD BLOCK (AAFCO PF4 Moisture > 78%): Moisture is ${moisturePct.toFixed(1)}% (> 78%). Product name must include an approved descriptive term (${rulesDict.moistureTerms.join(', ')}).`
    });
  }
  if (moisturePct > 87.5) {
    warnings.push({
      code: 'MOISTURE_VERY_HIGH_LIQUID',
      message: `Moisture ${moisturePct.toFixed(1)}% (> 87.5%): Broth/liquid products generally require intermittent or supplemental feeding framing unless complete nutrition is substantiated.`
    });
  } else if (moisturePct > 82.0) {
    warnings.push({
      code: 'MOISTURE_HIGH_NOTICE',
      message: `Moisture ${moisturePct.toFixed(1)}% (> 82%): Verify state feed registration accepts >82% moisture for complete & balanced claims (or use supplemental framing).`
    });
  }
  return { errors, warnings };
}
