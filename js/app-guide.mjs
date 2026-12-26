// Interactive 21 CFR § 501.105(i) PDP Net Quantity calculator for /aafco-pflm-guide/
import { PETFACTS_RULES } from './data-bundle.mjs';
import { evaluateNetQuantity } from './pdp-netqty-engine.mjs';

function updateGuideCalc() {
  const areaEl = document.getElementById('g-pdp-area');
  const txtEl = document.getElementById('g-netqty-text');
  const outEl = document.getElementById('g-pdp-result');
  if (!areaEl || !txtEl || !outEl) return;

  const res = evaluateNetQuantity(txtEl.value, areaEl.value, PETFACTS_RULES);
  if (res.errors.length > 0) {
    outEl.className = 'status-line mt-8 danger-banner';
    outEl.textContent = res.errors.map((e) => e.message).join(' | ');
  } else {
    outEl.className = 'status-line mt-8';
    outEl.textContent = `PASS — ${res.summaryLine}`;
  }
}

document.getElementById('g-pdp-area')?.addEventListener('input', updateGuideCalc);
document.getElementById('g-netqty-text')?.addEventListener('input', updateGuideCalc);
updateGuideCalc();
