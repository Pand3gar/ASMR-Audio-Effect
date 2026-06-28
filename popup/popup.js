'use strict';

(function () {
  let currentTabId = null;
  let state = null;
  const debounceTimers = {};
  let currentPresetId = null;
  let isDirty = false;
  let userPresets = [];

  // ── Init ──────────────────────────────────────────────────────────────────

  document.addEventListener('DOMContentLoaded', async () => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTabId = tabs[0]?.id ?? null;

    const stored = await chrome.storage.local.get(['asmrFxState', 'asmrFxUserPresets', 'asmrFxCurrentPreset']);
    if (stored.asmrFxState) {
      state = stored.asmrFxState;
      renderState(state);
    }
    userPresets = Array.isArray(stored.asmrFxUserPresets) ? stored.asmrFxUserPresets : [];
    renderUserPresetOptions();
    if (stored.asmrFxCurrentPreset) {
      currentPresetId = stored.asmrFxCurrentPreset;
      const sel = document.getElementById('preset-select');
      if (sel) sel.value = currentPresetId;
      updatePresetButtons();
    }

    if (currentTabId) {
      try {
        const response = await chrome.tabs.sendMessage(currentTabId, { type: 'GET_STATE' }, { frameId: 0 });
        if (response?.fullState) {
          state = response.fullState;
          renderState(state);
          setStatus(true);
        }
      } catch (err) {
        setStatus(false);
      }
    }

    bindMasterToggle();
    bindPresetSelect();
    bindPresetSave();
    bindEffectHeaders();
    bindEffectToggles();
    bindSliders();
    bindSelects();
    bindCheckboxes();
    bindMirrorControls();
    bindCocoonControls();
  });

  // ── Status ────────────────────────────────────────────────────────────────

  function setStatus(active) {
    const dot = document.getElementById('status-indicator');
    const text = document.getElementById('status-text');
    dot.classList.toggle('active', active);
    text.textContent = active ? 'Audio engine active' : 'Waiting for audio…';
  }

  // ── Render state to UI ────────────────────────────────────────────────────

  function renderState(s) {
    if (!s) return;

    const masterToggle = document.getElementById('master-bypass-toggle');
    masterToggle.checked = !s.masterBypassed;

    if (s.cocoon) {
      const c = s.cocoon;
      const el = (id) => document.getElementById(id);
      if (el('cocoon-enable')) el('cocoon-enable').checked = !!c.enabled;
      if (c.mode !== undefined && el('cocoon-mode')) el('cocoon-mode').value = c.mode;
      if (c.ghostVolume !== undefined && el('cocoon-ghost-volume')) {
        el('cocoon-ghost-volume').value = c.ghostVolume;
        el('cocoon-ghost-volume-val').textContent = Math.round(c.ghostVolume * 100) + '%';
      }
      if (c.speed !== undefined && el('cocoon-speed')) {
        el('cocoon-speed').value = c.speed;
        el('cocoon-speed-val').textContent = parseFloat(c.speed).toFixed(1) + '×';
      }
      if (c.rate !== undefined && el('cocoon-rate')) {
        el('cocoon-rate').value = c.rate;
        el('cocoon-rate-val').textContent = parseFloat(c.rate).toFixed(1) + ' Hz';
      }
      if (c.delayScale !== undefined && el('cocoon-delay')) {
        el('cocoon-delay').value = c.delayScale;
        el('cocoon-delay-val').textContent = parseFloat(c.delayScale).toFixed(1) + '×';
      }
      if (c.dryPassthrough !== undefined && el('cocoon-dry')) {
        el('cocoon-dry').checked = !!c.dryPassthrough;
      }
    }

    if (s.mirror) {
      const m = s.mirror;
      const enableEl = document.getElementById('mirror-enable');
      if (enableEl) enableEl.checked = !!m.enabled;
      const modeEl = document.getElementById('mirror-mode');
      if (modeEl && m.mode !== undefined) modeEl.value = m.mode;
      const srcEl = document.getElementById('mirror-source');
      if (srcEl && m.sourceEar !== undefined) srcEl.value = m.sourceEar;
      if (m.mirrorGain !== undefined) {
        const el = document.getElementById('mirror-gain');
        if (el) { el.value = m.mirrorGain; document.getElementById('mirror-gain-val').textContent = parseFloat(m.mirrorGain).toFixed(2); }
      }
      if (m.mirrorDelay !== undefined) {
        const el = document.getElementById('mirror-delay');
        if (el) { el.value = m.mirrorDelay; document.getElementById('mirror-delay-val').textContent = Math.round(m.mirrorDelay * 1000) + ' ms'; }
      }
      if (m.crossfeedAmount !== undefined) {
        const el = document.getElementById('mirror-crossfeed');
        if (el) { el.value = m.crossfeedAmount; document.getElementById('mirror-crossfeed-val').textContent = parseFloat(m.crossfeedAmount).toFixed(2); }
      }
    }

    for (const [effectId, params] of Object.entries(s.effects || {})) {
      const panel = document.querySelector(`.effect-panel[data-effect-id="${effectId}"]`);
      if (!panel) continue;

      const toggle = panel.querySelector('.effect-toggle');
      if (toggle) toggle.checked = !!params.enabled;

      panel.querySelectorAll('.effect-slider').forEach(slider => {
        const param = slider.dataset.param;
        if (params[param] !== undefined) {
          slider.value = params[param];
          const valueSpan = slider.nextElementSibling;
          if (valueSpan) valueSpan.textContent = formatValue(param, params[param]);
        }
      });

      panel.querySelectorAll('.effect-select').forEach(select => {
        const param = select.dataset.param;
        if (params[param] !== undefined) select.value = params[param];
      });

      panel.querySelectorAll('.effect-checkbox').forEach(cb => {
        const param = cb.dataset.param;
        if (params[param] !== undefined) cb.checked = !!params[param];
      });
    }
  }

  // ── Value formatting ──────────────────────────────────────────────────────

  function formatValue(param, value) {
    const v = parseFloat(value);
    switch (param) {
      case 'delayTime':
      case 'preDelay':
      case 'attack':
      case 'release':
        return v.toFixed(3) + ' s';
      case 'decay':
        return v.toFixed(2) + ' s';
      case 'wowRate':
      case 'flutterRate':
      case 'rate':
        return v.toFixed(1) + ' Hz';
      case 'frequency':
        return v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz';
      case 'gain':
      case 'threshold':
      case 'knee':
        return v.toFixed(1) + ' dB';
      case 'mix':
        return Math.round(v * 100) + '%';
      case 'feedback':
      case 'Q':
      case 'intensity':
      case 'positionScatter':
      case 'blend':
      case 'width':
        return v.toFixed(2);
      case 'depth':
        return v.toFixed(1);
      case 'ratio':
        return v.toFixed(1);
      case 'speed':
        return v.toFixed(2) + '×';
      case 'shift':
      case 'pitchScatter':
        return Math.round(v) + ' ¢';
      case 'bitDepth':
      case 'sampleRateDivisor':
      case 'voices':
      case 'stages':
      case 'density':
        return Math.round(v).toString();
      case 'grainSize':
        return Math.round(v) + ' ms';
      case 'pan':
        if (Math.abs(v) < 0.005) return 'Center';
        return v < 0 ? Math.round(Math.abs(v) * 100) + '% L' : Math.round(v * 100) + '% R';
      default:
        return v.toFixed(2);
    }
  }

  // ── Send to content script (debounced) ───────────────────────────────────

  function send(message, delayMs = 30) {
    const key = message.type + (message.effectId || '') + (message.params ? Object.keys(message.params)[0] : '');
    clearTimeout(debounceTimers[key]);
    debounceTimers[key] = setTimeout(() => {
      if (currentTabId) {
        chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
      }
      if (state) chrome.storage.local.set({ asmrFxState: state });
    }, delayMs);
  }

  // ── Bindings ──────────────────────────────────────────────────────────────

  function bindMasterToggle() {
    document.getElementById('master-bypass-toggle').addEventListener('change', function () {
      const bypassed = !this.checked;
      if (state) state.masterBypassed = bypassed;
      send({ type: 'SET_MASTER_BYPASS', bypassed }, 0);
    });
  }

  // Broadcast a command to all frames (media may live in iframes), then read
  // the resulting state from the top frame only. Without frameId, the popup
  // would get the response from whichever frame answers first — often an
  // empty ad iframe whose effects are all off.
  async function sendAndGetState(message) {
    if (!currentTabId) return null;
    try { await chrome.tabs.sendMessage(currentTabId, message); } catch (e) {}
    try {
      const resp = await chrome.tabs.sendMessage(currentTabId, { type: 'GET_STATE' }, { frameId: 0 });
      return resp?.fullState || null;
    } catch (e) {
      return null;
    }
  }

  function bindPresetSelect() {
    const select = document.getElementById('preset-select');
    const resetBtn = document.getElementById('preset-reset-btn');

    select.addEventListener('change', async function () {
      const val = this.value;
      if (!val) {
        setDirty(false);
        setCurrentPreset(null);
        const fullState = await sendAndGetState({ type: 'CLEAR_PRESET' });
        if (fullState) {
          state = fullState;
          renderState(state);
          chrome.storage.local.set({ asmrFxState: state });
        }
        return;
      }

      if (val.startsWith('user:')) {
        const preset = userPresets.find(p => 'user:' + p.id === val);
        if (preset) await applyUserPreset(preset);
      } else {
        const fullState = await sendAndGetState({ type: 'SET_PRESET', presetId: val });
        if (fullState) {
          state = fullState;
          renderState(state);
          chrome.storage.local.set({ asmrFxState: state });
        }
      }

      setDirty(false);
      setCurrentPreset(val);
    });

    resetBtn.addEventListener('click', async () => {
      if (!currentPresetId) return;
      if (currentPresetId.startsWith('user:')) {
        const preset = userPresets.find(p => 'user:' + p.id === currentPresetId);
        if (preset) await applyUserPreset(preset);
      } else {
        const fullState = await sendAndGetState({ type: 'SET_PRESET', presetId: currentPresetId });
        if (fullState) {
          state = fullState;
          renderState(state);
          chrome.storage.local.set({ asmrFxState: state });
        }
      }
      setDirty(false);
    });

    document.getElementById('preset-delete-btn')?.addEventListener('click', deleteCurrentUserPreset);
  }

  // ── User presets ──────────────────────────────────────────────────────────

  function renderUserPresetOptions() {
    const select = document.getElementById('preset-select');
    if (!select) return;
    document.getElementById('user-preset-group')?.remove();
    if (!userPresets.length) return;

    const group = document.createElement('optgroup');
    group.id = 'user-preset-group';
    group.label = 'My Presets';
    for (const p of userPresets) {
      const opt = document.createElement('option');
      opt.value = 'user:' + p.id;
      opt.textContent = p.name;
      group.appendChild(opt);
    }
    // Insert directly after the "No Preset" option, above built-in groups
    select.insertBefore(group, select.children[1] || null);
  }

  function captureCurrentState() {
    if (!state) return null;
    return JSON.parse(JSON.stringify({
      masterBypassed: state.masterBypassed || false,
      effects: state.effects || {},
      mirror: state.mirror || {},
      cocoon: state.cocoon || {}
    }));
  }

  async function applyUserPreset(preset) {
    // Optimistic local update so the UI reflects the preset even before audio responds
    state = JSON.parse(JSON.stringify({
      masterBypassed: preset.masterBypassed || false,
      effects: preset.effects || {},
      mirror: preset.mirror || {},
      cocoon: preset.cocoon || {}
    }));
    document.getElementById('master-bypass-toggle').checked = !state.masterBypassed;
    renderState(state);
    chrome.storage.local.set({ asmrFxState: state });

    const fullState = await sendAndGetState({ type: 'APPLY_PRESET_DATA', preset });
    if (fullState) {
      state = fullState;
      renderState(state);
      chrome.storage.local.set({ asmrFxState: state });
    }
  }

  async function deleteCurrentUserPreset() {
    if (!currentPresetId || !currentPresetId.startsWith('user:')) return;
    userPresets = userPresets.filter(p => 'user:' + p.id !== currentPresetId);
    await chrome.storage.local.set({ asmrFxUserPresets: userPresets });
    renderUserPresetOptions();
    document.getElementById('preset-select').value = '';
    setDirty(false);
    setCurrentPreset(null);
  }

  function bindPresetSave() {
    const saveBtn = document.getElementById('preset-save-btn');
    const saveRow = document.getElementById('preset-save-row');
    const nameInput = document.getElementById('preset-name-input');
    const confirmBtn = document.getElementById('preset-save-confirm');
    const cancelBtn = document.getElementById('preset-save-cancel');
    if (!saveBtn) return;

    const hideRow = () => saveRow.classList.add('hidden');

    saveBtn.addEventListener('click', () => {
      saveRow.classList.toggle('hidden');
      if (!saveRow.classList.contains('hidden')) {
        nameInput.value = '';
        nameInput.focus();
      }
    });

    cancelBtn.addEventListener('click', hideRow);

    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmBtn.click(); }
      else if (e.key === 'Escape') hideRow();
    });

    confirmBtn.addEventListener('click', async () => {
      const name = nameInput.value.trim();
      if (!name) { nameInput.focus(); return; }
      const data = captureCurrentState();
      if (!data) { hideRow(); return; }

      const preset = { id: Date.now(), name, ...data };
      userPresets.push(preset);
      await chrome.storage.local.set({ asmrFxUserPresets: userPresets });
      renderUserPresetOptions();
      hideRow();

      const select = document.getElementById('preset-select');
      select.value = 'user:' + preset.id;
      setDirty(false);
      setCurrentPreset('user:' + preset.id);
    });
  }

  function setCurrentPreset(id) {
    currentPresetId = id || null;
    chrome.storage.local.set({ asmrFxCurrentPreset: currentPresetId });
    updatePresetButtons();
  }

  function updatePresetButtons() {
    const val = document.getElementById('preset-select').value;
    const resetBtn = document.getElementById('preset-reset-btn');
    const deleteBtn = document.getElementById('preset-delete-btn');
    if (resetBtn) resetBtn.disabled = !val;
    if (deleteBtn) deleteBtn.disabled = !val.startsWith('user:');
  }

  function setDirty(dirty) {
    isDirty = dirty;
    const indicator = document.getElementById('preset-dirty');
    const resetBtn = document.getElementById('preset-reset-btn');
    indicator.classList.toggle('hidden', !dirty);
    if (currentPresetId) resetBtn.disabled = false;
  }

  function bindEffectHeaders() {
    document.querySelectorAll('.effect-header').forEach(header => {
      header.addEventListener('click', (e) => {
        if (e.target.closest('.toggle-switch')) return;
        const panel = header.closest('.effect-panel');
        const body = panel.querySelector('.effect-body');
        const btn = header.querySelector('.effect-expand-btn');
        body.classList.toggle('collapsed');
        btn.classList.toggle('expanded');
      });
    });
  }

  function bindEffectToggles() {
    document.querySelectorAll('.effect-toggle').forEach(toggle => {
      toggle.addEventListener('change', function () {
        const effectId = this.dataset.effect;
        if (state?.effects?.[effectId]) state.effects[effectId].enabled = this.checked;
        if (currentPresetId) setDirty(true);
        send({ type: 'SET_PARAMS', effectId, params: { enabled: this.checked } }, 0);
      });
    });
  }

  function bindSliders() {
    document.querySelectorAll('.effect-slider').forEach(slider => {
      slider.addEventListener('input', function () {
        const effectId = this.dataset.effect;
        const param = this.dataset.param;
        const value = parseFloat(this.value);
        const valueSpan = this.nextElementSibling;
        if (valueSpan) valueSpan.textContent = formatValue(param, value);
        if (state?.effects?.[effectId]) state.effects[effectId][param] = value;
        if (currentPresetId) setDirty(true);
        send({ type: 'SET_PARAMS', effectId, params: { [param]: value } });
      });
    });
  }

  function bindSelects() {
    document.querySelectorAll('.effect-select').forEach(select => {
      select.addEventListener('change', function () {
        const effectId = this.dataset.effect;
        const param = this.dataset.param;
        const value = this.value;
        if (state?.effects?.[effectId]) state.effects[effectId][param] = value;
        if (currentPresetId) setDirty(true);
        send({ type: 'SET_PARAMS', effectId, params: { [param]: value } }, 0);
      });
    });
  }

  function bindCheckboxes() {
    document.querySelectorAll('.effect-checkbox').forEach(cb => {
      cb.addEventListener('change', function () {
        const effectId = this.dataset.effect;
        const param = this.dataset.param;
        const value = this.checked;
        if (state?.effects?.[effectId]) state.effects[effectId][param] = value;
        if (currentPresetId) setDirty(true);
        send({ type: 'SET_PARAMS', effectId, params: { [param]: value } }, 0);
      });
    });
  }

  function sendMirror(params) {
    if (state) {
      state.mirror = state.mirror || {};
      Object.assign(state.mirror, params);
    }
    if (currentPresetId) setDirty(true);
    send({ type: 'SET_MIRROR', params }, 0);
  }

  const MIRROR_DEFAULTS = { mirrorGain: 0.8, mirrorDelay: 0.02, crossfeedAmount: 0.3 };

  function resetMirrorSliders() {
    const gainEl = document.getElementById('mirror-gain');
    const delayEl = document.getElementById('mirror-delay');
    const crossEl = document.getElementById('mirror-crossfeed');
    if (gainEl) { gainEl.value = MIRROR_DEFAULTS.mirrorGain; document.getElementById('mirror-gain-val').textContent = MIRROR_DEFAULTS.mirrorGain.toFixed(2); }
    if (delayEl) { delayEl.value = MIRROR_DEFAULTS.mirrorDelay; document.getElementById('mirror-delay-val').textContent = Math.round(MIRROR_DEFAULTS.mirrorDelay * 1000) + ' ms'; }
    if (crossEl) { crossEl.value = MIRROR_DEFAULTS.crossfeedAmount; document.getElementById('mirror-crossfeed-val').textContent = MIRROR_DEFAULTS.crossfeedAmount.toFixed(2); }
    sendMirror(MIRROR_DEFAULTS);
  }

  function bindMirrorControls() {
    document.getElementById('mirror-enable')?.addEventListener('change', function () {
      sendMirror({ enabled: this.checked });
    });

    document.getElementById('mirror-mode')?.addEventListener('change', function () {
      sendMirror({ mode: this.value });
    });

    document.getElementById('mirror-source')?.addEventListener('change', function () {
      sendMirror({ sourceEar: this.value });
    });

    document.getElementById('mirror-gain')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      document.getElementById('mirror-gain-val').textContent = v.toFixed(2);
      sendMirror({ mirrorGain: v });
    });

    document.getElementById('mirror-delay')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      document.getElementById('mirror-delay-val').textContent = Math.round(v * 1000) + ' ms';
      sendMirror({ mirrorDelay: v });
    });

    document.getElementById('mirror-crossfeed')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      document.getElementById('mirror-crossfeed-val').textContent = v.toFixed(2);
      sendMirror({ crossfeedAmount: v });
    });
  }

  function sendCocoon(params) {
    if (state) {
      state.cocoon = state.cocoon || {};
      Object.assign(state.cocoon, params);
    }
    if (currentPresetId) setDirty(true);
    send({ type: 'SET_COCOON', params }, 0);
  }

  function bindCocoonControls() {
    const el = (id) => document.getElementById(id);

    el('cocoon-enable')?.addEventListener('change', function () {
      sendCocoon({ enabled: this.checked });
    });

    el('cocoon-mode')?.addEventListener('change', function () {
      sendCocoon({ mode: this.value });
    });

    el('cocoon-ghost-volume')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      el('cocoon-ghost-volume-val').textContent = Math.round(v * 100) + '%';
      sendCocoon({ ghostVolume: v });
    });

    el('cocoon-speed')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      el('cocoon-speed-val').textContent = v.toFixed(1) + '×';
      sendCocoon({ speed: v });
    });

    el('cocoon-rate')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      el('cocoon-rate-val').textContent = v.toFixed(1) + ' Hz';
      sendCocoon({ rate: v });
    });

    el('cocoon-delay')?.addEventListener('input', function () {
      const v = parseFloat(this.value);
      el('cocoon-delay-val').textContent = v.toFixed(1) + '×';
      sendCocoon({ delayScale: v });
    });

    el('cocoon-dry')?.addEventListener('change', function () {
      sendCocoon({ dryPassthrough: this.checked });
    });

  }

})();
