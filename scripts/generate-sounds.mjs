/**
 * Synthesizes every game sound effect and both music loops as 16-bit mono WAV files in `public/audio/`.
 * All audio is original and procedural (noise, oscillators, envelopes), so no third-party licences apply.
 * Output is deterministic: a seeded PRNG replaces Math.random, so re-running gives identical files.
 *
 * Run with `npm run generate:sounds`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Sample rate used by the helpers below. Effects render at 44.1 kHz so gunshots keep their crack; music at 22.05 kHz to stay small. */
let SR = 44100;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio');

/** Seeded PRNG (mulberry32) so the generated files never change between runs. */
let seed = 0x9e3779b9;
/**
 * Next pseudo-random number in [0, 1).
 * @returns Deterministic random value.
 */
function rand() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** @returns White noise sample in [-1, 1). */
const noise = () => rand() * 2 - 1;

/**
 * Allocates a silent buffer.
 * @param {number} seconds Length in seconds.
 * @returns {Float32Array} Zeroed samples.
 */
const buf = (seconds) => new Float32Array(Math.max(1, Math.floor(seconds * SR)));

/**
 * Exponential decay envelope.
 * @param {number} t Time in seconds since the start.
 * @param {number} decay Time constant in seconds (smaller = shorter).
 * @returns {number} Gain 0..1.
 */
const env = (t, decay) => Math.exp(-t / decay);

/**
 * Attack/decay envelope with a short linear attack so notes do not click.
 * @param {number} t Time in seconds.
 * @param {number} attack Attack length in seconds.
 * @param {number} decay Decay time constant in seconds.
 * @returns {number} Gain 0..1.
 */
const ad = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/**
 * One-pole low-pass filter applied in place.
 * @param {Float32Array} b Samples.
 * @param {number} cutoff Cutoff frequency in Hz.
 * @returns {Float32Array} The same buffer.
 */
function lowpass(b, cutoff) {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < b.length; i++) {
    y += a * (b[i] - y);
    b[i] = y;
  }
  return b;
}

/**
 * One-pole high-pass filter applied in place.
 * @param {Float32Array} b Samples.
 * @param {number} cutoff Cutoff frequency in Hz.
 * @returns {Float32Array} The same buffer.
 */
function highpass(b, cutoff) {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let lp = 0;
  for (let i = 0; i < b.length; i++) {
    lp += a * (b[i] - lp);
    b[i] -= lp;
  }
  return b;
}

/**
 * Soft-clips samples for punch and to keep peaks bounded.
 * @param {Float32Array} b Samples.
 * @param {number} drive Pre-gain before the tanh curve.
 * @returns {Float32Array} The same buffer.
 */
function saturate(b, drive) {
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * drive);
  return b;
}

/**
 * Scales a buffer so its loudest sample hits `peak`.
 * @param {Float32Array} b Samples.
 * @param {number} peak Target peak 0..1.
 * @returns {Float32Array} The same buffer.
 */
function normalize(b, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / m;
  return b;
}

/**
 * Adds `src` into `dst` starting at a time offset (clipped at the end of `dst`).
 * @param {Float32Array} dst Destination.
 * @param {Float32Array} src Source.
 * @param {number} at Start time in seconds.
 * @param {number} gain Source gain.
 * @param {boolean} wrap Wrap past the end back to the start (for seamless music loops).
 */
function mix(dst, src, at, gain = 1, wrap = false) {
  const start = Math.floor(at * SR);
  for (let i = 0; i < src.length; i++) {
    let j = start + i;
    if (j >= dst.length) {
      if (!wrap) break;
      j %= dst.length;
    }
    dst[j] += src[i] * gain;
  }
}

/**
 * Frequency of a MIDI note number.
 * @param {number} n MIDI note (69 = A4).
 * @returns {number} Hz.
 */
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

/**
 * Writes samples as a 16-bit mono PCM WAV file.
 * @param {string} name File name without extension.
 * @param {Float32Array} samples Samples in [-1, 1].
 */
function writeWav(name, samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(SR, 24);
  head.writeUInt32LE(SR * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, `${name}.wav`), Buffer.concat([head, data]));
  console.log(`${name}.wav  ${(samples.length / SR).toFixed(2)}s  ${((44 + data.length) / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------------------------

/**
 * Gunshot built from three layers so it reads as a shot rather than a puff of noise:
 * a very short broadband click (the transient), a pitch-dropping body (the punch), and a filtered
 * noise tail (the room). Each weapon is a different balance of the three.
 * @param {object} o Shape: `len` seconds, `crack` decay of the noisy crack, `bright` crack low-pass Hz,
 *   `body` body start Hz, `bodyDecay` body decay, `bodyGain` body level, `tail` tail decay, `tailGain` tail level.
 * @returns {Float32Array} Samples.
 */
function gunshot({ len, crack, bright, body, bodyDecay, bodyGain, tail, tailGain }) {
  const n = Math.floor(len * SR);
  const click = buf(len);
  const crk = buf(len);
  const low = buf(len);
  const rev = buf(len);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Transient: ~1.5 ms of hard noise.
    click[i] = noise() * env(t, 0.0005);
    // Crack: bright noise with a fast exponential decay.
    crk[i] = noise() * env(t, crack);
    // Body: sine whose pitch falls from 2.5x to 0.6x of `body` within a few ms (the "thump").
    phase += (2 * Math.PI * body * (0.6 + 1.9 * env(t, 0.012))) / SR;
    low[i] = Math.sin(phase) * env(t, bodyDecay);
    // Tail: dark noise, slow decay, fading in a touch after the shot like a reflection.
    rev[i] = noise() * env(t, tail) * Math.min(1, t / 0.006);
  }
  const out = buf(len);
  mix(out, highpass(click, 1500), 0, 1.3);
  mix(out, lowpass(highpass(crk, 700), bright), 0, 1.0);
  mix(out, low, 0, bodyGain);
  mix(out, lowpass(rev, 1400), 0, tailGain);
  // Gentle saturation glues the layers; a tiny fade-out stops the file ending on a click.
  saturate(out, 1.4);
  const fade = Math.floor(0.01 * SR);
  for (let i = 0; i < fade && i < n; i++) out[n - 1 - i] *= i / fade;
  return normalize(out, 0.92);
}

/**
 * Soft-edged thump used for hits and kills.
 * @param {number} len Length in seconds.
 * @param {number} f0 Start frequency in Hz.
 * @param {number} f1 End frequency in Hz.
 * @param {number} grit Noise amount 0..1.
 * @param {number} decay Envelope time constant.
 * @returns {Float32Array} Samples.
 */
function thud(len, f0, f1, grit, decay) {
  const b = buf(len);
  let phase = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const f = f1 + (f0 - f1) * env(t, len / 5);
    phase += (2 * Math.PI * f) / SR;
    b[i] = (Math.sin(phase) * (1 - grit) + noise() * grit) * env(t, decay);
  }
  return b;
}

/**
 * Rising or falling pure-tone sweep with a harmonic, for pickups and stingers.
 * @param {number} len Length in seconds.
 * @param {number} f0 Start Hz.
 * @param {number} f1 End Hz.
 * @param {number} decay Envelope time constant.
 * @returns {Float32Array} Samples.
 */
function sweep(len, f0, f1, decay) {
  const b = buf(len);
  let phase = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    phase += (2 * Math.PI * (f0 + (f1 - f0) * (t / len))) / SR;
    b[i] = (Math.sin(phase) + Math.sin(phase * 2) * 0.35) * ad(t, 0.005, decay);
  }
  return b;
}

/**
 * A short sequence of square-ish notes (arpeggio) for jingles.
 * @param {number[]} notes MIDI notes.
 * @param {number} step Seconds between notes.
 * @param {number} decay Per-note decay.
 * @returns {Float32Array} Samples.
 */
function arpeggio(notes, step, decay) {
  const b = buf(step * notes.length + decay * 5);
  notes.forEach((n, k) => {
    const note = buf(decay * 6);
    let phase = 0;
    for (let i = 0; i < note.length; i++) {
      phase += (2 * Math.PI * hz(n)) / SR;
      const sq = Math.sign(Math.sin(phase)) * 0.5 + Math.sin(phase) * 0.5;
      note[i] = sq * ad(i / SR, 0.004, decay);
    }
    mix(b, note, k * step);
  });
  return b;
}

/** Sound effect recipes by file name. */
const sfx = {
  // Pistol: snappy crack over a mid punch, short room tail.
  shot_pistol: () => gunshot({ len: 0.32, crack: 0.02, bright: 9000, body: 170, bodyDecay: 0.05, bodyGain: 0.9, tail: 0.09, tailGain: 0.22 }),
  // Shotgun: wide, deep boom with a long tail.
  shot_shotgun: () => gunshot({ len: 0.75, crack: 0.04, bright: 7000, body: 85, bodyDecay: 0.16, bodyGain: 1.5, tail: 0.28, tailGain: 0.4 }),
  // SMG: tight and light so it stays clean at ten shots a second.
  shot_smg: () => gunshot({ len: 0.2, crack: 0.012, bright: 10000, body: 230, bodyDecay: 0.03, bodyGain: 0.55, tail: 0.05, tailGain: 0.14 }),
  // Minigun: short, low and thuddy; it fires so fast that a long tail would smear into a drone.
  shot_minigun: () => gunshot({ len: 0.15, crack: 0.01, bright: 8000, body: 125, bodyDecay: 0.035, bodyGain: 1.0, tail: 0.04, tailGain: 0.1 }),
  hit: () => normalize(thud(0.12, 220, 90, 0.35, 0.03), 0.8),
  kill: () => {
    // A wet splat: low thump plus a short band of filtered noise.
    const b = thud(0.28, 150, 50, 0.45, 0.07);
    const n = buf(0.28);
    for (let i = 0; i < n.length; i++) n[i] = noise() * env(i / SR, 0.05);
    mix(b, lowpass(n, 1800), 0, 0.8);
    return normalize(b, 0.9);
  },
  explosion: () => {
    const len = 1.5;
    const b = buf(len);
    let phase = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      phase += (2 * Math.PI * (38 + 90 * env(t, 0.12))) / SR;
      b[i] = Math.sin(phase) * env(t, 0.45) * 1.3 + noise() * env(t, 0.22);
    }
    return normalize(saturate(lowpass(b, 2600), 1.6), 0.95);
  },
  barrel: () => {
    // Metallic ping: a few inharmonic partials with a fast decay.
    const b = buf(0.3);
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      b[i] =
        (Math.sin(2 * Math.PI * 820 * t) + Math.sin(2 * Math.PI * 1310 * t) * 0.6 + Math.sin(2 * Math.PI * 2170 * t) * 0.3) * env(t, 0.06) +
        noise() * env(t, 0.01) * 0.5;
    }
    return normalize(b, 0.8);
  },
  blink: () => {
    const b = sweep(0.22, 1500, 220, 0.07);
    return normalize(b, 0.7);
  },
  hurt: () => normalize(saturate(thud(0.3, 130, 60, 0.3, 0.09), 2), 0.95),
  heal: () => normalize(arpeggio([72, 76, 79], 0.07, 0.07), 0.7),
  revive: () => normalize(arpeggio([60, 64, 67, 72], 0.1, 0.12), 0.75),
  unlock: () => normalize(arpeggio([69, 73, 76, 81, 85], 0.085, 0.1), 0.8),
  // Co-op ping: a short, clean two-note blip that cuts through gunfire without being harsh.
  ping: () => normalize(arpeggio([88, 93], 0.07, 0.11), 0.7),
  // Hammer on wood: two solid knocks and a ratchet click.
  build: () => {
    const b = buf(0.34);
    mix(b, thud(0.14, 260, 120, 0.3, 0.035), 0, 1);
    mix(b, thud(0.16, 220, 100, 0.3, 0.04), 0.13, 0.9);
    const click = buf(0.04);
    for (let i = 0; i < click.length; i++) click[i] = noise() * env(i / SR, 0.006);
    mix(b, highpass(click, 2500), 0.27, 0.6);
    return normalize(b, 0.85);
  },
  // Two light metal taps.
  repair: () => {
    const b = buf(0.3);
    for (const at of [0, 0.12]) {
      const tap = buf(0.14);
      for (let i = 0; i < tap.length; i++) {
        const t = i / SR;
        tap[i] = (Math.sin(2 * Math.PI * 1400 * t) + Math.sin(2 * Math.PI * 2300 * t) * 0.5) * env(t, 0.03) + noise() * env(t, 0.004) * 0.4;
      }
      mix(b, tap, at, 0.8);
    }
    return normalize(b, 0.7);
  },
  // Crunch of masonry taking a hit.
  structure_hit: () => {
    const b = thud(0.16, 170, 80, 0.5, 0.04);
    const n = buf(0.16);
    for (let i = 0; i < n.length; i++) n[i] = noise() * env(i / SR, 0.03);
    mix(b, lowpass(n, 2200), 0, 0.9);
    return normalize(b, 0.8);
  },
  // A building coming down: boom, then crumbling debris.
  structure_destroyed: () => {
    const b = buf(1.1);
    let phase = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      phase += (2 * Math.PI * (45 + 80 * env(t, 0.1))) / SR;
      b[i] = Math.sin(phase) * env(t, 0.3) * 1.2 + noise() * env(t, 0.18);
    }
    // Debris: random short clatters over the first second.
    for (let k = 0; k < 14; k++) {
      const c = buf(0.06);
      for (let i = 0; i < c.length; i++) c[i] = noise() * env(i / SR, 0.012);
      mix(b, highpass(c, 900), 0.1 + rand() * 0.8, 0.5 * (1 - k / 18));
    }
    return normalize(saturate(lowpass(b, 3200), 1.4), 0.95);
  },
  // Rocket launch: a thump and a rushing whoosh.
  rocket: () => {
    const b = buf(0.6);
    let phase = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      phase += (2 * Math.PI * (70 + 60 * env(t, 0.08))) / SR;
      // The whoosh rises in brightness then falls away.
      b[i] = Math.sin(phase) * env(t, 0.1) * 0.9 + noise() * Math.sin(Math.PI * Math.min(1, t / 0.5)) * 0.45;
    }
    return normalize(lowpass(b, 2800), 0.85);
  },
  // A low two-note horn: the wave begins.
  wave_start: () => {
    const b = buf(1.5);
    for (const [note, at, len] of [
      [43, 0, 1.0],
      [50, 0.45, 1.05],
    ]) {
      const f = hz(note);
      const horn = buf(len);
      for (let i = 0; i < horn.length; i++) {
        const t = i / SR;
        const saw = 2 * ((t * f) % 1) - 1;
        horn[i] = (saw * 0.7 + Math.sin(2 * Math.PI * f * t) * 0.6) * ad(t, 0.12, 0.5) * Math.min(1, (len - t) / 0.15);
      }
      mix(b, lowpass(horn, 900), at, 0.7);
    }
    return normalize(saturate(b, 1.3), 0.85);
  },
  // A long hiss of steam as an overheated weapon locks up.
  overheat: () => {
    const b = buf(0.7);
    for (let i = 0; i < b.length; i++) {
      const t = i / SR;
      b[i] = noise() * ad(t, 0.02, 0.28) * (0.8 + 0.2 * Math.sin(t * 60));
    }
    return normalize(highpass(lowpass(b, 7000), 1800), 0.6);
  },
  // Bright rising jingle: the wave is beaten.
  wave_clear: () => normalize(arpeggio([60, 64, 67, 72, 76], 0.1, 0.14), 0.8),
  gameover: () => {
    const b = sweep(1.4, 330, 55, 0.6);
    mix(b, normalize(thud(0.8, 110, 40, 0.15, 0.3), 0.9), 0.05, 0.9);
    return normalize(b, 0.9);
  },
};

// ---------------------------------------------------------------------------------------------
// Music
// ---------------------------------------------------------------------------------------------

/**
 * Kick drum hit.
 * @returns {Float32Array} Samples.
 */
function kick() {
  return normalize(thud(0.28, 150, 42, 0, 0.09), 0.95);
}

/**
 * Snare hit: noise burst plus a short tone.
 * @returns {Float32Array} Samples.
 */
function snare() {
  const b = buf(0.2);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    b[i] = noise() * env(t, 0.06) + Math.sin(2 * Math.PI * 190 * t) * env(t, 0.04) * 0.6;
  }
  return normalize(highpass(b, 200), 0.8);
}

/**
 * Closed hi-hat tick.
 * @returns {Float32Array} Samples.
 */
function hat() {
  const b = buf(0.05);
  for (let i = 0; i < b.length; i++) b[i] = noise() * env(i / SR, 0.012);
  return normalize(highpass(b, 5000), 0.5);
}

/**
 * Sawtooth-like bass note, low-passed for weight.
 * @param {number} note MIDI note.
 * @param {number} len Length in seconds.
 * @param {number} cutoff Low-pass cutoff in Hz.
 * @returns {Float32Array} Samples.
 */
function bassNote(note, len, cutoff) {
  const b = buf(len);
  const f = hz(note);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const saw = 2 * ((t * f) % 1) - 1;
    b[i] = (saw * 0.8 + Math.sin(2 * Math.PI * f * t) * 0.5) * ad(t, 0.006, len * 0.5);
  }
  return lowpass(b, cutoff);
}

/**
 * Lead/pad note: a detuned pair of triangle-ish waves.
 * @param {number} note MIDI note.
 * @param {number} len Length in seconds.
 * @param {number} attack Attack seconds.
 * @param {number} decay Decay time constant.
 * @returns {Float32Array} Samples.
 */
function leadNote(note, len, attack, decay) {
  const b = buf(len);
  const f = hz(note);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const a = Math.asin(Math.sin(2 * Math.PI * f * t)) * (2 / Math.PI);
    const c = Math.asin(Math.sin(2 * Math.PI * f * 1.006 * t)) * (2 / Math.PI);
    b[i] = (a + c) * 0.5 * ad(t, attack, decay) * Math.min(1, (len - t) / 0.03);
  }
  return b;
}

/**
 * Battle music as three layers of the same length that play in sync: the game fades them in and out with how
 * many enemies are close, so the music swells as a horde closes in. 8 bars at 128 BPM, A minor.
 *  - calm: eighth-note bass under a soft pad (always playing)
 *  - pulse: kick, snare and eighth hats (a crowd is near)
 *  - peak: the arpeggio across every bar and busy sixteenth hats (a horde is on you)
 * All three share one gain, so playing them together is as loud as the old single track.
 * @returns {{calm: Float32Array, pulse: Float32Array, peak: Float32Array}} Samples (loop length is exact, tails wrap).
 */
function battleLayers() {
  const bpm = 128;
  const beat = 60 / bpm;
  const bars = 8;
  const calm = buf(beat * 4 * bars);
  const pulse = buf(beat * 4 * bars);
  const peak = buf(beat * 4 * bars);
  // Chord roots per bar (A minor: Am Am F G, Am Am Dm E).
  const roots = [33, 33, 29, 31, 33, 33, 26, 28];
  const arp = [
    [57, 60, 64, 60],
    [57, 60, 64, 60],
    [53, 57, 60, 57],
    [55, 59, 62, 59],
    [57, 60, 64, 60],
    [57, 60, 64, 60],
    [50, 53, 57, 53],
    [52, 56, 59, 56],
  ];
  // Same creation order as before so the seeded noise (and every file made after this) stays identical.
  const k = kick();
  const s = snare();
  const h = hat();
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    // A held chord under the bass: the calm layer is not just a bass line.
    for (const n of arp[bar].slice(0, 3)) mix(calm, leadNote(n, beat * 4.2, beat, beat * 3), t0, 0.12, true);
    for (let e = 0; e < 8; e++) {
      const at = t0 + e * (beat / 2);
      // Eighth-note bass, octave jump on the off-beats for drive.
      mix(calm, bassNote(roots[bar] + (e % 2 ? 12 : 0), beat * 0.45, 700), at, 0.5, true);
      mix(pulse, h, at, e % 2 ? 0.7 : 0.45, true);
    }
    for (let q = 0; q < 4; q++) {
      const at = t0 + q * beat;
      if (q % 2 === 0) mix(pulse, k, at, 0.95, true);
      else mix(pulse, s, at, 0.8, true);
      mix(peak, leadNote(arp[bar][q] + 12, beat * 0.9, 0.01, beat * 0.35), at, 0.45, true);
      // Sixteenth hats on the "e" and "a" of each beat, so the top layer feels busier than the pulse.
      mix(peak, h, at + beat * 0.25, 0.4, true);
      mix(peak, h, at + beat * 0.75, 0.4, true);
    }
  }
  // One common scale for the three layers, so their sum peaks at 0.85 and none clips.
  const sum = new Float32Array(calm.length);
  for (let i = 0; i < sum.length; i++) sum[i] = Math.abs(calm[i] + pulse[i] + peak[i]);
  const scale = 0.85 / sum.reduce((m, v) => Math.max(m, v), 1e-6);
  for (const layer of [calm, pulse, peak]) for (let i = 0; i < layer.length; i++) layer[i] *= scale;
  return { calm, pulse, peak };
}

/**
 * One heartbeat ("lub-dub") as a seamless loop at 70 beats per minute. Pure sine thumps, so it uses no random
 * numbers. The game plays it faster and louder as health falls, and it stays audible through a low-pass filter.
 * @returns {Float32Array} Samples.
 */
function heartbeat() {
  const b = buf(60 / 70);
  /**
   * Adds one thump to the beat.
   * @param {number} at Start in seconds.
   * @param {number} f0 Start pitch in Hz.
   * @param {number} f1 End pitch in Hz.
   * @param {number} decay Decay time constant in seconds.
   * @param {number} gain Loudness.
   */
  const thump = (at, f0, f1, decay, gain) => {
    let phase = 0;
    for (let i = Math.floor(at * SR); i < b.length; i++) {
      const t = i / SR - at;
      phase += (2 * Math.PI * (f1 + (f0 - f1) * env(t, 0.05))) / SR;
      b[i] += Math.sin(phase) * env(t, decay) * gain * Math.min(1, t / 0.004);
    }
  };
  thump(0, 62, 44, 0.075, 1);
  thump(0.3, 72, 50, 0.06, 0.65);
  return normalize(lowpass(b, 180), 0.9);
}

/**
 * Menu loop: slow, dark pad chords with a sparse low pulse. 8 bars at 76 BPM.
 * @returns {Float32Array} Samples (seamless loop).
 */
function menuMusic() {
  const bpm = 76;
  const beat = 60 / bpm;
  const bars = 8;
  const out = buf(beat * 4 * bars);
  // Am, F, C, G, Am, F, Dm, E as three-note voicings.
  const chords = [
    [57, 60, 64],
    [53, 57, 60],
    [55, 60, 64],
    [55, 59, 62],
    [57, 60, 64],
    [53, 57, 60],
    [50, 53, 57],
    [52, 56, 59],
  ];
  const roots = [33, 29, 36, 31, 33, 29, 26, 28];
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    for (const n of chords[bar]) mix(out, leadNote(n, beat * 4.4, beat * 1.2, beat * 3), t0, 0.22, true);
    mix(out, bassNote(roots[bar], beat * 1.8, 400), t0, 0.55, true);
    mix(out, bassNote(roots[bar], beat * 1.8, 400), t0 + beat * 2, 0.4, true);
    // Soft pulse on the "and" of beat 4 to hint at tension.
    mix(out, normalize(thud(0.25, 90, 45, 0, 0.1), 0.5), t0 + beat * 3.5, 0.5, true);
  }
  return normalize(lowpass(out, 3500), 0.8);
}

mkdirSync(OUT, { recursive: true });
SR = 44100;
for (const [name, make] of Object.entries(sfx)) writeWav(name, make());
SR = 22050;
const layers = battleLayers();
writeWav('music_battle_calm', layers.calm);
writeWav('music_battle_pulse', layers.pulse);
writeWav('music_battle_peak', layers.peak);
writeWav('music_menu', menuMusic());
writeWav('heartbeat', heartbeat());
