// Deterministic zero-shrink vector layout engine for AAFCO 2024 PFLM & Legacy GA labels
// Enforces: bodyPt >= 6.0, titlePt === 2 * bodyPt, pure #000000 ink, zero ellipsis, hard DIE_OVERFLOW gate
import { measureTextPt, wrapText } from './text-metrics.mjs';
import { formatGramsPerUnit } from './petfacts-engine.mjs';

export function getFontPreset(fontPresetId, templatesDict) {
  const presets = templatesDict.fontPresets;
  return presets.find((p) => p.id === fontPresetId) || presets[0];
}

export function getTemplateById(templateId, templatesDict) {
  return templatesDict.templates.find((t) => t.id === templateId) || templatesDict.templates[2];
}

function shortUnitToken(unitLabel) {
  const raw = String(unitLabel || 'unit').trim();
  const m = raw.match(/^([a-zA-Z]+)/);
  return m ? m[1].toLowerCase() : 'unit';
}

function formatInt(n) {
  return Number(n).toLocaleString('en-US');
}

export function computeSinglePanelLayout(state, evalResult, template, templatesDict, rulesDict) {
  const panelW = template.isMultiUp ? template.panelWidthPt : template.widthPt;
  const panelH = template.isMultiUp ? template.panelHeightPt : template.heightPt;
  const margin = template.marginPt || 10;
  const fp = getFontPreset(state.fontPresetId, templatesDict);
  const bodyPt = Math.max(6.0, fp.bodyPt);
  const titlePt = bodyPt * 2.0;
  const subPt = Math.max(6.0, fp.subPt);
  const lineH = (fs) => Number((fs * 1.24).toFixed(2));

  const x0 = margin;
  const x1 = panelW - margin;
  const innerW = x1 - x0;
  const items = [];
  const calc = evalResult.calc;
  const uShort = shortUnitToken(state.unitLabel);

  let y = margin;

  // Compact top product header strip (Product Name + Intended Use + Net Qty)
  const prodFs = Math.max(7.5, bodyPt + 0.8);
  const prodLines = wrapText(state.productName, innerW, prodFs, true);
  for (const ln of prodLines) {
    y += Number((prodFs * 1.32).toFixed(2));
    items.push({ type: 'text', x: x0, y, text: ln, fs: prodFs, bold: true, align: 'left' });
  }
  const pdpLine = `${state.intendedUse}  |  ${state.netQtyText}`;
  const pdpLines = wrapText(pdpLine, innerW, subPt, false);
  for (const ln of pdpLines) {
    y += lineH(subPt);
    items.push({ type: 'text', x: x0, y, text: ln, fs: subPt, bold: false, align: 'left' });
  }
  y += 4.5;

  // Check title width overflow (zero shrink)
  const boxPad = 6.0;
  const boxInnerW = innerW - boxPad * 2;
  const boxTitleText = evalResult.boxTitle;
  const titleOverflow = evalResult.mode === 'pflm' && measureTextPt(boxTitleText, titlePt, true) > boxInnerW;
  let horizontalOverflow = false;

  if (evalResult.mode === 'pflm') {
    // === AAFCO 2024 PFLM PET NUTRITION FACTS BOX ===
    const boxTop = y;
    y += boxPad * 0.55 + titlePt * 0.92;
    items.push({ type: 'text', x: x0 + innerW / 2, y, text: boxTitleText, fs: titlePt, bold: true, align: 'center', role: 'pflm_title' });
    y += 4.0;
    items.push({ type: 'line', x1: x0 + boxPad, y1: y, x2: x1 - boxPad, y2: y, sw: 0.6 });

    // Household unit line
    const hhText = `1 ${state.unitLabel} = ${calc.unitGrams} g`;
    const hhLines = wrapText(hhText, boxInnerW, bodyPt, false);
    for (const ln of hhLines) {
      y += lineH(bodyPt);
      items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: bodyPt, bold: false, align: 'left' });
    }
    y += 3.5;
    items.push({ type: 'line', x1: x0, y1: y, x2: x1, y2: y, sw: 2.2 });

    // Calories block
    const calDagger = calc.hasDaggerCalorie ? '\u2020' : '';
    const calHead = `Calories per ${uShort}${calDagger}: ${formatInt(calc.calPerUnit)}`;
    const calLines = wrapText(calHead, boxInnerW, bodyPt + 0.5, true);
    calLines.forEach((ln, idx) => {
      y += lineH(bodyPt + 0.5) + (idx === 0 ? 1.0 : 0);
      items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: bodyPt + 0.5, bold: true, align: 'left' });
    });

    const fromStr = `From: Protein ${calc.calProtein}, Fat ${calc.calFat}, Carbohydrate ${calc.calCarb}`;
    for (const ln of wrapText(fromStr, boxInnerW, bodyPt, false)) {
      y += lineH(bodyPt);
      items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: bodyPt, bold: false, align: 'left' });
    }
    const meSuffix = calc.isLabCalorie ? `ME (${state.calorieMethod === 'feeding_trial' ? 'feeding trial' : 'lab'}):` : 'ME (as fed):';
    const meStr = `${meSuffix} ${formatInt(calc.meKcalPerKg)} kcal/kg`;
    for (const ln of wrapText(meStr, boxInnerW, subPt, false)) {
      y += lineH(subPt);
      items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: subPt, bold: false, align: 'left' });
    }

    y += 3.5;
    items.push({ type: 'line', x1: x0, y1: y, x2: x1, y2: y, sw: 2.2 });

    const rows = [
      { label: 'Protein (min)', pct: `${calc.proteinPct.toFixed(1)}%`, per: formatGramsPerUnit(calc.proteinPct, calc.unitGrams), indent: 0, bold: true },
      { label: 'Fat (min)', pct: `${calc.fatPct.toFixed(1)}%`, per: formatGramsPerUnit(calc.fatPct, calc.unitGrams), indent: 0, bold: true },
      { label: 'Total Carbohydrate\u2020 (max)', pct: `${calc.totalCarbPct.toFixed(1)}%`, per: formatGramsPerUnit(calc.totalCarbPct, calc.unitGrams), indent: 0, bold: true },
      { label: 'Dietary Fiber (max)', pct: `${calc.dietaryFiberPct.toFixed(1)}%`, per: formatGramsPerUnit(calc.dietaryFiberPct, calc.unitGrams), indent: 11, bold: false },
      { label: 'Moisture (max)', pct: `${calc.moisturePct.toFixed(1)}%`, per: formatGramsPerUnit(calc.moisturePct, calc.unitGrams), indent: 0, bold: true }
    ];
    for (const opt of calc.optionalGuarantees) {
      const valDisp = opt.unit === '%' ? `${opt.valueText}%` : `${opt.valueText} ${opt.unit}`;
      const perDisp = opt.unit === '%' ? formatGramsPerUnit(opt.value, calc.unitGrams) : '-';
      rows.push({ label: `${opt.name} (${opt.type})`, pct: valDisp, per: perDisp, indent: 0, bold: false });
    }

    // Nutrient Table Header: Nutrients | Guaranteed | per [unit]
    const col3X = x1 - boxPad;
    const maxPerW = Math.max(
      measureTextPt(`per ${uShort}`, bodyPt, true),
      ...rows.map((r) => measureTextPt(r.per, bodyPt, false))
    );
    const col2X = col3X - Math.max(38, Math.ceil(maxPerW + 8));
    if (measureTextPt('Nutrients', bodyPt, true) + measureTextPt('Guaranteed', bodyPt, true) + 6 > col2X - (x0 + boxPad)) {
      horizontalOverflow = true;
    }
    y += lineH(bodyPt) + 0.5;
    items.push({ type: 'text', x: x0 + boxPad, y, text: 'Nutrients', fs: bodyPt, bold: true, align: 'left' });
    items.push({ type: 'text', x: col2X, y, text: 'Guaranteed', fs: bodyPt, bold: true, align: 'right' });
    items.push({ type: 'text', x: col3X, y, text: `per ${uShort}`, fs: bodyPt, bold: true, align: 'right' });
    y += 3.0;
    items.push({ type: 'line', x1: x0 + boxPad, y1: y, x2: x1 - boxPad, y2: y, sw: 1.0 });

    rows.forEach((r, idx) => {
      const labelX = x0 + boxPad + r.indent;
      const pctW = measureTextPt(r.pct, bodyPt, false);
      const labelMaxW = col2X - pctW - labelX - 6.0;
      if (labelMaxW < 42) horizontalOverflow = true;
      const labelLines = wrapText(r.label, Math.max(42, labelMaxW), bodyPt, r.bold);
      labelLines.forEach((ln, lineIdx) => {
        y += lineH(bodyPt);
        items.push({ type: 'text', x: labelX, y, text: ln, fs: bodyPt, bold: r.bold, align: 'left' });
        if (lineIdx === 0) {
          items.push({ type: 'text', x: col2X, y, text: r.pct, fs: bodyPt, bold: false, align: 'right' });
          items.push({ type: 'text', x: col3X, y, text: r.per, fs: bodyPt, bold: false, align: 'right' });
        }
      });
      if (idx < rows.length - 1) {
        y += 2.6;
        items.push({ type: 'line', x1: x0 + boxPad, y1: y, x2: x1 - boxPad, y2: y, sw: 0.45 });
      }
    });

    y += 3.5;
    items.push({ type: 'line', x1: x0, y1: y, x2: x1, y2: y, sw: 2.0 });

    // Dagger footnote + Adequacy statement inside bottom of box
    y += lineH(subPt);
    items.push({ type: 'text', x: x0 + boxPad, y, text: '\u2020 calculated value', fs: subPt, bold: false, italic: true, align: 'left' });

    const adeqLines = wrapText(evalResult.adequacyStatement, boxInnerW, subPt, false);
    for (const ln of adeqLines) {
      y += lineH(subPt);
      items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: subPt, bold: false, align: 'left' });
    }
    y += boxPad * 0.85;
    items.push({ type: 'rect', x: x0, y: boxTop, w: innerW, h: y - boxTop, sw: 0.9, role: 'pflm_box' });
  } else {
    // === LEGACY GUARANTEED ANALYSIS MODE (strictly separate from PFLM) ===
    const boxTop = y;
    y += boxPad * 0.7 + bodyPt * 1.1;
    items.push({ type: 'text', x: x0 + boxPad, y, text: 'GUARANTEED ANALYSIS', fs: bodyPt + 1.0, bold: true, align: 'left', role: 'legacy_title' });
    y += 3.2;
    items.push({ type: 'line', x1: x0 + boxPad, y1: y, x2: x1 - boxPad, y2: y, sw: 0.9 });

    const gaRows = [
      ['Crude Protein (Min.)', `${calc.proteinPct.toFixed(1)}%`],
      ['Crude Fat (Min.)', `${calc.fatPct.toFixed(1)}%`],
      ['Crude Fiber (Max.)', `${calc.crudeFiberPct.toFixed(1)}%`],
      ['Moisture (Max.)', `${calc.moisturePct.toFixed(1)}%`]
    ];
    for (const opt of calc.optionalGuarantees) {
      const tag = opt.type === 'max' ? '(Max.)' : '(Min.)';
      gaRows.push([`${opt.name} ${tag}`, opt.unit === '%' ? `${opt.valueText}%` : `${opt.valueText} ${opt.unit}`]);
    }
    for (const [lbl, val] of gaRows) {
      const labelX = x0 + boxPad;
      const valW = measureTextPt(val, bodyPt, true);
      const labelMaxW = (x1 - boxPad) - valW - labelX - 6.0;
      if (labelMaxW < 42) horizontalOverflow = true;
      const lblLines = wrapText(lbl, Math.max(42, labelMaxW), bodyPt, false);
      lblLines.forEach((ln, lineIdx) => {
        y += lineH(bodyPt);
        items.push({ type: 'text', x: labelX, y, text: ln, fs: bodyPt, bold: false, align: 'left' });
        if (lineIdx === 0) {
          items.push({ type: 'text', x: x1 - boxPad, y, text: val, fs: bodyPt, bold: true, align: 'right' });
        }
      });
    }
    y += boxPad * 0.75;
    items.push({ type: 'rect', x: x0, y: boxTop, w: innerW, h: y - boxTop, sw: 0.85, role: 'legacy_box' });

    // Separate Calorie Content block
    y += 6.0;
    const calModeLbl = state.calorieMethod === 'feeding_trial' ? 'ME, Feeding Trial' : state.calorieMethod === 'lab' ? 'ME, Lab Measured' : 'ME, Calculated';
    const calText = `CALORIE CONTENT (${calModeLbl}): ${formatInt(calc.meKcalPerKg)} kcal/kg; ${formatInt(calc.calPerUnit)} kcal/${uShort} (${calc.unitGrams} g).`;
    for (const ln of wrapText(calText, innerW, bodyPt, false)) {
      y += lineH(bodyPt);
      items.push({ type: 'text', x: x0, y, text: ln, fs: bodyPt, bold: false, align: 'left' });
    }

    // Separate AAFCO Adequacy Statement
    y += 3.5;
    for (const ln of wrapText(evalResult.adequacyStatement, innerW, subPt, false)) {
      y += lineH(subPt);
      items.push({ type: 'text', x: x0, y, text: ln, fs: subPt, bold: false, align: 'left' });
    }
  }

  // === COMPANION PRINT BLOCKS: INGREDIENTS + ENTITY + SAFE HANDLING ===
  y += 6.0;
  const ingText = `INGREDIENTS: ${String(state.ingredients || '').trim()}`;
  for (const ln of wrapText(ingText, innerW, subPt, false)) {
    y += lineH(subPt);
    items.push({ type: 'text', x: x0, y, text: ln, fs: subPt, bold: false, align: 'left' });
  }

  y += 4.5;
  for (const ln of wrapText(evalResult.entityLine, innerW, subPt, true)) {
    y += lineH(subPt);
    items.push({ type: 'text', x: x0, y, text: ln, fs: subPt, bold: true, align: 'left' });
  }

  if (state.includeSafeHandling) {
    const selectedIcons = (state.safeHandlingIcons || []).filter((id) =>
      rulesDict.safeHandlingIcons.some((ic) => ic.id === id)
    );
    y += 6.0;
    const shTop = y;
    y += 4.5 + subPt;
    items.push({ type: 'text', x: x0 + boxPad, y, text: 'SAFE HANDLING & STORAGE', fs: subPt, bold: true, align: 'left' });
    y += 3.5;

    if (selectedIcons.length > 0) {
      const iconSize = 18.0;
      const maxCapW = Math.max(
        ...selectedIcons.map((id) => {
          const meta = rulesDict.safeHandlingIcons.find((ic) => ic.id === id);
          return measureTextPt(meta ? meta.title : id, subPt, true);
        })
      );
      const minSlotW = Math.max(iconSize + 10, maxCapW + 8);
      const maxPerRow = Math.max(1, Math.floor(boxInnerW / minSlotW));
      const numRows = Math.ceil(selectedIcons.length / maxPerRow);
      const perRow = Math.ceil(selectedIcons.length / numRows);

      for (let rIdx = 0; rIdx < numRows; rIdx += 1) {
        const rowIds = selectedIcons.slice(rIdx * perRow, (rIdx + 1) * perRow);
        const colW = boxInnerW / rowIds.length;
        const iconY = y;
        rowIds.forEach((iconId, idx) => {
          const meta = rulesDict.safeHandlingIcons.find((ic) => ic.id === iconId);
          const cx = x0 + boxPad + colW * idx + colW / 2;
          items.push({ type: 'icon', iconId, x: cx - iconSize / 2, y: iconY, size: iconSize });
          items.push({ type: 'text', x: cx, y: iconY + iconSize + subPt + 1.5, text: meta.title, fs: subPt, bold: true, align: 'center' });
        });
        y = iconY + iconSize + subPt + (rIdx < numRows - 1 ? 6.5 : 4.5);
      }
    }

    const noteTxt = String(state.safeHandlingNote || '').trim();
    if (noteTxt) {
      for (const ln of wrapText(noteTxt, boxInnerW, subPt, false)) {
        y += lineH(subPt);
        items.push({ type: 'text', x: x0 + boxPad, y, text: ln, fs: subPt, bold: false, align: 'left' });
      }
    }
    y += 4.5;
    items.push({ type: 'rect', x: x0, y: shTop, w: innerW, h: y - shTop, sw: 0.75, role: 'safe_handling_box' });
  }

  const usedHeightPt = Number((y + margin).toFixed(2));
  const fits = !titleOverflow && !horizontalOverflow && usedHeightPt <= panelH + 0.01;

  return {
    fits,
    titleOverflow,
    horizontalOverflow,
    panelW,
    panelH,
    usedHeightPt,
    overflowPt: Number(Math.max(0, usedHeightPt - panelH).toFixed(2)),
    bodyPt,
    titlePt,
    subPt,
    items
  };
}

export function layoutWithOverflowCheck(state, evalResult, templatesDict, rulesDict) {
  const activeTpl = getTemplateById(state.templateId, templatesDict);
  const current = computeSinglePanelLayout(state, evalResult, activeTpl, templatesDict, rulesDict);
  let recommendedTemplate = null;
  if (!current.fits) {
    for (const tpl of templatesDict.templates) {
      if (tpl.id === activeTpl.id) continue;
      const probe = computeSinglePanelLayout(state, evalResult, tpl, templatesDict, rulesDict);
      if (probe.fits) {
        recommendedTemplate = { id: tpl.id, name: tpl.name, shortLabel: tpl.shortLabel };
        break;
      }
    }
  }
  return {
    template: activeTpl,
    ...current,
    recommendedTemplate
  };
}
