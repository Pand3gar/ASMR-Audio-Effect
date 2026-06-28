class EchoDelay extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'echo');
    this._delayTime = 0.3;
    this._feedback = 0.4;
    this.mix = 0.35;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.delayNode = this.context.createDelay(2.0);
    this.feedbackGain = this.context.createGain();

    this.delayNode.delayTime.value = this._delayTime;
    this.feedbackGain.gain.value = this._feedback;

    this.inputNode.connect(this.delayNode);
    this.delayNode.connect(this.feedbackGain);
    this.feedbackGain.connect(this.delayNode);
    this.delayNode.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;

    if (params.delayTime !== undefined) {
      this._delayTime = Math.max(0.01, Math.min(2.0, params.delayTime));
      this.delayNode.delayTime.linearRampToValueAtTime(this._delayTime, now + ramp);
    }
    if (params.feedback !== undefined) {
      this._feedback = Math.max(0, Math.min(0.95, params.feedback));
      this.feedbackGain.gain.linearRampToValueAtTime(this._feedback, now + ramp);
    }
  }

  getParams() {
    return { ...super.getParams(), delayTime: this._delayTime, feedback: this._feedback };
  }

  dispose() {
    this.delayNode.disconnect();
    this.feedbackGain.disconnect();
    super.dispose();
  }
}
