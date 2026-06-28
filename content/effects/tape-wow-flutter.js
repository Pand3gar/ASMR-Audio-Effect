class TapeWowFlutter extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'tapeWowFlutter');
    this._wowRate = 0.8;
    this._flutterRate = 8.0;
    this._intensity = 0.5;
    this.mix = 0.8;
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    const baseDelay = 0.01;

    this.delay = this.context.createDelay(0.05);

    this.dcBase = this.context.createConstantSource();
    this.dcBase.offset.value = baseDelay;
    this.dcBase.connect(this.delay.delayTime);

    // Wow (slow, deeper)
    this.wowLFO = this.context.createOscillator();
    this.wowLFO.type = 'sine';
    this.wowLFO.frequency.value = this._wowRate;

    this.wowDepth = this.context.createGain();
    this.wowDepth.gain.value = this._intensity * 0.005;
    this.wowLFO.connect(this.wowDepth);
    this.wowDepth.connect(this.delay.delayTime);

    // Flutter (fast, shallower)
    this.flutterLFO = this.context.createOscillator();
    this.flutterLFO.type = 'sine';
    this.flutterLFO.frequency.value = this._flutterRate;

    this.flutterDepth = this.context.createGain();
    this.flutterDepth.gain.value = this._intensity * 0.0005;
    this.flutterLFO.connect(this.flutterDepth);
    this.flutterDepth.connect(this.delay.delayTime);

    this.inputNode.connect(this.delay);
    this.delay.connect(this.wetGain);

    this.dcBase.start();
    this.wowLFO.start();
    this.flutterLFO.start();
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;
    if (params.wowRate !== undefined) {
      this._wowRate = Math.max(0.2, Math.min(3, params.wowRate));
      this.wowLFO.frequency.linearRampToValueAtTime(this._wowRate, now + ramp);
    }
    if (params.flutterRate !== undefined) {
      this._flutterRate = Math.max(4, Math.min(14, params.flutterRate));
      this.flutterLFO.frequency.linearRampToValueAtTime(this._flutterRate, now + ramp);
    }
    if (params.intensity !== undefined) {
      this._intensity = Math.max(0, Math.min(1, params.intensity));
      this.wowDepth.gain.linearRampToValueAtTime(this._intensity * 0.005, now + ramp);
      this.flutterDepth.gain.linearRampToValueAtTime(this._intensity * 0.0005, now + ramp);
    }
  }

  getParams() {
    return {
      ...super.getParams(),
      wowRate: this._wowRate, flutterRate: this._flutterRate, intensity: this._intensity
    };
  }

  dispose() {
    try { this.wowLFO.stop(); } catch (e) {}
    try { this.flutterLFO.stop(); } catch (e) {}
    try { this.dcBase.stop(); } catch (e) {}
    this.wowLFO.disconnect(); this.flutterLFO.disconnect();
    this.wowDepth.disconnect(); this.flutterDepth.disconnect();
    this.dcBase.disconnect(); this.delay.disconnect();
    super.dispose();
  }
}
