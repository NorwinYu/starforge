/**
 * The score of the trailer, synthesised note by note: the repository holds no audio file.
 * It reads the storyboard, so every hit lands on the cut it belongs to.
 *
 *   node tools/trailer/audio.mjs     writes build/trailer/score.wav and prints the level of every bar
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAR, BEAT, STARTS, TOTAL_SECONDS } from './storyboard.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const SR = 48000;
const TOTAL = Math.round(TOTAL_SECONDS * SR);
/* The dry mix, and what is sent to the reverb. */
const L = new Float32Array(TOTAL);
const R = new Float32Array(TOTAL);
const VL = new Float32Array(TOTAL);
const VR = new Float32Array(TOTAL);
/*
 * How loud each family sits in the mix. SF_SOLO=<family> renders one of them alone and prints its level, so that
 * the balance can be set by numbers: nobody can listen to this while it is being written.
 */
const MIX = { pad: 1.7, brass: 1.5, bass: 0.8, bell: 1.5, pluck: 1.5, boom: 0.6, taiko: 0.9, snare: 1.3, hat: 1.8, fx: 1 };
const SOLO = process.env.SF_SOLO ?? '';
const on = (family) => SOLO === '' || SOLO === family;

const TAU = Math.PI * 2;
/* Every sound here is drawn from this generator, so the score is the same file every time. */
let seed = 20261212;
function rnd() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const noise = () => rnd() * 2 - 1;

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'D2', 'F#3', 'Bb1' to hertz. */
function hz(name) {
  let rest = name.slice(1);
  let acc = 0;
  if (rest[0] === '#') {
    acc = 1;
    rest = rest.slice(1);
  } else if (rest[0] === 'b') {
    acc = -1;
    rest = rest.slice(1);
  }
  const midi = SEMI[name[0]] + acc + (Number(rest) + 1) * 12;
  return 440 * 2 ** ((midi - 69) / 12);
}
const freq = (n) => (typeof n === 'number' ? n : hz(n));
const up = (n, octaves) => freq(n) * 2 ** octaves;

/** The correction that keeps a sawtooth from folding back on itself at the jump (polyBLEP). */
function blep(p, dt) {
  if (p < dt) {
    const x = p / dt;
    return x + x - x * x - 1;
  }
  if (p > 1 - dt) {
    const x = (p - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

/** A state-variable low-pass; its band output is a band-pass with the same setting. */
class Lpf {
  low = 0;
  band = 0;
  run(x, hertz, damp = 0.8) {
    const f = 2 * Math.sin((Math.PI * Math.min(hertz, SR / 7)) / SR);
    this.low += f * this.band;
    this.band += f * (x - this.low - damp * this.band);
    return this.low;
  }
}

/** Attack, decay to a sustain level, hold, release. */
function env(t, a, d, s, r, hold) {
  if (t < a) return t / a;
  if (t < a + d) return 1 - ((1 - s) * (t - a)) / d;
  if (t < hold) return s;
  const x = (t - hold) / r;
  return x >= 1 ? 0 : s * (1 - x) * (1 - x);
}

function span(t0, dur) {
  const n0 = Math.max(0, Math.round(t0 * SR));
  const n1 = Math.min(TOTAL, Math.round((t0 + dur) * SR));
  return [n0, n1];
}

function gains(pan) {
  const a = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

/* ------------------------------------------------------------------ the instruments */

/** Strings and voices: detuned sawtooths through a low-pass that opens with the swell. */
function pad(t0, dur, notes, gain, o = {}) {
  const attack = o.attack ?? 0.8;
  const release = o.release ?? 1.2;
  const cutoff = o.cutoff ?? 1400;
  const send = o.send ?? 0.6;
  const width = o.width ?? 0.7;
  if (!on('pad')) return;
  gain *= MIX.pad;
  const [n0, n1] = span(t0, dur + release);
  const oscs = [];
  for (const n of notes) {
    for (const d of [-1, 0, 1]) {
      const [gl, gr] = gains(d * width * (0.5 + 0.5 * rnd()));
      oscs.push({ f: freq(n) * (1 + d * 0.004), ph: rnd(), gl, gr });
    }
  }
  const fl = new Lpf();
  const fr = new Lpf();
  const g = gain / Math.sqrt(oscs.length);
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = env(t, attack, 0.25, 0.9, release, dur);
    let l = 0;
    let r = 0;
    for (const os of oscs) {
      const dt = os.f / SR;
      os.ph += dt;
      if (os.ph >= 1) os.ph -= 1;
      const v = 2 * os.ph - 1 - blep(os.ph, dt);
      l += v * os.gl;
      r += v * os.gr;
    }
    const c = cutoff * 1.35 * (0.55 + 0.45 * e);
    const vl = fl.run(l, c, 0.9) * e * g;
    const vr = fr.run(r, c, 0.9) * e * g;
    L[i] += vl;
    R[i] += vr;
    VL[i] += vl * send;
    VR[i] += vr * send;
  }
}

/** Brass: two sawtooths a hair apart, the filter opening with the attack, a vibrato that comes in late. */
function brass(t0, dur, note, gain, o = {}) {
  const attack = o.attack ?? 0.06;
  const release = o.release ?? 0.2;
  const send = o.send ?? 0.4;
  const bright = o.bright ?? 1;
  if (!on('brass')) return;
  gain *= MIX.brass;
  const [gl, gr] = gains(o.pan ?? 0);
  const f = freq(note);
  const [n0, n1] = span(t0, dur + release);
  const fl = new Lpf();
  let p1 = rnd();
  let p2 = rnd();
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = env(t, attack, 0.2, 0.8, release, dur);
    const vib = 1 + 0.0035 * Math.sin(TAU * 5.2 * t) * Math.min(1, t / 0.5);
    const d1 = (f * vib) / SR;
    const d2 = (f * 1.005 * vib) / SR;
    p1 += d1;
    if (p1 >= 1) p1 -= 1;
    p2 += d2;
    if (p2 >= 1) p2 -= 1;
    const v = 2 * p1 - 1 - blep(p1, d1) + 2 * p2 - 1 - blep(p2, d2);
    const y = fl.run(v, 260 + (2300 + f * 2.5) * bright * e * e, 0.75) * e * gain * 0.5;
    L[i] += y * gl;
    R[i] += y * gr;
    VL[i] += y * gl * send;
    VR[i] += y * gr * send;
  }
}

/** The low end: a sine with a little sawtooth under a fixed low-pass. */
function bass(t0, dur, note, gain, o = {}) {
  const attack = o.attack ?? 0.008;
  const release = o.release ?? 0.09;
  const send = o.send ?? 0.1;
  if (!on('bass')) return;
  gain *= MIX.bass;
  const f = freq(note);
  const [n0, n1] = span(t0, dur + release);
  const fl = new Lpf();
  let ph = 0;
  let ps = rnd();
  const dt = f / SR;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = env(t, attack, 0.15, 0.75, release, dur);
    ph += dt;
    ps += dt;
    if (ps >= 1) ps -= 1;
    const v = Math.sin(TAU * ph) + 0.8 * (2 * ps - 1 - blep(ps, dt));
    const y = fl.run(v, 750, 0.8) * e * gain;
    L[i] += y;
    R[i] += y;
    VL[i] += y * send;
    VR[i] += y * send;
  }
}

/** A bell: partials that are not whole multiples of the note, each dying at its own rate. */
function bell(t0, note, gain, o = {}) {
  const decay = o.decay ?? 2.4;
  const send = o.send ?? 0.8;
  if (!on('bell')) return;
  gain *= MIX.bell;
  const [gl, gr] = gains(o.pan ?? 0);
  const f = freq(note);
  const [n0, n1] = span(t0, decay * 1.8);
  const parts = [
    [1, 1, 1],
    [2, 0.42, 0.6],
    [2.76, 0.3, 0.42],
    [5.4, 0.14, 0.24],
    [8.93, 0.06, 0.14],
  ]
    .map(([ratio, amp, life]) => [TAU * f * ratio, amp, decay * life])
    .filter(([omega]) => omega < TAU * SR * 0.45);
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    let v = 0;
    for (const [omega, amp, life] of parts) v += amp * Math.sin(omega * t) * Math.exp(-t / life);
    v *= Math.min(1, t / 0.003) * gain;
    L[i] += v * gl;
    R[i] += v * gr;
    VL[i] += v * gl * send;
    VR[i] += v * gr * send;
  }
}

/** A plucked string: a triangle with a little second harmonic, dying away. */
function pluck(t0, note, gain, o = {}) {
  const decay = o.decay ?? 0.45;
  const send = o.send ?? 0.5;
  if (!on('pluck')) return;
  gain *= MIX.pluck;
  const [gl, gr] = gains(o.pan ?? 0);
  const f = freq(note);
  const [n0, n1] = span(t0, decay * 5);
  let ph = 0;
  const dt = f / SR;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    ph += dt;
    const tri = 1 - 4 * Math.abs(ph - Math.floor(ph + 0.5));
    const v = (tri + 0.25 * Math.sin(2 * TAU * ph)) * Math.exp(-t / decay) * Math.min(1, t / 0.003) * gain;
    L[i] += v * gl;
    R[i] += v * gr;
    VL[i] += v * gl * send;
    VR[i] += v * gr * send;
  }
}

/** The big hit: a sine that falls in pitch, with a thump of low noise on its front. */
function boom(t0, gain, o = {}) {
  const f0 = o.f0 ?? 96;
  const f1 = o.f1 ?? 44;
  const drop = o.drop ?? 0.3;
  const decay = o.decay ?? 1.5;
  const send = o.send ?? 0.3;
  if (!on('boom')) return;
  gain *= MIX.boom;
  const [n0, n1] = span(t0, decay * 4);
  const fl = new Lpf();
  let ph = 0;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    ph += (f1 + (f0 - f1) * Math.exp(-t / drop)) / SR;
    const body = Math.sin(TAU * ph) * Math.exp(-t / decay);
    const thump = fl.run(noise(), 220, 0.9) * Math.exp(-t / 0.12) * 1.6;
    const v = (body + thump) * Math.min(1, t / 0.004) * gain;
    L[i] += v;
    R[i] += v;
    VL[i] += v * send;
    VR[i] += v * send;
  }
}

/** A war drum. */
function taiko(t0, gain, o = {}) {
  const f = o.f ?? 84;
  const decay = o.decay ?? 0.28;
  const send = o.send ?? 0.25;
  if (!on('taiko')) return;
  gain *= MIX.taiko;
  const [gl, gr] = gains(o.pan ?? 0);
  const [n0, n1] = span(t0, decay * 5);
  const fl = new Lpf();
  let ph = 0;
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    ph += (f * (1 + 0.8 * Math.exp(-t / 0.025))) / SR;
    const body = Math.sin(TAU * ph) * Math.exp(-t / decay);
    const skin = fl.run(noise(), 1400, 0.7) * Math.exp(-t / 0.045) * 1.2;
    const v = (body + skin) * Math.min(1, t / 0.002) * gain;
    L[i] += v * gl;
    R[i] += v * gr;
    VL[i] += v * gl * send;
    VR[i] += v * gr * send;
  }
}

function hat(t0, gain) {
  if (!on('hat')) return;
  gain *= MIX.hat;
  const [n0, n1] = span(t0, 0.12);
  const lp = new Lpf();
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const x = noise();
    const v = (x - lp.run(x, 4500, 0.8)) * Math.exp(-t / 0.022) * gain * 0.7;
    L[i] += v;
    R[i] += v;
    VL[i] += v * 0.1;
    VR[i] += v * 0.1;
  }
}

function snare(t0, gain) {
  if (!on('snare')) return;
  gain *= MIX.snare;
  const [n0, n1] = span(t0, 0.4);
  const lp = new Lpf();
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const v = (lp.run(noise(), 5200, 0.6) * Math.exp(-t / 0.085) + Math.sin(TAU * 188 * t) * Math.exp(-t / 0.05) * 0.5) * gain;
    L[i] += v;
    R[i] += v;
    VL[i] += v * 0.3;
    VR[i] += v * 0.3;
  }
}

/** A drum roll that tightens and swells into a cut. */
function roll(t0, dur, gain) {
  const hits = Math.round(dur / 0.075);
  for (let k = 0; k < hits; k++) {
    const u = k / hits;
    snare(t0 + u * dur, gain * (0.25 + 0.75 * u * u));
  }
}

/** Noise and a rising sawtooth climbing into a cut, cut off at the very end. */
function riser(t0, dur, gain) {
  if (!on('fx')) return;
  gain *= MIX.fx;
  const [n0, n1] = span(t0, dur);
  const bp = new Lpf();
  let ps = 0;
  for (let i = n0; i < n1; i++) {
    const u = (i - n0) / (n1 - n0);
    const e = u * u;
    bp.run(noise(), 250 * 2 ** (4.6 * u), 0.35);
    const f = 110 * 2 ** u;
    ps += f / SR;
    if (ps >= 1) ps -= 1;
    const saw = 2 * ps - 1 - blep(ps, f / SR);
    const v = (bp.band * 1.4 + saw * 0.25) * e * gain * Math.min(1, (1 - u) / 0.02);
    L[i] += v;
    R[i] += v;
    VL[i] += v * 0.5;
    VR[i] += v * 0.5;
  }
}

/** A breath of noise that rises and falls round a point. */
function swell(t0, dur, gain) {
  if (!on('fx')) return;
  gain *= MIX.fx;
  const [n0, n1] = span(t0, dur);
  const bp = new Lpf();
  for (let i = n0; i < n1; i++) {
    const u = (i - n0) / (n1 - n0);
    bp.run(noise(), 900 * 2 ** (2.2 * u), 0.5);
    const v = bp.band * Math.sin(Math.PI * u) ** 2 * gain;
    L[i] += v;
    R[i] += v;
    VL[i] += v * 0.6;
    VR[i] += v * 0.6;
  }
}

/** Engines: low noise that shudders. */
function rumble(t0, dur, gain) {
  if (!on('fx')) return;
  gain *= MIX.fx;
  const [n0, n1] = span(t0, dur);
  const lp = new Lpf();
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = Math.min(1, t / 1.2) * Math.min(1, (dur - t) / 2.2);
    const v = lp.run(noise(), 170, 0.9) * 7 * e * gain * (0.8 + 0.2 * Math.sin(TAU * 3.1 * t));
    L[i] += v;
    R[i] += v;
    VL[i] += v * 0.2;
    VR[i] += v * 0.2;
  }
}

/** Wind over the ice. */
function wind(t0, dur, gain) {
  if (!on('fx')) return;
  gain *= MIX.fx;
  const [n0, n1] = span(t0, dur);
  const bl = new Lpf();
  const br = new Lpf();
  for (let i = n0; i < n1; i++) {
    const t = (i - n0) / SR;
    const e = Math.min(1, t / 1.6) * Math.min(1, (dur - t) / 1.6);
    const fc = 520 + 260 * Math.sin(TAU * 0.11 * t) + 120 * Math.sin(TAU * 0.37 * t + 1);
    bl.run(noise(), fc, 0.45);
    br.run(noise(), fc * 1.1, 0.45);
    const g = e * gain * (0.75 + 0.25 * Math.sin(TAU * 0.19 * t));
    L[i] += bl.band * g;
    R[i] += br.band * g;
    VL[i] += bl.band * g * 0.5;
    VR[i] += br.band * g * 0.5;
  }
}

/* ------------------------------------------------------------------ the score */

const B = {};
for (const s of STARTS) B[s.id] = s.seconds / BAR;
const at = (bar, beat = 0) => bar * BAR + beat * BEAT;
const CH = {
  Dm: ['D2', 'A2', 'D3', 'F3', 'A3'],
  Bb: ['Bb1', 'F2', 'Bb2', 'D3', 'F3'],
  C: ['C2', 'G2', 'C3', 'E3', 'G3'],
  F: ['F2', 'C3', 'F3', 'A3', 'C4'],
  Gm: ['G1', 'D3', 'G3', 'Bb3', 'D4'],
  A: ['A1', 'E3', 'A3', 'C#4', 'E4'],
  Eb: ['Eb2', 'Bb2', 'Eb3', 'G3', 'Bb3'],
  D: ['D2', 'A2', 'D3', 'F#3', 'A3'],
  Dsus: ['D2', 'A2', 'D3', 'E3', 'A3'],
};

/** A cut with a flash: a soft hit under it, and a breath of noise leading into it. */
function cut(id) {
  const t = B[id] * BAR;
  boom(t, 0.5, { decay: 0.9, f0: 70, f1: 38 });
  swell(t - 0.45, 0.9, 0.035);
}

/* open: the frozen world from orbit. */
wind(at(B.open), at(B.title) + 1.2 - at(B.open), 0.05);
pad(at(B.open), at(B.title) - at(B.open) - 0.1, ['D2', 'A2', 'D3'], 0.22, { attack: 2.2, cutoff: 420, release: 1.2, send: 0.5 });
bell(at(B.open, 2), 'A5', 0.05, { decay: 3 });
bell(at(B.open + 1, 0), 'D6', 0.045, { decay: 3 });
bell(at(B.open + 1, 2), 'F6', 0.04, { decay: 3 });
riser(at(B.open + 1), BAR, 0.15);

/* title: the hit, the theme on bells. */
{
  const t0 = at(B.title);
  boom(t0, 0.9);
  for (const [n, g] of [['D2', 0.2], ['A2', 0.16], ['D3', 0.16], ['F3', 0.14]]) brass(t0, BAR * 2 - 0.3, n, g);
  pad(t0, BAR * 2 - 0.2, ['A4', 'D5', 'E5', 'F5'], 0.07, { attack: 0.8, cutoff: 2600, send: 0.9 });
  for (const [n, beat, g] of [['D5', 0, 0.12], ['A5', 2, 0.11], ['F5', 4, 0.11], ['E5', 6, 0.1]]) bell(at(B.title, beat), n, g);
  [2, 3, 3.5].forEach((bt, k) => taiko(at(B.title + 1, bt), 0.2 + 0.06 * k));
}

/* command: the pulse starts. */
{
  cut('command');
  const b = B.command;
  for (let k = 0; k < 8; k++) bass(at(b, k * 0.5), BEAT * 0.42, 'D2', 0.22);
  for (let k = 0; k < 4; k++) bass(at(b + 1, k * 0.5), BEAT * 0.42, 'Bb1', 0.22);
  for (let k = 0; k < 4; k++) bass(at(b + 1, 2 + k * 0.5), BEAT * 0.42, 'C2', 0.22);
  pad(at(b), BAR - 0.1, CH.Dm, 0.11, { attack: 0.4, cutoff: 1300 });
  pad(at(b + 1), BAR / 2 - 0.05, CH.Bb, 0.11, { attack: 0.3, cutoff: 1300, release: 0.6 });
  pad(at(b + 1, 2), BAR / 2 - 0.05, CH.C, 0.12, { attack: 0.3, cutoff: 1500, release: 0.6 });
  for (let k = 0; k < 16; k++) hat(at(b, k * 0.5 + 0.25), k % 2 ? 0.05 : 0.035);
  for (const [bt, g] of [[0, 0.3], [2, 0.26]]) taiko(at(b, bt), g);
  for (const [bt, g] of [[0, 0.3], [2, 0.28], [3, 0.24], [3.5, 0.3]]) taiko(at(b + 1, bt), g);
  for (const [beat, n, g] of [[0, 'D5', 0.12], [1, 'A4', 0.09], [2, 'A5', 0.12], [3, 'F5', 0.09], [4, 'F5', 0.12], [5, 'D5', 0.09], [6, 'E5', 0.12], [7, 'G5', 0.1]]) {
    pluck(at(b, beat), n, g);
  }
}

/* battle: drums, a driving bass, the theme in brass. */
{
  cut('battle');
  const b = B.battle;
  [['D2', CH.Dm], ['Bb1', CH.Bb], ['C2', CH.C]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.1, { attack: 0.15, cutoff: 1700, release: 0.5 });
    for (let i = 0; i < 16; i++) bass(at(bar, i * 0.25), BEAT * 0.2, i % 4 === 2 ? up(low, 1) : low, 0.2 + 0.02 * k);
    for (let i = 0; i < 8; i++) hat(at(bar, i * 0.5), 0.04 + 0.01 * (i % 2));
    [0, 1.5, 2, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.42 : 0.3));
    snare(at(bar, 1), 0.16);
    snare(at(bar, 3), 0.18);
    for (const n of chord.slice(2)) brass(at(bar), BEAT * 0.9, n, 0.1);
  });
  for (const [beat, n, g] of [[0, 'D4', 0.15], [2, 'A4', 0.16], [4, 'Bb4', 0.16], [6, 'F4', 0.15], [8, 'E4', 0.15], [10, 'G4', 0.17]]) {
    brass(at(b, beat), BEAT * 2 - 0.05, n, g);
  }
  roll(at(b + 2, 2), BAR / 2, 0.2);
}

/* armor: the pilot walks up to the machine and climbs in; from the hatch on, the pulse is the engine's. */
{
  cut('armor');
  const b = B.armor;
  /* The frame the capture has the pilot climb in on (tools/trailer/capture.mjs, the armor shot). */
  const hatch = at(b) + 30 / 30;
  boom(hatch, 0.55, { decay: 0.8, f0: 80, f1: 42 });
  for (const n of ['D4', 'A4']) bell(hatch, n, 0.08, { decay: 1.6 });
  for (let k = 0; k < 4; k++) bass(at(b, k * 0.5), BEAT * 0.42, 'D2', 0.2);
  for (let k = 0; k < 4; k++) bass(at(b, 2 + k * 0.5), BEAT * 0.42, 'D2', 0.22);
  for (let k = 0; k < 8; k++) bass(at(b + 1, k * 0.5), BEAT * 0.42, k < 4 ? 'Bb1' : 'C2', 0.24);
  pad(at(b), BAR - 0.1, CH.Dm, 0.1, { attack: 0.3, cutoff: 1200 });
  pad(at(b + 1), BAR / 2 - 0.05, CH.Bb, 0.11, { attack: 0.25, cutoff: 1400, release: 0.6 });
  pad(at(b + 1, 2), BAR / 2 - 0.05, CH.C, 0.12, { attack: 0.25, cutoff: 1600, release: 0.6 });
  for (let k = 0; k < 16; k++) hat(at(b, k * 0.5 + 0.25), k % 2 ? 0.05 : 0.035);
  for (const [bt, g] of [[0, 0.3], [2, 0.28]]) taiko(at(b, bt), g);
  for (const [bt, g] of [[0, 0.34], [1, 0.24], [2, 0.3], [3, 0.26], [3.5, 0.32]]) taiko(at(b + 1, bt), g);
  for (const [beat, n, g] of [[0, 'D4', 0.11], [2, 'A4', 0.11], [4, 'Bb4', 0.12], [6, 'C5', 0.13]]) brass(at(b, beat), BEAT * 2 - 0.05, n, g);
  roll(at(b + 1, 3), BEAT, 0.16);
}

/* eyes: inside the line: the same war, closer and faster. */
{
  cut('eyes');
  const b = B.eyes;
  [['D2', CH.Dm], ['C2', CH.C]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.1, { attack: 0.15, cutoff: 1900, release: 0.5 });
    for (let i = 0; i < 16; i++) bass(at(bar, i * 0.25), BEAT * 0.2, i % 4 === 2 ? up(low, 1) : low, 0.2);
    for (let i = 0; i < 16; i++) hat(at(bar, i * 0.25), i % 4 === 0 ? 0.05 : 0.03);
    [0, 1, 1.5, 2, 3, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.42 : 0.28));
    snare(at(bar, 1), 0.17);
    snare(at(bar, 3), 0.19);
    for (const n of chord.slice(2)) brass(at(bar), BEAT * 0.9, n, 0.09);
  });
  for (const [beat, n, g] of [[0, 'A4', 0.14], [1, 'D5', 0.14], [2, 'F5', 0.15], [4, 'E5', 0.15], [5, 'G5', 0.15], [6, 'C6', 0.16]]) {
    brass(at(b, beat), BEAT - 0.04, n, g, { bright: 0.8 });
  }
  roll(at(b + 1, 2), BAR / 2, 0.2);
}

/* mech: twelve metres of machine walking: every step is a drum, and the ground answers. */
{
  const b = B.mech;
  boom(at(b), 0.65, { decay: 1.4, f0: 70, f1: 34 });
  rumble(at(b), BAR * 2, 0.16);
  [['Eb2', CH.Eb], ['D2', CH.Dm]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11, { attack: 0.2, cutoff: 1000, release: 0.6 });
    for (const bt of [0, 2]) {
      boom(at(bar, bt), 0.48, { decay: 0.7, f0: 64, f1: 32 });
      taiko(at(bar, bt), 0.34, { f: 62 });
    }
    bass(at(bar), BAR - 0.1, low, 0.26, { attack: 0.02, release: 0.4 });
    for (const n of chord.slice(0, 3)) brass(at(bar), BEAT * 1.6, n, 0.11, { attack: 0.12 });
  });
  brass(at(b), BEAT * 2 - 0.05, 'Eb4', 0.15);
  brass(at(b, 2), BEAT * 2 - 0.05, 'D4', 0.15);
  brass(at(b + 1), BAR - 0.1, 'A4', 0.16);
  roll(at(b + 1, 3), BEAT, 0.18);
}

/* storm: the blizzard takes the sound away: wind, a low chord, and bells that can barely be heard. */
{
  cut('storm');
  const b = B.storm;
  wind(at(b) - 0.4, BAR * 2 + 0.8, 0.3);
  pad(at(b), BAR - 0.05, CH.Gm, 0.1, { attack: 0.9, cutoff: 700, release: 0.9 });
  pad(at(b + 1), BAR - 0.05, CH.A, 0.1, { attack: 0.9, cutoff: 800, release: 0.9 });
  bass(at(b), BAR - 0.1, 'G1', 0.2, { attack: 0.3, release: 0.5 });
  bass(at(b + 1), BAR - 0.1, 'A1', 0.2, { attack: 0.3, release: 0.5 });
  for (const [bar, beat, n] of [[0, 0, 'D5'], [0, 2, 'Bb4'], [1, 0, 'E5'], [1, 2, 'C#5']]) bell(at(b + bar, beat), n, 0.05, { decay: 3 });
  for (const bt of [0, 2]) taiko(at(b, bt), 0.22, { f: 70 });
  for (const bt of [0, 2, 3]) taiko(at(b + 1, bt), 0.24, { f: 70 });
}

/* night: under the aurora the fight goes on, small and bright under a sky that does not care. */
{
  cut('night');
  const b = B.night;
  [['Bb1', CH.Bb], ['F2', CH.F]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.1, { attack: 0.5, cutoff: 1300, release: 0.8 });
    pad(at(bar), BAR - 0.05, chord.slice(2).map((n) => up(n, 2)), 0.045, { attack: 0.9, cutoff: 4500, send: 1, release: 0.8 });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.18);
    [0, 1.5, 2, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.3 : 0.2));
    snare(at(bar, 3), 0.12);
    for (let i = 0; i < 8; i++) hat(at(bar, i * 0.5 + 0.25), 0.03);
  });
  ['D6', 'F6', 'A6', 'F6', 'C6', 'F6', 'A6', 'C7'].forEach((n, k) => bell(at(b, k * 0.5), n, 0.05, { decay: 2.4, pan: k % 2 ? 0.5 : -0.5 }));
  brass(at(b + 1), BEAT * 2 - 0.05, 'A4', 0.12, { bright: 0.6 });
  brass(at(b + 1, 2), BEAT * 2 - 0.05, 'C5', 0.13, { bright: 0.7 });
  riser(at(b + 1, 2), BAR / 2, 0.12);
}

/* hover: the warship comes over the top of the lens: its engines first, then its shadow. */
{
  cut('hover');
  const b = B.hover;
  boom(at(b), 0.6, { decay: 1.6 });
  rumble(at(b), BAR * 2 + 0.4, 0.3);
  swell(at(b), BAR * 1.5, 0.07);
  [['D2', CH.Dm], ['Bb1', CH.Bb]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11, { attack: 0.3, cutoff: 1400, release: 0.6 });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.24);
    [0, 2, 2.5, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.42 : 0.3, { f: 76 }));
    for (const n of chord.slice(0, 3)) brass(at(bar), BEAT * 1.8, n, 0.1);
  });
  brass(at(b), BAR - 0.1, 'D4', 0.14);
  brass(at(b + 1), BAR - 0.1, 'F4', 0.15);
  roll(at(b + 1, 3), BEAT, 0.2);
}

/* fighter: the fastest thing in the film: everything at double time, and a climb into the next cut. */
{
  cut('fighter');
  const b = B.fighter;
  [['C2', CH.C], ['A1', CH.A]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.1, { attack: 0.1, cutoff: 2200, release: 0.4 });
    for (let i = 0; i < 16; i++) bass(at(bar, i * 0.25), BEAT * 0.2, i % 4 === 3 ? up(low, 1) : low, 0.2 + 0.02 * k);
    for (let i = 0; i < 16; i++) hat(at(bar, i * 0.25), i % 2 ? 0.045 : 0.03);
    [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.4 : 0.26));
    snare(at(bar, 1), 0.18);
    snare(at(bar, 3), 0.2);
    for (const n of chord.slice(2)) brass(at(bar), BEAT * 0.9, n, 0.09);
  });
  for (const [beat, n, g] of [[0, 'E5', 0.13], [0.5, 'G5', 0.13], [1, 'C6', 0.14], [2, 'G5', 0.13], [3, 'E5', 0.13], [4, 'E5', 0.14], [4.5, 'A5', 0.14], [5, 'C#6', 0.15], [6, 'E6', 0.16]]) {
    brass(at(b, beat), BEAT * 0.5 - 0.03, n, g, { bright: 0.85 });
  }
  riser(at(b + 1), BAR, 0.16);
  roll(at(b + 1, 2), BAR / 2, 0.22);
}

/* lander: the throttle comes off and the thing comes down: the drums slow with it, and it is on the ground. */
{
  cut('lander');
  const b = B.lander;
  rumble(at(b), BAR * 2, 0.24);
  [['Bb1', CH.Bb], ['C2', CH.C]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11, { attack: 0.3, cutoff: 1500, release: 0.6 });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.22);
    for (const n of chord.slice(1, 4)) brass(at(bar), BEAT * 1.8, n, 0.09);
  });
  /* The frame the capture lets the throttle go on (tools/trailer/capture.mjs, the lander shot). */
  const off = at(b) + 60 / 30;
  for (const bt of [0, 1, 2, 3]) taiko(at(b, bt), 0.34);
  for (const bt of [0, 1, 2, 3]) taiko(at(b + 1, bt), 0.36, { f: 78 });
  for (const bt of [0, 1, 2]) taiko(at(off + bt), 0.3, { f: 70 });
  brass(at(b), BEAT * 2 - 0.05, 'F5', 0.13);
  brass(at(b, 2), BEAT * 2 - 0.05, 'D5', 0.13);
  brass(at(b + 1), BEAT * 2 - 0.05, 'E5', 0.13);
  brass(at(b + 1, 2), BEAT * 2 - 0.05, 'C5', 0.13);
  riser(at(b + 1, 2), BAR / 2, 0.12);
}
/* foot: the pulse of a heart, an arpeggio that climbs out of the dark. */
{
  const b = B.foot;
  boom(at(b), 0.5, { decay: 1.2 });
  pad(at(b), BAR - 0.05, CH.Gm, 0.1, { attack: 0.6, cutoff: 900, release: 0.8 });
  pad(at(b + 1), BAR - 0.05, CH.A, 0.11, { attack: 0.6, cutoff: 1100, release: 0.6 });
  for (let k = 0; k < 2; k++) {
    boom(at(b + k, 0), 0.3, { decay: 0.5, f0: 60, f1: 40 });
    boom(at(b + k, 0.75), 0.22, { decay: 0.4, f0: 60, f1: 40 });
  }
  ['G4', 'Bb4', 'D5', 'G5', 'D5', 'Bb4', 'G4', 'Bb4'].forEach((n, k) => pluck(at(b, k * 0.5), n, 0.1 + 0.004 * k));
  ['A4', 'C#5', 'E5', 'A5', 'E5', 'C#5', 'A4', 'C#5'].forEach((n, k) => pluck(at(b + 1, k * 0.5), n, 0.11 + 0.006 * k));
  riser(at(b + 1, 2), BAR / 2, 0.13);
}

/* soar: the body leaves the ground. */
{
  const b = B.soar;
  boom(at(b), 0.6, { decay: 1.3 });
  [CH.F, CH.C, CH.Dm].forEach((chord, k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11, { attack: 0.35, cutoff: 1900 + 300 * k, release: 0.7 });
    pad(at(bar), BAR - 0.05, chord.slice(2).map((n) => up(n, 1)), 0.05, { attack: 0.5, cutoff: 3200, send: 0.9 });
    taiko(at(bar, 0), 0.36);
    taiko(at(bar, 2), 0.28);
    taiko(at(bar, 3.5), 0.24);
    for (let i = 0; i < 16; i++) pluck(at(bar, i * 0.25), up(chord[(i + k) % chord.length], i % 8 >= 4 ? 2 : 1), 0.07 + 0.003 * i);
  });
  brass(at(b), BAR - 0.1, 'A4', 0.13, { bright: 0.7 });
  brass(at(b + 1), BEAT * 2 - 0.05, 'G4', 0.13, { bright: 0.7 });
  brass(at(b + 1, 2), BEAT * 2 - 0.05, 'C5', 0.14, { bright: 0.8 });
  brass(at(b + 2), BAR - 0.1, 'D5', 0.16, { bright: 0.9 });
  roll(at(b + 2, 2), BAR / 2, 0.18);
}

/* star: a held breath in the night, then the star is kindled and the chord turns major. */
{
  const b = B.star;
  pad(at(b), BEAT * 2.5, ['D2', 'D3'], 0.16, { attack: 0.5, cutoff: 300, release: 0.6, send: 0.4 });
  pad(at(b), BEAT * 2.5, ['A5'], 0.02, { attack: 0.8, cutoff: 5000, release: 0.5, send: 1 });
  /* The frame the capture kindles the star on (tools/trailer/capture.mjs, the star shot). */
  const kindle = at(b) + 45 / 30;
  boom(kindle, 0.45, { decay: 1.4, f0: 90, f1: 45 });
  pad(kindle, BAR * 2 - BEAT * 2.5 - 0.1, CH.D, 0.14, { attack: 0.25, cutoff: 2400, release: 1.2 });
  pad(kindle, BAR * 2 - BEAT * 2.5 - 0.1, ['D5', 'F#5', 'A5', 'D6'], 0.06, { attack: 0.3, cutoff: 4200, send: 0.9 });
  ['D5', 'F#5', 'A5', 'D6', 'F#6'].forEach((n, k) => bell(kindle + k * 0.09, n, 0.09, { decay: 2.6 }));
  brass(at(b + 1), BEAT * 2 - 0.05, 'D4', 0.12, { bright: 0.7 });
  brass(at(b + 1, 2), BEAT * 2 - 0.05, 'A4', 0.13, { bright: 0.8 });
}

/* boss: the weight of the thing in the well. */
{
  const b = B.boss;
  boom(at(b), 0.9, { decay: 1.6 });
  [['D2', CH.Dm], ['Eb2', CH.Eb], ['D2', CH.Dm]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11, { attack: 0.12, cutoff: 1100, release: 0.5 });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.26);
    [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((bt, i) => taiko(at(bar, bt), i === 0 ? 0.5 : 0.34, { f: 70 }));
    snare(at(bar, 1), 0.18);
    snare(at(bar, 3), 0.2);
    for (const n of chord.slice(0, 3)) brass(at(bar), BEAT * 0.8, n, 0.1);
  });
  for (const [beat, len, n, g] of [[0, 1, 'D4', 0.16], [1, 1, 'Eb4', 0.15], [2, 1, 'D4', 0.16], [3, 1, 'C4', 0.15], [4, 1.5, 'F4', 0.16], [5.5, 1.5, 'Eb4', 0.16], [7, 1, 'D4', 0.16]]) {
    brass(at(b, beat), BEAT * len - 0.04, n, g);
  }
  brass(at(b + 2), BAR - 0.1, 'A4', 0.18);
  pad(at(b + 2, 2), BAR / 2 - 0.05, CH.A, 0.1, { attack: 0.3, cutoff: 1500, release: 0.4 });
  roll(at(b + 2, 2), BAR / 2, 0.24);
  riser(at(b + 2, 1), BAR * 0.75, 0.18);
}

/* well: the ignition, the climb, and the other wells answering one by one. */
{
  const w = at(B.well);
  boom(w, 1.0, { decay: 2.2 });
  for (const n of ['D4', 'A4', 'D5']) bell(w, n, 0.12, { decay: 3.5 });
  pad(w, BAR - 0.05, CH.Dm, 0.12, { attack: 0.2, cutoff: 1500 });
  riser(w + 1.0, 3.2, 0.2);
  /* The same notes, on the same frames, that the game rings as each well lights (4.2 s on, one every 0.2 s). */
  ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'G5', 'A5', 'C6', 'D6'].forEach((n, k) => bell(w + 4.2 + k * 0.2, n, 0.11, { decay: 3 }));
  const reveal = w + 4.4;
  boom(reveal, 0.8, { decay: 2 });
  pad(reveal, BAR - 4.4 - 0.05, CH.Dm, 0.14, { attack: 0.2, cutoff: 2200, release: 0.6 });
  pad(reveal, BAR - 4.4 - 0.05, ['D5', 'F5', 'A5', 'D6'], 0.07, { attack: 0.3, cutoff: 4000, send: 0.9, release: 0.6 });
  pad(at(B.well + 1), BAR / 2 - 0.05, CH.Bb, 0.14, { attack: 0.2, cutoff: 2200, release: 0.6 });
  pad(at(B.well + 1, 2), BAR / 2 - 0.05, CH.C, 0.15, { attack: 0.2, cutoff: 2400, release: 0.6 });
  for (const n of CH.Bb.slice(1, 4)) brass(at(B.well + 1), BEAT * 1.8, n, 0.1);
  for (const n of CH.C.slice(1, 4)) brass(at(B.well + 1, 2), BEAT * 1.8, n, 0.1);
  brass(reveal, BEAT * 0.55, 'D5', 0.16);
  brass(at(B.well + 1), BEAT * 1.4, 'A5', 0.16);
  brass(at(B.well + 1, 1.5), BEAT * 0.9, 'F5', 0.15);
  brass(at(B.well + 1, 2.5), BEAT * 1.4, 'E5', 0.16);
  for (const [bt, g] of [[0, 0.44], [1.5, 0.32], [2, 0.4], [3, 0.34], [3.5, 0.38]]) taiko(at(B.well + 1, bt), g);
  roll(at(B.well + 1, 3), BEAT, 0.2);
}

/* fleet: the quiet above the world. */
{
  const b = B.fleet;
  cut('fleet');
  pad(at(b), BAR - 0.05, CH.Bb, 0.12, { attack: 0.8, cutoff: 1600, release: 1 });
  pad(at(b + 1), BAR - 0.05, CH.F, 0.12, { attack: 0.8, cutoff: 1800, release: 1 });
  pad(at(b), BAR * 2 - 0.1, ['D5', 'F5', 'A5'], 0.045, { attack: 1.5, cutoff: 3500, send: 1 });
  bass(at(b), BAR - 0.1, 'Bb1', 0.2, { attack: 0.3, release: 0.5 });
  bass(at(b + 1), BAR - 0.1, 'F1', 0.2, { attack: 0.3, release: 0.5 });
  bell(at(b, 2), 'D6', 0.07, { decay: 3 });
  bell(at(b + 1, 0), 'F6', 0.07, { decay: 3 });
  bell(at(b + 1, 2), 'A6', 0.06, { decay: 3 });
}

/* hull: the cruiser's flank fills the lens: the theme of the battle, slowed until it is the size of a city. */
{
  cut('hull');
  const b = B.hull;
  rumble(at(b), BAR * 2 + 0.4, 0.2);
  [['D2', CH.Dm], ['Bb1', CH.Bb]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.12, { attack: 0.6, cutoff: 1500, release: 0.9 });
    pad(at(bar), BAR - 0.05, chord.slice(2).map((n) => up(n, 1)), 0.045, { attack: 1.0, cutoff: 3200, send: 0.9, release: 0.9 });
    bass(at(bar), BAR - 0.1, low, 0.24, { attack: 0.1, release: 0.5 });
    taiko(at(bar, 0), 0.36, { f: 70 });
    taiko(at(bar, 2), 0.26, { f: 70 });
    for (const n of chord.slice(0, 3)) brass(at(bar), BEAT * 2.2, n, 0.1, { attack: 0.2 });
  });
  for (const [beat, n, g] of [[0, 'D5', 0.13], [2, 'A4', 0.12], [4, 'F5', 0.14], [6, 'D5', 0.13]]) bell(at(b, beat), n, g, { decay: 3 });
  brass(at(b), BAR - 0.1, 'A4', 0.13);
  brass(at(b + 1), BAR - 0.1, 'Bb4', 0.14);
  swell(at(b + 1, 2), BAR / 2 + 0.4, 0.05);
}
/* lift: engines, and everything building to the release. */
{
  const b = B.lift;
  boom(at(b), 0.9, { decay: 2 });
  rumble(at(b), 6.5, 0.3);
  [['D2', CH.Dm], ['Bb1', CH.Bb], ['C2', CH.C]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.11 + 0.02 * k, { attack: 0.3, cutoff: 1500 + 400 * k });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.22 + 0.03 * k);
    const hits = k === 0 ? [0, 1, 2, 3] : k === 1 ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75];
    hits.forEach((bt, i) => taiko(at(bar, bt), (i === 0 ? 0.44 : 0.28) + 0.04 * k, { f: 76 }));
  });
  brass(at(b), BAR - 0.1, 'D4', 0.14);
  brass(at(b + 1), BAR - 0.1, 'F4', 0.15);
  brass(at(b + 2), BAR - 0.1, 'G4', 0.17);
  roll(at(b + 2, 2), BAR / 2, 0.24);
  riser(at(b + 2), BAR, 0.2);
}

/* upper: out of the air. */
{
  const b = B.upper;
  boom(at(b), 0.9, { decay: 2 });
  swell(at(b) - 0.3, 2.4, 0.05);
  pad(at(b), BAR - 0.05, CH.F, 0.14, { attack: 0.2, cutoff: 2400, release: 1 });
  pad(at(b + 1), BAR - 0.05, CH.C, 0.14, { attack: 0.3, cutoff: 2600, release: 1 });
  pad(at(b), BAR - 0.05, ['A5', 'C6', 'F6'], 0.05, { attack: 0.5, cutoff: 4200, send: 0.9 });
  pad(at(b + 1), BAR - 0.05, ['G5', 'C6', 'E6'], 0.05, { attack: 0.5, cutoff: 4200, send: 0.9 });
  bass(at(b), BAR - 0.1, 'F2', 0.24, { attack: 0.05, release: 0.4 });
  bass(at(b + 1), BAR - 0.1, 'C2', 0.24, { attack: 0.05, release: 0.4 });
  taiko(at(b, 0), 0.44);
  taiko(at(b + 1, 0), 0.4);
  taiko(at(b + 1, 3), 0.3);
  taiko(at(b + 1, 3.5), 0.34);
  brass(at(b), BAR - 0.1, 'A5', 0.15, { bright: 0.8 });
  brass(at(b + 1), BEAT * 2 - 0.05, 'G5', 0.15, { bright: 0.8 });
  brass(at(b + 1, 2), BEAT * 2 - 0.05, 'C6', 0.16, { bright: 0.8 });
  bell(at(b), 'A5', 0.07);
  bell(at(b + 1), 'G5', 0.07);
  bell(at(b + 1, 2), 'C6', 0.07);
}

/* station: what the colony fleet left behind: nobody speaks, the bells do. */
{
  const b = B.station;
  boom(at(b), 0.5, { decay: 2.2, f0: 60, f1: 30 });
  pad(at(b), BAR - 0.05, CH.Bb, 0.1, { attack: 1.0, cutoff: 1100, release: 1.2 });
  pad(at(b + 1), BAR - 0.05, CH.Gm, 0.1, { attack: 0.9, cutoff: 1100, release: 1.2 });
  pad(at(b), BAR * 2 - 0.1, ['D5', 'F5'], 0.035, { attack: 1.6, cutoff: 3800, send: 1 });
  bass(at(b), BAR * 2 - 0.1, 'Bb1', 0.18, { attack: 0.4, release: 0.8 });
  for (const [bar, beat, n] of [[0, 1, 'F5'], [0, 3, 'D6'], [1, 1, 'G5'], [1, 3, 'Bb5']]) bell(at(b + bar, beat), n, 0.07, { decay: 3.2, pan: bar ? 0.4 : -0.4 });
  swell(at(b) + 0.2, 2.2, 0.04);
}

/* belt: the shattered belt: metal turning in the dark, and a pulse that does not let go. */
{
  const b = B.belt;
  boom(at(b), 0.6, { decay: 1.8 });
  [['Eb2', CH.Eb], ['A1', CH.A]].forEach(([low, chord], k) => {
    const bar = b + k;
    pad(at(bar), BAR - 0.05, chord, 0.1, { attack: 0.5, cutoff: 1300, release: 0.8 });
    for (let i = 0; i < 8; i++) bass(at(bar, i * 0.5), BEAT * 0.4, low, 0.2);
    for (let i = 0; i < 8; i++) hat(at(bar, i * 0.5 + 0.25), i % 2 ? 0.04 : 0.025);
    for (const bt of [0, 2]) taiko(at(bar, bt), 0.3, { f: 72 });
    for (const n of chord.slice(1, 4)) brass(at(bar), BEAT * 1.8, n, 0.08);
  });
  for (const [beat, n] of [[0, 'Bb5'], [1, 'G5'], [2, 'Eb5'], [3, 'G5'], [4, 'C#6'], [5, 'A5'], [6, 'E5'], [7, 'A5']]) bell(at(b, beat), n, 0.06, { decay: 2.2, pan: beat % 2 ? 0.6 : -0.6 });
  riser(at(b + 1, 2), BAR / 2, 0.13);
  roll(at(b + 1, 3), BEAT, 0.14);
}
/* gate: something old, still waiting. */
{
  const b = B.gate;
  boom(at(b), 0.55, { decay: 2.4, f0: 60, f1: 28 });
  pad(at(b), BAR - 0.05, CH.Dsus, 0.1, { attack: 1.0, cutoff: 1200, release: 1 });
  pad(at(b + 1), BAR - 0.05, CH.Gm, 0.1, { attack: 0.8, cutoff: 1200, release: 1 });
  pad(at(b + 2), BAR / 2 - 0.05, CH.Bb, 0.1, { attack: 0.6, cutoff: 1300, release: 0.8 });
  pad(at(b + 2, 2), BAR / 2 - 0.05, CH.A, 0.12, { attack: 0.5, cutoff: 1700, release: 0.8 });
  bass(at(b), BAR * 2 - 0.1, 'D2', 0.2, { attack: 0.4, release: 0.6 });
  bass(at(b + 2), BAR - 0.1, 'A2', 0.22, { attack: 0.2, release: 0.4 });
  for (const [n, bar, beat] of [['A5', 0, 0], ['E5', 0, 2], ['D5', 1, 0], ['Bb5', 1, 2], ['A5', 2, 0], ['C#6', 2, 2]]) {
    bell(at(b + bar, beat), n, 0.09, { decay: 3.2 });
  }
  riser(at(b + 2, 2), BAR / 2, 0.12);
}

/* end: the last chord, the theme once more, this time in the major. */
{
  const b = B.end;
  const e = at(b);
  boom(e, 1.0, { decay: 2.6 });
  pad(e, BAR * 2.6, CH.D, 0.15, { attack: 0.15, cutoff: 2200, release: 1.8 });
  pad(e, BAR * 2.6, ['D5', 'F#5', 'A5', 'D6'], 0.07, { attack: 0.4, cutoff: 4000, send: 0.9, release: 1.8 });
  for (const [n, g] of [['D2', 0.18], ['A2', 0.14], ['D3', 0.14], ['F#3', 0.13]]) brass(e, BAR * 2 - 0.2, n, g);
  bass(e, BAR * 2.6, 'D2', 0.26, { attack: 0.02, release: 1 });
  bell(e, 'D5', 0.13, { decay: 3 });
  bell(at(b, 2), 'A5', 0.12, { decay: 3 });
  bell(at(b + 1), 'F#5', 0.12, { decay: 3 });
  bell(at(b + 1, 2), 'E5', 0.11, { decay: 3 });
  bell(at(b + 2), 'D5', 0.13, { decay: 4 });
  taiko(at(b + 1), 0.3);
  taiko(at(b + 2), 0.26);
}

/* ------------------------------------------------------------------ the room, the master, the file */

/** A Freeverb-style reverb: eight damped combs into four all-passes, the right side a little longer. */
function reverb(input, spread) {
  const out = new Float32Array(TOTAL);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((n) => {
    const buf = new Float32Array(Math.round(((n + spread) * SR) / 44100));
    return { buf, i: 0, store: 0 };
  });
  const passes = [556, 441, 341, 225].map((n) => {
    const buf = new Float32Array(Math.round(((n + spread) * SR) / 44100));
    return { buf, i: 0 };
  });
  const room = 0.86;
  const damp = 0.28;
  for (let i = 0; i < TOTAL; i++) {
    const x = input[i] * 0.015;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.store = o * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * room;
      if (++c.i >= c.buf.length) c.i = 0;
      y += o;
    }
    for (const a of passes) {
      const o = a.buf[a.i];
      a.buf[a.i] = y + o * 0.5;
      if (++a.i >= a.buf.length) a.i = 0;
      y = o - y;
    }
    out[i] = y;
  }
  return out;
}

function rms(a, b) {
  let s = 0;
  for (let i = 0; i < TOTAL; i++) s += a[i] * a[i] + b[i] * b[i];
  return Math.sqrt(s / (2 * TOTAL));
}

const mono = new Float32Array(TOTAL);
for (let i = 0; i < TOTAL; i++) mono[i] = (VL[i] + VR[i]) * 0.5;
const wl = reverb(mono, 0);
const wr = reverb(mono, 23);
/* The room sits about ten decibels under the dry sound. */
const wetGain = (0.3 * rms(L, R)) / rms(wl, wr);

const fadeOut = Math.round(2.6 * SR);
let peak = 0;
for (let i = 0; i < TOTAL; i++) {
  const left = TOTAL - fadeOut;
  const fo = i > left ? Math.cos(((i - left) / fadeOut) * (Math.PI / 2)) ** 2 : 1;
  L[i] = (L[i] + wl[i] * wetGain) * fo;
  R[i] = (R[i] + wr[i] * wetGain) * fo;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
/* A soft knee, so that the hits are rounded off instead of clipped, and the quiet parts come up a little. */
const drive = 1.1;
const norm = 1 / peak;
for (let i = 0; i < TOTAL; i++) {
  L[i] = (Math.tanh(L[i] * norm * drive) / Math.tanh(drive)) * 0.89;
  R[i] = (Math.tanh(R[i] * norm * drive) / Math.tanh(drive)) * 0.89;
}

const data = Buffer.alloc(TOTAL * 4);
for (let i = 0; i < TOTAL; i++) {
  data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), i * 4);
  data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), i * 4 + 2);
}
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + data.length, 4);
head.write('WAVE', 8);
head.write('fmt ', 12);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22);
head.writeUInt32LE(SR, 24);
head.writeUInt32LE(SR * 4, 28);
head.writeUInt16LE(4, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(data.length, 40);
mkdirSync(join(root, 'build/trailer'), { recursive: true });
const out = join(root, 'build/trailer/score.wav');
writeFileSync(out, Buffer.concat([head, data]));

/* How loud each bar is, to see the shape of the piece without hearing it. */
const perBar = Math.round(BAR * SR);
const db = (x) => (20 * Math.log10(Math.max(x, 1e-6))).toFixed(1).padStart(6);
const lines = [];
for (let b = 0; b * perBar < TOTAL; b++) {
  let s = 0;
  let c = 0;
  for (let i = b * perBar; i < Math.min(TOTAL, (b + 1) * perBar); i++) {
    s += L[i] * L[i] + R[i] * R[i];
    c += 2;
  }
  lines.push(String(b).padStart(2) + ':' + db(Math.sqrt(s / c)));
}
console.log('bar levels, dBFS rms: ' + lines.join('  '));
console.log('family ' + (SOLO || 'all') + ': rms ' + db(rms(L, R)) + ' dBFS, peak before the knee ' + peak.toFixed(3));
console.log('wrote ' + out + ', ' + (TOTAL / SR).toFixed(2) + ' s, peak before the knee ' + peak.toFixed(3));
