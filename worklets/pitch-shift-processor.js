class PitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'shift', defaultValue: 0, minValue: -2400, maxValue: 2400, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this._bufferSize = sampleRate * 2; // 2s ring buffer
    this._buffer = new Float32Array(this._bufferSize);
    this._writeHead = 0;
    // Two playback heads for overlap-add
    this._readHead = [0, 0];
    this._grainSize = 2048;
    this._hopSize = 512;
    this._windowPhase = [0, 0.5]; // phase offset between heads
    this._outputAccum = new Float32Array(this._bufferSize);
    this._outRead = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;

    const shift = parameters.shift[0];
    const pitchRatio = Math.pow(2, shift / 1200);
    const blockSize = output[0].length;
    const gs = this._grainSize;

    // Write input to ring buffer
    for (let i = 0; i < blockSize; i++) {
      this._buffer[this._writeHead] = input[0]?.[i] || 0;
      this._writeHead = (this._writeHead + 1) % this._bufferSize;
    }

    // Overlap-add with two interleaved grains
    for (let ch = 0; ch < output.length; ch++) {
      const dst = output[ch];
      dst.fill(0);
    }

    for (let h = 0; h < 2; h++) {
      let rh = this._readHead[h];
      let wp = this._windowPhase[h];

      for (let i = 0; i < blockSize; i++) {
        const win = 0.5 * (1 - Math.cos(2 * Math.PI * wp));
        const ri = Math.floor(rh) % this._bufferSize;
        const sample = this._buffer[(ri + this._bufferSize) % this._bufferSize];

        for (let ch = 0; ch < output.length; ch++) {
          output[ch][i] += sample * win * 0.5;
        }

        rh += pitchRatio;
        wp += 1 / gs;
        if (wp >= 1) {
          wp -= 1;
          rh = this._writeHead - gs / 2 + (h * gs / 2);
        }
      }

      this._readHead[h] = rh % this._bufferSize;
      this._windowPhase[h] = wp;
    }

    return true;
  }
}

registerProcessor('pitch-shift-processor', PitchShiftProcessor);
