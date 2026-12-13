import { musicVolume, onSettings, sfxVolume } from './settings';

/** What the score plays: nothing, the calm of the ice, or the tide. */
export type MusicMode = 'off' | 'calm' | 'tide';
export type ShotKind = 'kinetic' | 'energy' | 'explosive';

/* The score: four chords in D minor, each a bar long, voiced low. */
const BAR = 9;
const CHORDS = [
  [73.42, 110, 174.61],
  [58.27, 87.31, 146.83],
  [87.31, 130.81, 220],
  [65.41, 98, 164.81],
];

/** The wind's loudness and the centre of its band under a sky that is this much blizzard and this much night. */
function windGain(storm: number, night: number): number {
  return 0.12 * (1 + 1.6 * storm) * (1 - 0.35 * night);
}
function windPitch(storm: number): number {
  return 380 + 260 * storm;
}

/**
 * Sound effects and the score, synthesised as they are played: the game ships no audio files. The
 * audio context is made on the first call after the player has touched the page, as browsers require,
 * and every method is a no-op where there is no audio at all. Effects and the score have their own
 * buses, so the two volumes in the settings are independent.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private effects: GainNode | null = null;
  private score: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: { src: AudioBufferSourceNode; lfo: OscillatorNode; band: BiquadFilterNode; gain: GainNode } | null = null;
  /** The weather the wind was last set to, so it is only retuned when the sky has really changed. */
  private windStorm = 0;
  private windNight = 0;
  private musicMode: MusicMode = 'off';
  private musicTimer = 0;
  private nextBar = 0;
  private bar = 0;
  private shots = 0;
  private shotAt = 0;
  private booms = 0;
  private boomAt = 0;
  private readonly unsubscribe: () => void;

  constructor() {
    this.unsubscribe = onSettings(() => this.applyVolume());
  }

  private applyVolume(): void {
    if (this.effects) this.effects.gain.value = sfxVolume();
    if (this.score) this.score.gain.value = musicVolume();
  }

  /** True while sound can actually be made. */
  private get live(): boolean {
    return this.ctx !== null && this.effects !== null && this.ctx.state === 'running';
  }

  /** Call from a key press or a click: browsers only start audio once the player has touched the page. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.connect(ctx.destination);
      const effects = ctx.createGain();
      effects.gain.value = sfxVolume();
      effects.connect(master);
      const score = ctx.createGain();
      score.gain.value = musicVolume();
      score.connect(master);
      /* Two seconds of white noise, the raw material of every effect. */
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let seed = 0x2f6e2b1;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        data[i] = (seed >>> 8) / 8388608 - 1;
      }
      this.ctx = ctx;
      this.effects = effects;
      this.score = score;
      this.noise = noise;
      this.startWind();
      if (this.musicMode !== 'off') this.startMusic();
    } catch {
      /* No audio here: the game is silent and otherwise unchanged. */
    }
  }

  /** One oscillator with a plucked envelope; `glide` is the pitch it slides to, 0 for none. */
  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0, glide = 0): void {
    const ctx = this.ctx;
    const effects = this.effects;
    if (!ctx || !effects) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (glide > 0) osc.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(effects);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** A burst of filtered noise; `glide` is the frequency the filter slides to, 0 for none. */
  private burst(dur: number, gain: number, type: BiquadFilterType, freq: number, q = 0.8, when = 0, glide = 0): void {
    const ctx = this.ctx;
    const effects = this.effects;
    const noise = this.noise;
    if (!ctx || !effects || !noise) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (glide > 0) filter.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(effects);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }

  /**
   * A boot in snow: a short crunch of band-passed noise, brighter and louder the harder the step.
   * `pace` is 0 for a slow step and 1 for a full run.
   */
  step(pace: number): void {
    if (!this.live) return;
    this.burst(0.11 + 0.05 * pace, 0.05 + 0.07 * pace, 'bandpass', 900 + pace * 700 + Math.random() * 300, 0.8);
  }

  /**
   * A shot. `near` is how close it is to what the camera looks at, 0 at the edge of hearing and 1 on
   * top of it; a battle of hundreds would otherwise be a wall of noise, so only a few play at a time.
   */
  shot(kind: ShotKind, near: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.live || near <= 0.02) return;
    const now = ctx.currentTime;
    if (now - this.shotAt > 0.1) {
      this.shotAt = now;
      this.shots = 0;
    }
    if (this.shots >= 6) return;
    this.shots++;
    const g = 0.05 * near * near;
    if (kind === 'kinetic') {
      this.burst(0.07, g * 1.4, 'bandpass', 1800 + Math.random() * 900, 1.2);
    } else if (kind === 'energy') {
      this.tone(900 + Math.random() * 500, 0.12, g, 'sawtooth', 0, 300);
    } else {
      this.burst(0.18, g * 1.6, 'lowpass', 500, 0.7, 0, 120);
      this.tone(110, 0.16, g * 1.2, 'sine', 0, 50);
    }
  }

  /** Something blows up: `size` is 0 for a small one and 1 for a stronghold. */
  boom(size: number, near: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.live || near <= 0.02) return;
    /* Dozens die in a step when a strike lands: a couple of them are heard, as with shots. The big ones always are. */
    const now = ctx.currentTime;
    if (now - this.boomAt > 0.1) {
      this.boomAt = now;
      this.booms = 0;
    }
    if (this.booms >= 2 && size < 0.9) return;
    this.booms++;
    const g = 0.22 * near * (0.5 + size);
    this.burst(0.45 + size * 0.9, g, 'lowpass', 320, 0.7, 0, 60);
    this.tone(70, 0.35 + size * 0.5, g * 0.8, 'sine', 0, 30);
  }

  /** The smelting takes hold: a short low swell, so the key is heard to have done something at once. */
  smeltStart(): void {
    if (!this.live) return;
    this.tone(260, 0.3, 0.05, 'triangle', 0, 520);
    this.burst(0.25, 0.03, 'bandpass', 1400, 1, 0, 3600);
  }

  /** A husk goes into the furnace: a rising shimmer. */
  smelt(): void {
    if (!this.live) return;
    this.burst(0.5, 0.06, 'highpass', 3000, 0.7, 0, 8000);
    this.tone(520, 0.5, 0.05, 'sine', 0, 1040);
  }

  /** The body breaks through: a chord that climbs. */
  surge(): void {
    if (!this.live) return;
    [220, 330, 440, 660].forEach((f, n) => this.tone(f, 0.9, 0.09, 'triangle', n * 0.08));
    this.burst(1.2, 0.1, 'lowpass', 200, 0.7, 0, 900);
  }

  /** A goal is reached: two notes of a bell. */
  chime(): void {
    if (!this.live) return;
    this.tone(880, 0.6, 0.07, 'sine');
    this.tone(1320, 0.7, 0.06, 'sine', 0.12);
  }

  /** A wave of the tide sets out: a horn far away. */
  horn(): void {
    if (!this.live) return;
    this.tone(73.4, 2.2, 0.1, 'sawtooth');
    this.tone(110, 2.2, 0.07, 'sawtooth', 0.05);
  }

  /** The well is lit: the ground hums and the light climbs. */
  ignite(): void {
    if (!this.live) return;
    this.burst(2.5, 0.3, 'lowpass', 200, 0.7, 0, 40);
    this.tone(55, 2.5, 0.15, 'sine', 0, 220);
  }

  /** The camera leaves the ground: a long breath of noise that opens up, and a chord that climbs with it. */
  ascend(): void {
    if (!this.live) return;
    this.burst(4.2, 0.07, 'bandpass', 160, 0.6, 0, 1500);
    [110, 165, 220, 330].forEach((f, n) => this.tone(f, 3.8, 0.045, 'triangle', n * 0.55));
  }

  /** The ship lifts off: a long roar that rises out of the ground, under a wash of jet noise. */
  liftoff(): void {
    if (!this.live) return;
    this.burst(7.5, 0.3, 'lowpass', 120, 0.7, 0, 70);
    this.burst(6, 0.1, 'bandpass', 380, 0.5, 0.4, 1600);
    this.tone(41, 6.5, 0.16, 'sawtooth', 0, 33);
  }

  /** The ship burns out of orbit: a rush of noise that climbs out of hearing. */
  warp(): void {
    if (!this.live) return;
    this.burst(1.6, 0.18, 'bandpass', 260, 1, 0, 7000);
    this.tone(110, 1.4, 0.08, 'sawtooth', 0, 880);
  }

  /** Light runs round the gate: a slow chord, one note after another. */
  gate(): void {
    if (!this.live) return;
    [98, 147, 196, 294].forEach((f, n) => this.tone(f, 4.5, 0.05, 'sine', n * 0.45));
  }

  /** The next act is named: a low chord that holds. */
  title(): void {
    if (!this.live) return;
    [73.4, 110, 146.8, 220].forEach((f, n) => this.tone(f, 5, 0.06, 'triangle', n * 0.08));
  }

  /** One more well answers: a bell, a step higher for each one. */
  answer(n: number): void {
    if (!this.live) return;
    const f = 196 * Math.pow(2, n / 12);
    this.tone(f, 1.5, 0.05, 'sine');
    this.tone(f * 1.5, 1.7, 0.03, 'sine', 0.06);
  }

  /** Something is coming out in the wild: two notes of a warning, twice. */
  alarm(): void {
    if (!this.live) return;
    for (let k = 0; k < 2; k++) {
      this.tone(659, 0.22, 0.045, 'triangle', k * 0.6);
      this.tone(880, 0.3, 0.045, 'triangle', k * 0.6 + 0.26);
    }
  }

  /** The player's side is being hit somewhere out of sight: three short low pulses. */
  alert(): void {
    if (!this.live) return;
    for (let k = 0; k < 3; k++) this.tone(330, 0.12, 0.04, 'square', k * 0.18);
  }

  /** Something big comes down out of the sky: the ground taking it, a long rumble, and rock and ice raining down after. */
  impact(near: number): void {
    if (!this.live) return;
    const g = Math.max(0.3, near);
    this.burst(2.6, 0.4 * g, 'lowpass', 260, 0.7, 0, 40);
    this.tone(48, 2.2, 0.2 * g, 'sine', 0, 28);
    this.burst(1.6, 0.05 * g, 'bandpass', 2200, 0.5, 0.35, 900);
  }

  /** Beasts burst out from under the snow: a thump of snow thrown up, and a growl that drops. */
  snarl(near: number): void {
    if (!this.live || near <= 0.02) return;
    const g = Math.max(0.3, near);
    this.burst(0.5, 0.18 * g, 'lowpass', 700, 0.8, 0, 120);
    this.tone(92, 0.9, 0.07 * g, 'sawtooth', 0.05, 52);
    this.tone(97, 0.8, 0.05 * g, 'sawtooth', 0.08, 58);
  }

  /** A frost burst gathers: a cold whine that climbs, over a hiss of ice. */
  frost(near: number): void {
    if (!this.live) return;
    const g = Math.max(0.4, near);
    this.tone(1250, 1.5, 0.035 * g, 'sine', 0, 2600);
    this.tone(1875, 1.3, 0.02 * g, 'sine', 0.1, 3700);
    this.burst(1.6, 0.05 * g, 'highpass', 4200, 0.6, 0, 9000);
  }

  /** The burst breaks: ice cracking all at once, and the thump of it under. */
  shatter(near: number): void {
    if (!this.live || near <= 0.02) return;
    const g = Math.max(0.3, near);
    this.burst(0.5, 0.2 * g, 'highpass', 2600, 0.9, 0, 700);
    this.burst(0.7, 0.18 * g, 'lowpass', 300, 0.7, 0, 50);
    this.tone(62, 0.6, 0.12 * g, 'sine', 0, 34);
  }

  /** The master of the tide roars and calls its guard: a long growl that falls, and ice grinding over it. */
  roar(): void {
    if (!this.live) return;
    this.tone(82, 2.2, 0.12, 'sawtooth', 0, 41);
    this.tone(87, 2.0, 0.09, 'sawtooth', 0.04, 44);
    this.burst(2.0, 0.12, 'bandpass', 900, 0.6, 0.1, 260);
  }

  /** A raid sets out on an aurora night: drums out in the dark, under a horn. */
  warcry(): void {
    if (!this.live) return;
    for (let k = 0; k < 4; k++) {
      this.burst(0.35, 0.16, 'lowpass', 180, 0.8, k * 0.42, 60);
      this.tone(58, 0.32, 0.1, 'sine', k * 0.42, 40);
    }
    this.tone(65.4, 2.4, 0.08, 'sawtooth', 1.7);
    this.tone(98, 2.2, 0.06, 'sawtooth', 1.75);
  }

  /** War, or a stronghold falling: a low bell. */
  toll(): void {
    if (!this.live) return;
    this.tone(196, 1.2, 0.12, 'triangle');
    this.tone(147, 1.4, 0.1, 'triangle', 0.02);
  }

  /** A key or a button. */
  click(): void {
    if (!this.live) return;
    this.burst(0.03, 0.04, 'highpass', 2500);
  }

  /** The wind over the ice: a band of noise whose pitch drifts. It never stops once it has started. */
  private startWind(): void {
    const ctx = this.ctx;
    const score = this.score;
    const noise = this.noise;
    if (!ctx || !score || !noise || this.wind) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 380;
    band.Q.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const depth = ctx.createGain();
    depth.gain.value = 200;
    lfo.connect(depth).connect(band.frequency);
    const g = ctx.createGain();
    g.gain.value = windGain(this.windStorm, this.windNight);
    band.frequency.value = windPitch(this.windStorm);
    src.connect(band).connect(g).connect(score);
    src.start();
    lfo.start();
    this.wind = { src, lfo, band, gain: g };
  }

  /**
   * Tune the wind to the sky, 0 to 1 of a blizzard and of a night (sim/weather.ts): a storm howls louder
   * and higher, the night under the aurora is quieter than the day. Call every frame; it only touches
   * the audio graph when the sky has moved on.
   */
  weather(storm: number, night: number): void {
    if (Math.abs(storm - this.windStorm) < 0.02 && Math.abs(night - this.windNight) < 0.02) return;
    this.windStorm = storm;
    this.windNight = night;
    const ctx = this.ctx;
    const wind = this.wind;
    if (!ctx || !wind) return;
    wind.gain.gain.setTargetAtTime(windGain(storm, night), ctx.currentTime, 0.5);
    wind.band.frequency.setTargetAtTime(windPitch(storm), ctx.currentTime, 0.5);
  }

  /** The blizzard arrives: a long gust that rises and falls. */
  gust(): void {
    if (!this.live) return;
    this.burst(3.2, 0.12, 'bandpass', 300, 0.7, 0, 1100);
  }

  /** The aurora lights: a high glassy chord that hangs in the air. */
  shimmer(): void {
    if (!this.live) return;
    for (const [freq, when] of [[1318.5, 0], [1760, 0.35], [2093, 0.7]]) this.tone(freq, 2.6, 0.025, 'sine', when);
  }

  /** Set what the score plays. It can be set before the page has been touched; it starts with the sound. */
  music(mode: MusicMode): void {
    if (mode === this.musicMode) return;
    this.musicMode = mode;
    if (!this.ctx) return;
    if (mode === 'off') {
      this.stopMusic();
      return;
    }
    this.startMusic();
  }

  private startMusic(): void {
    if (this.musicTimer !== 0 || !this.ctx) return;
    this.nextBar = this.ctx.currentTime + 0.3;
    this.musicTimer = window.setInterval(() => this.schedule(), 1000);
  }

  private stopMusic(): void {
    if (this.musicTimer !== 0) window.clearInterval(this.musicTimer);
    this.musicTimer = 0;
  }

  /** Lay down the bars that start within the next two seconds; the timer calls this once a second. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.score || ctx.state !== 'running') return;
    const tide = this.musicMode === 'tide';
    /* A tab left in the background throttles its timers: come back to the present instead of playing the bars that were missed. */
    if (this.nextBar < ctx.currentTime - BAR) {
      const missed = Math.ceil((ctx.currentTime - this.nextBar) / BAR);
      this.nextBar += missed * BAR;
      this.bar += missed;
    }
    while (this.nextBar < ctx.currentTime + 2) {
      const when = Math.max(0, this.nextBar - ctx.currentTime);
      const chord = CHORDS[this.bar % CHORDS.length];
      for (let n = 0; n < chord.length; n++) this.pad(chord[n], BAR * 1.15, tide ? 0.03 : 0.022, when, tide ? 900 + n * 250 : 520 + n * 160);
      /* The tide adds a slow drum under the chords. */
      if (tide) for (let beat = 0; beat < 6; beat++) this.tone(58, 0.5, 0.09, 'sine', when + beat * 1.5, 34);
      this.bar++;
      this.nextBar += BAR;
    }
  }

  /** One voice of the score: two detuned saws through a low-pass, swelling and fading over a bar. */
  private pad(freq: number, dur: number, gain: number, when: number, cutoff: number): void {
    const ctx = this.ctx;
    const score = this.score;
    if (!ctx || !score) return;
    const t = ctx.currentTime + when;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(gain * 0.7, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    filter.connect(g).connect(score);
    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    }
  }

  dispose(): void {
    this.unsubscribe();
    this.stopMusic();
    if (this.wind) {
      this.wind.src.stop();
      this.wind.lfo.stop();
      this.wind = null;
    }
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.effects = null;
    this.score = null;
    this.noise = null;
  }
}
