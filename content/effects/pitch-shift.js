class PitchShift extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'pitchShift');
    this._shift = 0;
    this.mix = 0.7;
    this._canBuild = false;
    this._connectWetPath();
  }

  initWorklet() {
    this._canBuild = true;
    if (this.enabled && this._wetActive && !this.workletNode) this._buildWet();
  }

  _buildWet() {
    if (!this._canBuild || this.workletNode) return;
    this.workletNode = new AudioWorkletNode(this.context, 'pitch-shift-processor');
    this.workletNode.parameters.get('shift').value = this._shift;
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
    if (params.shift !== undefined) {
      this._shift = Math.max(-2400, Math.min(2400, params.shift));
      if (this.workletNode) this.workletNode.parameters.get('shift').value = this._shift;
    }
  }

  getParams() {
    return { ...super.getParams(), shift: this._shift };
  }

  dispose() {
    try { this.workletNode?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
