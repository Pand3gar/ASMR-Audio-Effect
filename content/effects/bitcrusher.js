class Bitcrusher extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'bitcrusher');
    this._bitDepth = 8;
    this._sampleRateDivisor = 4;
    this.mix = 0.5;
    this._canBuild = false;   // set true once the worklet module is registered
    this._connectWetPath();
  }

  // The worklet module has been registered on the context; allow lazy build.
  initWorklet() {
    this._canBuild = true;
    if (this.enabled && this._wetActive && !this.workletNode) this._buildWet();
  }

  _buildWet() {
    if (!this._canBuild || this.workletNode) return;
    this.workletNode = new AudioWorkletNode(this.context, 'bitcrusher-processor');
    this.workletNode.parameters.get('bitDepth').value = this._bitDepth;
    this.workletNode.parameters.get('sampleRateDivisor').value = this._sampleRateDivisor;
    this.inputNode.connect(this.workletNode);
    this.workletNode.connect(this.wetGain);
  }

  _teardownWet() {
    if (!this.workletNode) return;
    try { this.inputNode.disconnect(this.workletNode); } catch (e) {}
    try { this.workletNode.disconnect(); } catch (e) {}
    this.workletNode = null;
  }

  setParams(params) {
    super.setParams(params);
    if (params.bitDepth !== undefined) {
      this._bitDepth = Math.max(1, Math.min(16, Math.round(params.bitDepth)));
      if (this.workletNode) this.workletNode.parameters.get('bitDepth').value = this._bitDepth;
    }
    if (params.sampleRateDivisor !== undefined) {
      this._sampleRateDivisor = Math.max(1, Math.min(40, Math.round(params.sampleRateDivisor)));
      if (this.workletNode) this.workletNode.parameters.get('sampleRateDivisor').value = this._sampleRateDivisor;
    }
  }

  getParams() {
    return { ...super.getParams(), bitDepth: this._bitDepth, sampleRateDivisor: this._sampleRateDivisor };
  }

  dispose() {
    try { this.workletNode?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
