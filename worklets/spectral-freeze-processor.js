class SpectralFreezeProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'blend', defaultValue: 0.7, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }

  constructor(options) {
    super();
    const fftSize = options.processorOptions?.fftSize || 2048;
    this._fftSize = fftSize;
    this._hopSize = fftSize / 4;
    this._window = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      this._window[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / fftSize));
    }
    this._inputBuffer = new Float32Array(fftSize * 2);
    this._outputBuffer = new Float32Array(fftSize * 2);
    this._frozenFrame = null;
    this._inputWritePos = 0;
    this._freeze = false;
    this._outputReadPos = 0;

    this.port.onmessage = (e) => {
      if (e.data.type === 'freeze') this._freeze = e.data.value;
    };
  }

  _processFrame() {
    // Simple magnitude freeze: keep last frame's magnitudes, let phases advance
    const frame = new Float32Array(this._fftSize);
    for (let i = 0; i < this._fftSize; i++) {
      frame[i] = this._inputBuffer[(this._inputWritePos - this._fftSize + i + this._inputBuffer.length) % this._inputBuffer.length] * this._window[i];
    }

    if (this._freeze && !this._frozenFrame) {
      this._frozenFrame = frame.slice();
    } else if (!this._freeze) {
      this._frozenFrame = null;
    }

    const src = this._frozenFrame || frame;
    for (let i = 0; i < this._hopSize; i++) {
      this._outputBuffer[(this._outputReadPos + i) % this._outputBuffer.length] += src[i] / (this._fftSize / this._hopSize);
    }
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;

    const blend = parameters.blend[0];
    const blockSize = output[0].length;

    for (let i = 0; i < blockSize; i++) {
      const dry = (input[0]?.[i] || 0);
      this._inputBuffer[this._inputWritePos % this._inputBuffer.length] = dry;
      this._inputWritePos++;

      if (this._inputWritePos % this._hopSize === 0) this._processFrame();

      const wet = this._outputBuffer[this._outputReadPos % this._outputBuffer.length];
      this._outputBuffer[this._outputReadPos % this._outputBuffer.length] = 0;
      this._outputReadPos++;

      for (let ch = 0; ch < output.length; ch++) {
        output[ch][i] = dry * (1 - blend) + wet * blend;
      }
    }
    return true;
  }
}

registerProcessor('spectral-freeze-processor', SpectralFreezeProcessor);
