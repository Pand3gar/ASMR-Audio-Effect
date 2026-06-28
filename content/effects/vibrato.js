class Vibrato extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'vibrato');
    this._rate = 5.0;
    this._depth = 0.5;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    const baseDelay = 0.005;

    this.delay = this.context.createDelay(0.05);

    this.lfo = this.context.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = this._rate;

    this.lfoDepth = this.context.createGain();
    this.lfoDepth.gain.value = this._depth * baseDelay;

    this.dcBase = this.context.createConstantSource();
    this.dcBase.offset.value = baseDelay;

    this.dcBase.connect(this.delay.delayTime);
    this.lfo.connect(this.lfoDepth);
    this.lfoDepth.connect(this.delay.delayTime);

    this.inputNode.connect(this.delay);
    this.delay.connect(this.wetGain);

    this.lfo.start();
    this.dcBase.start();
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.rate !== undefined) {
      this._rate = Math.max(0.1, Math.min(15, params.rate));
      this.lfo.frequency.linearRampToValueAtTime(this._rate, now + ramp);
    }
    if (params.depth !== undefined) {
      this._depth = Math.max(0, Math.min(1, params.depth));
      this.lfoDepth.gain.linearRampToValueAtTime(this._depth * 0.005, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), rate: this._rate, depth: this._depth };
  }

  dispose() {
    try { this.lfo.stop(); } catch (e) {}
    try { this.dcBase.stop(); } catch (e) {}
    this.lfo.disconnect();
    this.dcBase.disconnect();
    this.lfoDepth.disconnect();
    this.delay.disconnect();
    super.dispose();
  }
}
