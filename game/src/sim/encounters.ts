import { SIM_HZ } from '../engine/loop';
import { Rng } from '../engine/rng';

/**
 * Encounters in the wild (docs/02 §7.1): every few minutes something happens somewhere on the ice that
 * the player may run to, or away from. One at a time, in an order drawn from the seed: a bag of the four
 * kinds is emptied before any comes again. Unlike the weather an encounter depends on the battle (where
 * the player's base is, what is standing where), so its state is part of a save.
 */
export const ENC_METEOR = 0;
/** A herd of beasts crosses the map from one edge to the other and attacks whatever it meets. */
export const ENC_STAMPEDE = 1;
/** A signal in the ruins: the hero stands at it long enough to read it and gets a relic. */
export const ENC_RUIN = 2;
/** A wreck from orbit: the player's units take it apart, and the noise brings beasts. */
export const ENC_WRECK = 3;
export const ENC_COUNT = 4;
export const ENC_NAMES = ['陨石坠落', '兽群迁徙', '遗迹信号', '坠毁残骸'];
export const ENC_LINES = [
  '一颗陨石拖着火尾落向冰原，落点周围会被夷平',
  '地面在震：成队的星兽正穿过这片冰原',
  '旧时代遗迹里有东西醒了，信号只会亮几分钟',
  '一艘旧时代的飞船从轨道上掉了下来',
];
export const ENC_NOTES = [
  '躲开落点 · 坠落后派任意单位去拾取星陨晶：稀有元素 +60、矿物 +150',
  '兽群会攻击沿途的一切 · 每只都会留下星骸',
  '主角在信号旁站定 8 秒解读 · 得到一件旧时代遗物（星术 +1 级）',
  '派部队在残骸旁拆解 · 拆解声会引来星兽 · 矿物 +400、稀有元素 +30',
];
/** What the marker over an encounter says while it is under way. */
export const ENC_LABELS = ['陨石落点', '兽群', '遗迹信号', '残骸'];

/** Nothing under way; a warning is counting down to the thing itself; the thing is there to be dealt with. */
export const ENC_IDLE = 0;
export const ENC_WARN = 1;
export const ENC_ACTIVE = 2;

/** What EV_ENCOUNTER says happened, in its second number. */
export const ENC_EV_ANNOUNCE = 0;
/** The meteor or the wreck has come down; the herd has come over the edge of the map. */
export const ENC_EV_ARRIVE = 1;
export const ENC_EV_DONE = 2;
export const ENC_EV_FAILED = 3;
/** The salvage of the wreck has been heard: beasts are on their way. */
export const ENC_EV_STIR = 4;

/** The first encounter comes this many seconds in; after one ends, the next comes this long after. */
export const ENC_FIRST = 300;
export const ENC_GAP: readonly [number, number] = [150, 240];
/** When there is nowhere to put an encounter, or the tide is on, it is put off by this many seconds. */
export const ENC_RETRY = 30;
/** The beasts of a herd crossing the map belong to no nest: they are marked with this one. */
export const NEST_STAMPEDE = -2;

/** Seconds of warning before the meteor comes down, the radius it flattens and the damage at its centre. */
export const METEOR_WARN = 20;
export const METEOR_RADIUS = 45;
export const METEOR_DAMAGE = 900;
/** How long the crystal it leaves lies there, how close a unit must come to take it, and what it gives. */
export const METEOR_CACHE = 180;
export const METEOR_REACH = 24;
export const METEOR_RARE = 60;
export const METEOR_MINERALS = 150;

/** Seconds of warning before a herd comes over the edge, and how long it may take to cross. */
export const STAMPEDE_WARN = 15;
export const STAMPEDE_TIME = 300;
/** How close to the far edge a beast of the herd must come to have crossed. */
export const STAMPEDE_EXIT = 70;

/** How long the signal lasts, how close the hero must stand, and how long reading it takes. */
export const RUIN_TIME = 240;
export const RUIN_REACH = 30;
export const RUIN_READ = 8;
/** How far from the player's base a signal may be, and how far clear of any building. */
export const RUIN_FAR = 2200;
export const RUIN_CLEAR = 200;
/** The relic is left on the ground as a husk of this tier, to be smelted or stored like any other. */
export const RUIN_RELIC_TIER = 3;

/** Seconds the wreck takes to come down, the radius it hits and the damage there. */
export const WRECK_WARN = 12;
export const WRECK_RADIUS = 20;
export const WRECK_DAMAGE = 250;
/** How long the wreck lies there, how close a unit must be to work on it, and unit-seconds of work it takes. */
export const WRECK_TIME = 300;
export const WRECK_REACH = 40;
export const WRECK_WORK = 40;
/** More than this many units at once add nothing. */
export const WRECK_CREW = 4;
/** How far the salvage is along when the beasts hear it, and how far off they come from. */
export const WRECK_STIR = 0.35;
export const WRECK_STIR_FROM = 350;
export const WRECK_MINERALS = 400;
export const WRECK_RARE = 30;

/** Where an encounter may be put: this far from the player's base core, and this far clear of every building and of the main well. */
export const ENC_NEAR = 350;
export const ENC_FAR = 1100;
export const ENC_CLEAR = 150;
export const ENC_WELL_CLEAR = 250;
/**
 * The player is told where an encounter is, so its site is in sight for them while it is under way (for a
 * herd, the edge it is coming over, until it is on the map), this far round it.
 */
export const ENC_SIGHT = 70;
/** A herd on the move is felt through the ground: the player sees this far round each of its beasts. */
export const HERD_SIGHT = 30;

const PACK_LENGTH = 17;

/** The state of the encounters: plain numbers, so that a snapshot is one flat list. */
export class Encounters {
  readonly rng: Rng;
  /** The step the next encounter is announced at. */
  next = ENC_FIRST * SIM_HZ;
  /** The kinds already drawn from the current bag, one bit each. */
  bag = 0;
  /** How many encounters have been announced: each one is a little harder than the last. */
  count = 0;
  kind = -1;
  phase = ENC_IDLE;
  /** Where it is, in metres. For a herd this is a point on its way across. */
  x = 0;
  z = 0;
  /** Seconds left of the current phase. */
  timer = 0;
  /** How far the reading of a signal or the salvage of a wreck has got, 0 to 1. */
  progress = 0;
  /** For a herd, where it comes in; and where it leaves. */
  ax = 0;
  az = 0;
  bx = 0;
  bz = 0;
  /** For a wreck, whether the beasts have been stirred. */
  stirred = 0;
  /** For a herd: how many came, and how many have crossed. */
  size = 0;
  escaped = 0;

  constructor(seed: number) {
    this.rng = new Rng(seed ^ 0x7f4a7c15);
  }

  /** The next kind from the bag; a new bag once all four have come. */
  draw(): number {
    if (this.bag === (1 << ENC_COUNT) - 1) this.bag = 0;
    let left = 0;
    for (let k = 0; k < ENC_COUNT; k++) if ((this.bag & (1 << k)) === 0) left++;
    let pick = Math.floor(this.rng.next() * left);
    for (let k = 0; k < ENC_COUNT; k++) {
      if ((this.bag & (1 << k)) !== 0) continue;
      if (pick-- === 0) {
        this.bag |= 1 << k;
        return k;
      }
    }
    return ENC_METEOR;
  }

  /** Nothing is under way any more; the next one comes after a gap. */
  end(step: number): void {
    this.kind = -1;
    this.phase = ENC_IDLE;
    this.timer = 0;
    this.progress = 0;
    this.stirred = 0;
    this.next = step + Math.round((ENC_GAP[0] + (ENC_GAP[1] - ENC_GAP[0]) * this.rng.next()) * SIM_HZ);
  }

  pack(): number[] {
    return [
      this.rng.state, this.next, this.bag, this.count, this.kind, this.phase, this.x, this.z, this.timer, this.progress,
      this.ax, this.az, this.bx, this.bz, this.stirred, this.size, this.escaped,
    ];
  }

  unpack(rows: readonly number[]): void {
    if (rows.length !== PACK_LENGTH) throw new Error('encounters of the snapshot have the wrong shape');
    this.rng.state = rows[0];
    this.next = rows[1];
    this.bag = rows[2];
    this.count = rows[3];
    this.kind = rows[4];
    this.phase = rows[5];
    this.x = rows[6];
    this.z = rows[7];
    this.timer = rows[8];
    this.progress = rows[9];
    this.ax = rows[10];
    this.az = rows[11];
    this.bx = rows[12];
    this.bz = rows[13];
    this.stirred = rows[14];
    this.size = rows[15];
    this.escaped = rows[16];
  }
}

/** The beasts of the k-th beast of the n-th herd, as tiers 1 … 3: a later herd brings bigger ones. */
export function herdTier(count: number, k: number): number {
  const top = Math.min(3, 1 + (count >> 1));
  return top - (k % top);
}

/** How many beasts the n-th herd brings (n counts from 1). */
export function herdSize(count: number): number {
  return Math.min(10, 5 + count);
}
