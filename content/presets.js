'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Preset Engine
// ─────────────────────────────────────────────────────────────────────────────

class PresetEngine {
  constructor(effectChain) {
    this.effectChain = effectChain;
    this.currentPresetId = null;
    this._dirtyParams = {};
  }

  applyPreset(presetId) {
    const preset = PRESETS.find(p => p.id === presetId);
    if (!preset) {
      console.warn('[ASMR-FX] Unknown preset:', presetId);
      return false;
    }
    this.currentPresetId = presetId;
    this._dirtyParams = {};
    this.effectChain.applyPreset(preset);
    return true;
  }

  trackDirtyParam(effectId, paramName, value) {
    if (!this._dirtyParams[effectId]) this._dirtyParams[effectId] = {};
    this._dirtyParams[effectId][paramName] = value;
  }

  isDirty() {
    return Object.keys(this._dirtyParams).length > 0;
  }

  resetToPreset() {
    if (this.currentPresetId) this.applyPreset(this.currentPresetId);
  }

  getPresetsGrouped() {
    const grouped = {};
    for (const preset of PRESETS) {
      if (!grouped[preset.category]) grouped[preset.category] = [];
      grouped[preset.category].push({ id: preset.id, name: preset.name, description: preset.description });
    }
    return grouped;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Preset Data (30 presets)
// ─────────────────────────────────────────────────────────────────────────────

const PRESETS = [

  // ══════════════════════════════════════
  // NATURAL
  // ══════════════════════════════════════

  {
    id: 'underwater',
    name: 'Underwater',
    category: 'natural',
    description: 'Muffled, submerged sound with deep low-frequency rumble',
    effects: {
      lowpass:   { enabled: true, mix: 1.0,  frequency: 600,  Q: 1.5 },
      reverb:    { enabled: true, mix: 0.45, irType: 'underwater', decay: 3.0, preDelay: 0.02 },
      chorus:    { enabled: true, mix: 0.25, rate: 0.3,  depth: 8.0, voices: 2 },
      bassBoost: { enabled: true, mix: 1.0,  frequency: 120, gain: 8.0 },
      tremolo:   { enabled: true, mix: 0.6,  rate: 0.5,  depth: 0.15 }
    }
  },

  {
    id: 'cave',
    name: 'Cave',
    category: 'natural',
    description: 'Dark, resonant cave with long echoing reflections',
    effects: {
      reverb:    { enabled: true, mix: 0.55, irType: 'cave', decay: 4.5, preDelay: 0.03 },
      echo:      { enabled: true, mix: 0.3,  delayTime: 0.35, feedback: 0.5 },
      lowpass:   { enabled: true, mix: 1.0,  frequency: 3500, Q: 0.8 },
      bassBoost: { enabled: true, mix: 1.0,  frequency: 100, gain: 5.0 }
    }
  },

  {
    id: 'forest',
    name: 'Forest',
    category: 'natural',
    description: 'Open-air ambience with subtle natural reflections',
    effects: {
      reverb:        { enabled: true, mix: 0.2,  irType: 'room-large', decay: 1.5, preDelay: 0.015 },
      highpass:      { enabled: true, mix: 1.0,  frequency: 80, Q: 0.7 },
      echo:          { enabled: true, mix: 0.15, delayTime: 0.12, feedback: 0.2 },
      chorus:        { enabled: true, mix: 0.1,  rate: 0.2, depth: 3.0, voices: 1 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.4 }
    }
  },

  {
    id: 'desert',
    name: 'Desert',
    category: 'natural',
    description: 'Dry, open expanse with minimal reflections and wind-like shimmer',
    effects: {
      reverb:        { enabled: true, mix: 0.1,  irType: 'room-large', decay: 0.8, preDelay: 0.04 },
      highpass:      { enabled: true, mix: 1.0,  frequency: 200, Q: 0.5 },
      echo:          { enabled: true, mix: 0.2,  delayTime: 0.6, feedback: 0.15 },
      tremolo:       { enabled: true, mix: 0.3,  rate: 0.15, depth: 0.1 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.6 }
    }
  },

  {
    id: 'volcanic',
    name: 'Volcanic',
    category: 'natural',
    description: 'Rumbling sub-bass with crackling distortion and dark reverb',
    effects: {
      reverb:     { enabled: true, mix: 0.4,  irType: 'cave', decay: 3.0, preDelay: 0.02 },
      bassBoost:  { enabled: true, mix: 1.0,  frequency: 80, gain: 14.0 },
      bitcrusher: { enabled: true, mix: 0.2,  bitDepth: 10, sampleRateDivisor: 2 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 2500, Q: 2.0 },
      tremolo:    { enabled: true, mix: 0.5,  rate: 2.0, depth: 0.3 },
      compressor: { enabled: true, mix: 1.0,  threshold: -18, knee: 10, ratio: 8, attack: 0.01, release: 0.2 }
    }
  },

  {
    id: 'foggy-moor',
    name: 'Foggy Moor',
    category: 'natural',
    description: 'Thick, muted atmosphere with ghostly distant echoes',
    effects: {
      reverb:        { enabled: true, mix: 0.5,  irType: 'hall-large', decay: 4.0, preDelay: 0.05 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 1800, Q: 0.6 },
      echo:          { enabled: true, mix: 0.25, delayTime: 0.45, feedback: 0.35 },
      chorus:        { enabled: true, mix: 0.15, rate: 0.15, depth: 5.0, voices: 2 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.3 }
    }
  },

  {
    id: 'tropical-beach',
    name: 'Tropical Beach',
    category: 'natural',
    description: 'Bright, open ambience with gentle wave-like modulation',
    effects: {
      reverb:        { enabled: true, mix: 0.2,  irType: 'room-large', decay: 1.2, preDelay: 0.01 },
      highpass:      { enabled: true, mix: 1.0,  frequency: 60, Q: 0.5 },
      trebleBoost:   { enabled: true, mix: 1.0,  frequency: 6000, gain: 3.0 },
      chorus:        { enabled: true, mix: 0.15, rate: 0.3, depth: 4.0, voices: 2 },
      tremolo:       { enabled: true, mix: 0.25, rate: 0.2, depth: 0.08 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.5 }
    }
  },

  // ══════════════════════════════════════
  // ARCHITECTURE
  // ══════════════════════════════════════

  {
    id: 'cathedral',
    name: 'Cathedral',
    category: 'architecture',
    description: 'Massive reverberant space with long, lush decay',
    effects: {
      reverb:        { enabled: true, mix: 0.6,  irType: 'cathedral', decay: 6.0, preDelay: 0.04 },
      echo:          { enabled: true, mix: 0.15, delayTime: 0.25, feedback: 0.3 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 8000, Q: 0.5 },
      bassBoost:     { enabled: true, mix: 1.0,  frequency: 150, gain: 3.0 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.5 }
    }
  },

  {
    id: 'ancient-ruins',
    name: 'Ancient Ruins',
    category: 'architecture',
    description: 'Broken stone walls with irregular reflections and wind',
    effects: {
      reverb:        { enabled: true, mix: 0.45, irType: 'cave', decay: 3.5, preDelay: 0.035 },
      echo:          { enabled: true, mix: 0.25, delayTime: 0.4, feedback: 0.25 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 5000, Q: 0.7 },
      tremolo:       { enabled: true, mix: 0.2,  rate: 0.1, depth: 0.05 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.3 }
    }
  },

  {
    id: 'subway-tunnel',
    name: 'Subway Tunnel',
    category: 'architecture',
    description: 'Hard, cylindrical reflections with metallic resonance',
    effects: {
      reverb:     { enabled: true, mix: 0.4,  irType: 'tunnel', decay: 2.5, preDelay: 0.01 },
      echo:       { enabled: true, mix: 0.3,  delayTime: 0.08, feedback: 0.6 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 6000, Q: 1.5 },
      bassBoost:  { enabled: true, mix: 1.0,  frequency: 200, gain: 4.0 },
      compressor: { enabled: true, mix: 1.0,  threshold: -20, knee: 15, ratio: 6, attack: 0.005, release: 0.15 }
    }
  },

  {
    id: 'tiny-room',
    name: 'Tiny Room',
    category: 'architecture',
    description: 'Tight, close reflections — like a closet or phone booth',
    effects: {
      reverb:     { enabled: true, mix: 0.5,  irType: 'room-small', decay: 0.4, preDelay: 0.002 },
      echo:       { enabled: true, mix: 0.2,  delayTime: 0.02, feedback: 0.4 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 7000, Q: 1.0 },
      compressor: { enabled: true, mix: 1.0,  threshold: -15, knee: 10, ratio: 4, attack: 0.003, release: 0.1 }
    }
  },

  {
    id: 'empty-warehouse',
    name: 'Empty Warehouse',
    category: 'architecture',
    description: 'Large open industrial space with long flutter echoes',
    effects: {
      reverb:        { enabled: true, mix: 0.5,  irType: 'hall-large', decay: 4.0, preDelay: 0.03 },
      echo:          { enabled: true, mix: 0.3,  delayTime: 0.15, feedback: 0.45 },
      highpass:      { enabled: true, mix: 1.0,  frequency: 100, Q: 0.5 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.7 }
    }
  },

  {
    id: 'concert-hall',
    name: 'Concert Hall',
    category: 'architecture',
    description: 'Rich, balanced acoustics designed for music',
    effects: {
      reverb:        { enabled: true, mix: 0.45, irType: 'hall-large', decay: 2.5, preDelay: 0.02 },
      trebleBoost:   { enabled: true, mix: 1.0,  frequency: 8000, gain: 2.0 },
      bassBoost:     { enabled: true, mix: 1.0,  frequency: 150, gain: 2.0 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.4 },
      compressor:    { enabled: true, mix: 0.5,  threshold: -30, knee: 20, ratio: 3, attack: 0.01, release: 0.3 }
    }
  },

  {
    id: 'bathroom',
    name: 'Bathroom',
    category: 'architecture',
    description: 'Bright, tiled reverb with prominent early reflections',
    effects: {
      reverb:      { enabled: true, mix: 0.55, irType: 'bathroom', decay: 1.0, preDelay: 0.003 },
      trebleBoost: { enabled: true, mix: 1.0,  frequency: 5000, gain: 5.0 },
      echo:        { enabled: true, mix: 0.15, delayTime: 0.015, feedback: 0.5 }
    }
  },

  {
    id: 'graveyard',
    name: 'Graveyard',
    category: 'architecture',
    description: 'Open-air with eerie, sparse long-delayed echoes',
    effects: {
      reverb:        { enabled: true, mix: 0.3,  irType: 'hall-medium', decay: 2.0, preDelay: 0.04 },
      echo:          { enabled: true, mix: 0.3,  delayTime: 0.5, feedback: 0.3 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 4000, Q: 0.6 },
      tremolo:       { enabled: true, mix: 0.3,  rate: 0.08, depth: 0.1 },
      reverseReverb: { enabled: true, mix: 0.15, irType: 'hall-medium', decay: 1.5, preDelay: 0.08 }
    }
  },

  // ══════════════════════════════════════
  // SPACE / SCI-FI
  // ══════════════════════════════════════

  {
    id: 'deep-space',
    name: 'Deep Space',
    category: 'space',
    description: 'Vast, empty void with infinite-feeling sparse echoes',
    effects: {
      reverb:        { enabled: true, mix: 0.6,  irType: 'space', decay: 8.0, preDelay: 0.06 },
      echo:          { enabled: true, mix: 0.4,  delayTime: 1.2, feedback: 0.5 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 3000, Q: 0.3 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 2.0 },
      tremolo:       { enabled: true, mix: 0.3,  rate: 0.05, depth: 0.12 }
    }
  },

  {
    id: 'alien-planet',
    name: 'Alien Planet',
    category: 'space',
    description: 'Strange resonances and metallic atmospheric shimmer',
    effects: {
      reverb:     { enabled: true, mix: 0.4,  irType: 'metallic', decay: 3.0, preDelay: 0.03 },
      phaser:     { enabled: true, mix: 0.35, rate: 0.3, depth: 0.8, stages: 8, feedback: 0.7 },
      pitchShift: { enabled: true, mix: 0.3,  shift: -150 },
      echo:       { enabled: true, mix: 0.25, delayTime: 0.35, feedback: 0.4 },
      flanger:    { enabled: true, mix: 0.2,  rate: 0.15, depth: 4.0, feedback: 0.6 }
    }
  },

  {
    id: 'spaceship',
    name: 'Spaceship',
    category: 'space',
    description: 'Tight metallic interior with hum and mechanical resonance',
    effects: {
      reverb:     { enabled: true, mix: 0.35, irType: 'metallic', decay: 1.2, preDelay: 0.005 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 5000, Q: 1.5 },
      bassBoost:  { enabled: true, mix: 1.0,  frequency: 80, gain: 6.0 },
      tremolo:    { enabled: true, mix: 0.2,  rate: 1.5, depth: 0.05 },
      compressor: { enabled: true, mix: 1.0,  threshold: -22, knee: 12, ratio: 6, attack: 0.003, release: 0.15 }
    }
  },

  {
    id: 'cyberspace',
    name: 'Cyberspace',
    category: 'space',
    description: 'Digital glitchscape with bit-reduced stutters and synthetic echoes',
    effects: {
      bitcrusher:    { enabled: true, mix: 0.35, bitDepth: 6, sampleRateDivisor: 6 },
      echo:          { enabled: true, mix: 0.4,  delayTime: 0.18, feedback: 0.55 },
      phaser:        { enabled: true, mix: 0.3,  rate: 1.5, depth: 0.6, stages: 4, feedback: 0.5 },
      flanger:       { enabled: true, mix: 0.2,  rate: 2.0, depth: 3.0, feedback: 0.7 },
      reverb:        { enabled: true, mix: 0.25, irType: 'plate', decay: 1.5, preDelay: 0.01 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.8 }
    }
  },

  // ══════════════════════════════════════
  // DREAMY / SUPERNATURAL
  // ══════════════════════════════════════

  {
    id: 'lucid-dream',
    name: 'Lucid Dream',
    category: 'dreamy',
    description: 'Ethereal, floating soundscape with slow modulation and deep reverb',
    effects: {
      dreamy:        { enabled: true, mix: 0.6,  intensity: 0.8 },
      reverb:        { enabled: true, mix: 0.5,  irType: 'hall-large', decay: 5.0, preDelay: 0.04 },
      chorus:        { enabled: true, mix: 0.3,  rate: 0.4, depth: 10.0, voices: 3 },
      pitchShift:    { enabled: true, mix: 0.2,  shift: -200 },
      tremolo:       { enabled: true, mix: 0.25, rate: 0.15, depth: 0.15 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.8 }
    }
  },

  {
    id: 'haunted-house',
    name: 'Haunted House',
    category: 'dreamy',
    description: 'Creaky, unsettling with reverse reverb whispers and dark tones',
    effects: {
      reverb:        { enabled: true, mix: 0.4,  irType: 'room-large', decay: 3.0, preDelay: 0.03 },
      reverseReverb: { enabled: true, mix: 0.3,  irType: 'hall-medium', decay: 2.0, preDelay: 0.1 },
      lowpass:       { enabled: true, mix: 1.0,  frequency: 3000, Q: 1.0 },
      echo:          { enabled: true, mix: 0.25, delayTime: 0.6, feedback: 0.35 },
      pitchShift:    { enabled: true, mix: 0.15, shift: -300 },
      tremolo:       { enabled: true, mix: 0.3,  rate: 0.3, depth: 0.2 }
    }
  },

  {
    id: 'fairy-tale-forest',
    name: 'Fairy Tale Forest',
    category: 'dreamy',
    description: 'Magical, sparkling with bright shimmer and gentle chorus',
    effects: {
      reverb:        { enabled: true, mix: 0.35, irType: 'hall-medium', decay: 2.5, preDelay: 0.02 },
      chorus:        { enabled: true, mix: 0.3,  rate: 0.8, depth: 6.0, voices: 3 },
      trebleBoost:   { enabled: true, mix: 1.0,  frequency: 6000, gain: 5.0 },
      echo:          { enabled: true, mix: 0.2,  delayTime: 0.15, feedback: 0.2 },
      pitchShift:    { enabled: true, mix: 0.15, shift: 200 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.5 }
    }
  },

  {
    id: 'portal-vortex',
    name: 'Portal / Vortex',
    category: 'dreamy',
    description: 'Swirling, disorienting with heavy phaser and spiral modulation',
    effects: {
      phaser:        { enabled: true, mix: 0.5,  rate: 1.0, depth: 0.9, stages: 10, feedback: 0.8 },
      flanger:       { enabled: true, mix: 0.35, rate: 0.5, depth: 5.0, feedback: 0.75 },
      reverb:        { enabled: true, mix: 0.4,  irType: 'space', decay: 4.0, preDelay: 0.03 },
      echo:          { enabled: true, mix: 0.3,  delayTime: 0.2, feedback: 0.55 },
      tremolo:       { enabled: true, mix: 0.4,  rate: 3.0, depth: 0.35 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 2.0 }
    }
  },

  {
    id: 'crystal-cave',
    name: 'Crystal Cave',
    category: 'dreamy',
    description: 'Resonant, shimmering with bright metallic reflections',
    effects: {
      reverb:        { enabled: true, mix: 0.5,  irType: 'metallic', decay: 3.5, preDelay: 0.02 },
      echo:          { enabled: true, mix: 0.3,  delayTime: 0.1, feedback: 0.55 },
      trebleBoost:   { enabled: true, mix: 1.0,  frequency: 5000, gain: 6.0 },
      chorus:        { enabled: true, mix: 0.2,  rate: 0.6, depth: 4.0, voices: 2 },
      pitchShift:    { enabled: true, mix: 0.1,  shift: 300 },
      stereoWidener: { enabled: true, mix: 1.0,  width: 1.6 }
    }
  },

  // ══════════════════════════════════════
  // EXTREME / EXPERIMENTAL
  // ══════════════════════════════════════

  {
    id: 'tornado',
    name: 'Tornado',
    category: 'extreme',
    description: 'Violent swirling with rapid modulation and chaotic echoes',
    effects: {
      phaser:     { enabled: true, mix: 0.5,  rate: 6.0, depth: 0.9, stages: 8, feedback: 0.7 },
      flanger:    { enabled: true, mix: 0.4,  rate: 4.0, depth: 7.0, feedback: 0.8 },
      echo:       { enabled: true, mix: 0.35, delayTime: 0.08, feedback: 0.65 },
      tremolo:    { enabled: true, mix: 0.5,  rate: 8.0, depth: 0.6 },
      reverb:     { enabled: true, mix: 0.3,  irType: 'hall-large', decay: 2.0, preDelay: 0.01 },
      bassBoost:  { enabled: true, mix: 1.0,  frequency: 100, gain: 10.0 },
      compressor: { enabled: true, mix: 1.0,  threshold: -12, knee: 5, ratio: 15, attack: 0.001, release: 0.05 }
    }
  },

  {
    id: 'frozen-arctic',
    name: 'Frozen / Arctic',
    category: 'extreme',
    description: 'Icy, crystalline with extreme high-frequency shimmer and sparse echoes',
    effects: {
      reverb:      { enabled: true, mix: 0.5,  irType: 'space', decay: 5.0, preDelay: 0.05 },
      highpass:    { enabled: true, mix: 1.0,  frequency: 400, Q: 0.8 },
      trebleBoost: { enabled: true, mix: 1.0,  frequency: 8000, gain: 8.0 },
      echo:        { enabled: true, mix: 0.3,  delayTime: 0.7, feedback: 0.25 },
      chorus:      { enabled: true, mix: 0.2,  rate: 0.1, depth: 2.0, voices: 2 },
      pitchShift:  { enabled: true, mix: 0.15, shift: 400 }
    }
  },

  {
    id: 'black-hole',
    name: 'Black Hole',
    category: 'extreme',
    description: 'Impossibly deep pitch-down with time-stretching granular disintegration',
    effects: {
      pitchShift: { enabled: true, mix: 0.7,  shift: -1800 },
      granular:   { enabled: true, mix: 0.4,  grainSize: 200, density: 5, pitchScatter: 800, positionScatter: 0.7 },
      reverb:     { enabled: true, mix: 0.6,  irType: 'space', decay: 10.0, preDelay: 0.08 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 800, Q: 3.0 },
      echo:       { enabled: true, mix: 0.35, delayTime: 1.5, feedback: 0.6 },
      compressor: { enabled: true, mix: 1.0,  threshold: -30, knee: 20, ratio: 20, attack: 0.05, release: 0.5 }
    }
  },

  {
    id: 'thunder-god',
    name: 'Thunder God',
    category: 'extreme',
    description: 'Massive low-end impact with crushing compression and powerful echo',
    effects: {
      bassBoost:  { enabled: true, mix: 1.0,  frequency: 80, gain: 18.0 },
      compressor: { enabled: true, mix: 1.0,  threshold: -8, knee: 3, ratio: 20, attack: 0.001, release: 0.08 },
      reverb:     { enabled: true, mix: 0.5,  irType: 'cathedral', decay: 4.0, preDelay: 0.02 },
      echo:       { enabled: true, mix: 0.35, delayTime: 0.25, feedback: 0.5 },
      lowpass:    { enabled: true, mix: 1.0,  frequency: 4000, Q: 2.0 },
      bitcrusher: { enabled: true, mix: 0.15, bitDepth: 12, sampleRateDivisor: 2 },
      tremolo:    { enabled: true, mix: 0.3,  rate: 4.0, depth: 0.25 }
    }
  },

  {
    id: 'inside-your-head',
    name: 'Inside Your Head',
    category: 'extreme',
    description: 'Ultra-intimate, hyper-close with bone-conduction-like resonance',
    effects: {
      reverb:         { enabled: true, mix: 0.3,  irType: 'room-small', decay: 0.3, preDelay: 0.001 },
      bassBoost:      { enabled: true, mix: 1.0,  frequency: 200, gain: 10.0 },
      lowpass:        { enabled: true, mix: 1.0,  frequency: 2000, Q: 4.0 },
      compressor:     { enabled: true, mix: 1.0,  threshold: -10, knee: 5, ratio: 12, attack: 0.001, release: 0.05 },
      stereoWidener:  { enabled: true, mix: 1.0,  width: 0.3 },
      tapeWowFlutter: { enabled: true, mix: 0.3,  wowRate: 0.5, flutterRate: 6.0, intensity: 0.15 }
    }
  }

];
