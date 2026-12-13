import { BUILDING_COMPUTE, BUILDING_LAB, BUILDING_POWER, BUILDING_RARE, GRID, NEST_SITES, STRONGHOLDS, WELL_CX, WELL_CZ } from './defs';
import { Noise2 } from '../engine/noise';
import { Rng } from '../engine/rng';
import { scatterRocks } from './rocks';

/**
 * The kinds of ground on the battlefield (docs/04 §13). The frost plain is what is left where no other
 * kind holds; the others are laid out by hand, so the act has the same shape whatever the seed, and the
 * seed only bends their edges and scatters what stands on them.
 */
export const BIOME_FROST = 0;
/** Crystal grows on veins and heat (docs/01 §1.2): the deep wild where the strongest nests stand. */
export const BIOME_CRYSTAL = 1;
/** Where the veins break the surface: around the main well and along the vein that feeds it. */
export const BIOME_RIFT = 2;
/** What the old age left: around the still well, and an old town in the north-west. */
export const BIOME_RUINS = 3;
/** Frozen lakes: flat, clear ice that the wind keeps bare. */
export const BIOME_LAKE = 4;
export const BIOME_COUNT = 5;
export const BIOME_NAMES = ['冰原', '晶簇林', '地热裂谷', '旧时代遗迹', '冰湖'];
/** What each kind of ground is good for, as the player is told on entering it or building on it. */
export const BIOME_NOTES = ['', '稀有元素提取站产量 +50%', '地热电站发电 +50%', '科研所与算力中心研究速度 +25%', '地面部队在冰面上移动 +20%'];

/** One line on what the place is, shown under its name. */
export const BIOME_LINES = ['凛原的冰封荒原，风从不停', '晶体在矿脉与地热上生长，星兽在这里筑巢', '地脉在这里撕开冰壳，地底的热透了上来', '旧时代留下的城与井，静井守了它三百年', '风把湖面扫得透亮，冰下是黑色的水'];

/** Does this kind of building yield more on this kind of ground? */
export function biomeBonus(building: number, biome: number): boolean {
  if (biome === BIOME_CRYSTAL) return building === BUILDING_RARE;
  if (biome === BIOME_RIFT) return building === BUILDING_POWER;
  if (biome === BIOME_RUINS) return building === BUILDING_LAB || building === BUILDING_COMPUTE;
  return false;
}

export const CRYSTAL_RARE_BONUS = 0.5;
export const RIFT_POWER_BONUS = 0.5;
export const RUINS_RESEARCH_BONUS = 0.25;
export const LAKE_SPEED_BONUS = 0.2;

/** [kind, cell x, cell z, radius in cells]. */
const AREAS: number[][] = [
  [BIOME_RIFT, WELL_CX, WELL_CZ, 48],
  [BIOME_CRYSTAL, 265, 275, 62],
  [BIOME_CRYSTAL, 345, 345, 48],
  [BIOME_CRYSTAL, 300, 410, 38],
  [BIOME_CRYSTAL, 410, 300, 38],
  [BIOME_RUINS, 165, 48, 34],
  [BIOME_RUINS, 92, 392, 58],
  [BIOME_RUINS, 425, 68, 26],
  [BIOME_LAKE, 385, 160, 42],
  [BIOME_LAKE, 48, 250, 26],
];
/** The rift runs on from the well along the vein that feeds it, toward the crystal of the deep wild. */
const RIFT_PATH = [
  [WELL_CX, WELL_CZ],
  [168, 148],
  [212, 172],
  [236, 214],
];
const RIFT_HALF = 18;

/** The lakes, [cell x, cell z, radius in cells]: the terrain freezes each one at a level of its own. */
export const LAKES: number[][] = AREAS.filter((a) => a[0] === BIOME_LAKE).map((a) => a.slice(1));

/* What stands on the ground. */
/** A crystal spire tens of metres tall: the landmark of the grove. */
export const PROP_SPIRE = 0;
/** A cluster of crystal a few metres across. */
export const PROP_CLUSTER = 1;
/** A stand of basalt columns. */
export const PROP_COLUMNS = 2;
/** A steam vent. */
export const PROP_VENT = 3;
/** A broken pillar of the old age. */
export const PROP_PILLAR = 4;
/** A stretch of broken wall. */
export const PROP_WALL = 5;
/** A collector ring of the old age, half sunk in the ground and standing on two feet: units walk under it. */
export const PROP_RING = 6;
/** A slab of ice pushed up where a lake meets its shore. */
export const PROP_SHARD = 7;
/** The shell of a building of the old town: three walls and part of a fourth, roofless. */
export const PROP_SHELL = 8;
export const PROP_KINDS = 9;

export interface Prop {
  kind: number;
  /** The cell it stands on. */
  cx: number;
  cz: number;
  /** The radius of the blocked disc in cells; 0 blocks only the cell it stands on. */
  r: number;
  /** How big it is, in metres: the height, or for a ring its radius. */
  size: number;
  /** Turn about the vertical, radians. */
  rot: number;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function pathDistance(x: number, z: number): number {
  let best = Infinity;
  for (let k = 0; k + 1 < RIFT_PATH.length; k++) {
    const [ax, az] = RIFT_PATH[k];
    const [bx, bz] = RIFT_PATH[k + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Ground the generator keeps clear of anything that blocks: the bases, the strongholds, the nests and the well. */
function reserved(cx: number, cz: number, pad: number): boolean {
  if (cx < 6 || cz < 6 || cx > GRID - 7 || cz > GRID - 7) return true;
  if (Math.hypot(cx - 60, cz - 60) < 52 + pad || Math.hypot(cx - (GRID - 60), cz - (GRID - 60)) < 52 + pad) return true;
  if (Math.hypot(cx - WELL_CX, cz - WELL_CZ) < 18 + pad) return true;
  for (const s of STRONGHOLDS) if (Math.hypot(cx - s[1], cz - s[2]) < 26 + pad) return true;
  for (const n of NEST_SITES) if (Math.hypot(cx - n[0], cz - n[1]) < 12 + pad) return true;
  return false;
}

/** The cells a prop blocks, as z * GRID + x, pushed onto `out`. */
export function propCells(p: Prop, out: number[]): void {
  const disc = (cx: number, cz: number, r: number): void => {
    for (let z = cz - r; z <= cz + r; z++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
        if (Math.hypot(x - cx, z - cz) <= r + 0.3) out.push(z * GRID + x);
      }
    }
  };
  if (p.kind === PROP_RING) {
    /* Only the feet: the span between them is open ground. */
    const reach = p.size / 8;
    const fx = Math.cos(p.rot) * reach;
    const fz = Math.sin(p.rot) * reach;
    disc(Math.round(p.cx + fx), Math.round(p.cz + fz), 1);
    disc(Math.round(p.cx - fx), Math.round(p.cz - fz), 1);
    return;
  }
  disc(p.cx, p.cz, p.r);
}

/**
 * The kinds of ground of one battlefield and what stands on them. Like the rocks (sim/rocks.ts), all
 * of it comes from the seed alone through a generator of its own, so the simulation, the terrain and
 * the renderer each rebuild the same map without drawing on the battle's random numbers.
 */
export class Biomes {
  readonly seed: number;
  /** Per cell, four weights 0..1: crystal, rift, ruins, lake. The frost plain is what is left. */
  readonly weight: Float32Array;
  /** Per cell, the kind of ground that holds it (BIOME_*). */
  readonly kind: Uint8Array;
  readonly props: Prop[] = [];

  constructor(seed: number) {
    this.seed = seed;
    const weight = new Float32Array(GRID * GRID * 4);
    const kind = new Uint8Array(GRID * GRID);
    const edge = new Noise2(seed ^ 0x6a09e667);
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        /* One wobble shared by every edge, so where two kinds meet their edges bend together. */
        const n = edge.fbm(x / 26, z / 26, 3) * 0.28;
        const o = (z * GRID + x) * 4;
        for (const [b, ax, az, r] of AREAS) {
          const d = Math.hypot(x - ax, z - az) / r + n;
          const w = 1 - smooth(0.7, 1, d);
          if (w > weight[o + b - 1]) weight[o + b - 1] = w;
        }
        const band = 1 - smooth(0.7, 1, pathDistance(x, z) / RIFT_HALF + n * 1.3);
        if (band > weight[o + 1]) weight[o + 1] = band;
        /* Nothing reaches the edge of the map: the plain beyond it is frost. */
        const border = smooth(4, 16, Math.min(x, z, GRID - 1 - x, GRID - 1 - z));
        let best = BIOME_FROST;
        let top = 0.5;
        for (let c = 0; c < 4; c++) {
          weight[o + c] *= border;
          if (weight[o + c] > top) {
            top = weight[o + c];
            best = c + 1;
          }
        }
        kind[z * GRID + x] = best;
      }
    }
    this.weight = weight;
    this.kind = kind;
    this.scatter();
  }

  /** The kind of ground at a point of the simulation, in metres. */
  kindAt(x: number, z: number, cell: number): number {
    const cx = Math.min(GRID - 1, Math.max(0, Math.floor(x / cell)));
    const cz = Math.min(GRID - 1, Math.max(0, Math.floor(z / cell)));
    return this.kind[cz * GRID + cx];
  }

  /** How much of one kind of ground there is at a cell, 0..1. */
  weightAt(biome: number, cx: number, cz: number): number {
    if (biome === BIOME_FROST) return 0;
    const x = Math.min(GRID - 1, Math.max(0, cx));
    const z = Math.min(GRID - 1, Math.max(0, cz));
    return this.weight[(z * GRID + x) * 4 + biome - 1];
  }

  private scatter(): void {
    const rng = new Rng(this.seed ^ 0x510e527f);
    /* Cells already taken, by the rocks and then by every prop placed: things never stand inside each other. */
    const taken = new Uint8Array(GRID * GRID);
    const cells: number[] = [];
    for (const rock of scatterRocks(this.seed)) {
      cells.length = 0;
      propCells({ kind: PROP_CLUSTER, cx: rock.cx, cz: rock.cz, r: rock.r + 1, size: 0, rot: 0 }, cells);
      for (const c of cells) taken[c] = 1;
    }
    const place = (kind: number, biome: number, count: number, lo: number, hi: number, r: number, size: (u: number) => number): void => {
      for (let n = 0, tries = 0; n < count && tries < count * 60; tries++) {
        const cx = Math.floor(rng.next() * GRID);
        const cz = Math.floor(rng.next() * GRID);
        const u = rng.next();
        const rot = rng.next() * Math.PI * 2;
        const w = this.weightAt(biome, cx, cz);
        if (w < lo || w > hi) continue;
        const p: Prop = { kind, cx, cz, r, size: size(u), rot };
        const pad = kind === PROP_RING ? p.size / 8 + 2 : r + 1;
        if (reserved(cx, cz, pad)) continue;
        cells.length = 0;
        propCells({ ...p, kind: kind === PROP_RING ? PROP_RING : PROP_CLUSTER, r: r + 1 }, cells);
        if (cells.some((c) => taken[c] === 1)) continue;
        for (const c of cells) taken[c] = 1;
        this.props.push(p);
        n++;
      }
    };
    /* The big pieces first, so the small ones fill in around them. */
    place(PROP_RING, BIOME_RUINS, 4, 0.8, 1, 0, (u) => 24 + u * 10);
    place(PROP_SPIRE, BIOME_CRYSTAL, 40, 0.65, 1, 2, (u) => 22 + u * u * 30);
    place(PROP_SHELL, BIOME_RUINS, 34, 0.55, 1, 1, (u) => 6 + u * 8);
    place(PROP_WALL, BIOME_RUINS, 40, 0.5, 1, 1, (u) => 5 + u * 6);
    place(PROP_COLUMNS, BIOME_RIFT, 110, 0.45, 1, 1, (u) => 5 + u * 9);
    place(PROP_CLUSTER, BIOME_CRYSTAL, 340, 0.35, 1, 0, (u) => 3 + u * u * 8);
    place(PROP_VENT, BIOME_RIFT, 40, 0.55, 1, 0, (u) => 0.8 + u * 0.8);
    place(PROP_PILLAR, BIOME_RUINS, 120, 0.45, 1, 0, (u) => 5 + u * 12);
    /* Slabs crowd the shore, where the ice pushes against the land, and a few ridges cross the lake. */
    place(PROP_SHARD, BIOME_LAKE, 90, 0.3, 0.8, 0, (u) => 2 + u * 4);
    place(PROP_SHARD, BIOME_LAKE, 24, 0.9, 1, 0, (u) => 1.5 + u * 2.5);
  }
}

let cached: Biomes | null = null;

/** The kinds of ground for a seed. Building them takes tens of milliseconds, so the last one is kept. */
export function biomesFor(seed: number): Biomes {
  if (cached?.seed !== seed) cached = new Biomes(seed);
  return cached;
}
