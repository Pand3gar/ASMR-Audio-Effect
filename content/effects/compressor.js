class Compressor extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'compressor');
    this._threshold = -24;
    this._knee = 30;
    this._ratio = 12;
    this._attack = 0.003;
    this._release = 0.25;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.comp = this.context.createDynamicsCompressor();
    this.comp.threshold.value = this._threshold;
    this.comp.knee.value = this._knee;
    this.comp.ratio.value = this._ratio;
    this.comp.attack.value = this._attack;
    this.comp.release.value = this._release;
    this.inputNode.connect(this.comp);
    this.comp.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.threshold !== undefined) {
      this._threshold = Math.max(-100, Math.min(0, params.threshold));
      this.comp.threshold.linearRampToValueAtTime(this._threshold, now + ramp);
    }
    if (params.knee !== undefined) {
      this._knee = Math.max(0, Math.min(40, params.knee));
      this.comp.knee.linearRampToValueAtTime(this._knee, now + ramp);
    }
    if (params.ratio !== undefined) {
      this._ratio = Math.max(1, Math.min(20, params.ratio));
      this.comp.ratio.linearRampToValueAtTime(this._ratio, now + ramp);
    }
    if (params.attack !== undefined) {
      this._attack = Math.max(0, Math.min(1, params.attack));
      this.comp.attack.linearRampToValueAtTime(this._attack, now + ramp);
    }
    if (params.release !== undefined) {
      this._release = Math.max(0, Math.min(1, params.release));
      this.comp.release.linearRampToValueAtTime(this._release, now + ramp);
    }
  }

  getParams() {
    return {
      ...super.getParams(),
      threshold: this._threshold, knee: this._knee,
      ratio: this._ratio, attack: this._attack, release: this._release
    };
  }

  dispose() {
    this.comp.disconnect();
    super.dispose();
  }
}
