class SpectralFreeze extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'spectralFreeze');
    this._freeze = false;
    this._blend = 0.7;
    this._fftSize = 2048;
    this.mix = 0.5;
    this._canBuild = false;
    this._connectWetPath();
  }

  initWorklet() {
    this._canBuild = true;
    if (this.enabled && this._wetActive && !this.workletNode) this._buildWet();
  }

  _buildWet() {
    if (!this._canBuild || this.workletNode) return;
    this.workletNode = new AudioWorkletNode(this.context, 'spectral-freeze-processor', {
      processorOptions: { fftSize: this._fftSize }
    });
    this.workletNode.parameters.get('blend').value = this._blend;
    this.workletNode.port.postMessage({ type: 'freeze', value: this._freeze });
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
    if (params.freeze !== undefined) {
      this._freeze = !!params.freeze;
      if (this.workletNode) this.workletNode.port.postMessage({ type: 'freeze', value: this._freeze });
    }
    if (params.blend !== undefined) {
      this._blend = Math.max(0, Math.min(1, params.blend));
      if (this.workletNode) this.workletNode.parameters.get('blend').value = this._blend;
    }
  }

  getParams() {
    return { ...super.getParams(), freeze: this._freeze, blend: this._blend };
  }

  dispose() {
    try { this.workletNode?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
