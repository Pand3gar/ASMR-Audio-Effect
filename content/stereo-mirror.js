'use strict';

class StereoMirror {
  constructor(context) {
    this.context = context;
    this.enabled = false;
    this.mode = 'off';
    this.sourceEar = 'L'; // 'L', 'R', 'both'

    this.inputNode = context.createGain();
    this.outputNode = context.createGain();
    this.splitter = context.createChannelSplitter(2);
    this.merger = context.createChannelMerger(2);

    this._mirrorGain = 0.8;
    this._mirrorDelay = 0.02;
    this._mirrorPitch = 0;
    this._crossfeedAmount = 0.3;

    this._modeNodes = [];

    this._wirePassThrough();
  }

  _wirePassThrough() {
    this._disconnectModeNodes();
    this.inputNode.disconnect();
    this.inputNode.connect(this.splitter);
    this.splitter.connect(this.merger, 0, 0);
    this.splitter.connect(this.merger, 1, 1);
    this.merger.connect(this.outputNode);
  }

  _disconnectModeNodes() {
    for (const node of this._modeNodes) {
      try { node.disconnect(); } catch (e) {}
    }
    this._modeNodes = [];
    try { this.splitter.disconnect(); } catch (e) {}
    try { this.merger.disconnect(); } catch (e) {}
    try { this.inputNode.disconnect(); } catch (e) {}
  }

  setParams(params) {
    if (params.enabled !== undefined) this.enabled = params.enabled;
    if (params.mode !== undefined) this.mode = params.mode;
    if (params.sourceEar !== undefined) this.sourceEar = params.sourceEar;
    if (params.mirrorGain !== undefined) this._mirrorGain = params.mirrorGain;
    if (params.mirrorDelay !== undefined) this._mirrorDelay = params.mirrorDelay;
    if (params.mirrorPitch !== undefined) this._mirrorPitch = params.mirrorPitch;
    if (params.crossfeedAmount !== undefined) this._crossfeedAmount = params.crossfeedAmount;

    if (!this.enabled || this.mode === 'off') {
      this._wirePassThrough();
      return;
    }

    this._applyMode();
  }

  _applyMode() {
    this._disconnectModeNodes();
    this.inputNode.connect(this.splitter);

    switch (this.mode) {
      case 'perfect':    this._wirePerfectMirror(); break;
      case 'delayed':    this._wireDelayedMirror(); break;
      case 'ghost':      this._wireGhostTwin(); break;
      case 'reverbTwin': this._wireReverbTwin(); break;
      case 'crossfeed':  this._wireCrossfeed(); break;
      case 'haas':       this._wireHaas(); break;
      case 'binaural':   this._wireBinauralEnhancer(); break;
      default:           this._wirePassThrough(); return;
    }

    this.merger.connect(this.outputNode);
  }

  _wirePerfectMirror() {
    const gainL = this.context.createGain();
    const gainR = this.context.createGain();
    gainL.gain.value = 0.5;
    gainR.gain.value = 0.5;

    this.splitter.connect(gainL, 0);
    this.splitter.connect(gainR, 1);

    const sumL = this.context.createGain();
    const sumR = this.context.createGain();

    gainL.connect(sumL);
    gainR.connect(sumL);
    gainL.connect(sumR);
    gainR.connect(sumR);

    sumL.connect(this.merger, 0, 0);
    sumR.connect(this.merger, 0, 1);

    this._modeNodes.push(gainL, gainR, sumL, sumR);
  }

  _wireDelayedMirror() {
    const g = this._mirrorGain;

    if (this.sourceEar === 'both') {
      // Both channels mirror each other: each = (1-g)*self + g*other(delayed)
      const dL = this.context.createDelay(0.1); dL.delayTime.value = this._mirrorDelay;
      const dR = this.context.createDelay(0.1); dR.delayTime.value = this._mirrorDelay;
      const gLR = this.context.createGain(); gLR.gain.value = g;
      const gRL = this.context.createGain(); gRL.gain.value = g;
      const dirL = this.context.createGain(); dirL.gain.value = 1 - g;
      const dirR = this.context.createGain(); dirR.gain.value = 1 - g;
      this.splitter.connect(dirL, 0); dirL.connect(this.merger, 0, 0);
      this.splitter.connect(dirR, 1); dirR.connect(this.merger, 0, 1);
      this.splitter.connect(dL, 0); dL.connect(gLR); gLR.connect(this.merger, 0, 1);
      this.splitter.connect(dR, 1); dR.connect(gRL); gRL.connect(this.merger, 0, 0);
      this._modeNodes.push(dL, dR, gLR, gRL, dirL, dirR);
      return;
    }

    const delay = this.context.createDelay(0.1);
    delay.delayTime.value = this._mirrorDelay;
    const mirrorGain = this.context.createGain();
    mirrorGain.gain.value = g;
    const srcCh = this.sourceEar === 'R' ? 1 : 0;
    const dstCh = this.sourceEar === 'R' ? 0 : 1;
    this.splitter.connect(this.merger, srcCh, srcCh);
    this.splitter.connect(delay, srcCh);
    delay.connect(mirrorGain);
    mirrorGain.connect(this.merger, 0, dstCh);
    const targetPassthrough = this.context.createGain();
    targetPassthrough.gain.value = 1 - g;
    this.splitter.connect(targetPassthrough, dstCh);
    targetPassthrough.connect(this.merger, 0, dstCh);
    this._modeNodes.push(delay, mirrorGain, targetPassthrough);
  }

  _wireGhostTwin() {
    const ghostGain = this._mirrorGain * 0.6;

    if (this.sourceEar === 'both') {
      const dL = this.context.createDelay(0.05); dL.delayTime.value = 0.015;
      const dR = this.context.createDelay(0.05); dR.delayTime.value = 0.015;
      const gLR = this.context.createGain(); gLR.gain.value = ghostGain;
      const gRL = this.context.createGain(); gRL.gain.value = ghostGain;
      const dirL = this.context.createGain(); dirL.gain.value = 1.0;
      const dirR = this.context.createGain(); dirR.gain.value = 1.0;
      this.splitter.connect(dirL, 0); dirL.connect(this.merger, 0, 0);
      this.splitter.connect(dirR, 1); dirR.connect(this.merger, 0, 1);
      this.splitter.connect(dL, 0); dL.connect(gLR); gLR.connect(this.merger, 0, 1);
      this.splitter.connect(dR, 1); dR.connect(gRL); gRL.connect(this.merger, 0, 0);
      this._modeNodes.push(dL, dR, gLR, gRL, dirL, dirR);
      return;
    }

    const mirrorGain = this.context.createGain();
    mirrorGain.gain.value = ghostGain;
    const delay = this.context.createDelay(0.05);
    delay.delayTime.value = 0.015;
    const srcCh = this.sourceEar === 'R' ? 1 : 0;
    const dstCh = this.sourceEar === 'R' ? 0 : 1;
    this.splitter.connect(this.merger, srcCh, srcCh);
    this.splitter.connect(delay, srcCh);
    delay.connect(mirrorGain);
    mirrorGain.connect(this.merger, 0, dstCh);
    const origGain = this.context.createGain();
    origGain.gain.value = 0.4;
    this.splitter.connect(origGain, dstCh);
    origGain.connect(this.merger, 0, dstCh);
    this._modeNodes.push(mirrorGain, delay, origGain);
  }

  _wireReverbTwin() {
    const irGen = new ImpulseResponseGenerator(this.context);
    const irBuffer = irGen.getIR('room-small', 1.0);

    if (this.sourceEar === 'both') {
      const convLR = this.context.createConvolver(); convLR.buffer = irBuffer;
      const convRL = this.context.createConvolver(); convRL.buffer = irBuffer;
      const gLR = this.context.createGain(); gLR.gain.value = this._mirrorGain;
      const gRL = this.context.createGain(); gRL.gain.value = this._mirrorGain;
      const dirL = this.context.createGain(); dirL.gain.value = 1.0;
      const dirR = this.context.createGain(); dirR.gain.value = 1.0;
      this.splitter.connect(dirL, 0); dirL.connect(this.merger, 0, 0);
      this.splitter.connect(dirR, 1); dirR.connect(this.merger, 0, 1);
      this.splitter.connect(convLR, 0); convLR.connect(gLR); gLR.connect(this.merger, 0, 1);
      this.splitter.connect(convRL, 1); convRL.connect(gRL); gRL.connect(this.merger, 0, 0);
      this._modeNodes.push(convLR, convRL, gLR, gRL, dirL, dirR);
      return;
    }

    const convolver = this.context.createConvolver();
    convolver.buffer = irBuffer;
    const mirrorGain = this.context.createGain();
    mirrorGain.gain.value = this._mirrorGain;
    const srcCh = this.sourceEar === 'R' ? 1 : 0;
    const dstCh = this.sourceEar === 'R' ? 0 : 1;
    this.splitter.connect(this.merger, srcCh, srcCh);
    this.splitter.connect(convolver, srcCh);
    convolver.connect(mirrorGain);
    mirrorGain.connect(this.merger, 0, dstCh);
    const origGain = this.context.createGain();
    origGain.gain.value = 0.3;
    this.splitter.connect(origGain, dstCh);
    origGain.connect(this.merger, 0, dstCh);
    this._modeNodes.push(convolver, mirrorGain, origGain);
  }

  _wireCrossfeed() {
    const crossAmount = this._crossfeedAmount;

    const directL = this.context.createGain();
    directL.gain.value = 1.0;
    const bleedRL = this.context.createGain();
    bleedRL.gain.value = crossAmount;

    const directR = this.context.createGain();
    directR.gain.value = 1.0;
    const bleedLR = this.context.createGain();
    bleedLR.gain.value = crossAmount;

    const lpL = this.context.createBiquadFilter();
    lpL.type = 'lowpass';
    lpL.frequency.value = 1500;
    const lpR = this.context.createBiquadFilter();
    lpR.type = 'lowpass';
    lpR.frequency.value = 1500;

    this.splitter.connect(directL, 0);
    directL.connect(this.merger, 0, 0);

    this.splitter.connect(directR, 1);
    directR.connect(this.merger, 0, 1);

    this.splitter.connect(lpL, 1);
    lpL.connect(bleedRL);
    bleedRL.connect(this.merger, 0, 0);

    this.splitter.connect(lpR, 0);
    lpR.connect(bleedLR);
    bleedLR.connect(this.merger, 0, 1);

    this._modeNodes.push(directL, directR, bleedRL, bleedLR, lpL, lpR);
  }

  _wireHaas() {
    const delay = this.context.createDelay(0.05);
    delay.delayTime.value = Math.max(0.0001, Math.min(0.04, this._mirrorDelay));

    // 'both' treated as 'L' — Haas requires asymmetry to work
    const delayedCh = this.sourceEar === 'R' ? 1 : 0;
    const directCh = this.sourceEar === 'R' ? 0 : 1;

    this.splitter.connect(this.merger, directCh, directCh);

    this.splitter.connect(delay, delayedCh);
    delay.connect(this.merger, 0, delayedCh);

    this._modeNodes.push(delay);
  }

  _wireBinauralEnhancer() {
    const eqL = this.context.createBiquadFilter();
    eqL.type = 'peaking';
    eqL.frequency.value = 3000;
    eqL.gain.value = 2.0;
    eqL.Q.value = 1.0;

    const eqR = this.context.createBiquadFilter();
    eqR.type = 'peaking';
    eqR.frequency.value = 4500;
    eqR.gain.value = 2.0;
    eqR.Q.value = 1.0;

    const delayR = this.context.createDelay(0.001);
    delayR.delayTime.value = 0.0002;

    const gainL = this.context.createGain();
    gainL.gain.value = 1.1;
    const gainR = this.context.createGain();
    gainR.gain.value = 1.1;

    this.splitter.connect(eqL, 0);
    eqL.connect(gainL);
    gainL.connect(this.merger, 0, 0);

    this.splitter.connect(eqR, 1);
    eqR.connect(delayR);
    delayR.connect(gainR);
    gainR.connect(this.merger, 0, 1);

    this._modeNodes.push(eqL, eqR, delayR, gainL, gainR);
  }

  getParams() {
    return {
      enabled: this.enabled,
      mode: this.mode,
      sourceEar: this.sourceEar,
      mirrorGain: this._mirrorGain,
      mirrorDelay: this._mirrorDelay,
      mirrorPitch: this._mirrorPitch,
      crossfeedAmount: this._crossfeedAmount
    };
  }

  dispose() {
    this._disconnectModeNodes();
    try { this.inputNode.disconnect(); } catch (e) {}
    try { this.outputNode.disconnect(); } catch (e) {}
  }
}
