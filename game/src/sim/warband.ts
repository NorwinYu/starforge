import { SIM_HZ } from '../engine/loop';
import { ARMOR_MATRIX, ARMOR_NAMES, DMG_NAMES, HITS_AIR, UNIT_BEAST_FIRST, UNIT_DEFS } from './defs';

/**
 * How the beasts fight as a wild that learns (docs/02 §7.2): they lie in wait under the snow, they raid
 * the player's base on the aurora nights, they come at it from two sides at once, and what they send is
 * chosen against what the player fights with. The state of the raid is a handful of plain numbers, part
 * of a save; the ambushers and the raiders are ordinary beasts with a role and a mark (sim/beasts.ts).
 */

/** The beasts of a raid are marked with this nest. */
export const NEST_RAID = -3;
/** Beasts that lay in an ambush, or stayed behind in the wild when a raid slunk off, are marked with this one. */
export const NEST_WARBAND = -4;

/** A raid sets out this many seconds into an aurora night: one raid a night, at most. */
export const RAID_DELAY = 40;
/** How far from what it is after a raid gathers, and the angles of its two prongs either side of straight out from the player's core. */
export const RAID_FROM = 650;
export const RAID_MAIN_ANGLE = 0.35;
export const RAID_FLANK_ANGLE = -1.0;
/** However the map's edge bends them, the two prongs set out at least this far apart, in radians round what they are after. */
export const RAID_PRONGS_APART = 0.9;
/** The share of a raid that goes round with the flank. */
export const RAID_FLANK = 0.4;
/** A raid shakes the ground like a herd: the player sees this far round each raider. */
export const RAID_SIGHT = 30;
export const RAID_MAX = 16;
/** How much a defensive building and a unit of the player's near a building put a raid off it, against each metre it lies from the core. */
export const RAID_TOWER_WEIGHT = 150;
export const RAID_UNIT_WEIGHT = 8;

/** How many beasts the n-th raid brings (n from 0), given how many fighting units the player has. */
export function raidSize(raids: number, army: number): number {
  return Math.min(RAID_MAX, 6 + 2 * raids + Math.floor(army / 8));
}

/** The highest tier the n-th raid may bring: the first stays with the first two, then one more each time, up to the flying fourth. */
export function raidTop(raids: number): number {
  return Math.min(4, 2 + raids);
}

/** An ambusher springs when something it can hit comes this close, and every ambusher this close to it springs with it. */
export const LURK_SPRING = 55;
export const LURK_GROUP = 50;
/** How far the hero senses an ambusher under the snow, by realm (sim/hero.ts): not at all before the second. */
export const LURK_SENSE = [0, 0, 110, 180, 260, 320, 400, 480];
/** How sunk into the ground a sensed ambusher is drawn, as a share of its height. */
export const LURK_SINK = 0.5;
/** Seconds between two new ambushes, and how many ambushers may lie in the wild at once. */
export const AMBUSH_EVERY = 150;
export const AMBUSH_MAX = 15;
export const AMBUSH_SIZE = 3;
/** An ambush lies this far clear of every building and of every other ambush. */
export const AMBUSH_CLEAR = 220;
export const AMBUSH_APART = 160;
/** The ambushes that are there when the battle begins lie on the way to these nests, a share of the way out from the player's core. */
export const AMBUSH_START = 3;

/** What EV_WARBAND says happened, in its first number. */
export const WB_EV_RAID = 0;
export const WB_EV_REPELLED = 1;
export const WB_EV_WITHDRAW = 2;
export const WB_EV_AMBUSH = 3;
/** What the raid was after has fallen: it goes for the next weakest place. */
export const WB_EV_RETARGET = 4;

export const RAID_IDLE = 0;
/** The night has begun and the raid is gathering. */
export const RAID_GATHER = 1;
export const RAID_ON = 2;

const PACK_LENGTH = 13;

export class Warbands {
  /** The step the aurora night that was last raided (or let go) began at. */
  night = -1;
  phase = RAID_IDLE;
  /** Seconds left of the gathering. */
  timer = 0;
  /** How many raids have set out. */
  raids = 0;
  /** The building the raid is after, and where it stands. */
  target = -1;
  tx = 0;
  tz = 0;
  /** Where the two prongs set out from. */
  ax = 0;
  az = 0;
  bx = 0;
  bz = 0;
  /** How many came. */
  size = 0;
  /** The step the next ambush is laid at. */
  nextAmbush = AMBUSH_EVERY * SIM_HZ;

  pack(): number[] {
    return [this.night, this.phase, this.timer, this.raids, this.target, this.tx, this.tz, this.ax, this.az, this.bx, this.bz, this.size, this.nextAmbush];
  }

  unpack(rows: readonly number[]): void {
    if (rows.length !== PACK_LENGTH) throw new Error('warbands of the snapshot have the wrong shape');
    [this.night, this.phase, this.timer, this.raids, this.target, this.tx, this.tz, this.ax, this.az, this.bx, this.bz, this.size, this.nextAmbush] = rows;
  }
}

/**
 * What a side fights with, for the wild to answer: the share of its firepower that does each kind of
 * damage (kinetic, energy, explosive), the share of its strength that flies, and its firepower in all.
 */
export interface ArmyProfile {
  dmg: [number, number, number];
  air: number;
  dps: number;
  /** How many fighting units it has. */
  units: number;
}

export function emptyProfile(): ArmyProfile {
  return { dmg: [0, 0, 0], air: 0, dps: 0, units: 0 };
}

/**
 * How much the wild wants a beast of a tier against a side: the less of that side's firepower its
 * armour lets through, the more; and against a side with much in the air, the more if it can hit the air.
 */
export function counterWeight(p: ArmyProfile, tier: number): number {
  const def = UNIT_DEFS[UNIT_BEAST_FIRST + tier - 1];
  const total = p.dmg[0] + p.dmg[1] + p.dmg[2];
  let through = 1;
  if (total > 0) {
    through = 0;
    for (let d = 0; d < 3; d++) through += (p.dmg[d] / total) * ARMOR_MATRIX[def.armor][d];
  }
  let w = 1 / (through * through);
  w *= (def.hits & HITS_AIR) !== 0 ? 1 + 2 * p.air : 1 - 0.6 * p.air;
  return w;
}

/** A tier from 1 to `top`, drawn by counterWeight with `roll` in [0, 1). */
export function counterTier(p: ArmyProfile, top: number, roll: number): number {
  let sum = 0;
  for (let t = 1; t <= top; t++) sum += counterWeight(p, t);
  let at = roll * sum;
  for (let t = 1; t <= top; t++) {
    at -= counterWeight(p, t);
    if (at < 0) return t;
  }
  return top;
}

/** The tier the wild wants most against a side, up to `top`. */
export function favouredTier(p: ArmyProfile, top: number): number {
  let best = 1;
  for (let t = 2; t <= top; t++) if (counterWeight(p, t) > counterWeight(p, best)) best = t;
  return best;
}

/** The kind of damage most of a side's firepower does; -1 when it has none. */
export function mainDamage(p: ArmyProfile): number {
  if (p.dps <= 0) return -1;
  let best = 0;
  for (let d = 1; d < 3; d++) if (p.dmg[d] > p.dmg[best]) best = d;
  return best;
}

/** What the banner says when a raid sets out (sim EV_WARBAND): its name, where it goes, and what it answers. */
export const RAID_NAME = '夜袭';

export function raidLine(target: string): string {
  return '星兽趁极光夜兵分两路，扑向你的' + target;
}

/**
 * The note under the banner, from the raid's event: `code` is the kind of damage most of the player's
 * firepower does (3 for none), plus 4 when much of the army flies; `tier` is the tier sent to answer it.
 */
export function raidNote(code: number, tier: number): string {
  const def = UNIT_DEFS[UNIT_BEAST_FIRST + tier - 1];
  const md = code & 3;
  let best = 0;
  for (let d = 1; d < 3; d++) if (ARMOR_MATRIX[def.armor][d] > ARMOR_MATRIX[def.armor][best]) best = d;
  const yours = md < 3 ? '你的火力以' + DMG_NAMES[md] + '为主' : '你几乎没有火力';
  const air = code >= 4 ? '、空中力量多' : '';
  const up = (def.hits & HITS_AIR) !== 0 ? '，能对空' : '';
  return yours + air + ' · 来的多是' + def.label + '（' + ARMOR_NAMES[def.armor] + up + '）· 用' + DMG_NAMES[best] + '打它最痛';
}
