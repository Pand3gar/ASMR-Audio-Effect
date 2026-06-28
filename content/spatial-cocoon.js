'use strict';

class SpatialCocoon {
  constructor(context) {
    this.context = context;
    this.enabled = false;
    this.mode = 'cocoon';
    this._speed = 1.0;
    this._ghostVolume = 0.5;
    this._dryPassthrough = true;
    this._rate = 1.0;
    this._delayScale = 10.0;  // multiplies every ghost's base pre-delay

    this.inputNode = context.createGain();
    this.outputNode = context.createGain();

    this.dryGain = context.createGain();
    this.dryGain.gain.value = 1;
    this.inputNode.connect(this.dryGain);
    this.dryGain.connect(this.outputNode);

    // Force the ghost feed to mono. An HRTF PannerNode only relocates a sound to a
    // point in space if its input is mono — given stereo, it preserves the original
    // L/R balance, so a hard-left whisper stays left no matter where the panner sits.
    // channelInterpretation 'speakers' averages L+R (mono = 0.5*(L+R)) rather than
    // dropping a channel; the 1.5 gain roughly compensates for that halving.
    // The dry path above stays full stereo and untouched.
    this.monoMix = context.createGain();
    this.monoMix.channelCount = 1;
    this.monoMix.channelCountMode = 'explicit';
    this.monoMix.channelInterpretation = 'speakers';
    this.monoMix.gain.value = 1.5;
    this.inputNode.connect(this.monoMix);

    this._ghosts = [];
    this._ghostState = [];
    this._elapsed = 0;
    this._motionT = 0;
    this._lastTime = 0;
    this._worker = null;

    // The 8 HRTF PannerNodes are the single most expensive node type in the
    // whole chain. Build them only when the effect is first enabled and tear
    // them down on disable, so an idle Cocoon costs nothing on the audio thread.
    this._ghostsBuilt = false;
    this._ghostTeardownTimer = null;
  }

  // All positions are unit vectors — rolloffFactor=0 means no distance attenuation.
  //
  // delay: each ghost gets a distinct pre-delay (seconds), kept ABOVE the ~40ms
  //   echo-fusion (Haas/precedence) threshold. Below that, the brain fuses every copy
  //   with the dry source and localizes the whole thing at the first arrival — which is
  //   why short delays made all copies collapse onto the (hard-left) source. Past ~50ms
  //   each copy is heard as a distinct echo arriving from its OWN direction, so the HRTF
  //   placement is actually perceived. Prime-ish spacing keeps the echoes from clumping.
  // cutoff: per-direction low-pass (Hz) — deliberately exaggerated beyond realism.
  //   Generic (non-individualized) HRTF gives near-zero front/back and elevation cues on
  //   the median plane, so we caricature them: behind/below much duller, above gets a
  //   pinna-style high-shelf boost (see shelfDb). "Muffled = behind, bright = above"
  //   reads clearly even when the HRTF placement itself is ambiguous.
  // shelfDb: high-shelf gain at ~7 kHz — the pinna's elevation band.
  static get _POSITIONS() {
    return [
      { id: 'front',      x:  0,     y:  0,  z: -1,     delay: 0.041, cutoff: 16000, shelfDb:  2 },
      { id: 'rightFront', x:  0.707, y:  0,  z: -0.707, delay: 0.061, cutoff: 13000, shelfDb:  0 },
      { id: 'leftFront',  x: -0.707, y:  0,  z: -0.707, delay: 0.083, cutoff: 13000, shelfDb:  0 },
      { id: 'right',      x:  1,     y:  0,  z:  0,     delay: 0.103, cutoff: 10000, shelfDb:  0 },
      { id: 'left',       x: -1,     y:  0,  z:  0,     delay: 0.127, cutoff: 10000, shelfDb:  0 },
      { id: 'back',       x:  0,     y:  0,  z:  1,     delay: 0.149, cutoff:  3000, shelfDb: -2 },
      { id: 'top',        x:  0,     y:  1,  z:  0,     delay: 0.173, cutoff: 14000, shelfDb:  7 },
      { id: 'bottom',     x:  0,     y: -1,  z:  0,     delay: 0.199, cutoff:  3500, shelfDb: -4 },
    ];
  }

  // Whisper uses intimate front-area positions; all other modes use the full 6-point surround.
  static get _MODE_IDS() {
    return {
      cocoon:  ['right', 'left', 'front', 'back', 'top', 'bottom'],
      breath:  ['right', 'left', 'front', 'back', 'top', 'bottom'],
      wave:    ['right', 'left', 'front', 'back', 'top', 'bottom'],
      drift:   ['right', 'left', 'front', 'back', 'top', 'bottom'],
      random:  ['right', 'left', 'front', 'back', 'top', 'bottom'],
      whisper: ['leftFront', 'rightFront', 'front'],
    };
  }

  _buildGhosts() {
    this._ghosts = [];
    for (const pos of SpatialCocoon._POSITIONS) {
      // Pre-delay decorrelates this ghost from the dry signal and from the other
      // ghosts, so the HRTF copies sum as distinct reflections rather than combing.
      const delay = this.context.createDelay(5.0);   // headroom for max delayScale (20× base)
      delay.delayTime.value = pos.delay * this._delayScale;

      // Directional timbre: duller behind/below, brighter front/above.
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = pos.cutoff;
      filter.Q.value = 0.7;

      // Pinna caricature: boost (top) or cut (back/bottom) the ~7 kHz elevation band.
      const shelf = this.context.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 7000;
      shelf.gain.value = pos.shelfDb;

      const panner = this.context.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1;
      panner.rolloffFactor = 0;   // no distance attenuation — all positions at equal loudness
      panner.coneInnerAngle = 360;
      panner.coneOuterAngle = 360;
      panner.coneOuterGain = 0;
      panner.positionX.value = pos.x;
      panner.positionY.value = pos.y;
      panner.positionZ.value = pos.z;

      const gain = this.context.createGain();
      gain.gain.value = 0;

      this.monoMix.connect(delay);
      delay.connect(filter);
      filter.connect(shelf);
      shelf.connect(panner);
      panner.connect(gain);
      gain.connect(this.outputNode);

      // Spherical base coords for orbiting: az 0 = front (-Z), positive = right; el = up.
      // Poles (top/bottom) are pulled in to ±63° so an azimuth sweep traces a small
      // circle around the pole instead of degenerating to a fixed point.
      let el = Math.asin(Math.max(-1, Math.min(1, pos.y)));
      const polar = Math.abs(el) > 1.4;
      if (polar) el = Math.sign(el) * 1.1;
      const az = polar ? 0 : Math.atan2(pos.x, -pos.z);

      this._ghosts.push({ id: pos.id, baseDelay: pos.delay, delay, filter, shelf, panner, gain, az, el, polar });
    }

    this._ghostState = SpatialCocoon._POSITIONS.map((_, i) => ({
      phase:        (i / SpatialCocoon._POSITIONS.length) * Math.PI * 2,
      driftSpeed:   0.5 + i * 0.13,
      triggerTimer: Math.random() * 2,
    }));

    this._ghostsBuilt = true;
  }

  _teardownGhosts() {
    for (const ghost of this._ghosts) {
      try { ghost.delay.disconnect(); } catch (e) {}
      try { ghost.filter.disconnect(); } catch (e) {}
      try { ghost.shelf.disconnect(); } catch (e) {}
      try { ghost.panner.disconnect(); } catch (e) {}
      try { ghost.gain.disconnect(); } catch (e) {}
    }
    // Drops every monoMix → delay feed so the panners stop being pulled.
    try { this.monoMix.disconnect(); } catch (e) {}
    this._ghosts = [];
    this._ghostsBuilt = false;
  }

  _activeSet() {
    const ids = SpatialCocoon._MODE_IDS[this.mode] || SpatialCocoon._MODE_IDS.cocoon;
    return this._ghosts
      .map((ghost, i) => ({ ghost, state: this._ghostState[i] }))
      .filter(({ ghost }) => ids.includes(ghost.id));
  }

  _tick(dt) {
    const now = this.context.currentTime;
    const ids = SpatialCocoon._MODE_IDS[this.mode] || SpatialCocoon._MODE_IDS.cocoon;

    // Silence ghosts not active in this mode
    for (let i = 0; i < this._ghosts.length; i++) {
      if (!ids.includes(this._ghosts[i].id)) {
        this._ghosts[i].gain.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    const active = this._activeSet();
    this._tickMotion(active, now, dt);
    switch (this.mode) {
      case 'cocoon':  this._tickCocoon(active, now); break;
      case 'breath':  this._tickBreath(active, now, dt); break;
      case 'wave':    this._tickWave(active, now, dt); break;
      case 'drift':   this._tickDrift(active, now, dt); break;
      case 'whisper': this._tickWhisper(active, now, dt); break;
      case 'random':  this._tickRandom(active, now, dt); break;
    }
  }

  // Static HRTF positions on the median plane are ambiguous (cone of confusion), but a
  // slowly MOVING source is not: the brain integrates the changing interaural cues along
  // the path and resolves "behind" / "above" with confidence. Each ghost sweeps a gentle
  // ±26° arc around its base azimuth (polar ghosts circle the pole) at its own rate.
  _tickMotion(active, now, dt) {
    this._motionT += dt * Math.min(this._speed, 2);  // cap so high speed doesn't smear positions
    active.forEach(({ ghost, state }, i) => {
      let az, el = ghost.el;
      if (ghost.polar) {
        az = ghost.az + this._motionT * (0.4 + 0.1 * i);           // continuous circle around the pole
      } else {
        az = ghost.az + 0.45 * Math.sin(this._motionT * (0.5 + 0.13 * i) + state.phase);
        el += 0.12 * Math.sin(this._motionT * 0.31 + state.phase); // slight vertical bob
      }
      const cosEl = Math.cos(el);
      ghost.panner.positionX.setTargetAtTime(cosEl * Math.sin(az), now, 0.06);
      ghost.panner.positionY.setTargetAtTime(Math.sin(el),         now, 0.06);
      ghost.panner.positionZ.setTargetAtTime(-cosEl * Math.cos(az), now, 0.06);
    });
  }

  _tickCocoon(active, now) {
    for (const { ghost } of active) {
      ghost.gain.gain.setTargetAtTime(this._ghostVolume, now, 0.01);
    }
  }

  _tickBreath(active, now, dt) {
    this._elapsed += dt * this._speed * 0.5;
    const level = this._ghostVolume * (0.5 + 0.5 * Math.sin(this._elapsed));
    for (const { ghost } of active) {
      ghost.gain.gain.setTargetAtTime(level, now, 0.05);
    }
  }

  _tickWave(active, now, dt) {
    this._elapsed += dt * this._speed;
    active.forEach(({ ghost }, i) => {
      const phase = (i / active.length) * Math.PI * 2;
      const level = this._ghostVolume * (0.5 + 0.5 * Math.sin(this._elapsed + phase));
      ghost.gain.gain.setTargetAtTime(level, now, 0.05);
    });
  }

  _tickDrift(active, now, dt) {
    this._elapsed += dt;
    for (const { ghost, state } of active) {
      const level = this._ghostVolume * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this._elapsed * state.driftSpeed * this._speed)));
      ghost.gain.gain.setTargetAtTime(level, now, 0.1);
    }
  }

  _tickWhisper(active, now, dt) {
    this._elapsed += dt * this._speed * 0.4;
    const vol = this._ghostVolume * 0.55;
    active.forEach(({ ghost }, i) => {
      const phase = (i / active.length) * Math.PI * 2;
      const level = vol * (0.2 + 0.8 * (0.5 + 0.5 * Math.sin(this._elapsed + phase)));
      ghost.gain.gain.setTargetAtTime(level, now, 0.15);
    });
  }

  _tickRandom(active, now, dt) {
    const interval = 1.0 / this._rate;
    for (const { ghost, state } of active) {
      state.triggerTimer -= dt;
      if (state.triggerTimer <= 0) {
        const level = this._ghostVolume * (0.4 + Math.random() * 0.6);
        const hold = 0.2 + Math.random() * 0.6;

        ghost.gain.gain.cancelScheduledValues(now);
        ghost.gain.gain.setTargetAtTime(level, now, 0.03);
        ghost.gain.gain.setTargetAtTime(0, now + hold, 0.08);

        state.triggerTimer = interval * (0.5 + Math.random());
      }
    }
  }

  _startWorker() {
    this._stopWorker();
    this._lastTime = Date.now();
    let _firstTick = true;
    this._worker = setInterval(() => {
      if (!this.enabled) return;
      const now = Date.now();
      const dt = Math.min((now - this._lastTime) / 1000, 0.1);
      this._lastTime = now;
      if (_firstTick) {
        console.log('[ASMR-FX Cocoon] first tick — active ghosts:', this._activeSet().map(a => a.ghost.id));
        _firstTick = false;
      }
      this._tick(dt);
    }, 50);
  }

  _stopWorker() {
    if (this._worker !== null) {
      clearInterval(this._worker);
      this._worker = null;
    }
  }

  _applyDelays() {
    const now = this.context.currentTime;
    for (const ghost of this._ghosts) {
      // Glide rather than jump — a stepped delayTime clicks/warbles.
      ghost.delay.delayTime.setTargetAtTime(ghost.baseDelay * this._delayScale, now, 0.05);
    }
  }

  _applyEnabled() {
    const now = this.context.currentTime;
    if (this.enabled) {
      if (this._ghostTeardownTimer) { clearTimeout(this._ghostTeardownTimer); this._ghostTeardownTimer = null; }
      if (!this._ghostsBuilt) this._buildGhosts();
      console.log('[ASMR-FX Cocoon] enabled — mode:', this.mode, 'ghostVol:', this._ghostVolume, 'delayScale:', this._delayScale, 'dry:', this._dryPassthrough);
      // Duck (not mute) the dry path while active: a full-volume stereo dry signal
      // anchors localization at the source's real position and masks the ghosts.
      this.dryGain.gain.setTargetAtTime(this._dryPassthrough ? 0.5 : 0, now, 0.02);
      this._startWorker();
    } else {
      console.log('[ASMR-FX Cocoon] disabled');
      this.dryGain.gain.setTargetAtTime(1, now, 0.02);
      for (const ghost of this._ghosts) {
        ghost.gain.gain.setTargetAtTime(0, now, 0.05);
      }
      this._stopWorker();
      // Free the HRTF panners once they have faded out. Re-enabling cancels this.
      if (this._ghostsBuilt && !this._ghostTeardownTimer) {
        this._ghostTeardownTimer = setTimeout(() => {
          this._ghostTeardownTimer = null;
          if (!this.enabled && this._ghostsBuilt) this._teardownGhosts();
        }, 250);
      }
    }
  }

  setParams(params) {
    let needsRestart = false;

    if (params.enabled !== undefined && params.enabled !== this.enabled) {
      this.enabled = params.enabled;
      needsRestart = true;
    }
    if (params.mode !== undefined && params.mode !== this.mode) {
      this.mode = params.mode;
      this._elapsed = 0;
      // Reset random timers so new mode's ghosts don't wait on stale countdowns
      for (const state of this._ghostState) state.triggerTimer = Math.random();
      if (this.enabled) needsRestart = true;
    }
    if (params.speed !== undefined)         this._speed        = Math.max(0.1, Math.min(5, params.speed));
    if (params.ghostVolume !== undefined)   this._ghostVolume  = Math.max(0, Math.min(1, params.ghostVolume));
    if (params.dryPassthrough !== undefined) this._dryPassthrough = !!params.dryPassthrough;
    if (params.rate !== undefined)          this._rate         = Math.max(0.1, Math.min(5, params.rate));
    if (params.delayScale !== undefined) {
      this._delayScale = Math.max(0.1, Math.min(20, params.delayScale));
      this._applyDelays();
    }

    if (needsRestart) {
      this._applyEnabled();
    } else if (this.enabled) {
      const now = this.context.currentTime;
      this.dryGain.gain.setTargetAtTime(this._dryPassthrough ? 0.5 : 0, now, 0.02);
    }
  }

  getParams() {
    return {
      enabled:        this.enabled,
      mode:           this.mode,
      speed:          this._speed,
      ghostVolume:    this._ghostVolume,
      dryPassthrough: this._dryPassthrough,
      rate:           this._rate,
      delayScale:     this._delayScale,
    };
  }

  dispose() {
    this._stopWorker();
    if (this._ghostTeardownTimer) { clearTimeout(this._ghostTeardownTimer); this._ghostTeardownTimer = null; }
    for (const ghost of this._ghosts) {
      try { ghost.delay.disconnect(); } catch (e) {}
      try { ghost.filter.disconnect(); } catch (e) {}
      try { ghost.shelf.disconnect(); } catch (e) {}
      try { ghost.panner.disconnect(); } catch (e) {}
      try { ghost.gain.disconnect(); } catch (e) {}
    }
    this._ghosts = [];
    try { this.dryGain.disconnect(); } catch (e) {}
    try { this.monoMix.disconnect(); } catch (e) {}
    try { this.inputNode.disconnect(); } catch (e) {}
    try { this.outputNode.disconnect(); } catch (e) {}
  }
}
