class ReverseReverb extends BaseEffect {
  constructor(context, id, irGenerator) {
    super(context, id || 'reverseReverb');
    this._irType = 'hall-large';
    this._decay = 2.5;
    this._preDelay = 0.05;
    this.mix = 0.4;
    this._irGenerator = irGenerator;
    this._connectWetPath();
    // Convolver (with reversed IR) is built on first enable — see _buildWet.
  }

  _buildWet() {
    this.preDelayNode = this.context.createDelay(0.5);
    this.preDelayNode.delayTime.value = this._preDelay;
    this.convolver = this.context.createConvolver();
    this._updateIR();

    this.inputNode.connect(this.preDelayNode);
    this.preDelayNode.connect(this.convolver);
    this.convolver.connect(this.wetGain);
  }

  _teardownWet() {
    try { this.inputNode.disconnect(this.preDelayNode); } catch (e) {}
    try { this.preDelayNode.disconnect(); } catch (e) {}
    try { this.convolver.disconnect(); } catch (e) {}
    this.preDelayNode = null;
    this.convolver = null;
  }

  _updateIR() {
    if (!this._irGenerator || !this.convolver) return;
    const ir = this._irGenerator.getIR(this._irType, this._decay);
    if (!ir) return;

    // Reverse the IR buffer
    const reversed = this.context.createBuffer(ir.numberOfChannels, ir.length, ir.sampleRate);
    for (let ch = 0; ch < ir.numberOfChannels; ch++) {
      const src = ir.getChannelData(ch);
      const dst = reversed.getChannelData(ch);
      for (let i = 0; i < src.length; i++) {
        dst[i] = src[src.length - 1 - i];
      }
    }
    this.convolver.buffer = reversed;
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    let needIRUpdate = false;

    if (params.irType !== undefined) {
      this._irType = params.irType;
      needIRUpdate = true;
    }
    if (params.decay !== undefined) {
      this._decay = Math.max(0.5, Math.min(5, params.decay));
      needIRUpdate = true;
    }
    if (params.preDelay !== undefined) {
      this._preDelay = Math.max(0, Math.min(0.5, params.preDelay));
      if (this.preDelayNode) this.preDelayNode.delayTime.linearRampToValueAtTime(this._preDelay, now + ramp);
    }
    if (needIRUpdate) this._updateIR();
  }

  getParams() {
    return { ...super.getParams(), irType: this._irType, decay: this._decay, preDelay: this._preDelay };
  }

  dispose() {
    try { this.preDelayNode?.disconnect(); } catch (e) {}
    try { this.convolver?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
