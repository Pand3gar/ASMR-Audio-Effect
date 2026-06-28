class ImpulseResponseGenerator {
  constructor(context) {
    this.context = context;
    this._cache = new Map();
  }

  getIR(type, decay = 2.0, options = {}) {
    const cacheKey = `${type}_${decay}_${JSON.stringify(options)}`;
    if (this._cache.has(cacheKey)) return this._cache.get(cacheKey);
    const buffer = this._generateIR(type, decay, options);
    this._cache.set(cacheKey, buffer);
    return buffer;
  }

  _generateIR(type, decay, options) {
    const sampleRate = this.context.sampleRate;
    const length = Math.floor(sampleRate * decay);
    const buffer = this.context.createBuffer(2, length, sampleRate);

    const generators = {
      'hall-large':  () => this._shapeHall(buffer, decay, { brightness: 0.7, density: 0.9 }),
      'hall-medium': () => this._shapeHall(buffer, decay, { brightness: 0.5, density: 0.7 }),
      'hall-small':  () => this._shapeHall(buffer, decay, { brightness: 0.4, density: 0.5 }),
      'room-large':  () => this._shapeRoom(buffer, decay, { size: 0.8 }),
      'room-medium': () => this._shapeRoom(buffer, decay, { size: 0.5 }),
      'room-small':  () => this._shapeRoom(buffer, decay, { size: 0.2 }),
      'plate':       () => this._shapePlate(buffer, decay),
      'cave':        () => this._shapeCave(buffer, decay),
      'cathedral':   () => this._shapeCathedral(buffer, decay),
      'tunnel':      () => this._shapeTunnel(buffer, decay),
      'bathroom':    () => this._shapeBathroom(buffer, decay),
      'underwater':  () => this._shapeUnderwater(buffer, decay),
      'space':       () => this._shapeSpace(buffer, decay),
      'metallic':    () => this._shapeMetallic(buffer, decay),
      'spring':      () => this._shapeSpring(buffer, decay)
    };

    const gen = generators[type] || generators['hall-medium'];
    gen();
    return buffer;
  }

  _fillExponentialNoise(buffer, decay, options = {}) {
    const { brightness = 0.5, density = 0.7, earlyReflections = true } = options;
    const sampleRate = buffer.sampleRate;
    const length = buffer.length;

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const decayRate = -6.908 / (decay * sampleRate);

      for (let i = 0; i < length; i++) {
        let sample = (Math.random() * 2 - 1) * Math.exp(decayRate * i);
        if (density < 1.0 && Math.random() > density) sample *= 0.1;
        data[i] = sample;
      }

      if (earlyReflections) {
        const earlyEnd = Math.floor(0.05 * sampleRate);
        const numReflections = Math.floor(5 + Math.random() * 10);
        for (let r = 0; r < numReflections; r++) {
          const pos = Math.floor(Math.random() * earlyEnd);
          const amp = 0.3 + Math.random() * 0.7;
          data[pos] += (Math.random() > 0.5 ? 1 : -1) * amp * Math.exp(decayRate * pos);
        }
      }

      if (brightness < 1.0) {
        const coeff = brightness;
        for (let i = 1; i < length; i++) {
          data[i] = data[i] * coeff + data[i - 1] * (1 - coeff);
        }
      }
    }
  }

  _shapeHall(buffer, decay, options) {
    this._fillExponentialNoise(buffer, decay, { brightness: options.brightness, density: options.density, earlyReflections: true });
  }

  _shapeRoom(buffer, decay, options) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.6 - options.size * 0.2, density: 0.8, earlyReflections: true });
  }

  _shapePlate(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.8, density: 0.95, earlyReflections: false });
  }

  _shapeCave(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.25, density: 0.4, earlyReflections: true });
    const d0 = buffer.getChannelData(0), d1 = buffer.getChannelData(1);
    const resLen = Math.floor(0.02 * buffer.sampleRate);
    for (let r = 0; r < 3; r++) {
      const offset = Math.floor((r + 1) * 0.15 * buffer.sampleRate);
      for (let i = 0; i < resLen && offset + i < buffer.length; i++) {
        d0[offset + i] += d0[i] * 0.3;
        d1[offset + i] += d1[i] * 0.3;
      }
    }
  }

  _shapeCathedral(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.35, density: 0.85, earlyReflections: true });
  }

  _shapeTunnel(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.3, density: 0.6, earlyReflections: true });
    const d0 = buffer.getChannelData(0), d1 = buffer.getChannelData(1);
    const echoDelay = Math.floor(0.03 * buffer.sampleRate);
    for (let i = echoDelay; i < buffer.length; i++) {
      d0[i] += d0[i - echoDelay] * 0.5;
      d1[i] += d1[i - echoDelay] * 0.5;
    }
  }

  _shapeBathroom(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.55, density: 0.9, earlyReflections: true });
  }

  _shapeUnderwater(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.1, density: 0.7, earlyReflections: false });
  }

  _shapeSpace(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.6, density: 0.2, earlyReflections: false });
  }

  _shapeMetallic(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.9, density: 0.95, earlyReflections: true });
    const d0 = buffer.getChannelData(0), d1 = buffer.getChannelData(1);
    for (const delay of [0.005, 0.007, 0.011]) {
      const ds = Math.floor(delay * buffer.sampleRate);
      for (let i = ds; i < buffer.length; i++) {
        d0[i] += d0[i - ds] * 0.3;
        d1[i] += d1[i - ds] * 0.3;
      }
    }
  }

  _shapeSpring(buffer, decay) {
    this._fillExponentialNoise(buffer, decay, { brightness: 0.7, density: 0.3, earlyReflections: false });
    const d0 = buffer.getChannelData(0), d1 = buffer.getChannelData(1);
    const chirpLen = Math.floor(0.1 * buffer.sampleRate);
    for (let i = 0; i < chirpLen; i++) {
      const freq = 200 + (i / chirpLen) * 2000;
      const chirp = Math.sin(2 * Math.PI * freq * i / buffer.sampleRate) * Math.exp(-3 * i / chirpLen);
      d0[i] += chirp * 0.5;
      d1[i] += chirp * 0.5;
    }
  }

  createReversedCopy(buffer) {
    const reversed = this.context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const src = buffer.getChannelData(ch);
      const dst = reversed.getChannelData(ch);
      for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
    }
    return reversed;
  }
}
