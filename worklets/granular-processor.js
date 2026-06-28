class GranularProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'grainSize', defaultValue: 100, minValue: 10, maxValue: 500, automationRate: 'k-rate' },
      { name: 'density', defaultValue: 10, minValue: 1, maxValue: 50, automationRate: 'k-rate' },
      { name: 'pitchScatter', defaultValue: 0, minValue: 0, maxValue: 1200, automationRate: 'k-rate' },
      { name: 'positionScatter', defaultValue: 0.1, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }

  constructor() {
    super();
    this._buffer = new Float32Array(sampleRate * 2); // 2s ring buffer per channel
    this._writeHead = 0;
    this._grains = [];
    this._samplesSinceLastGrain = 0;
  }

  _spawnGrain(params) {
    const grainSizeSamples = Math.floor((params.grainSize / 1000) * sampleRate);
    const scatter = params.positionScatter;
    const maxOffset = Math.floor(scatter * sampleRate * 0.5);
    const readPos = (this._writeHead - grainSizeSamples - Math.floor(Math.random() * maxOffset) + this._buffer.length) % this._buffer.length;
    const pitchRatio = Math.pow(2, (Math.random() * 2 - 1) * params.pitchScatter / 1200);
    this._grains.push({ readPos, size: grainSizeSamples, progress: 0, pitchRatio });
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length) return true;

    const blockSize = output[0].length;
    const grainSize = parameters.grainSize[0];
    const density = parameters.density[0];
    const pitchScatter = parameters.pitchScatter[0];
    const positionScatter = parameters.positionScatter[0];

    // Write to ring buffer (mono sum of inputs)
    for (let i = 0; i < blockSize; i++) {
      let sum = 0;
      for (let ch = 0; ch < input.length; ch++) sum += (input[ch][i] || 0);
      this._buffer[this._writeHead] = sum / Math.max(1, input.length);
      this._writeHead = (this._writeHead + 1) % this._buffer.length;
    }

    // Spawn grains
    const grainInterval = Math.floor(sampleRate / density);
    this._samplesSinceLastGrain += blockSize;
    while (this._samplesSinceLastGrain >= grainInterval) {
      this._spawnGrain({ grainSize, positionScatter, pitchScatter });
      this._samplesSinceLastGrain -= grainInterval;
    }

    // Render grains with Hanning window
    for (let ch = 0; ch < output.length; ch++) {
      const dst = output[ch];
      dst.fill(0);
      for (const grain of this._grains) {
        for (let i = 0; i < blockSize; i++) {
          const gIdx = grain.progress + i;
          if (gIdx >= grain.size) continue;
          const win = 0.5 * (1 - Math.cos(2 * Math.PI * gIdx / grain.size));
          const readIdx = Math.floor(grain.readPos + gIdx * grain.pitchRatio) % this._buffer.length;
          dst[i] += this._buffer[(readIdx + this._buffer.length) % this._buffer.length] * win;
        }
      }
    }

    // Advance and cull finished grains
    for (const grain of this._grains) grain.progress += blockSize;
    this._grains = this._grains.filter(g => g.progress < g.size);

    return true;
  }
}

registerProcessor('granular-processor', GranularProcessor);
