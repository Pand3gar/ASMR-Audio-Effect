class StereoWidener extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'stereoWidener');
    this._width = 1.5;
    this.mix = 0.8;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.splitter = this.context.createChannelSplitter(2);
    this.merger = this.context.createChannelMerger(2);

    // outL = L*(0.5+0.5w) + R*(0.5-0.5w)
    // outR = R*(0.5+0.5w) + L*(0.5-0.5w)
    const w = this._width;
    this.gainLL = this.context.createGain(); this.gainLL.gain.value = 0.5 + 0.5 * w;
    this.gainRL = this.context.createGain(); this.gainRL.gain.value = 0.5 - 0.5 * w;
    this.gainRR = this.context.createGain(); this.gainRR.gain.value = 0.5 + 0.5 * w;
    this.gainLR = this.context.createGain(); this.gainLR.gain.value = 0.5 - 0.5 * w;

    this.inputNode.connect(this.splitter);
    this.splitter.connect(this.gainLL, 0); this.gainLL.connect(this.merger, 0, 0);
    this.splitter.connect(this.gainRL, 1); this.gainRL.connect(this.merger, 0, 0);
    this.splitter.connect(this.gainRR, 1); this.gainRR.connect(this.merger, 0, 1);
    this.splitter.connect(this.gainLR, 0); this.gainLR.connect(this.merger, 0, 1);
    this.merger.connect(this.wetGain);
  }

  setParams(params) {
    super.setParams(params);
    if (params.width !== undefined) {
      this._width = Math.max(0, Math.min(2, params.width));
      const w = this._width;
      this.gainLL.gain.value = 0.5 + 0.5 * w;
      this.gainRL.gain.value = 0.5 - 0.5 * w;
      this.gainRR.gain.value = 0.5 + 0.5 * w;
      this.gainLR.gain.value = 0.5 - 0.5 * w;
    }
  }

  getParams() {
    return { ...super.getParams(), width: this._width };
  }

  dispose() {
    this.splitter.disconnect();
    this.merger.disconnect();
    this.gainLL.disconnect(); this.gainRL.disconnect();
    this.gainRR.disconnect(); this.gainLR.disconnect();
    super.dispose();
  }
}
