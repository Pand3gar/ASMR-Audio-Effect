class BaseEffect {
  constructor(context, id) {
    this.context = context;
    this.id = id;
    this.enabled = false;
    this.mix = 0.5;

    this.inputNode = this.context.createGain();
    this.outputNode = this.context.createGain();
    this.dryGain = this.context.createGain();
    this.wetGain = this.context.createGain();

    this.dryGain.gain.value = 1.0;
    this.wetGain.gain.value = 0.0;

    this.inputNode.connect(this.dryGain);
    this.dryGain.connect(this.outputNode);

    // Lazy wet-path lifecycle. Cheap effects build their wet graph eagerly in
    // their own constructor and leave _buildWet/_teardownWet as no-ops, so
    // toggling them is purely a gain change. Expensive effects (convolvers,
    // AudioWorkletNodes, HRTF panners) override these and defer construction
    // until first enable, then tear the heavy nodes down on disable — that is
    // what keeps an all-off chain from running dozens of idle DSP nodes.
    this._wetActive = false;
    this._teardownTimer = null;
  }

  _buildEffectGraph() {
    throw new Error('Subclasses must implement _buildEffectGraph()');
  }

  // Override in expensive subclasses: create heavy nodes and connect
  // inputNode → … → wetGain. Guard param setters on the node refs (not on
  // _wetActive) so a build that runs inside this method still applies values.
  _buildWet() {}

  // Override in expensive subclasses: disconnect and null the heavy nodes so
  // they stop being pulled by the audio thread and can be garbage-collected.
  _teardownWet() {}

  _connectWetPath() {
    this.wetGain.connect(this.outputNode);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled) {
      if (this._teardownTimer) { clearTimeout(this._teardownTimer); this._teardownTimer = null; }
      if (!this._wetActive) { this._buildWet(); this._wetActive = true; }
      this._updateGains();
    } else {
      this._updateGains();
      // Tear the heavy nodes down once the wet gain has ramped to silence, so
      // the disable is click-free. Re-enabling before the timer fires cancels it.
      if (this._wetActive && !this._teardownTimer) {
        this._teardownTimer = setTimeout(() => {
          this._teardownTimer = null;
          if (!this.enabled && this._wetActive) {
            this._teardownWet();
            this._wetActive = false;
          }
        }, 120);
      }
    }
  }

  setMix(mix) {
    this.mix = Math.max(0, Math.min(1, mix));
    this._updateGains();
  }

  _updateGains() {
    const now = this.context.currentTime;
    const rampTime = 0.02;

    if (!this.enabled) {
      this.dryGain.gain.linearRampToValueAtTime(1.0, now + rampTime);
      this.wetGain.gain.linearRampToValueAtTime(0.0, now + rampTime);
    } else {
      const dryLevel = Math.cos(this.mix * Math.PI * 0.5);
      const wetLevel = Math.sin(this.mix * Math.PI * 0.5);
      this.dryGain.gain.linearRampToValueAtTime(dryLevel, now + rampTime);
      this.wetGain.gain.linearRampToValueAtTime(wetLevel, now + rampTime);
    }
  }

  setParams(params) {
    if (params.mix !== undefined) this.setMix(params.mix);
    if (params.enabled !== undefined) this.setEnabled(params.enabled);
  }

  getParams() {
    return { enabled: this.enabled, mix: this.mix };
  }

  dispose() {
    if (this._teardownTimer) { clearTimeout(this._teardownTimer); this._teardownTimer = null; }
    if (this._wetActive) { try { this._teardownWet(); } catch (e) {} this._wetActive = false; }
    this.inputNode.disconnect();
    this.outputNode.disconnect();
    this.dryGain.disconnect();
    this.wetGain.disconnect();
  }
}
