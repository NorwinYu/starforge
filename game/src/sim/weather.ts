import { SIM_HZ } from '../engine/loop';
import { Rng } from '../engine/rng';

/**
 * The weather over the battlefield and the turn of the day (docs/02 §8.7). Spells of clear sky alternate
 * with a blizzard or an aurora night, in an order and for lengths drawn from the seed alone: the whole
 * plan is known from the first step, so a save needs nothing more than the step it was made at, and the
 * battle's own random numbers are not touched. The star rises and sets on a clock of its own, also read
 * off the step alone; an aurora night opens at dusk.
 */
export const WEATHER_CLEAR = 0;
/** Wind and snow: everyone sees less and whatever walks or rolls is slowed; the beasts are not. */
export const WEATHER_STORM = 1;
/** The long night under the aurora: less to see, the wild is restless, and the hero's arts come back sooner. */
export const WEATHER_AURORA = 2;
export const WEATHER_COUNT = 3;
export const WEATHER_NAMES = ['晴空', '暴风雪', '极光夜'];
export const WEATHER_LINES = ['风停了，云散开，冰原一眼望得到头', '风雪压下来，十步之外什么都看不清', '恒星沉到地平线下，天上挂满了光幕'];
export const WEATHER_NOTES = ['', '视野 −40% · 地面部队移动 −15% · 星兽不受影响', '视野 −20% · 星兽追得更远、晶巢繁殖更快 · 星术冷却快 30%'];

export const STORM_SIGHT = 0.6;
export const STORM_SPEED = 0.85;
export const AURORA_SIGHT = 0.8;
/** What the dark takes from the sight of everyone but the beasts. */
export const NIGHT_SIGHT = 0.8;
/** At night a wandering pack follows what it sees this much further from home, and a nest gives birth this much sooner. */
export const AURORA_CHASE = 1.5;
export const AURORA_BIRTH = 1 / 0.6;
export const AURORA_ARTS = 1.3;

/**
 * The day (docs/02 §8.7): from dawn to dawn in eight minutes, and nothing but the step it is at decides
 * where the star stands, so a save needs nothing extra. The battle opens a little after sunrise.
 */
export const DAY_SECONDS = 480;
export const DAY_STEPS = DAY_SECONDS * SIM_HZ;
/** How long the sky takes to turn at dusk and at dawn, in seconds. */
const NIGHT_TURN_SECONDS = 20;
const NIGHT_TURN = NIGHT_TURN_SECONDS / DAY_SECONDS;
/** The share of the day already gone when the battle opens: mid-morning, with the first picture in full light. */
const DAY_OPEN = 0.12;
/** The first step at which the star is on the horizon going down. */
const DUSK = Math.round((0.5 - DAY_OPEN) * DAY_STEPS);

/** Where the day stands at `step`: 0 at dawn, a quarter at noon, a half at dusk, three quarters at midnight. */
export function dayPhase(step: number): number {
  const p = step / DAY_STEPS + DAY_OPEN;
  return p - Math.floor(p);
}

/** How dark it is at `step`: 0 in full day, 1 in full night, and a smooth turn of twenty seconds at each end. */
export function nightAt(step: number): number {
  const p = dayPhase(step);
  const half = NIGHT_TURN / 2;
  let k: number;
  if (p >= 0.5) k = Math.min((p - 0.5 + half) / NIGHT_TURN, (1 - p + half) / NIGHT_TURN);
  else k = Math.max((p - 0.5 + half) / NIGHT_TURN, (half - p) / NIGHT_TURN);
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  return k * k * (3 - 2 * k);
}

/** How far a unit or a building of the player's kind sees at `step`, as a share of its usual sight. */
export function sightAt(kind: number, step: number): number {
  return sightUnder(kind, nightAt(step));
}

/** The same, for a dark that is given: the night the hero's star commands stands in for the hour. */
export function sightUnder(kind: number, night: number): number {
  return Math.min(sightScale(kind), 1 - (1 - NIGHT_SIGHT) * night);
}

/** The hour of the day at `step`, from 0 to 24: six at dawn, twelve at noon, eighteen at dusk. */
export function hourAt(step: number): number {
  return (6 + 24 * dayPhase(step)) % 24;
}

/** The battle always opens under a clear sky, for this many seconds: the first steps of the act are not played in a storm. */
export const FIRST_CLEAR = 360;
/** How long each kind of spell lasts, from and to, in seconds. */
const SPELL = [
  [240, 360],
  [120, 180],
  [180, 240],
];
/** The picture turns from one spell to the next over this many seconds, centred on the change. */
export const WEATHER_TURN = 30;
/** Enough spells for far longer than any battle; past the last one the sky stays as it is. */
const SPELLS = 256;

export interface WeatherMix {
  /** How much of a blizzard and how much of a night the picture shows, 0 to 1 each. */
  storm: number;
  night: number;
}

export class WeatherPlan {
  /** The step each spell begins at, and its kind. */
  readonly starts = new Int32Array(SPELLS);
  readonly kinds = new Uint8Array(SPELLS);

  constructor(seed: number) {
    const rng = new Rng(seed ^ 0x5bd1e995);
    let at = 0;
    let last = -1;
    let twice = false;
    for (let i = 0; i < SPELLS; i++) {
      /*
       * A clear sky between every two others; which of the two comes next is a coin toss, except that
       * neither comes three times running.
       */
      let kind = WEATHER_CLEAR;
      if (i % 2 === 1) {
        const toss = rng.next() < 0.5 ? WEATHER_STORM : WEATHER_AURORA;
        kind = twice && toss === last ? WEATHER_STORM + WEATHER_AURORA - toss : toss;
        twice = kind === last;
        last = kind;
      }
      const [lo, hi] = SPELL[kind];
      const seconds = i === 0 ? FIRST_CLEAR : lo + (hi - lo) * rng.next();
      /* An aurora night is a night: it opens at dusk, and the clear sky before it lasts until then. */
      if (kind === WEATHER_AURORA) at = Math.ceil((at - DUSK) / DAY_STEPS) * DAY_STEPS + DUSK;
      this.starts[i] = at;
      this.kinds[i] = kind;
      at += Math.round(seconds * SIM_HZ);
    }
  }

  /** The spell under way at `step`. */
  indexAt(step: number): number {
    let lo = 0;
    let hi = SPELLS - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= step) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  kindAt(step: number): number {
    return this.kinds[this.indexAt(step)];
  }

  /** The step the spell under way at `step` gives way to the next; -1 after the last. */
  endAt(step: number): number {
    const i = this.indexAt(step);
    return i + 1 < SPELLS ? this.starts[i + 1] : -1;
  }

  /** The first step at or after `step` that begins a spell of this kind; -1 if there is none. */
  nextOf(kind: number, step: number): number {
    for (let i = this.indexAt(step) + 1; i < SPELLS; i++) if (this.kinds[i] === kind) return this.starts[i];
    return -1;
  }

  /**
   * What the picture shows at `step` (which may be fractional, between two steps): each spell fades in
   * over the half of WEATHER_TURN before it begins and the half after.
   */
  mix(step: number, out: WeatherMix): WeatherMix {
    const i = this.indexAt(step);
    const half = (WEATHER_TURN * SIM_HZ) / 2;
    let k = 1;
    let other = -1;
    if (i > 0 && step - this.starts[i] < half) {
      other = this.kinds[i - 1];
      k = 0.5 + (step - this.starts[i]) / (2 * half);
    } else if (i + 1 < SPELLS && this.starts[i + 1] - step < half) {
      other = this.kinds[i + 1];
      k = 0.5 + (this.starts[i + 1] - step) / (2 * half);
    }
    k = k * k * (3 - 2 * k);
    const kind = this.kinds[i];
    out.storm = (kind === WEATHER_STORM ? k : 0) + (other === WEATHER_STORM ? 1 - k : 0);
    out.night = (kind === WEATHER_AURORA ? k : 0) + (other === WEATHER_AURORA ? 1 - k : 0);
    return out;
  }
}

/** How far a unit or a building of the player's kind sees under this sky, as a share of its usual sight. */
export function sightScale(kind: number): number {
  return kind === WEATHER_STORM ? STORM_SIGHT : kind === WEATHER_AURORA ? AURORA_SIGHT : 1;
}
