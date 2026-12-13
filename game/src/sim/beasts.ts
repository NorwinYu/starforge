import { MAX_BUILDINGS, MAX_UNITS } from './defs';

/**
 * How a beast lives: what it does when there is nobody in front of it (docs/02 §7).
 *   wander  a pack that roams around its home, chases what it sees and then comes back
 *   guard   stands by its nest and never goes further than the leash
 *   herd    marches with the tide on the lit well
 *   root    never moves at all
 *   lurk    lies under the snow, unseen, until something comes close (sim/warband.ts)
 */
export const BEAST_WANDER = 0;
export const BEAST_GUARD = 1;
export const BEAST_HERD = 2;
export const BEAST_ROOT = 3;
export const BEAST_LURK = 4;

/**
 * What stands in for a nest in `Beasts.nest` when a beast has none: -1 is a beast of the tide's own
 * waves, this is one of the guard the master calls up out of the well, and the marks of a stampede, a
 * raid and an ambush are in encounters.ts and warband.ts. The tide's ceiling counts the first kind only.
 */
export const NEST_GUARD = -5;

/**
 * What the simulation remembers about the beasts that the unit arrays do not already hold: how each one
 * lives, which nest it belongs to, and the state of the tide. Plain typed arrays, so nothing is
 * allocated per step and a snapshot is a flat list of numbers.
 */
export class Beasts {
  readonly role = new Uint8Array(MAX_UNITS);
  /** The nest a beast belongs to, or -1. */
  readonly nest = new Int16Array(MAX_UNITS).fill(-1);
  /** Where a beast comes back to: its nest, the ground its pack roams, or the well it sits on. */
  readonly homeX = new Float32Array(MAX_UNITS);
  readonly homeZ = new Float32Array(MAX_UNITS);
  /** Each nest's tier, which is the tier of the husk it leaves, and the seconds until it next gives birth. */
  readonly nestTier = new Uint8Array(MAX_BUILDINGS);
  readonly nestTimer = new Float32Array(MAX_BUILDINGS);
  /** The tide: whether the well is lit, where it is, which wave is on its way and when, and its master. */
  lit = false;
  wellX = 0;
  wellZ = 0;
  wave = 0;
  timer = 0;
  /** The unit that leads the tide; the tide ends when it dies. -1 while there is none. */
  boss = -1;
  /** How many nests have been destroyed. */
  nestsRazed = 0;
  /**
   * The master's fight: how many of its thresholds it has passed, the seconds of ice it has left, the
   * seconds to its next frost burst, and the burst that is gathering (seconds left, where, how wide).
   */
  bossPhase = 0;
  bossIce = 0;
  novaTimer = 0;
  novaWarn = 0;
  novaX = 0;
  novaZ = 0;
  novaR = 0;
  /** The step at which the master was last hurt. */
  bossHurtAt = 0;
  /* The signature skill of each beast (docs/02 §7.5). */
  /** Seconds until it may start its skill again, the seconds its warning has left, and the seconds its dash or its run under the snow has left. */
  readonly skillCd = new Float32Array(MAX_UNITS);
  readonly skillWind = new Float32Array(MAX_UNITS);
  readonly skillGo = new Float32Array(MAX_UNITS);
  /** Where the skill is aimed: the point it lands on, and the way it runs. */
  readonly skillX = new Float32Array(MAX_UNITS);
  readonly skillZ = new Float32Array(MAX_UNITS);
  readonly skillDx = new Float32Array(MAX_UNITS);
  readonly skillDz = new Float32Array(MAX_UNITS);
  /** 1 while a burrower is under the snow: nothing can see it or touch it. */
  readonly under = new Uint8Array(MAX_UNITS);
  /** 1 while a beast stands inside the shield of a warden. */
  readonly warded = new Uint8Array(MAX_UNITS);
  /**
   * What is about to happen on the ground, for the renderer: eight numbers for each mark, in a row —
   * [skill, x, z, radius, dx, dz, how far it has run 0..1, the beast]. Rebuilt every step, never saved.
   */
  readonly omens: number[] = [];

  /** Everything above as one flat list of numbers, for a snapshot. `high` is how many unit slots there are. */
  pack(high: number = MAX_UNITS): number[] {
    const rows: number[] = [this.lit ? 1 : 0, this.wellX, this.wellZ, this.wave, this.timer, this.boss, this.nestsRazed];
    const nests: number[] = [];
    for (let k = 0; k < MAX_BUILDINGS; k++) {
      if (this.nestTier[k] > 0 || this.nestTimer[k] > 0) nests.push(k, this.nestTier[k], this.nestTimer[k]);
    }
    rows.push(nests.length / 3, ...nests);
    const units: number[] = [];
    for (let i = 0; i < high; i++) units.push(i, this.role[i], this.nest[i], this.homeX[i], this.homeZ[i]);
    rows.push(units.length / 5, ...units);
    rows.push(this.bossPhase, this.bossIce, this.novaTimer, this.novaWarn, this.novaX, this.novaZ, this.novaR, this.bossHurtAt);
    /* Only the beasts that are in the middle of something carry their skill state. */
    const skills: number[] = [];
    for (let i = 0; i < high; i++) {
      if (this.skillCd[i] === 0 && this.skillWind[i] === 0 && this.skillGo[i] === 0 && this.under[i] === 0 && this.warded[i] === 0) continue;
      skills.push(i, this.skillCd[i], this.skillWind[i], this.skillGo[i], this.skillX[i], this.skillZ[i], this.skillDx[i], this.skillDz[i], this.under[i], this.warded[i]);
    }
    rows.push(skills.length / 10, ...skills);
    return rows;
  }

  /** The reverse of pack(). */
  unpack(rows: number[]): void {
    this.lit = rows[0] === 1;
    this.wellX = rows[1];
    this.wellZ = rows[2];
    this.wave = rows[3];
    this.timer = rows[4];
    this.boss = rows[5];
    this.nestsRazed = rows[6];
    this.role.fill(0);
    this.nest.fill(-1);
    this.homeX.fill(0);
    this.homeZ.fill(0);
    this.nestTier.fill(0);
    this.nestTimer.fill(0);
    let at = 7;
    const nests = rows[at++];
    for (let n = 0; n < nests; n++) {
      this.nestTier[rows[at]] = rows[at + 1];
      this.nestTimer[rows[at]] = rows[at + 2];
      at += 3;
    }
    const units = rows[at++];
    for (let n = 0; n < units; n++) {
      const i = rows[at];
      this.role[i] = rows[at + 1];
      this.nest[i] = rows[at + 2];
      this.homeX[i] = rows[at + 3];
      this.homeZ[i] = rows[at + 4];
      at += 5;
    }
    /* Saves before version 12 end here: a fight under way starts again from its first phase. */
    const fight = at < rows.length ? rows.slice(at, at + 8) : [];
    while (fight.length < 8) fight.push(0);
    [this.bossPhase, this.bossIce, this.novaTimer, this.novaWarn, this.novaX, this.novaZ, this.novaR, this.bossHurtAt] = fight;
    at += 8;
    /* Saves before version 14 end here: no beast is in the middle of a skill. */
    this.skillCd.fill(0);
    this.skillWind.fill(0);
    this.skillGo.fill(0);
    this.skillX.fill(0);
    this.skillZ.fill(0);
    this.skillDx.fill(0);
    this.skillDz.fill(0);
    this.under.fill(0);
    this.warded.fill(0);
    this.omens.length = 0;
    const skills = at < rows.length ? rows[at++] : 0;
    for (let s = 0; s < skills; s++) {
      const i = rows[at];
      this.skillCd[i] = rows[at + 1];
      this.skillWind[i] = rows[at + 2];
      this.skillGo[i] = rows[at + 3];
      this.skillX[i] = rows[at + 4];
      this.skillZ[i] = rows[at + 5];
      this.skillDx[i] = rows[at + 6];
      this.skillDz[i] = rows[at + 7];
      this.under[i] = rows[at + 8];
      this.warded[i] = rows[at + 9];
      at += 10;
    }
  }
}

/** How many beasts a wave of the tide brings. */
export function tideSize(wave: number): number {
  return Math.min(12, 3 + wave);
}

/**
 * The tier of the k-th beast of a wave: the highest tier a wave may bring climbs with the wave number
 * (first tier, then second, and so on up to the fifth), and the beasts of a wave count down from it.
 */
export function tideTier(wave: number, k: number): number {
  const top = Math.min(5, 1 + (wave >> 1));
  return top - (k % top);
}

/**
 * How many flying beasts come with a wave on top of those that walk: none with the first, one with the
 * second, and no more than three. They are what makes the tide need anti-air (docs/02 §7.3).
 */
export function tideSky(wave: number): number {
  return wave < 2 ? 0 : Math.min(3, wave - 1);
}
