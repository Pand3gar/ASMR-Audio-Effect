// One shared effect chain per frame. Every hooked media element feeds its
// MediaElementAudioSourceNode into this single chain, instead of each element
// getting its own full chain (22 effects + 2 convolvers + 4 worklets + 8 HRTF
// panners). The old per-element design multiplied that cost by every <video> on
// the page — on infinite-scroll sites it accumulated until the renderer ran out
// of memory (the "Aw, Snap!" crash) and the audio thread underran (choppy A/V).
class EffectChainInstance {
  constructor(context, destination, irGenerator) {
    this.context = context;
    this.destination = destination;
    this.irGenerator = irGenerator;
    this.masterBypassed = false;

    // Single external input — every hooked source connects here.
    this.inputNode = context.createGain();

    // Effects-path entry (ducked to 0 on master bypass) and the bypass path
    // (raised to 1 on master bypass). Both feed masterOutput so there is exactly
    // one connection to the destination.
    this.effectsInput = context.createGain();
    this.bypassGain = context.createGain();
    this.bypassGain.gain.value = 0;
    this.masterOutput = context.createGain();

    this.inputNode.connect(this.effectsInput);
    this.inputNode.connect(this.bypassGain);
    this.bypassGain.connect(this.masterOutput);
    this.masterOutput.connect(this.destination);

    // Live set of media elements feeding the chain — Slowed adjusts their rate.
    this.mediaElements = new Set();

    this.effectOrder = [
      'highpass', 'lowpass', 'bassBoost', 'trebleBoost', 'compressor',
      'echo', 'reverb', 'reverseReverb',
      'chorus', 'flanger', 'phaser',
      'tremolo', 'vibrato',
      'dreamy', 'tapeWowFlutter',
      'bitcrusher', 'granular', 'spectralFreeze',
      'pitchShift', 'slowed',
      'stereoWidener', 'monoPan'
    ];

    this.effects = {};
    this._createEffects();
    this._wireChain();

    this.stereoMirror = new StereoMirror(context);
    this.spatialCocoon = new SpatialCocoon(context);

    const lastEffect = this.effects[this.effectOrder[this.effectOrder.length - 1]];
    lastEffect.outputNode.connect(this.stereoMirror.inputNode);
    this.stereoMirror.outputNode.connect(this.spatialCocoon.inputNode);
    this.spatialCocoon.outputNode.connect(this.masterOutput);

    this.setMasterBypass(false);
  }

  _createEffects() {
    const ctx = this.context;
    const ir = this.irGenerator;

    this.effects['highpass']      = new HighpassFilter(ctx, 'highpass');
    this.effects['lowpass']       = new LowpassFilter(ctx, 'lowpass');
    this.effects['bassBoost']     = new BassBoost(ctx, 'bassBoost');
    this.effects['trebleBoost']   = new TrebleBoost(ctx, 'trebleBoost');
    this.effects['compressor']    = new Compressor(ctx, 'compressor');
    this.effects['echo']          = new EchoDelay(ctx, 'echo');
    this.effects['reverb']        = new Reverb(ctx, 'reverb', ir);
    this.effects['reverseReverb'] = new ReverseReverb(ctx, 'reverseReverb', ir);
    this.effects['chorus']        = new Chorus(ctx, 'chorus');
    this.effects['flanger']       = new Flanger(ctx, 'flanger');
    this.effects['phaser']        = new Phaser(ctx, 'phaser');
    this.effects['tremolo']       = new Tremolo(ctx, 'tremolo');
    this.effects['vibrato']       = new Vibrato(ctx, 'vibrato');
    this.effects['dreamy']        = new Dreamy(ctx, 'dreamy', ir);
    this.effects['tapeWowFlutter']= new TapeWowFlutter(ctx, 'tapeWowFlutter');
    this.effects['bitcrusher']    = new Bitcrusher(ctx, 'bitcrusher');
    this.effects['granular']      = new Granular(ctx, 'granular');
    this.effects['spectralFreeze']= new SpectralFreeze(ctx, 'spectralFreeze');
    this.effects['pitchShift']    = new PitchShift(ctx, 'pitchShift');
    this.effects['slowed']        = new Slowed(ctx, 'slowed', this.mediaElements);
    this.effects['stereoWidener'] = new StereoWidener(ctx, 'stereoWidener');
    this.effects['monoPan']       = new MonoPan(ctx, 'monoPan');
  }

  _wireChain() {
    this.effectsInput.connect(this.effects[this.effectOrder[0]].inputNode);
    for (let i = 0; i < this.effectOrder.length - 1; i++) {
      this.effects[this.effectOrder[i]].outputNode.connect(
        this.effects[this.effectOrder[i + 1]].inputNode
      );
    }
  }

  // Connect a media source into the shared chain.
  addSource(source, mediaElement) {
    try { source.connect(this.inputNode); } catch (e) {}
    if (mediaElement) {
      this.mediaElements.add(mediaElement);
      // If Slowed is already active, bring the new element to the current rate.
      try { this.effects.slowed?._applySpeedTo(mediaElement); } catch (e) {}
    }
  }

  // Disconnect a media source (e.g. its element left the DOM). The source node
  // itself is kept cached by the engine because createMediaElementSource() is a
  // one-shot per element — we must never call it twice.
  removeSource(source, mediaElement) {
    try { source.disconnect(this.inputNode); } catch (e) {}
    if (mediaElement) {
      this.mediaElements.delete(mediaElement);
      try { mediaElement.playbackRate = 1.0; } catch (e) {}
    }
  }

  // Called after AudioWorklet processors are registered — lets the worklet
  // effects know they may build their node (lazily, on first enable).
  initWorklets() {
    const workletIds = ['bitcrusher', 'granular', 'spectralFreeze', 'pitchShift'];
    for (const id of workletIds) {
      const effect = this.effects[id];
      if (effect && typeof effect.initWorklet === 'function') {
        try { effect.initWorklet(); } catch (err) {
          console.warn('[ASMR-FX] initWorklet failed for', id, err.message);
        }
      }
    }
  }

  setMasterBypass(bypassed) {
    this.masterBypassed = bypassed;
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (bypassed) {
      this.effectsInput.gain.linearRampToValueAtTime(0, now + ramp);
      this.bypassGain.gain.linearRampToValueAtTime(1, now + ramp);
    } else {
      this.effectsInput.gain.linearRampToValueAtTime(1, now + ramp);
      this.bypassGain.gain.linearRampToValueAtTime(0, now + ramp);
    }
  }

  setEffectParams(effectId, params) {
    const effect = this.effects[effectId];
    if (!effect) return;
    effect.setParams(params);
    if (effectId === 'slowed') this._syncSlowedPitchLock();
  }

  _syncSlowedPitchLock() {
    const slowed = this.effects.slowed;
    const ps = this.effects.pitchShift;
    if (!slowed || !ps) return;
    if (slowed._pitchLock && slowed.enabled) {
      const cents = 1200 * Math.log2(1 / Math.max(0.01, slowed._speed));
      ps.setParams({ enabled: true, shift: cents });
    } else if (!slowed._pitchLock) {
      ps.setParams({ enabled: false, shift: 0 });
    }
  }

  applyPreset(preset) {
    if (!preset || !preset.effects) return;
    for (const id of this.effectOrder) {
      this.effects[id].setParams({ enabled: false });
    }
    this.stereoMirror.setParams({ enabled: false });
    this.spatialCocoon.setParams({ enabled: false });
    for (const [id, params] of Object.entries(preset.effects)) {
      this.setEffectParams(id, params);
    }
    if (preset.masterBypassed !== undefined) this.setMasterBypass(preset.masterBypassed);
    if (preset.mirror) this.stereoMirror.setParams(preset.mirror);
    if (preset.cocoon) this.spatialCocoon.setParams(preset.cocoon);
  }

  getFullState() {
    const state = { masterBypassed: this.masterBypassed, effects: {} };
    for (const id of this.effectOrder) {
      state.effects[id] = this.effects[id].getParams();
    }
    state.mirror = this.stereoMirror.getParams();
    state.cocoon = this.spatialCocoon.getParams();
    return state;
  }

  applyState(s) {
    if (!s) return;
    this.setMasterBypass(s.masterBypassed || false);
    if (s.effects) {
      for (const [id, params] of Object.entries(s.effects)) {
        this.setEffectParams(id, params);
      }
    }
    if (s.mirror) this.stereoMirror.setParams(s.mirror);
    if (s.cocoon) this.spatialCocoon.setParams(s.cocoon);
  }

  dispose() {
    for (const id of this.effectOrder) {
      try { this.effects[id].dispose(); } catch (e) {}
    }
    try { this.stereoMirror.dispose(); } catch (e) {}
    try { this.spatialCocoon.dispose(); } catch (e) {}
    try { this.inputNode.disconnect(); } catch (e) {}
    try { this.effectsInput.disconnect(); } catch (e) {}
    try { this.bypassGain.disconnect(); } catch (e) {}
    try { this.masterOutput.disconnect(); } catch (e) {}
  }
}

// ---------------------------------------------------------------------------

class AudioEngine {
  constructor() {
    this.context = null;
    this.irGenerator = null;
    this.chain = null;                 // the single shared EffectChainInstance
    this.sourceCache = new WeakMap();  // element → MediaElementSourceNode (permanent; one-shot per element)
    this._connected = new Set();       // elements currently wired into the chain
    this._watched = new WeakSet();     // elements that already have a play listener
    this.currentState = null;
    this._initialized = false;
    this._workletsRegistered = false;
    this._gestureHandler = null;
    this._observer = null;
    this.onReady = null;

    // Cap concurrent sources as a safety valve against pathological pages. With
    // a single shared chain each source is cheap, but we still bound it.
    this.MAX_SOURCES = 16;
  }

  init(onReady) {
    if (this._initialized) return;
    this.onReady = onReady || null;

    this._gestureHandler = () => {
      if (!this.context) {
        this.context = new AudioContext();
        this.irGenerator = new ImpulseResponseGenerator(this.context);
        this.context.onstatechange = () => {
          if (this.context.state === 'suspended') this._attachGestureListeners();
        };
      }

      if (this.context.state === 'suspended') {
        this.context.resume();
        return;
      }

      if (this.context.state === 'running' && !this._initialized) {
        this._initialized = true;
        this._removeGestureListeners();
        this._registerWorklets().then(() => {
          this.chain = new EffectChainInstance(
            this.context, this.context.destination, this.irGenerator
          );
          this.chain.initWorklets();
          if (this.currentState) this.chain.applyState(this.currentState);
          this._discoverMedia();
          this._startMutationObserver();
          this.onReady?.();
        });
      }
    };

    this._attachGestureListeners();

    // Attempt eager init — if the tab already has user activation from navigation
    // (the normal case), the AudioContext starts running immediately and we never
    // need a page click. Gesture listeners stay attached as a fallback for the rare
    // case where the tab was opened in the background with no prior interaction.
    this._gestureHandler();
  }

  async _registerWorklets() {
    const files = [
      'bitcrusher-processor.js',
      'granular-processor.js',
      'spectral-freeze-processor.js',
      'pitch-shift-processor.js'
    ];
    for (const file of files) {
      try {
        await this.context.audioWorklet.addModule(chrome.runtime.getURL(`worklets/${file}`));
      } catch (err) {
        console.warn('[ASMR-FX] Worklet registration failed:', file, err.message);
      }
    }
    this._workletsRegistered = true;
  }

  _attachGestureListeners() {
    const events = ['click', 'keydown', 'mousedown', 'touchstart', 'pointerdown'];
    events.forEach(evt => document.addEventListener(evt, this._gestureHandler, { capture: true }));
  }

  _removeGestureListeners() {
    const events = ['click', 'keydown', 'mousedown', 'touchstart', 'pointerdown'];
    events.forEach(evt => document.removeEventListener(evt, this._gestureHandler, { capture: true }));
  }

  // Watch every existing media element; hooking is deferred until it actually
  // plays (see _watchElement). Public name kept for the SPA-navigation hooks.
  _discoverMedia() {
    document.querySelectorAll('audio, video').forEach(el => this._watchElement(el));
  }
  // Back-compat alias used by content.js history hooks.
  _hookExistingMedia() { this._discoverMedia(); }

  _watchElement(el) {
    if (this._watched.has(el)) return;
    this._watched.add(el);
    el.addEventListener('play', () => this._hookEligible(el));
    // Catch media that is already playing when we first see it.
    if (!el.paused && !el.ended) this._hookEligible(el);
  }

  _startMutationObserver() {
    this._observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.tagName === 'AUDIO' || node.tagName === 'VIDEO') this._watchElement(node);
          node.querySelectorAll?.('audio, video').forEach(el => this._watchElement(el));
        }
      }
    });
    this._observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  // Decide whether routing this element through Web Audio will actually produce
  // sound. createMediaElementSource() is IRREVERSIBLE — once called, the element
  // no longer plays to the speakers on its own, so if the source turns out to be
  // silent (cross-origin without CORS) we can't recover. Hence we only hook when
  // we're confident audio will flow, and otherwise leave the element playing
  // natively. This is what fixes the "silent video on Twitter" symptom.
  _canHook(el) {
    const src = el.currentSrc || el.src;
    if (!src) return false;   // nothing concrete to route yet — retry on next play
    let u;
    try { u = new URL(src, location.href); } catch (e) { return false; }

    // blob:/data:/mediastream: carry the page's own origin (MSE, getUserMedia,
    // typical SPA video players) — safe to route.
    if (u.protocol === 'blob:' || u.protocol === 'data:' || u.protocol === 'mediastream:') return true;
    if (u.origin === location.origin) return true;

    // Cross-origin file: Web Audio outputs silence unless the media is CORS-enabled.
    if (el.crossOrigin === 'anonymous' || el.crossOrigin === 'use-credentials') return true;
    if (el.readyState === 0) {
      // Not loaded yet — opt into CORS before the fetch so it *may* succeed.
      try { el.crossOrigin = 'anonymous'; } catch (e) {}
      return true;
    }
    return false;  // cross-origin, already loaded, no CORS → would be silent. Skip.
  }

  _hookEligible(el) {
    if (!this.chain) {
      // Context not running yet — a play event is a user gesture, so kick init.
      if (!this._initialized) this._gestureHandler?.();
      return;
    }

    // Reuse the cached source if we've hooked this element before (re-insertion
    // after SPA reshuffle). Never call createMediaElementSource twice.
    if (this.sourceCache.has(el)) {
      if (!this._connected.has(el)) {
        this.chain.addSource(this.sourceCache.get(el), el);
        this._connected.add(el);
      }
      return;
    }

    this._pruneDeadSources();
    if (this._connected.size >= this.MAX_SOURCES) return;
    if (!this._canHook(el)) return;

    try {
      const source = this.context.createMediaElementSource(el);
      this.sourceCache.set(el, source);
      this.chain.addSource(source, el);
      this._connected.add(el);
      console.log('[ASMR-FX] Hooked:', el.tagName, (el.currentSrc || el.src || '').substring(0, 60));
    } catch (err) {
      console.warn('[ASMR-FX] Could not hook media element:', err.message);
    }
  }

  // Disconnect sources whose elements have left the DOM, so the cap reflects
  // live media. Their source nodes stay in sourceCache (keyed weakly) and are
  // reconnected if the same element is re-inserted and played.
  _pruneDeadSources() {
    for (const el of [...this._connected]) {
      if (!el.isConnected) {
        this.chain.removeSource(this.sourceCache.get(el), el);
        this._connected.delete(el);
      }
    }
  }

  dispose() {
    this._observer?.disconnect();
    try { this.chain?.dispose(); } catch (e) {}
    this.chain = null;
    this._connected.clear();
    if (this.context && this.context.state !== 'closed') this.context.close();
    this._initialized = false;
  }
}
