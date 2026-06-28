class MonoPan extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'monoPan');
    this._pan = 0;
    this.mix = 1.0;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.splitter = this.context.createChannelSplitter(2);
    this.gainL = this.context.createGain();
    this.gainR = this.context.createGain();
    this.gainL.gain.value = 0.5;
    this.gainR.gain.value = 0.5;
    this.panner = this.context.createStereoPanner();
    this.panner.pan.value = this._pan;

    this.inputNode.connect(this.splitter);
    this.splitter.connect(this.gainL, 0);
    this.splitter.connect(this.gainR, 1);
    this.gainL.connect(this.panner);
    this.gainR.connect(this.panner);
    this.panner.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    if (params.pan !== undefined) {
      this._pan = Math.max(-1, Math.min(1, params.pan));
      this.panner.pan.linearRampToValueAtTime(this._pan, this.context.currentTime + 0.02);
    }
  }

  getParams() {
    return { ...super.getParams(), pan: this._pan };
  }

  dispose() {
    this.splitter.disconnect();
    this.gainL.disconnect();
    this.gainR.disconnect();
    this.panner.disconnect();
    super.dispose();
  }
}
