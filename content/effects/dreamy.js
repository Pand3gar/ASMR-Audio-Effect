class Dreamy extends BaseEffect {
  constructor(context, id, irGenerator) {
    super(context, id || 'dreamy');
    this._intensity = 0.6;
    this.mix = 0.5;
    this._irGenerator = irGenerator;
    this._chorusVoices = [];
    this._connectWetPath();
    // Convolver + chorus oscillators are built on first enable — see _buildWet.
  }

  _buildWet() {
    // Reverb branch
    this.convolver = this.context.createConvolver();
    this.reverbGain = this.context.createGain();
    this.reverbGain.gain.value = 0.5;

    // Chorus branch
    this.chorusSum = this.context.createGain();
    this.chorusSum.gain.value = 0.4;

    // Mix bus (normalised to ~1.0 with 3 inputs)
    this.wetSum = this.context.createGain();
    this.wetSum.gain.value = 0.5;

    // Direct signal path (slightly dimmed)
    this.directGain = this.context.createGain();
    this.directGain.gain.value = 0.3;

    this.inputNode.connect(this.convolver);
    this.convolver.connect(this.reverbGain);
    this.reverbGain.connect(this.wetSum);

    this.inputNode.connect(this.directGain);
    this.directGain.connect(this.wetSum);

    this.wetSum.connect(this.wetGain);

    this._buildChorusVoices(2);
    this._applyIntensity();
  }

  _teardownWet() {
    this._stopChorusVoices();
    try { this.inputNode.disconnect(this.convolver); } catch (e) {}
    try { this.inputNode.disconnect(this.directGain); } catch (e) {}
    try { this.convolver.disconnect(); } catch (e) {}
    try { this.reverbGain.disconnect(); } catch (e) {}
    try { this.chorusSum.disconnect(); } catch (e) {}
    try { this.wetSum.disconnect(); } catch (e) {}
    try { this.directGain.disconnect(); } catch (e) {}
    this.convolver = null;
    this.reverbGain = null;
    this.chorusSum = null;
    this.wetSum = null;
    this.directGain = null;
  }

  _stopChorusVoices() {
    this._chorusVoices.forEach(v => {
      try { v.lfo.stop(); v.base.stop(); } catch (e) {}
      try { v.delay.disconnect(); v.lfo.disconnect(); v.depth.disconnect(); v.base.disconnect(); } catch (e) {}
    });
    this._chorusVoices = [];
  }

  _buildChorusVoices(numVoices) {
    this._stopChorusVoices();

    for (let i = 0; i < numVoices; i++) {
      const delay = this.context.createDelay(0.05);
      const lfo = this.context.createOscillator();
      const depth = this.context.createGain();
      const base = this.context.createConstantSource();

      lfo.type = 'sine';
      lfo.frequency.value = 0.5 + i * 0.3;
      depth.gain.value = 0.008;
      base.offset.value = 0.02;

      base.connect(delay.delayTime);
      lfo.connect(depth);
      depth.connect(delay.delayTime);
      this.inputNode.connect(delay);
      delay.connect(this.chorusSum);

      lfo.start();
      base.start();
      this._chorusVoices.push({ delay, lfo, depth, base });
    }

    this.chorusSum.connect(this.wetSum);
  }

  _applyIntensity() {
    const t = this._intensity;
    this._decay = 1.5 + t * 3.5;
    if (!this.convolver) return;   // not built yet — values applied on _buildWet

    const chorusDepthSec = (0.003 + t * 0.012);
    this._chorusVoices.forEach((v, i) => {
      v.lfo.frequency.value = (0.3 + t * 0.9) * (1 + i * 0.3);
      v.depth.gain.value = chorusDepthSec;
    });

    this._updateIR();
  }

  _updateIR() {
    if (!this._irGenerator || !this.convolver) return;
    const ir = this._irGenerator.getIR('hall-large', this._decay || 2.5);
    if (ir) this.convolver.buffer = ir;
  }

  setParams(params) {
    super.setParams(params);
    if (params.intensity !== undefined) {
      this._intensity = Math.max(0, Math.min(1, params.intensity));
      this._applyIntensity();
    }
  }

  getParams() {
    return { ...super.getParams(), intensity: this._intensity };
  }

  dispose() {
    this._stopChorusVoices();
    try { this.convolver?.disconnect(); } catch (e) {}
    try { this.reverbGain?.disconnect(); } catch (e) {}
    try { this.chorusSum?.disconnect(); } catch (e) {}
    try { this.wetSum?.disconnect(); } catch (e) {}
    try { this.directGain?.disconnect(); } catch (e) {}
    super.dispose();
  }
}
