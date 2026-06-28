class TrebleBoost extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'trebleBoost');
    this._frequency = 8000;
    this._gain = 4.0;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.filter = this.context.createBiquadFilter();
    this.filter.type = 'highshelf';
    this.filter.frequency.value = this._frequency;
    this.filter.gain.value = this._gain;
    this.inputNode.connect(this.filter);
    this.filter.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.frequency !== undefined) {
      this._frequency = Math.max(4000, Math.min(12000, params.frequency));
      this.filter.frequency.linearRampToValueAtTime(this._frequency, now + ramp);
    }
    if (params.gain !== undefined) {
      this._gain = Math.max(-20, Math.min(20, params.gain));
      this.filter.gain.linearRampToValueAtTime(this._gain, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), frequency: this._frequency, gain: this._gain };
  }

  dispose() {
    this.filter.disconnect();
    super.dispose();
  }
}
