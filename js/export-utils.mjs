// Pure client-side export & strict whitelist JSON import helpers (zero network calls, zero silent truncation)
import {
  createBlankState, FIELD_LIMITS, MAX_OPTIONAL_GUARANTEES,
  VALID_ADEQUACY_METHODS, VALID_ADEQUACY_STAGES, VALID_CALORIE_METHODS,
  VALID_ENTITY_QUALIFIERS, VALID_LARGE_DOG_CLAUSES, VALID_MODES,
  VALID_OPT_TYPES, VALID_OPT_UNITS, VALID_SPECIES
} from './petfacts-engine.mjs';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadSvgFile(svgString, filename) {
  triggerBlobDownload(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }), filename);
}
export function downloadPdfBytes(pdfBytes, filename) {
  triggerBlobDownload(new Blob([pdfBytes], { type: 'application/pdf' }), filename);
}
export function downloadCsvText(csvString, filename) {
  triggerBlobDownload(new Blob([csvString], { type: 'text/csv;charset=utf-8' }), filename);
}
export function downloadJsonFile(dataObj, filename) {
  triggerBlobDownload(new Blob([JSON.stringify(dataObj, null, 2) + '\n'], { type: 'application/json;charset=utf-8' }), filename);
}

export function downloadPng300Dpi(svgString, widthPt, heightPt, filename) {
  return new Promise((resolve, reject) => {
    const pxPerPt = 300 / 72;
    const targetW = Math.max(480, Math.round(widthPt * pxPerPt));
    const targetH = Math.max(360, Math.round(heightPt * pxPerPt));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('PNG_ENCODE_FAILED'));
        triggerBlobDownload(blob, filename);
        resolve({ width: targetW, height: targetH, dpi: 300 });
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('SVG_IMAGE_DECODE_FAILED'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
  });
}

export function sanitizeFilename(name, fallback = 'petfacts') {
  const cleaned = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const parts = cleaned.split('-').filter(Boolean);
  let out = '';
  for (const p of parts) {
    if (out.length + p.length + 1 > 44) break;
    out = out ? `${out}-${p}` : p;
  }
  return out || fallback;
}

function isPlainObject(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }

function checkStr(val, fieldName, maxLen) {
  if (val !== undefined && typeof val !== 'string') throw new Error(`Import rejected: ${fieldName} must be a string.`);
  const s = (val || '').trim();
  if (s.length > maxLen) throw new Error(`Import rejected: ${fieldName} exceeds ${maxLen} characters (got ${s.length}).`);
  return s;
}

function checkScalarNumStr(val, fieldName, maxLen = 20) {
  if (val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new Error(`Import rejected: ${fieldName} must be a finite number.`);
    return String(val);
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (s.length > maxLen) throw new Error(`Import rejected: ${fieldName} exceeds ${maxLen} characters.`);
    return s;
  }
  throw new Error(`Import rejected: ${fieldName} must be a numeric string or finite number.`);
}

function checkBool(val, fieldName, fallback = false) {
  if (val === undefined) return fallback;
  if (typeof val !== 'boolean') throw new Error(`Import rejected: ${fieldName} must be a boolean.`);
  return val;
}

function checkEnum(val, fieldName, allowedList, fallback) {
  if (val === undefined) return fallback;
  if (typeof val !== 'string' || !allowedList.includes(val)) {
    throw new Error(`Import rejected: invalid ${fieldName} ("${typeof val === 'string' ? val : typeof val}").`);
  }
  return val;
}

export function parseImportedPetFactsJson(text, rulesDict, templatesDict) {
  if (typeof text !== 'string' || text.length > 150000) {
    throw new Error('File exceeds 150 KB limit or is invalid. Current label preserved.');
  }
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('Malformed JSON syntax. Current label preserved.'); }
  if (!isPlainObject(obj) || obj.format !== 'petfacts-local-v1' || !isPlainObject(obj.state)) {
    throw new Error('Unrecognized file format. Import a JSON backup exported by PetFacts Local.');
  }
  const s = obj.state;
  const blank = createBlankState();
  const mode = checkEnum(s.mode, 'mode', VALID_MODES, 'pflm');
  const validTpls = templatesDict.templates.map((t) => t.id);
  const templateId = checkEnum(s.templateId, 'templateId', validTpls, '4x6');
  const validFonts = templatesDict.fontPresets.map((p) => p.id);
  const fontPresetId = checkEnum(s.fontPresetId, 'fontPresetId', validFonts, 'standard');
  const species = checkEnum(s.species, 'species', VALID_SPECIES, 'dog');
  const calorieMethod = checkEnum(s.calorieMethod, 'calorieMethod', VALID_CALORIE_METHODS, 'calculated');
  const adequacyStage = checkEnum(s.adequacyStage, 'adequacyStage', VALID_ADEQUACY_STAGES, 'adult_maintenance');
  const adequacyMethod = checkEnum(s.adequacyMethod, 'adequacyMethod', VALID_ADEQUACY_METHODS, 'formulation');
  const largeDogClause = checkEnum(s.largeDogClause, 'largeDogClause', VALID_LARGE_DOG_CLAUSES, 'na');
  const entityQualifier = checkEnum(s.entityQualifier, 'entityQualifier', VALID_ENTITY_QUALIFIERS, 'manufactured_for');

  if (s.optionalGuarantees !== undefined && (!Array.isArray(s.optionalGuarantees) || s.optionalGuarantees.length > MAX_OPTIONAL_GUARANTEES)) {
    throw new Error(`Import rejected: optionalGuarantees must be an array (0-${MAX_OPTIONAL_GUARANTEES}).`);
  }
  const optionalGuarantees = (s.optionalGuarantees || []).map((g, idx) => {
    if (!isPlainObject(g)) throw new Error(`Import rejected: optionalGuarantees[${idx}] invalid.`);
    return {
      name: checkStr(g.name, `optionalGuarantees[${idx}].name`, FIELD_LIMITS.guaranteeName),
      type: checkEnum(g.type, `optionalGuarantees[${idx}].type`, VALID_OPT_TYPES, 'min'),
      value: checkScalarNumStr(g.value, `optionalGuarantees[${idx}].value`, 20),
      unit: checkEnum(g.unit, `optionalGuarantees[${idx}].unit`, VALID_OPT_UNITS, '%')
    };
  });

  const validIconIds = new Set(rulesDict.safeHandlingIcons.map((ic) => ic.id));
  let safeHandlingIcons = blank.safeHandlingIcons;
  if (s.safeHandlingIcons !== undefined) {
    if (!Array.isArray(s.safeHandlingIcons)) {
      throw new Error('Import rejected: safeHandlingIcons must be an array of icon IDs.');
    }
    const seen = new Set();
    const cleanedIcons = [];
    for (let i = 0; i < s.safeHandlingIcons.length; i += 1) {
      const id = s.safeHandlingIcons[i];
      if (typeof id !== 'string' || !validIconIds.has(id)) {
        throw new Error(`Import rejected: invalid safeHandlingIcons[${i}].`);
      }
      if (!seen.has(id)) {
        seen.add(id);
        cleanedIcons.push(id);
      }
    }
    safeHandlingIcons = cleanedIcons;
  }

  return {
    format: obj.format,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    state: {
      ...blank,
      mode,
      templateId,
      fontPresetId,
      species,
      productName: checkStr(s.productName, 'productName', FIELD_LIMITS.productName),
      intendedUse: checkStr(s.intendedUse, 'intendedUse', FIELD_LIMITS.intendedUse),
      netQtyText: checkStr(s.netQtyText, 'netQtyText', FIELD_LIMITS.netQtyText),
      pdpAreaSqIn: checkScalarNumStr(s.pdpAreaSqIn, 'pdpAreaSqIn', 20),
      unitLabel: checkStr(s.unitLabel, 'unitLabel', FIELD_LIMITS.unitLabel),
      unitGrams: checkScalarNumStr(s.unitGrams, 'unitGrams', 20),
      proteinPct: checkScalarNumStr(s.proteinPct, 'proteinPct', 20),
      fatPct: checkScalarNumStr(s.fatPct, 'fatPct', 20),
      dietaryFiberPct: checkScalarNumStr(s.dietaryFiberPct, 'dietaryFiberPct', 20),
      crudeFiberPct: checkScalarNumStr(s.crudeFiberPct, 'crudeFiberPct', 20),
      moisturePct: checkScalarNumStr(s.moisturePct, 'moisturePct', 20),
      ashPct: checkScalarNumStr(s.ashPct, 'ashPct', 20),
      calorieMethod,
      labMeKcalPerKg: checkScalarNumStr(s.labMeKcalPerKg, 'labMeKcalPerKg', 20),
      optionalGuarantees,
      adequacyStage,
      adequacyMethod,
      largeDogClause,
      ingredients: checkStr(s.ingredients, 'ingredients', FIELD_LIMITS.ingredients),
      entityQualifier,
      companyName: checkStr(s.companyName, 'companyName', FIELD_LIMITS.companyName),
      companyAddress: checkStr(s.companyAddress, 'companyAddress', FIELD_LIMITS.companyAddress),
      includeSafeHandling: checkBool(s.includeSafeHandling, 'includeSafeHandling', false),
      safeHandlingIcons,
      safeHandlingNote: checkStr(s.safeHandlingNote, 'safeHandlingNote', FIELD_LIMITS.safeHandlingNote),
      humanGradeAttested: checkBool(s.humanGradeAttested, 'humanGradeAttested', false)
    }
  };
}
