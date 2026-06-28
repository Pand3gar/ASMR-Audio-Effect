class Reverb extends BaseEffect {
  constructor(context, id, irGenerator) {
    super(context, id || 'reverb');
    this._irType = 'hall-medium';
    this._decay = 2.0;
    this._preDelay = 0.01;
    this.mix = 0.3;
    this._irGenerator = irGenerator || null;
    this._connectWetPath();
    // Convolver (and its multi-second IR) is built on first enable — see _buildWet.
  }

  _buildWet() {
    this.preDelayNode = this.context.createDelay(0.1);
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
    this.convolver.buffer = this._irGenerator.getIR(this._irType, this._decay);
  }

  setParams(params) {
    super.setParams(params);
    let irChanged = false;

    if (params.irType !== undefined) { this._irType = params.irType; irChanged = true; }
    if (params.decay !== undefined) { this._decay = Math.max(0.1, Math.min(10.0, params.decay)); irChanged = true; }
    if (params.preDelay !== undefined) {
      this._preDelay = Math.max(0, Math.min(0.1, params.preDelay));
      if (this.preDelayNode) this.preDelayNode.delayTime.linearRampToValueAtTime(this._preDelay, this.context.currentTime + 0.02);
    }
    if (irChanged) this._updateIR();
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
