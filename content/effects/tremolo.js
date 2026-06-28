class Tremolo extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'tremolo');
    this._rate = 4.0;
    this._depth = 0.7;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.modulationGain = this.context.createGain();
    this.modulationGain.gain.value = 0;

    this.lfo = this.context.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = this._rate;

    this.lfoAmplitude = this.context.createGain();
    this.lfoAmplitude.gain.value = this._depth / 2;

    this.dcOffset = this.context.createConstantSource();
    this.dcOffset.offset.value = 1 - this._depth / 2;

    this.lfo.connect(this.lfoAmplitude);
    this.lfoAmplitude.connect(this.modulationGain.gain);
    this.dcOffset.connect(this.modulationGain.gain);

    this.inputNode.connect(this.modulationGain);
    this.modulationGain.connect(this.wetGain);

    this.lfo.start();
    this.dcOffset.start();
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.rate !== undefined) {
      this._rate = Math.max(0.1, Math.min(20, params.rate));
      this.lfo.frequency.linearRampToValueAtTime(this._rate, now + ramp);
    }
    if (params.depth !== undefined) {
      this._depth = Math.max(0, Math.min(1, params.depth));
      this.lfoAmplitude.gain.linearRampToValueAtTime(this._depth / 2, now + ramp);
      this.dcOffset.offset.linearRampToValueAtTime(1 - this._depth / 2, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), rate: this._rate, depth: this._depth };
  }

  dispose() {
    try { this.lfo.stop(); } catch (e) {}
    try { this.dcOffset.stop(); } catch (e) {}
    this.lfo.disconnect();
    this.dcOffset.disconnect();
    this.lfoAmplitude.disconnect();
    this.modulationGain.disconnect();
    super.dispose();
  }
}
