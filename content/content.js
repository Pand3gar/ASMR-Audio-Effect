'use strict';

const engine = new AudioEngine();

engine.init(() => {
  restoreState();
  try { chrome.runtime.sendMessage({ type: 'READY' }); } catch (e) {}
});

window.addEventListener('beforeunload', () => engine.dispose());

window.addEventListener('popstate', () => {
  if (engine._initialized) setTimeout(() => engine._discoverMedia(), 1000);
});

const _origPush = history.pushState.bind(history);
const _origReplace = history.replaceState.bind(history);

history.pushState = function (...args) {
  _origPush(...args);
  if (engine._initialized) setTimeout(() => engine._discoverMedia(), 1000);
};

history.replaceState = function (...args) {
  _origReplace(...args);
  if (engine._initialized) setTimeout(() => engine._discoverMedia(), 1000);
};

// Recompute the engine's canonical state from the shared chain (if it exists)
// so that GET_STATE reflects the latest live settings.
function captureState() {
  if (engine.chain) engine.currentState = engine.chain.getFullState();
  return engine.currentState;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Any message from the popup counts as user intent — if the engine hasn't
  // initialized yet (e.g. background tab), try to kick it off now.
  if (!engine._initialized) engine._gestureHandler?.();

  switch (message.type) {
    case 'SET_PARAMS':
      engine.chain?.setEffectParams(message.effectId, message.params);
      captureState();
      break;

    case 'SET_MASTER_BYPASS':
      engine.chain?.setMasterBypass(message.bypassed);
      captureState();
      break;

    case 'SET_PRESET': {
      const preset = PRESETS.find(p => p.id === message.presetId);
      if (preset) {
        engine.chain?.applyPreset(preset);
        sendResponse({ fullState: captureState() });
      }
      return true;
    }

    case 'APPLY_PRESET_DATA': {
      if (message.preset) {
        engine.chain?.applyPreset(message.preset);
        sendResponse({ fullState: captureState() });
      }
      return true;
    }

    case 'CLEAR_PRESET': {
      const chain = engine.chain;
      if (chain) {
        for (const id of chain.effectOrder) {
          chain.setEffectParams(id, { enabled: false });
        }
        chain.stereoMirror.setParams({ enabled: false });
        chain.spatialCocoon.setParams({ enabled: false });
      }
      sendResponse({ fullState: captureState() });
      return true;
    }

    case 'SET_MIRROR':
      engine.chain?.stereoMirror.setParams(message.params);
      captureState();
      break;

    case 'SET_COCOON':
      engine.chain?.spatialCocoon.setParams(message.params);
      captureState();
      break;

    case 'GET_STATE': {
      sendResponse({ fullState: captureState() });
      return true;
    }
  }
});

async function restoreState() {
  try {
    const stored = await chrome.storage.local.get(['asmrFxState']);
    if (!stored.asmrFxState) return;
    const s = stored.asmrFxState;
    engine.currentState = s;
    engine.chain?.applyState(s);
  } catch (err) {
    console.warn('[ASMR-FX] Failed to restore state:', err);
  }
}
