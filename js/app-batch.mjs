// Batch CSV controller for PetFacts Local v1.0.0 (up to 100 SKUs, preserves per-row mode & persistent csvRowErrors)
import { CSV_SAMPLES, PETFACTS_RULES, PETFACTS_TEMPLATES } from './data-bundle.mjs';
import { evaluateBatchRecords, parseBatchCsvRecords } from './csv-batch.mjs';
import { generateBatchMultiUpPdf } from './pdf-engine.mjs';
import { renderLabelSvg } from './svg-renderer.mjs';
import { downloadCsvText, downloadPdfBytes, escapeHtml } from './export-utils.mjs';

let parsedRecords = [];
let evaluatedRows = [];
let selectedIdx = 0;

function readSharedHeader() {
  return {
    templateId: 'letter-multiup',
    fontPresetId: document.getElementById('b-fontPresetId')?.value || 'standard',
    entityQualifier: document.getElementById('b-entityQualifier')?.value || 'manufactured_for',
    companyName: document.getElementById('b-companyName')?.value || '',
    companyAddress: document.getElementById('b-companyAddress')?.value || '',
    includeSafeHandling: Boolean(document.getElementById('b-includeSafeHandling')?.checked),
    safeHandlingIcons: ['cool_dry', 'wash_bowls'],
    safeHandlingNote: document.getElementById('b-safeHandlingNote')?.value || '',
    humanGradeAttested: false
  };
}

function setBatchStatus(msg, tone = 'ok') {
  const el = document.getElementById('batch-status');
  if (!el) return;
  if (!msg) { el.className = 'status-line mt-8 hidden'; el.textContent = ''; return; }
  el.className = `status-line mt-8${tone === 'danger' ? ' danger-banner' : tone === 'warn' ? ' warn-banner' : ''}`;
  el.textContent = msg;
}

function renderPreview() {
  const stage = document.getElementById('batch-preview-stage');
  if (!stage) return;
  const row = evaluatedRows[selectedIdx];
  if (!row) {
    stage.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'muted-txt';
    empty.textContent = 'Parse a CSV to preview individual SKU panels.';
    stage.appendChild(empty);
    return;
  }
  if (!row.ready) {
    stage.textContent = '';
    const box = document.createElement('div');
    box.className = 'blocked-stage';
    const strong = document.createElement('strong');
    strong.textContent = `SKU ${row.sku} (Row ${row.rowNum}) Blocked`;
    const p = document.createElement('p');
    p.textContent = row.evalResult.errors.map((e) => e.message).join(' | ');
    box.appendChild(strong);
    box.appendChild(p);
    stage.appendChild(box);
    return;
  }
  stage.innerHTML = renderLabelSvg(row.layout);
}

function reevaluateFromParsed() {
  if (parsedRecords.length === 0) return;
  evaluatedRows = evaluateBatchRecords(parsedRecords, readSharedHeader(), PETFACTS_RULES, PETFACTS_TEMPLATES);
  if (selectedIdx >= evaluatedRows.length) selectedIdx = 0;

  const readyRows = evaluatedRows.filter((r) => r.ready);
  const blockedRows = evaluatedRows.filter((r) => !r.ready);

  const summary = document.getElementById('batch-summary');
  if (summary) {
    summary.innerHTML = `
      <span class="badge neutral">Total SKUs: ${evaluatedRows.length} / 100</span>
      <span class="badge ok">Ready: ${readyRows.length}</span>
      <span class="badge ${blockedRows.length > 0 ? 'danger' : 'ok'}">Blocked: ${blockedRows.length}</span>
    `;
  }

  const tbody = document.getElementById('batch-tbody');
  if (tbody) {
    tbody.textContent = '';
    evaluatedRows.forEach((row, idx) => {
      const tr = document.createElement('tr');
      const issues = row.ready
        ? `OK (${row.evalResult.calc.meKcalPerKg} kcal/kg, ${row.evalResult.calc.calPerUnit} kcal/unit)`
        : row.evalResult.errors.map((e) => e.message).join('; ');
      tr.innerHTML = `
        <td>${row.rowNum}</td>
        <td><strong>${escapeHtml(row.sku)}</strong></td>
        <td><span class="badge neutral">${escapeHtml(String(row.state.mode || '').toUpperCase())}</span></td>
        <td>${escapeHtml(row.state.productName || '(missing)')}</td>
        <td><span class="badge ${row.ready ? 'ok' : 'danger'}">${row.ready ? 'PASS' : 'BLOCKED'}</span></td>
        <td>${escapeHtml(issues)}</td>
        <td><button type="button" class="btn btn-sm" data-prev-idx="${idx}">Preview</button></td>
      `;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('[data-prev-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedIdx = Number(btn.dataset.prevIdx);
        renderPreview();
      });
    });
  }

  const exportBtn = document.getElementById('btn-batch-pdf');
  if (exportBtn) exportBtn.disabled = readyRows.length === 0;
  if (readyRows.length === 0) setBatchStatus('');
  renderPreview();
}

function parseAndAudit(csvText) {
  setBatchStatus('');
  const res = parseBatchCsvRecords(csvText);
  if (res.fatalError) {
    parsedRecords = [];
    evaluatedRows = [];
    const tbody = document.getElementById('batch-tbody');
    if (tbody) tbody.innerHTML = '';
    const exportBtn = document.getElementById('btn-batch-pdf');
    if (exportBtn) exportBtn.disabled = true;
    const stage = document.getElementById('batch-preview-stage');
    if (stage) {
      stage.textContent = '';
      const box = document.createElement('div');
      box.className = 'blocked-stage';
      const strong = document.createElement('strong');
      strong.textContent = 'Batch Rejected';
      const p = document.createElement('p');
      p.textContent = res.fatalError;
      box.appendChild(strong);
      box.appendChild(p);
      stage.appendChild(box);
    }
    setBatchStatus(res.fatalError, 'danger');
    return;
  }
  parsedRecords = res.records;
  selectedIdx = 0;
  reevaluateFromParsed();
}

const csvBox = document.getElementById('csv-input');
if (csvBox) {
  csvBox.value = CSV_SAMPLES.validSampleCsv;
}

document.getElementById('btn-parse-csv')?.addEventListener('click', () => {
  try {
    parseAndAudit(csvBox ? csvBox.value : '');
  } catch (err) {
    setBatchStatus(`CSV audit failed: ${err?.message || String(err)}`, 'danger');
  }
});
document.getElementById('btn-load-valid')?.addEventListener('click', () => {
  try {
    if (csvBox) csvBox.value = CSV_SAMPLES.validSampleCsv;
    parseAndAudit(CSV_SAMPLES.validSampleCsv);
  } catch (err) {
    setBatchStatus(`Sample load failed: ${err?.message || String(err)}`, 'danger');
  }
});
document.getElementById('btn-load-adv')?.addEventListener('click', () => {
  try {
    if (csvBox) csvBox.value = CSV_SAMPLES.adversarialSampleCsv;
    parseAndAudit(CSV_SAMPLES.adversarialSampleCsv);
  } catch (err) {
    setBatchStatus(`Adversarial sample load failed: ${err?.message || String(err)}`, 'danger');
  }
});
document.getElementById('btn-dl-template')?.addEventListener('click', (ev) => {
  const btn = ev.currentTarget;
  btn.disabled = true;
  try {
    downloadCsvText(CSV_SAMPLES.validSampleCsv, 'petfacts-batch-template.csv');
    setBatchStatus('Downloaded CSV batch template (petfacts-batch-template.csv).');
  } catch (err) {
    setBatchStatus(`Template download failed: ${err?.message || String(err)}`, 'danger');
  } finally {
    btn.disabled = false;
  }
});
document.getElementById('f-csv-upload')?.addEventListener('change', (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const reader = new FileReader();
    reader.onerror = () => {
      setBatchStatus('Failed to read CSV file from disk.', 'danger');
    };
    reader.onload = () => {
      try {
        const txt = String(reader.result || '');
        if (csvBox) csvBox.value = txt;
        parseAndAudit(txt);
      } catch (err) {
        setBatchStatus(`CSV import failed: ${err?.message || String(err)}`, 'danger');
      }
    };
    reader.readAsText(file);
  } catch (err) {
    setBatchStatus(`CSV upload failed: ${err?.message || String(err)}`, 'danger');
  }
});

// Hot-edit shared header fields while preserving per-row mode & csvRowErrors
for (const id of ['b-fontPresetId', 'b-entityQualifier', 'b-companyName', 'b-companyAddress', 'b-includeSafeHandling', 'b-safeHandlingNote']) {
  const el = document.getElementById(id);
  if (!el) continue;
  const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
  el.addEventListener(ev, () => reevaluateFromParsed());
}

document.getElementById('btn-batch-pdf')?.addEventListener('click', (ev) => {
  const btn = ev.currentTarget;
  const ready = evaluatedRows.filter((r) => r.ready);
  if (ready.length === 0) return;
  btn.disabled = true;
  try {
    const bytes = generateBatchMultiUpPdf(ready);
    downloadPdfBytes(bytes, `petfacts-batch-${ready.length}skus-letter.pdf`);
    setBatchStatus(`Exported ${ready.length}-SKU US Letter multi-up PDF (${bytes.length.toLocaleString('en-US')} B).`);
  } catch (err) {
    setBatchStatus(`Batch PDF export failed: ${err?.message || String(err)}`, 'danger');
  } finally {
    btn.disabled = evaluatedRows.filter((r) => r.ready).length === 0;
  }
});

parseAndAudit(CSV_SAMPLES.validSampleCsv);
