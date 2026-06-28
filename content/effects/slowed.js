class Slowed extends BaseEffect {
  // mediaElements is a live Set owned by the EffectChainInstance — every media
  // element currently feeding the shared chain. (The old per-element chain passed
  // a single element; with one shared chain, Slowed drives them all.)
  constructor(context, id, mediaElements) {
    super(context, id || 'slowed');
    this._speed = 0.85;
    this._pitchLock = false;
    this._mediaElements = mediaElements || new Set();
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    // Audio graph pass-through — the effect is on mediaElement.playbackRate
    this.inputNode.connect(this.wetGain);
  }

  _updateGains() {
    // Always keep full dry signal; the "effect" lives on the media element
    const now = this.context.currentTime;
    this.dryGain.gain.setValueAtTime(1.0, now);
    this.wetGain.gain.setValueAtTime(0.0, now);
    this._applySpeed();
  }

  _rate() {
    return this.enabled ? Math.max(0.1, 1.0 + (this._speed - 1.0) * this.mix) : 1.0;
  }

  _applySpeed() {
    const rate = this._rate();
    for (const el of this._mediaElements) {
      try { el.playbackRate = rate; } catch (e) {}
    }
  }

  // Bring a single (newly hooked) element to the current speed.
  _applySpeedTo(el) {
    try { el.playbackRate = this._rate(); } catch (e) {}
  }

  setParams(params) {
    super.setParams(params);
    if (params.speed !== undefined) {
      this._speed = Math.max(0.25, Math.min(1.0, params.speed));
      this._applySpeed();
    }
    if (params.pitchLock !== undefined) {
      this._pitchLock = !!params.pitchLock;
    }
  }

  getParams() {
    return { ...super.getParams(), speed: this._speed, pitchLock: this._pitchLock };
  }

  dispose() {
    for (const el of this._mediaElements) {
      try { el.playbackRate = 1.0; } catch (e) {}
    }
    super.dispose();
  }
}
