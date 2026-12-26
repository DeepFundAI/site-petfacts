// Core AAFCO 2024 PFLM + Legacy GA + 21 CFR Part 501 compliance & Modified Atwater math engine
import { findNonWinAnsiChars } from './winansi.mjs';
import { evaluateNetQuantity } from './pdp-netqty-engine.mjs';
import { buildAdequacyStatement, checkMoistureRules, scanComplianceClaims } from './petfacts-claims.mjs';

export const VALID_MODES = ['pflm', 'legacy'];
export const VALID_SPECIES = ['dog', 'cat', 'specialty_pet'];
export const VALID_CALORIE_METHODS = ['calculated', 'lab', 'feeding_trial'];
export const VALID_ADEQUACY_STAGES = ['adult_maintenance', 'growth', 'all_life_stages', 'intermittent'];
export const VALID_ADEQUACY_METHODS = ['formulation', 'feeding_trial'];
export const VALID_LARGE_DOG_CLAUSES = ['na', 'including_large', 'except_large'];
export const VALID_ENTITY_QUALIFIERS = ['manufactured_by', 'manufactured_for', 'distributed_by'];
export const VALID_OPT_TYPES = ['min', 'max'];
export const VALID_OPT_UNITS = ['%', 'mg/kg', 'IU/kg'];
export const MAX_OPTIONAL_GUARANTEES = 6;

export const FIELD_LIMITS = {
  sku: 28,
  productName: 120,
  intendedUse: 110,
  netQtyText: 60,
  unitLabel: 60,
  ingredients: 900,
  companyName: 90,
  companyAddress: 140,
  safeHandlingNote: 260,
  guaranteeName: 44
};

export function createBlankState() {
  return {
    mode: 'pflm',
    templateId: '4x6',
    fontPresetId: 'standard',
    species: 'dog',
    productName: '',
    intendedUse: '',
    netQtyText: '',
    pdpAreaSqIn: '64',
    unitLabel: 'cup (8 oz standard measuring cup)',
    unitGrams: '100',
    proteinPct: '',
    fatPct: '',
    dietaryFiberPct: '',
    crudeFiberPct: '',
    moisturePct: '',
    ashPct: '',
    calorieMethod: 'calculated',
    labMeKcalPerKg: '',
    optionalGuarantees: [],
    adequacyStage: 'adult_maintenance',
    adequacyMethod: 'formulation',
    largeDogClause: 'na',
    ingredients: '',
    entityQualifier: 'manufactured_for',
    companyName: '',
    companyAddress: '',
    includeSafeHandling: false,
    safeHandlingIcons: ['cool_dry', 'wash_bowls'],
    safeHandlingNote: '',
    humanGradeAttested: false
  };
}

function round1(n) { return Math.round(n * 10) / 10; }

function parseNonNegNumber(raw, label, field, errors, { allowEmpty = false, mustBePositive = false } = {}) {
  const s = String(raw ?? '').trim();
  if (s === '') {
    if (allowEmpty) return null;
    errors.push({ code: 'NUMBER_REQUIRED', field, message: `${label} is required.` });
    return null;
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) {
    errors.push({ code: 'NUMBER_INVALID', field, message: `${label} must be a valid decimal number (got "${s}").` });
    return null;
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || (mustBePositive && n <= 0)) {
    errors.push({
      code: 'NUMBER_RANGE',
      field,
      message: `${label} must be ${mustBePositive ? '> 0' : '>= 0'}.`
    });
    return null;
  }
  return n;
}

export function formatGramsPerUnit(pct, unitGrams) {
  const g = (pct * unitGrams) / 100;
  if (g < 10) return `${round1(g).toFixed(1)} g`;
  return `${Math.round(g)} g`;
}

export function evaluatePetFacts(state, rulesDict) {
  const errors = [];
  const warnings = [];
  const mode = VALID_MODES.includes(state.mode) ? state.mode : null;
  if (!mode) {
    errors.push({ code: 'INVALID_MODE', field: 'mode', message: 'Select either PFLM or Legacy Guaranteed Analysis (no hybrid labels).' });
  }
  if (!VALID_SPECIES.includes(state.species) || !rulesDict.species[state.species]) {
    errors.push({ code: 'INVALID_SPECIES', field: 'species', message: `Invalid species "${String(state.species ?? '')}" (must be one of: ${VALID_SPECIES.join(', ')}).` });
  }
  if (!VALID_CALORIE_METHODS.includes(state.calorieMethod)) {
    errors.push({ code: 'INVALID_CALORIE_METHOD', field: 'calorieMethod', message: `Invalid calorieMethod "${String(state.calorieMethod ?? '')}" (must be one of: ${VALID_CALORIE_METHODS.join(', ')}).` });
  }
  if (!VALID_ADEQUACY_STAGES.includes(state.adequacyStage) || !rulesDict.adequacyStages[state.adequacyStage]) {
    errors.push({ code: 'INVALID_ADEQUACY_STAGE', field: 'adequacyStage', message: `Invalid adequacyStage "${String(state.adequacyStage ?? '')}" (must be one of: ${VALID_ADEQUACY_STAGES.join(', ')}).` });
  }
  if (!VALID_ADEQUACY_METHODS.includes(state.adequacyMethod) || !rulesDict.adequacyMethods[state.adequacyMethod]) {
    errors.push({ code: 'INVALID_ADEQUACY_METHOD', field: 'adequacyMethod', message: `Invalid adequacyMethod "${String(state.adequacyMethod ?? '')}" (must be one of: ${VALID_ADEQUACY_METHODS.join(', ')}).` });
  }
  if (!VALID_LARGE_DOG_CLAUSES.includes(state.largeDogClause)) {
    errors.push({ code: 'INVALID_LARGE_DOG_CLAUSE', field: 'largeDogClause', message: `Invalid largeDogClause "${String(state.largeDogClause ?? '')}" (must be one of: ${VALID_LARGE_DOG_CLAUSES.join(', ')}).` });
  }
  if (!VALID_ENTITY_QUALIFIERS.includes(state.entityQualifier) || !rulesDict.entityQualifiers.some((q) => q.id === state.entityQualifier)) {
    errors.push({ code: 'INVALID_ENTITY_QUALIFIER', field: 'entityQualifier', message: `Invalid entityQualifier "${String(state.entityQualifier ?? '')}" (must be one of: ${VALID_ENTITY_QUALIFIERS.join(', ')}).` });
  }
  if (typeof state.includeSafeHandling !== 'boolean') {
    errors.push({ code: 'INVALID_BOOLEAN_FIELD', field: 'includeSafeHandling', message: 'includeSafeHandling must be a boolean.' });
  }
  if (typeof state.humanGradeAttested !== 'boolean') {
    errors.push({ code: 'INVALID_BOOLEAN_FIELD', field: 'humanGradeAttested', message: 'humanGradeAttested must be a boolean.' });
  }

  // Length & WinAnsi hard checks (zero silent truncation)
  const textChecks = [
    ['productName', 'Product Name', true],
    ['intendedUse', 'Intended Use Statement', true],
    ['netQtyText', 'Net Quantity', false],
    ['unitLabel', 'Household Unit Label', true],
    ['ingredients', 'Ingredients', false],
    ['companyName', 'Company Name', true],
    ['companyAddress', 'Company Street/City/State/ZIP', true],
    ['safeHandlingNote', 'Safe Handling Instructions', false]
  ];
  for (const [key, label, required] of textChecks) {
    const val = String(state[key] ?? '').trim();
    if (required && !val) {
      errors.push({ code: 'FIELD_REQUIRED', field: key, message: `${label} is required.` });
    }
    if (val.length > FIELD_LIMITS[key]) {
      errors.push({
        code: 'FIELD_LIMIT_EXCEEDED',
        field: key,
        message: `${label} exceeds ${FIELD_LIMITS[key]} characters (${val.length}). Shorten text — silent truncation is disabled.`
      });
    }
    const badChars = findNonWinAnsiChars(val);
    if (badChars.length > 0) {
      errors.push({
        code: 'NON_WINANSI_CHAR',
        field: key,
        message: `${label} contains non-WinAnsi character(s): ${badChars.join(' ')}. Use standard English typography.`
      });
    }
  }

  // Proximate & household unit parsing
  const unitGrams = parseNonNegNumber(state.unitGrams, 'Household unit weight (g)', 'unitGrams', errors, { mustBePositive: true });
  const proteinPct = parseNonNegNumber(state.proteinPct, 'Protein (%)', 'proteinPct', errors);
  const fatPct = parseNonNegNumber(state.fatPct, 'Fat (%)', 'fatPct', errors);
  const moisturePct = parseNonNegNumber(state.moisturePct, 'Moisture (%)', 'moisturePct', errors);
  const ashPct = parseNonNegNumber(state.ashPct, 'Ash (%)', 'ashPct', errors);
  const dietaryFiberPct = parseNonNegNumber(state.dietaryFiberPct, 'Dietary Fiber (%)', 'dietaryFiberPct', errors, { allowEmpty: mode === 'legacy' });
  const crudeFiberPct = parseNonNegNumber(state.crudeFiberPct, 'Crude Fiber (%)', 'crudeFiberPct', errors);

  // Mass balance & PFLM Total Carbohydrate + Modified Atwater ME
  let totalCarbPct = null;
  let nfePct = null;
  let meKcalPerKg = null;
  let calProtein = 0;
  let calFat = 0;
  let calCarb = 0;
  let calPerUnit = 0;
  let unroundedUnitKcal = 0;
  const isLabCalorie = state.calorieMethod === 'lab' || state.calorieMethod === 'feeding_trial';

  if (proteinPct !== null && fatPct !== null && moisturePct !== null && ashPct !== null) {
    const coreSum = proteinPct + fatPct + moisturePct + ashPct;
    if (coreSum > 100.0 + 1e-9) {
      errors.push({
        code: 'MASS_BALANCE_EXCEEDS_100',
        field: 'proteinPct',
        message: `HARD BLOCK (As-Fed Mass Balance): Protein + Fat + Moisture + Ash = ${coreSum.toFixed(1)}% (> 100%). Fix proximate inputs.`
      });
    } else {
      totalCarbPct = round1(Math.max(0, 100 - coreSum));
      if (dietaryFiberPct !== null && dietaryFiberPct > totalCarbPct + 1e-9) {
        errors.push({
          code: 'DIETARY_FIBER_EXCEEDS_CARB',
          field: 'dietaryFiberPct',
          message: `HARD BLOCK (PFLM Sub-Component): Dietary Fiber (${dietaryFiberPct.toFixed(1)}%) cannot exceed Total Carbohydrate (${totalCarbPct.toFixed(1)}%).`
        });
      }
      if (dietaryFiberPct !== null && crudeFiberPct !== null && crudeFiberPct > dietaryFiberPct + 1e-9) {
        warnings.push({
          code: 'CRUDE_FIBER_GT_DIETARY',
          message: `Analytic warning: Crude Fiber (${crudeFiberPct.toFixed(1)}%) exceeds Total Dietary Fiber (${dietaryFiberPct.toFixed(1)}%). TDF is normally >= Crude Fiber.`
        });
      }
    }

    if (crudeFiberPct !== null) {
      nfePct = round1(100 - (proteinPct + fatPct + crudeFiberPct + moisturePct + ashPct));
      if (!isLabCalorie && nfePct < -1e-9) {
        errors.push({
          code: 'NFE_NEGATIVE',
          field: 'crudeFiberPct',
          message: `HARD BLOCK (Modified Atwater NFE < 0): Protein + Fat + Crude Fiber + Moisture + Ash exceeds 100% (NFE = ${nfePct.toFixed(1)}%).`
        });
      } else if (unitGrams !== null) {
        const effNfe = Math.max(0, nfePct);
        if (isLabCalorie) {
          const labMe = parseNonNegNumber(state.labMeKcalPerKg, 'Lab / Feeding-Trial ME (kcal/kg)', 'labMeKcalPerKg', errors, { mustBePositive: true });
          if (labMe !== null) {
            meKcalPerKg = Math.round(labMe);
            unroundedUnitKcal = (meKcalPerKg * unitGrams) / 1000;
            const rawP = 3.5 * proteinPct;
            const rawF = 8.5 * fatPct;
            const rawC = 3.5 * effNfe;
            const rawTot = rawP + rawF + rawC || 1;
            const totalRound = Math.round(unroundedUnitKcal);
            calProtein = Math.round((totalRound * rawP) / rawTot);
            calFat = Math.round((totalRound * rawF) / rawTot);
            calCarb = Math.max(0, totalRound - calProtein - calFat);
            calPerUnit = calProtein + calFat + calCarb;
          }
        } else {
          meKcalPerKg = Math.round(10 * (3.5 * proteinPct + 8.5 * fatPct + 3.5 * effNfe));
          unroundedUnitKcal = (meKcalPerKg * unitGrams) / 1000;
          calProtein = Math.round((unitGrams / 100) * 3.5 * proteinPct);
          calFat = Math.round((unitGrams / 100) * 8.5 * fatPct);
          calCarb = Math.round((unitGrams / 100) * 3.5 * effNfe);
          calPerUnit = calProtein + calFat + calCarb;
        }
      }
    }
  }

  // Optional guarantees validation
  const optList = Array.isArray(state.optionalGuarantees) ? state.optionalGuarantees : [];
  if (optList.length > MAX_OPTIONAL_GUARANTEES) {
    errors.push({ code: 'TOO_MANY_OPTIONAL_GUARANTEES', field: 'optionalGuarantees', message: `Limit optional guarantees to ${MAX_OPTIONAL_GUARANTEES}.` });
  }
  const cleanOptionals = [];
  optList.forEach((g, idx) => {
    const nm = String(g.name || '').trim();
    const valStr = String(g.value ?? '').trim();
    if (!nm && !valStr) return;
    if (!nm || !valStr) {
      errors.push({ code: 'OPTIONAL_GUARANTEE_INCOMPLETE', field: `opt_${idx}`, message: `Optional guarantee #${idx + 1} requires both name and numeric value.` });
      return;
    }
    if (nm.length > FIELD_LIMITS.guaranteeName || findNonWinAnsiChars(nm).length > 0) {
      errors.push({ code: 'OPTIONAL_GUARANTEE_INVALID', field: `opt_${idx}`, message: `Optional guarantee #${idx + 1} name is too long or non-WinAnsi.` });
      return;
    }
    if (!VALID_OPT_TYPES.includes(g.type)) {
      errors.push({ code: 'OPTIONAL_GUARANTEE_INVALID_TYPE', field: `opt_${idx}`, message: `Optional guarantee #${idx + 1} type must be "min" or "max".` });
      return;
    }
    if (!VALID_OPT_UNITS.includes(g.unit)) {
      errors.push({ code: 'OPTIONAL_GUARANTEE_INVALID_UNIT', field: `opt_${idx}`, message: `Optional guarantee #${idx + 1} unit must be "%", "mg/kg", or "IU/kg".` });
      return;
    }
    const num = parseNonNegNumber(valStr, `Optional guarantee ${nm}`, `opt_${idx}`, errors);
    if (num !== null) {
      cleanOptionals.push({
        name: nm,
        type: g.type,
        value: num,
        valueText: valStr,
        unit: g.unit
      });
    }
  });

  // Moisture, PDP Net Qty & Claims scanners
  if (moisturePct !== null) {
    const mRes = checkMoistureRules(moisturePct, state.productName, rulesDict);
    errors.push(...mRes.errors);
    warnings.push(...mRes.warnings);
  }
  const pdpRes = evaluateNetQuantity(state.netQtyText, state.pdpAreaSqIn, rulesDict);
  errors.push(...pdpRes.errors);
  warnings.push(...pdpRes.warnings);

  const claimRes = scanComplianceClaims({ ...state, optionalGuarantees: cleanOptionals }, rulesDict);
  errors.push(...claimRes.errors);
  warnings.push(...claimRes.warnings);

  // Entity qualifier prefix (21 CFR § 501.5)
  const qualEntry = rulesDict.entityQualifiers.find((q) => q.id === state.entityQualifier) || rulesDict.entityQualifiers[1];
  const spInfo = rulesDict.species[state.species] || rulesDict.species.dog;

  return {
    ok: errors.length === 0,
    mode: mode || 'pflm',
    errors,
    warnings,
    boxTitle: spInfo.boxTitle,
    adequacyStatement: buildAdequacyStatement(state, rulesDict),
    entityLine: `${qualEntry.prefix} ${String(state.companyName || '').trim()}, ${String(state.companyAddress || '').trim()}`,
    pdp: pdpRes,
    calc: {
      unitGrams,
      proteinPct,
      fatPct,
      dietaryFiberPct,
      crudeFiberPct,
      moisturePct,
      ashPct,
      totalCarbPct,
      nfePct,
      meKcalPerKg,
      calProtein,
      calFat,
      calCarb,
      calPerUnit,
      unroundedUnitKcal: round1(unroundedUnitKcal),
      isLabCalorie,
      hasDaggerCalorie: !isLabCalorie,
      hasDaggerCarb: true,
      hasAnyDagger: true,
      optionalGuarantees: cleanOptionals
    }
  };
}
