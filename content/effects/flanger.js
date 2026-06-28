class Flanger extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'flanger');
    this._rate = 0.3;
    this._depth = 4;    // ms
    this._feedback = 0.5;
    this.mix = 0.5;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    const centerDelay = 0.002;

    this.delay = this.context.createDelay(0.02);

    this.feedbackGain = this.context.createGain();
    this.feedbackGain.gain.value = this._feedback;

    this.lfo = this.context.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = this._rate;

    this.lfoDepth = this.context.createGain();
    this.lfoDepth.gain.value = (this._depth / 1000) / 2;

    this.dcBase = this.context.createConstantSource();
    this.dcBase.offset.value = centerDelay;

    this.dcBase.connect(this.delay.delayTime);
    this.lfo.connect(this.lfoDepth);
    this.lfoDepth.connect(this.delay.delayTime);

    this.inputNode.connect(this.delay);
    this.delay.connect(this.feedbackGain);
    this.feedbackGain.connect(this.delay);
    this.delay.connect(this.wetGain);

    this.lfo.start();
    this.dcBase.start();
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.rate !== undefined) {
      this._rate = Math.max(0.05, Math.min(5, params.rate));
      this.lfo.frequency.linearRampToValueAtTime(this._rate, now + ramp);
    }
    if (params.depth !== undefined) {
      this._depth = Math.max(0, Math.min(10, params.depth));
      this.lfoDepth.gain.linearRampToValueAtTime((this._depth / 1000) / 2, now + ramp);
    }
    if (params.feedback !== undefined) {
      this._feedback = Math.max(0, Math.min(0.95, params.feedback));
      this.feedbackGain.gain.linearRampToValueAtTime(this._feedback, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), rate: this._rate, depth: this._depth, feedback: this._feedback };
  }

  dispose() {
    try { this.lfo.stop(); } catch (e) {}
    try { this.dcBase.stop(); } catch (e) {}
    this.lfo.disconnect(); this.dcBase.disconnect();
    this.lfoDepth.disconnect(); this.delay.disconnect();
    this.feedbackGain.disconnect();
    super.dispose();
  }
}
