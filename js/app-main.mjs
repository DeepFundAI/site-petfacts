// Main Workbench controller for PetFacts Local v1.0.0 (100% client-side, zero fetch, strict CSP connect-src 'none')
import { PETFACTS_PRESETS, PETFACTS_RULES, PETFACTS_TEMPLATES } from './data-bundle.mjs';
import { createBlankState, evaluatePetFacts } from './petfacts-engine.mjs';
import { computeSinglePanelLayout, layoutWithOverflowCheck } from './label-layout.mjs';
import { renderLabelSvg } from './svg-renderer.mjs';
import { generateSingleLabelPdf } from './pdf-engine.mjs';
import {
  downloadJsonFile, downloadPdfBytes, downloadPng300Dpi, downloadSvgFile,
  parseImportedPetFactsJson, sanitizeFilename
} from './export-utils.mjs';
import {
  bindWorkbenchForm, hydrateFormFromState, renderOptionalGuaranteesEditor, renderSafeHandlingIconChecks
} from './app-main-form.mjs';

const state = Object.assign(
  createBlankState(),
  JSON.parse(JSON.stringify(PETFACTS_PRESETS.presets[0].state))
);
let activePresetId = PETFACTS_PRESETS.presets[0].id;
let lastValidLayout = null;
let lastValidSvg = '';
let renderSeq = 0;

function setExportStatus(msg, tone = 'ok') {
  const el = document.getElementById('export-status');
  if (!el) return;
  if (!msg) {
    el.className = 'status-line mt-8 hidden';
    el.textContent = '';
    return;
  }
  el.className = `status-line mt-8${tone === 'danger' ? ' danger-banner' : tone === 'warn' ? ' warn-banner' : ''}`;
  el.textContent = msg;
}

function renderDieChips(evalResult) {
  const host = document.getElementById('die-chips');
  if (!host) return;
  host.innerHTML = '';
  for (const tpl of PETFACTS_TEMPLATES.templates) {
    const btn = document.createElement('button');
    btn.type = 'button';
    let cls = 'chip';
    if (tpl.id === state.templateId) cls += ' active';
    if (evalResult.ok) {
      const probe = computeSinglePanelLayout(state, evalResult, tpl, PETFACTS_TEMPLATES, PETFACTS_RULES);
      cls += probe.fits ? ' chip-fit' : ' chip-overflow';
    }
    btn.className = cls;
    btn.dataset.tplId = tpl.id;
    btn.textContent = tpl.shortLabel;
    btn.addEventListener('click', () => {
      state.templateId = tpl.id;
      setExportStatus('');
      renderAll();
    });
    host.appendChild(btn);
  }
}

function renderAll(newPresetId) {
  renderSeq += 1;
  if (typeof newPresetId === 'string') {
    activePresetId = newPresetId;
    setExportStatus('');
  }
  document.querySelectorAll('#preset-chips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.presetId === activePresetId);
  });

  const evalResult = evaluatePetFacts(state, PETFACTS_RULES);
  renderDieChips(evalResult);

  // KPI strip
  const kMe = document.getElementById('kpi-me');
  const kUnit = document.getElementById('kpi-cal-unit');
  const kCarb = document.getElementById('kpi-carb');
  if (kMe) kMe.textContent = evalResult.calc.meKcalPerKg !== null ? `${evalResult.calc.meKcalPerKg.toLocaleString('en-US')} kcal/kg` : '--';
  if (kUnit) kUnit.textContent = evalResult.calc.meKcalPerKg !== null ? `${evalResult.calc.calPerUnit} kcal (P ${evalResult.calc.calProtein} / F ${evalResult.calc.calFat} / C ${evalResult.calc.calCarb})` : '--';
  if (kCarb) kCarb.textContent = evalResult.calc.totalCarbPct !== null ? `${evalResult.calc.totalCarbPct.toFixed(1)}% max` : '--';

  const pdpNote = document.getElementById('pdp-tier-summary');
  if (pdpNote) {
    pdpNote.textContent = evalResult.pdp.summaryLine || 'Enter valid Net Quantity (US + Metric) and PDP area > 0 sq in.';
  }

  // Alerts list
  const alertHost = document.getElementById('compliance-alerts');
  const stage = document.getElementById('svg-stage');
  const badge = document.getElementById('status-badge');
  const exportBtns = ['btn-pdf', 'btn-svg', 'btn-png'];

  let layout = null;
  const allErrors = [...evalResult.errors];
  if (evalResult.ok) {
    layout = layoutWithOverflowCheck(state, evalResult, PETFACTS_TEMPLATES, PETFACTS_RULES);
    if (!layout.fits) {
      const rec = layout.recommendedTemplate
        ? ` Switch to "${layout.recommendedTemplate.name}" or Compact (12 pt / 6 pt) preset.`
        : ' Shorten text or select US Letter 2-Up / Compact (12 pt / 6 pt).';
      allErrors.push({
        code: 'DIE_OVERFLOW',
        message: layout.titleOverflow
          ? `HARD BLOCK (DIE_OVERFLOW): Title "${evalResult.boxTitle}" at ${layout.titlePt} pt exceeds die width (zero-shrink rule).${rec}`
          : layout.horizontalOverflow
            ? `HARD BLOCK (DIE_OVERFLOW): Nutrient column width cannot fit ${layout.template.name} without overlap at ${layout.bodyPt} pt body (zero-shrink rule).${rec}`
            : `HARD BLOCK (DIE_OVERFLOW): Content height (${layout.usedHeightPt} pt) exceeds ${layout.template.name} (${layout.panelH} pt) by ${layout.overflowPt} pt at ${layout.bodyPt} pt body (zero-shrink rule).${rec}`
      });
    }
  }

  if (alertHost) {
    alertHost.textContent = '';
    const appendAlert = (cls, msg) => {
      const li = document.createElement('li');
      li.className = cls;
      li.textContent = msg;
      alertHost.appendChild(li);
    };
    for (const err of allErrors) appendAlert('alert-danger', err.message);
    for (const w of evalResult.warnings) appendAlert('alert-warn', w.message);
    if (allErrors.length === 0 && evalResult.warnings.length === 0) {
      appendAlert('muted-txt', `All AAFCO 2024 PFLM / Legacy GA & 21 CFR Part 501 checks passed (${layout.titlePt} pt title / ${layout.bodyPt} pt body, 100% #000000 vector).`);
    }
  }

  const ready = allErrors.length === 0 && Boolean(layout && layout.fits);
  if (!ready) {
    lastValidLayout = null;
    lastValidSvg = '';
    setExportStatus(''); // Always clear stale green export notice on blocked state
    if (badge) { badge.className = 'badge danger'; badge.textContent = `BLOCKED (${allErrors.length})`; }
    exportBtns.forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = true; });
    if (stage) {
      stage.textContent = '';
      const box = document.createElement('div');
      box.className = 'blocked-stage';
      const strong = document.createElement('strong');
      strong.textContent = 'Export Blocked — Compliance or Die-Cut Gate Triggered';
      const p = document.createElement('p');
      p.textContent = allErrors[0].message;
      box.appendChild(strong);
      box.appendChild(p);
      if (layout && layout.recommendedTemplate) {
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'btn btn-primary btn-sm';
        applyBtn.id = 'btn-apply-rec';
        applyBtn.textContent = `Switch to ${layout.recommendedTemplate.shortLabel}`;
        applyBtn.addEventListener('click', () => {
          state.templateId = layout.recommendedTemplate.id;
          renderAll();
        });
        box.appendChild(applyBtn);
      }
      stage.appendChild(box);
    }
    return;
  }

  lastValidLayout = layout;
  lastValidSvg = renderLabelSvg(layout);
  if (badge) {
    badge.className = evalResult.warnings.length > 0 ? 'badge warn' : 'badge ok';
    badge.textContent = evalResult.warnings.length > 0 ? `READY (${evalResult.warnings.length} note)` : 'PREFLIGHT PASS';
  }
  exportBtns.forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = false; });
  if (stage) stage.innerHTML = lastValidSvg;
}

function wireExports() {
  document.getElementById('btn-pdf')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget;
    if (!lastValidLayout) return;
    btn.disabled = true;
    try {
      const bytes = generateSingleLabelPdf(lastValidLayout);
      const fn = `${sanitizeFilename(state.productName)}-${state.mode}-${state.templateId}.pdf`;
      downloadPdfBytes(bytes, fn);
      setExportStatus(`Exported vector PDF (${bytes.length.toLocaleString('en-US')} B): ${fn}`);
    } catch (err) {
      setExportStatus(`PDF export failed: ${err?.message || String(err)}`, 'danger');
    } finally {
      btn.disabled = !lastValidLayout;
    }
  });
  document.getElementById('btn-svg')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget;
    if (!lastValidSvg) return;
    btn.disabled = true;
    try {
      const fn = `${sanitizeFilename(state.productName)}-${state.mode}-${state.templateId}.svg`;
      downloadSvgFile(lastValidSvg, fn);
      setExportStatus(`Exported pure-black vector SVG: ${fn}`);
    } catch (err) {
      setExportStatus(`SVG export failed: ${err?.message || String(err)}`, 'danger');
    } finally {
      btn.disabled = !lastValidSvg;
    }
  });
  document.getElementById('btn-png')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    if (!lastValidSvg || !lastValidLayout) return;
    const seqAtStart = renderSeq;
    const fn = `${sanitizeFilename(state.productName)}-${state.mode}-${state.templateId}-300dpi.png`;
    btn.disabled = true;
    try {
      const meta = await downloadPng300Dpi(lastValidSvg, lastValidLayout.template.widthPt, lastValidLayout.template.heightPt, fn);
      if (seqAtStart === renderSeq) {
        setExportStatus(`Exported 300 DPI PNG (${meta.width}x${meta.height} px): ${fn}`);
      }
    } catch (err) {
      setExportStatus(`PNG export failed: ${err?.message || String(err)}`, 'danger');
    } finally {
      btn.disabled = !lastValidSvg || !lastValidLayout;
    }
  });
  document.getElementById('btn-json-export')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const payload = { format: 'petfacts-local-v1', exportedAt: new Date().toISOString(), state };
      const fn = `${sanitizeFilename(state.productName)}-petfacts-backup.json`;
      downloadJsonFile(payload, fn);
      setExportStatus(`Saved local JSON backup: ${fn}`);
    } catch (err) {
      setExportStatus(`JSON export failed: ${err?.message || String(err)}`, 'danger');
    } finally {
      btn.disabled = false;
    }
  });
  document.getElementById('f-json-import')?.addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onerror = () => {
        setExportStatus('Failed to read JSON file from disk. Current label preserved.', 'danger');
      };
      reader.onload = () => {
        try {
          const parsed = parseImportedPetFactsJson(String(reader.result || ''), PETFACTS_RULES, PETFACTS_TEMPLATES);
          Object.assign(state, createBlankState(), parsed.state);
          activePresetId = '';
          hydrateFormFromState(state, PETFACTS_RULES);
          renderOptionalGuaranteesEditor(state, () => renderAll());
          renderSafeHandlingIconChecks(state, PETFACTS_RULES, () => renderAll());
          renderAll();
          setExportStatus(`Imported JSON backup (${file.name}) cleanly.`);
        } catch (err) {
          setExportStatus(err?.message || String(err), 'danger');
        }
      };
      reader.readAsText(file);
    } catch (err) {
      setExportStatus(`JSON import failed: ${err?.message || String(err)}`, 'danger');
    }
  });
}

hydrateFormFromState(state, PETFACTS_RULES);
bindWorkbenchForm(state, PETFACTS_RULES, PETFACTS_PRESETS, (pid) => renderAll(pid));
wireExports();
renderAll(activePresetId);
