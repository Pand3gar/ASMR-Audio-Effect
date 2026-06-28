class Phaser extends BaseEffect {
  constructor(context, id) {
    super(context, id || 'phaser');
    this._rate = 0.5;
    this._depth = 0.7;
    this._stages = 6;
    this._feedback = 0.6;
    this.mix = 0.45;
    this._allpassFilters = [];
    this._buildEffectGraph();
    this._connectWetPath();
  }

  _buildEffectGraph() {
    this.lfo = this.context.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = this._rate;

    this.lfoDepth = this.context.createGain();

    this.feedbackGain = this.context.createGain();
    this.feedbackGain.gain.value = this._feedback;

    this.lfo.connect(this.lfoDepth);
    this.lfo.start();

    this._rebuildAllpassChain();
  }

  _rebuildAllpassChain() {
    // Disconnect existing chain from input
    if (this._allpassFilters.length > 0) {
      try { this.inputNode.disconnect(this._allpassFilters[0]); } catch (e) {}
      this._allpassFilters.forEach(f => { try { f.disconnect(); } catch (e) {} });
      try { this.feedbackGain.disconnect(); } catch (e) {}
    }
    this._allpassFilters = [];

    const centerFreq = 200 + this._depth * 3800;
    const lfoDepthHz = centerFreq * 0.5;
    this.lfoDepth.gain.value = lfoDepthHz;

    for (let i = 0; i < this._stages; i++) {
      const filter = this.context.createBiquadFilter();
      filter.type = 'allpass';
      filter.frequency.value = centerFreq;
      filter.Q.value = 0.5 + i * 0.1;
      this._allpassFilters.push(filter);
    }

    // Chain: input → ap[0] → ap[1] → ... → ap[N-1] → wetGain
    this.inputNode.connect(this._allpassFilters[0]);
    for (let i = 0; i < this._allpassFilters.length - 1; i++) {
      this._allpassFilters[i].connect(this._allpassFilters[i + 1]);
    }
    const last = this._allpassFilters[this._allpassFilters.length - 1];
    last.connect(this.wetGain);
    last.connect(this.feedbackGain);
    this.feedbackGain.connect(this._allpassFilters[0]);

    // LFO modulates all filter frequencies
    this._allpassFilters.forEach(f => this.lfoDepth.connect(f.frequency));
  }

  setParams(params) {
    super.setParams(params);
    const now = this.context.currentTime;
    const ramp = 0.02;

    if (params.rate !== undefined) {
      this._rate = Math.max(0.1, Math.min(8, params.rate));
      this.lfo.frequency.linearRampToValueAtTime(this._rate, now + ramp);
    }
    if (params.depth !== undefined) {
      this._depth = Math.max(0, Math.min(1, params.depth));
      const centerFreq = 200 + this._depth * 3800;
      const lfoDepthHz = centerFreq * 0.5;
      this.lfoDepth.gain.cancelScheduledValues(now);
      this.lfoDepth.gain.setValueAtTime(lfoDepthHz, now);
      this._allpassFilters.forEach(f => {
        f.frequency.cancelScheduledValues(now);
        f.frequency.setValueAtTime(centerFreq, now);
      });
    }
    if (params.stages !== undefined) {
      const s = Math.max(2, Math.min(12, Math.round(params.stages)));
      if (s !== this._stages) {
        this._stages = s;
        this._rebuildAllpassChain();
      }
    }
    if (params.feedback !== undefined) {
      this._feedback = Math.max(0, Math.min(0.95, params.feedback));
      this.feedbackGain.gain.linearRampToValueAtTime(this._feedback, now + ramp);
    }
  }

  getParams() {
    return {
      ...super.getParams(),
      rate: this._rate, depth: this._depth,
      stages: this._stages, feedback: this._feedback
    };
  }

  dispose() {
    try { this.lfo.stop(); } catch (e) {}
    this.lfo.disconnect();
    this.lfoDepth.disconnect();
    this._allpassFilters.forEach(f => { try { f.disconnect(); } catch (e) {} });
    this.feedbackGain.disconnect();
    super.dispose();
  }
}
