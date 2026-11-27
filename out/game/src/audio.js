// Tiny Web Audio sound effects: no files, no network, just synthesised tones.
// All sounds are created on first use (user gesture) and reused.

let audioCtx = null;
const buffers = new Map();

function ensureAudio() {
  if (audioCtx === null) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(frequency, duration, type = 'sine', gain = 0.15) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

function noise(duration, gain = 0.1) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const g = ctx.createGain();
  source.buffer = buffer;
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  source.connect(g).connect(ctx.destination);
  source.start();
  source.stop(ctx.currentTime + duration);
}

function chord(frequencies, duration, type = 'sine', gain = 0.1) {
  frequencies.forEach((f) => tone(f, duration, type, gain / frequencies.length));
}

export const SFX = {
  /** Prime audio on first user gesture. */
  prime() { ensureAudio(); },

  /** Turkey jump: a quick upward chirp. */
  jump() { chord([520, 660, 880], 0.12, 'triangle', 0.12); },

  /** Collect corn/apple/pie: pleasant major arpeggio. */
  collect(value) {
    if (value >= 25) chord([660, 880, 1100, 1320], 0.25, 'sine', 0.15);
    else if (value >= 15) chord([580, 780, 980], 0.2, 'sine', 0.12);
    else chord([520, 660, 880], 0.15, 'sine', 0.1);
  },

  /** Hit by obstacle: harsh dissonant buzz. */
  hit() { tone(180, 0.25, 'sawtooth', 0.18); },

  /** Farmer swings: low whoosh. */
  swing() { tone(120, 0.3, 'triangle', 0.15); },

  /** Zone transition: rising fanfare. */
  zoneChange() { chord([330, 440, 550, 660, 880], 0.5, 'triangle', 0.1); },

  /** Game over: sad descending line. */
  gameOver() { chord([440, 370, 330, 290, 260], 0.8, 'sine', 0.12); },

  /** Escape victory: triumphant major chord. */
  victory() { chord([520, 660, 780, 1040, 1320], 1.0, 'triangle', 0.15); },

  /** Background ambience: very subtle loop. */
  ambience(zone) {
    const ctx = ensureAudio();
    if (!ctx || this._ambience) return;
    const base = zone === 'farmyard' ? 110 : zone === 'barn' ? 98 : zone === 'kitchen' ? 87 : 73;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = base;
    g.gain.value = 0.02;
    osc.connect(g).connect(ctx.destination);
    osc.start();
    this._ambience = { osc, gain: g };
  },

  stopAmbience() {
    if (this._ambience) {
      this._ambience.osc.stop();
      this._ambience = null;
    }
  },

  setAmbienceZone(zone) {
    if (!this._ambience) return;
    const base = zone === 'farmyard' ? 110 : zone === 'barn' ? 98 : zone === 'kitchen' ? 87 : 73;
    this._ambience.osc.frequency.setTargetAtTime(base, ensureAudio().currentTime, 0.5);
  },
};