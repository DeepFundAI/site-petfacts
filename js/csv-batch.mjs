// 100-SKU offline Batch CSV parser & validator (preserves per-row mode & persistent csvRowErrors across shared-header edits)
import {
  createBlankState, evaluatePetFacts, FIELD_LIMITS,
  VALID_ADEQUACY_METHODS, VALID_ADEQUACY_STAGES, VALID_CALORIE_METHODS,
  VALID_LARGE_DOG_CLAUSES, VALID_MODES, VALID_SPECIES
} from './petfacts-engine.mjs';
import { findNonWinAnsiChars } from './winansi.mjs';
import { layoutWithOverflowCheck } from './label-layout.mjs';

export const MAX_BATCH_SKUS = 100;

function parseCsvStrictBool(rawVal, colName, rowNum, csvRowErrors) {
  const s = String(rawVal ?? '').trim().toLowerCase();
  if (s === '') return null;
  if (s === 'true' || s === 'yes' || s === '1') return true;
  if (s === 'false' || s === 'no' || s === '0') return false;
  csvRowErrors.push({
    code: 'CSV_BOOL_INVALID',
    field: colName,
    message: `Row ${rowNum}: invalid boolean "${rawVal}" for ${colName} (use true/false, yes/no, or 1/0).`
  });
  return null;
}

function validateCsvEnum(rawVal, defaultVal, allowed, code, field, rowNum, csvRowErrors) {
  const s = String(rawVal ?? '').trim().toLowerCase();
  if (s === '') return defaultVal;
  if (!allowed.includes(s)) {
    csvRowErrors.push({
      code,
      field,
      message: `Row ${rowNum}: invalid ${field} "${rawVal}" (allowed: ${allowed.join(', ')}).`
    });
    return s;
  }
  return s;
}

export function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const src = String(csvText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

export function parseBatchCsvRecords(csvText) {
  const rawRows = parseCsvRows(csvText);
  if (rawRows.length < 2) {
    return { fatalError: 'CSV must include a header row plus at least 1 SKU row.', records: [] };
  }
  const headers = rawRows[0].map((h) => h.trim());
  const dataRows = rawRows.slice(1);
  if (dataRows.length > MAX_BATCH_SKUS) {
    return {
      fatalError: `Batch limit exceeded: ${dataRows.length} rows provided (maximum ${MAX_BATCH_SKUS} SKUs per offline run).`,
      records: []
    };
  }

  const records = dataRows.map((cols, idx) => {
    const rowNum = idx + 2;
    const obj = {};
    const csvRowErrors = [];
    if (cols.length !== headers.length) {
      csvRowErrors.push({
        code: 'CSV_COLUMN_COUNT_MISMATCH',
        message: `Row ${rowNum}: expected ${headers.length} columns, found ${cols.length}.`
      });
    }
    headers.forEach((h, cIdx) => {
      obj[h] = String(cols[cIdx] ?? '').trim();
    });

    const sku = obj.sku || `SKU-${String(idx + 1).padStart(2, '0')}`;
    if (sku.length > FIELD_LIMITS.sku) {
      csvRowErrors.push({
        code: 'CSV_SKU_TOO_LONG',
        field: 'sku',
        message: `Row ${rowNum}: SKU exceeds ${FIELD_LIMITS.sku} characters (${sku.length}). Shorten SKU — silent truncation is disabled.`
      });
    }
    const badSkuChars = findNonWinAnsiChars(sku);
    if (badSkuChars.length > 0) {
      csvRowErrors.push({
        code: 'CSV_SKU_NON_WINANSI',
        field: 'sku',
        message: `Row ${rowNum}: SKU contains non-WinAnsi character(s): ${badSkuChars.join(' ')}.`
      });
    }

    const preservedMode = validateCsvEnum(
      obj.mode, 'pflm', VALID_MODES, 'CSV_INVALID_MODE', 'mode', rowNum, csvRowErrors
    );
    const preservedSpecies = validateCsvEnum(
      obj.species, 'dog', VALID_SPECIES, 'CSV_INVALID_SPECIES', 'species', rowNum, csvRowErrors
    );
    const preservedAdequacyStage = validateCsvEnum(
      obj.adequacyStage, 'adult_maintenance', VALID_ADEQUACY_STAGES, 'CSV_INVALID_ADEQUACY_STAGE', 'adequacyStage', rowNum, csvRowErrors
    );
    const preservedAdequacyMethod = validateCsvEnum(
      obj.adequacyMethod, 'formulation', VALID_ADEQUACY_METHODS, 'CSV_INVALID_ADEQUACY_METHOD', 'adequacyMethod', rowNum, csvRowErrors
    );
    const preservedLargeDogClause = validateCsvEnum(
      obj.largeDogClause, 'na', VALID_LARGE_DOG_CLAUSES, 'CSV_INVALID_LARGE_DOG_CLAUSE', 'largeDogClause', rowNum, csvRowErrors
    );
    const useLabCalories = parseCsvStrictBool(obj.useLabCalories, 'useLabCalories', rowNum, csvRowErrors);
    const defaultCalMethod = useLabCalories === true ? 'lab' : 'calculated';
    const preservedCalorieMethod = validateCsvEnum(
      obj.calorieMethod, defaultCalMethod, VALID_CALORIE_METHODS, 'CSV_INVALID_CALORIE_METHOD', 'calorieMethod', rowNum, csvRowErrors
    );
    const rowHumanGrade = parseCsvStrictBool(
      obj.humanGradePart117 !== undefined && obj.humanGradePart117 !== '' ? obj.humanGradePart117 : obj.humanGradeAttested,
      obj.humanGradePart117 !== undefined && obj.humanGradePart117 !== '' ? 'humanGradePart117' : 'humanGradeAttested',
      rowNum, csvRowErrors
    );
    const rowSafeHandling = parseCsvStrictBool(
      obj.showSafeHandling !== undefined && obj.showSafeHandling !== '' ? obj.showSafeHandling : obj.includeSafeHandling,
      obj.showSafeHandling !== undefined && obj.showSafeHandling !== '' ? 'showSafeHandling' : 'includeSafeHandling',
      rowNum, csvRowErrors
    );

    return {
      rowNum,
      sku,
      raw: obj,
      preservedMode,
      preservedSpecies,
      preservedAdequacyStage,
      preservedAdequacyMethod,
      preservedLargeDogClause,
      preservedCalorieMethod,
      rowHumanGrade,
      rowSafeHandling,
      csvRowErrors
    };
  });

  return { fatalError: '', records };
}

export function evaluateBatchRecords(records, sharedHeader, rulesDict, templatesDict) {
  return records.map((rec) => {
    const r = rec.raw;
    const blank = createBlankState();
    const optGuarantees = [];
    if (r.taurinePct) {
      optGuarantees.push({ name: 'Taurine', type: 'min', value: r.taurinePct, unit: '%' });
    }
    const state = {
      ...blank,
      mode: rec.preservedMode,
      templateId: sharedHeader.templateId || 'letter-multiup',
      fontPresetId: sharedHeader.fontPresetId || 'standard',
      species: rec.preservedSpecies,
      productName: r.productName || '',
      intendedUse: r.intendedUse || '',
      netQtyText: r.netQtyText || '',
      pdpAreaSqIn: r.pdpAreaSqIn || '48',
      unitLabel: r.unitLabel || 'cup (8 oz standard measuring cup)',
      unitGrams: r.unitGrams || '100',
      proteinPct: r.proteinPct || '',
      fatPct: r.fatPct || '',
      dietaryFiberPct: r.dietaryFiberPct || '',
      crudeFiberPct: r.crudeFiberPct || '',
      moisturePct: r.moisturePct || '',
      ashPct: r.ashPct || '',
      calorieMethod: rec.preservedCalorieMethod,
      labMeKcalPerKg: r.labMeKcalPerKg || '',
      optionalGuarantees: optGuarantees,
      adequacyStage: rec.preservedAdequacyStage,
      adequacyMethod: rec.preservedAdequacyMethod,
      largeDogClause: rec.preservedLargeDogClause,
      ingredients: r.ingredients || '',
      entityQualifier: sharedHeader.entityQualifier || 'manufactured_for',
      companyName: sharedHeader.companyName || '',
      companyAddress: sharedHeader.companyAddress || '',
      includeSafeHandling: rec.rowSafeHandling !== null ? rec.rowSafeHandling : Boolean(sharedHeader.includeSafeHandling),
      safeHandlingIcons: Array.isArray(sharedHeader.safeHandlingIcons) ? sharedHeader.safeHandlingIcons : ['cool_dry', 'wash_bowls'],
      safeHandlingNote: sharedHeader.safeHandlingNote || '',
      humanGradeAttested: rec.rowHumanGrade !== null ? rec.rowHumanGrade : Boolean(sharedHeader.humanGradeAttested)
    };

    const evalResult = evaluatePetFacts(state, rulesDict);
    // Persistently merge row-level CSV parse errors even after shared-header hot edits
    const csvErrFields = new Set(rec.csvRowErrors.map((e) => e.field).filter(Boolean));
    const filteredEngineErrors = evalResult.errors.filter((e) => !(e.code.startsWith('INVALID_') && csvErrFields.has(e.field)));
    const mergedErrors = [...rec.csvRowErrors, ...filteredEngineErrors];
    let layout = null;
    if (mergedErrors.length === 0) {
      layout = layoutWithOverflowCheck(state, evalResult, templatesDict, rulesDict);
      if (!layout.fits) {
        mergedErrors.push({
          code: 'DIE_OVERFLOW',
          message: `Label overflows panel height by ${layout.overflowPt} pt at ${layout.bodyPt} pt body (zero-shrink rule).`
        });
      }
    }

    return {
      rowNum: rec.rowNum,
      sku: rec.sku,
      state,
      evalResult: { ...evalResult, ok: mergedErrors.length === 0, errors: mergedErrors },
      layout,
      ready: mergedErrors.length === 0 && Boolean(layout && layout.fits)
    };
  });
}
