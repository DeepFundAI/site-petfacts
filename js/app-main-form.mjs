// Form bindings, preset switching, optional guarantees & Safe Handling icon toggles for PetFacts Local
import { createBlankState, MAX_OPTIONAL_GUARANTEES } from './petfacts-engine.mjs';

const TEXT_FIELDS = [
  'productName', 'intendedUse', 'netQtyText', 'pdpAreaSqIn', 'unitLabel', 'unitGrams',
  'proteinPct', 'fatPct', 'dietaryFiberPct', 'crudeFiberPct', 'moisturePct', 'ashPct',
  'labMeKcalPerKg', 'ingredients', 'companyName', 'companyAddress', 'safeHandlingNote'
];
const SELECT_FIELDS = [
  'species', 'fontPresetId', 'calorieMethod', 'adequacyStage', 'adequacyMethod',
  'largeDogClause', 'entityQualifier'
];

export function hydrateFormFromState(state, rulesDict) {
  for (const id of TEXT_FIELDS) {
    const el = document.getElementById(`f-${id}`);
    if (el) el.value = state[id] ?? '';
  }
  for (const id of SELECT_FIELDS) {
    const el = document.getElementById(`f-${id}`);
    if (el) el.value = state[id] ?? '';
  }
  const chkSh = document.getElementById('f-includeSafeHandling');
  if (chkSh) chkSh.checked = Boolean(state.includeSafeHandling);
  const chkHg = document.getElementById('f-humanGradeAttested');
  if (chkHg) chkHg.checked = Boolean(state.humanGradeAttested);

  syncConditionalControls(state, rulesDict);
  renderOptionalGuaranteesEditor(state);
  renderSafeHandlingIconChecks(state, rulesDict);
}

export function syncConditionalControls(state, rulesDict) {
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.mode);
  });
  const labWrap = document.getElementById('wrap-labMe');
  if (labWrap) labWrap.classList.toggle('hidden', state.calorieMethod === 'calculated');

  const stageInfo = rulesDict.adequacyStages[state.adequacyStage];
  const needsLarge = state.species === 'dog' && Boolean(stageInfo && stageInfo.needsLargeDogClause);
  const lgWrap = document.getElementById('wrap-largeDogClause');
  if (lgWrap) lgWrap.classList.toggle('hidden', !needsLarge);

  const shWrap = document.getElementById('wrap-safeHandling');
  if (shWrap) shWrap.classList.toggle('hidden', !state.includeSafeHandling);

  const dfWrap = document.getElementById('wrap-dietaryFiber');
  if (dfWrap) dfWrap.classList.toggle('hidden', state.mode === 'legacy');
}

export function renderOptionalGuaranteesEditor(state, onChange) {
  const host = document.getElementById('opt-guarantees-list');
  if (!host) return;
  host.textContent = '';
  const list = state.optionalGuarantees || [];
  list.forEach((g, idx) => {
    const row = document.createElement('div');
    row.className = 'opt-row';

    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.dataset.optK = 'name';
    nameIn.dataset.idx = String(idx);
    nameIn.placeholder = 'Nutrient (e.g. Taurine, Calcium)';
    nameIn.value = String(g.name || '');

    const typeSel = document.createElement('select');
    typeSel.dataset.optK = 'type';
    typeSel.dataset.idx = String(idx);
    for (const optVal of ['min', 'max']) {
      const op = document.createElement('option');
      op.value = optVal;
      op.textContent = optVal;
      op.selected = optVal === (g.type === 'max' ? 'max' : 'min');
      typeSel.appendChild(op);
    }

    const valIn = document.createElement('input');
    valIn.type = 'text';
    valIn.inputMode = 'decimal';
    valIn.dataset.optK = 'value';
    valIn.dataset.idx = String(idx);
    valIn.placeholder = '0.10';
    valIn.value = String(g.value ?? '');

    const unitSel = document.createElement('select');
    unitSel.dataset.optK = 'unit';
    unitSel.dataset.idx = String(idx);
    const activeUnit = g.unit === 'mg/kg' || g.unit === 'IU/kg' ? g.unit : '%';
    for (const uVal of ['%', 'mg/kg', 'IU/kg']) {
      const op = document.createElement('option');
      op.value = uVal;
      op.textContent = uVal;
      op.selected = uVal === activeUnit;
      unitSel.appendChild(op);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm';
    delBtn.dataset.optDel = String(idx);
    delBtn.textContent = 'Remove';

    row.appendChild(nameIn);
    row.appendChild(typeSel);
    row.appendChild(valIn);
    row.appendChild(unitSel);
    row.appendChild(delBtn);
    host.appendChild(row);
  });

  if (onChange) {
    host.querySelectorAll('[data-opt-k]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const i = Number(el.dataset.idx);
        state.optionalGuarantees[i][el.dataset.optK] = el.value;
        onChange();
      });
    });
    host.querySelectorAll('[data-opt-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.optionalGuarantees.splice(Number(btn.dataset.optDel), 1);
        renderOptionalGuaranteesEditor(state, onChange);
        onChange();
      });
    });
  }
}

export function renderSafeHandlingIconChecks(state, rulesDict, onChange) {
  const host = document.getElementById('sh-icons-grid');
  if (!host) return;
  host.innerHTML = '';
  const selected = new Set(state.safeHandlingIcons || []);
  for (const ic of rulesDict.safeHandlingIcons) {
    const lbl = document.createElement('label');
    lbl.className = 'check-label';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = ic.id;
    cb.checked = selected.has(ic.id);
    if (onChange) {
      cb.addEventListener('change', () => {
        const cur = new Set(state.safeHandlingIcons || []);
        if (cb.checked) cur.add(ic.id);
        else cur.delete(ic.id);
        state.safeHandlingIcons = rulesDict.safeHandlingIcons.map((x) => x.id).filter((id) => cur.has(id));
        onChange();
      });
    }
    lbl.appendChild(cb);
    lbl.appendChild(document.createTextNode(ic.title));
    host.appendChild(lbl);
  }
}

export function bindWorkbenchForm(state, rulesDict, presetsDict, onChange) {
  for (const id of TEXT_FIELDS) {
    const el = document.getElementById(`f-${id}`);
    if (!el) continue;
    el.addEventListener('input', () => {
      if (el.validity && el.validity.badInput) {
        state[id] = '__BAD_INPUT__';
      } else {
        state[id] = el.value;
      }
      onChange();
    });
  }
  for (const id of SELECT_FIELDS) {
    const el = document.getElementById(`f-${id}`);
    if (!el) continue;
    el.addEventListener('change', () => {
      state[id] = el.value;
      syncConditionalControls(state, rulesDict);
      onChange();
    });
  }
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      syncConditionalControls(state, rulesDict);
      onChange();
    });
  });

  const chkSh = document.getElementById('f-includeSafeHandling');
  if (chkSh) {
    chkSh.addEventListener('change', () => {
      state.includeSafeHandling = chkSh.checked;
      syncConditionalControls(state, rulesDict);
      onChange();
    });
  }
  const chkHg = document.getElementById('f-humanGradeAttested');
  if (chkHg) {
    chkHg.addEventListener('change', () => {
      state.humanGradeAttested = chkHg.checked;
      onChange();
    });
  }
  const addOptBtn = document.getElementById('btn-add-opt');
  if (addOptBtn) {
    addOptBtn.addEventListener('click', () => {
      if (state.optionalGuarantees.length >= MAX_OPTIONAL_GUARANTEES) return;
      state.optionalGuarantees.push({ name: '', type: 'min', value: '', unit: '%' });
      renderOptionalGuaranteesEditor(state, onChange);
      onChange();
    });
  }

  // Render 6 preset chips
  const presetHost = document.getElementById('preset-chips');
  if (presetHost) {
    presetHost.innerHTML = '';
    for (const p of presetsDict.presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.presetId = p.id;
      btn.textContent = p.name;
      btn.addEventListener('click', () => {
        const cloned = JSON.parse(JSON.stringify(p.state));
        Object.assign(state, createBlankState(), cloned);
        hydrateFormFromState(state, rulesDict);
        renderOptionalGuaranteesEditor(state, onChange);
        renderSafeHandlingIconChecks(state, rulesDict, onChange);
        onChange(p.id);
      });
      presetHost.appendChild(btn);
    }
  }
  renderOptionalGuaranteesEditor(state, onChange);
  renderSafeHandlingIconChecks(state, rulesDict, onChange);
}
