class Chorus extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'chorus');
    this._rate = 1.5;
    this._depth = 8;    // ms
    this._voices = 3;
    this.mix = 0.5;
    this._voiceNodes = [];
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.chorusSum = this.context.createGain();
    this.chorusSum.gain.value = 0.5;
    this.chorusSum.connect(this.wetGain);
    this._buildVoices(this._voices);
  }

  _buildVoices(numVoices) {
    this._voiceNodes.forEach(v => {
      try { v.lfo.stop(); v.base.stop(); } catch (e) {}
      try {
        v.delay.disconnect(); v.lfo.disconnect();
        v.lfoDepth.disconnect(); v.base.disconnect();
      } catch (e) {}
    });
    this._voiceNodes = [];

    const depthSec = this._depth / 1000;
    const baseDelay = 0.02;

    for (let i = 0; i < numVoices; i++) {
      const delay = this.context.createDelay(0.05);
      const lfo = this.context.createOscillator();
      const lfoDepth = this.context.createGain();
      const base = this.context.createConstantSource();

      // Slight rate variation per voice for natural spreading
      lfo.type = 'sine';
      lfo.frequency.value = this._rate * (1 + i * 0.05);
      lfoDepth.gain.value = depthSec;
      base.offset.value = baseDelay;

      base.connect(delay.delayTime);
      lfo.connect(lfoDepth);
      lfoDepth.connect(delay.delayTime);
      this.inputNode.connect(delay);
      delay.connect(this.chorusSum);

      lfo.start();
      base.start();

      this._voiceNodes.push({ delay, lfo, lfoDepth, base });
    }
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;

    if (params.rate !== undefined) {
      this._rate = Math.max(0.1, Math.min(10, params.rate));
      this._voiceNodes.forEach((v, i) => {
        v.lfo.frequency.linearRampToValueAtTime(this._rate * (1 + i * 0.05), now + ramp);
      });
    }
    if (params.depth !== undefined) {
      this._depth = Math.max(0, Math.min(20, params.depth));
      const depthSec = this._depth / 1000;
      this._voiceNodes.forEach(v => {
        v.lfoDepth.gain.linearRampToValueAtTime(depthSec, now + ramp);
      });
    }
    if (params.voices !== undefined) {
      const v = Math.max(1, Math.min(4, Math.round(params.voices)));
      if (v !== this._voices) {
        this._voices = v;
        this._buildVoices(v);
      }
    }
  }

  getParams() {
    return { ...super.getParams(), rate: this._rate, depth: this._depth, voices: this._voices };
  }

  dispose() {
    this._voiceNodes.forEach(v => {
      try { v.lfo.stop(); v.base.stop(); } catch (e) {}
      try { v.delay.disconnect(); v.lfo.disconnect(); v.lfoDepth.disconnect(); v.base.disconnect(); } catch (e) {}
    });
    this.chorusSum.disconnect();
    super.dispose();
  }
}
