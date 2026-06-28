class Granular extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'granular');
    this._grainSize = 100;
    this._density = 10;
    this._pitchScatter = 0;
    this._positionScatter = 0.1;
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
    this.workletNode = new AudioWorkletNode(this.context, 'granular-processor');
    this.workletNode.parameters.get('grainSize').value = this._grainSize;
    this.workletNode.parameters.get('density').value = this._density;
    this.workletNode.parameters.get('pitchScatter').value = this._pitchScatter;
    this.workletNode.parameters.get('positionScatter').value = this._positionScatter;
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
    if (params.grainSize !== undefined) {
      this._grainSize = Math.max(10, Math.min(500, params.grainSize));
      if (this.workletNode) this.workletNode.parameters.get('grainSize').value = this._grainSize;
    }
    if (params.density !== undefined) {
      this._density = Math.max(1, Math.min(50, params.density));
      if (this.workletNode) this.workletNode.parameters.get('density').value = this._density;
    }
    if (params.pitchScatter !== undefined) {
      this._pitchScatter = Math.max(0, Math.min(1200, params.pitchScatter));
      if (this.workletNode) this.workletNode.parameters.get('pitchScatter').value = this._pitchScatter;
    }
    if (params.positionScatter !== undefined) {
      this._positionScatter = Math.max(0, Math.min(1, params.positionScatter));
      if (this.workletNode) this.workletNode.parameters.get('positionScatter').value = this._positionScatter;
    }
  }

  getParams() {
    return {
      ...super.getParams(),
      grainSize: this._grainSize, density: this._density,
      pitchScatter: this._pitchScatter, positionScatter: this._positionScatter
    };
  }

  dispose() {
    try { this.workletNode?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
