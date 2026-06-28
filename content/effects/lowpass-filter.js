class LowpassFilter extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'lowpass');
    this._frequency = 2000;
    this._Q = 1.0;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.filter = this.context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = this._frequency;
    this.filter.Q.value = this._Q;

    this.inputNode.connect(this.filter);
    this.filter.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;

    if (params.frequency !== undefined) {
      this._frequency = Math.max(20, Math.min(20000, params.frequency));
      this.filter.frequency.linearRampToValueAtTime(this._frequency, now + ramp);
    }
    if (params.Q !== undefined) {
      this._Q = Math.max(0.1, Math.min(20, params.Q));
      this.filter.Q.linearRampToValueAtTime(this._Q, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), frequency: this._frequency, Q: this._Q };
  }

  dispose() {
    this.filter.disconnect();
    super.dispose();
  }
}
