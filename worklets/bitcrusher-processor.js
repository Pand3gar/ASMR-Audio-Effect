class BitcrusherProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bitDepth', defaultValue: 8, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
      { name: 'sampleRateDivisor', defaultValue: 4, minValue: 1, maxValue: 40, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this._sampleCount = 0;
    this._held = new Float32Array(8); // up to 8 channels
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;

    const bitDepth = parameters.bitDepth[0];
    const divisor = Math.max(1, Math.floor(parameters.sampleRateDivisor[0]));
    const levels = Math.pow(2, bitDepth);
    const step = 2 / levels;
    const blockSize = output[0].length;

    for (let i = 0; i < blockSize; i++) {
      if (this._sampleCount % divisor === 0) {
        for (let ch = 0; ch < output.length; ch++) {
          const sample = (input[ch] || input[0])[i] || 0;
          this._held[ch] = Math.round(sample / step) * step;
        }
      }
      for (let ch = 0; ch < output.length; ch++) {
        output[ch][i] = this._held[ch];
      }
      this._sampleCount++;
    }

    return true;
  }
}

registerProcessor('bitcrusher-processor', BitcrusherProcessor);
