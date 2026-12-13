/**
 * The city a base grows into (docs/02 §8.5). A base is a handful of buildings on the ice; a city is what
 * appears around them once they stand: paved aprons, streets on a regular grid, street lamps, districts of
 * towers around every habitat, and a wall with gates where the streets leave.
 *
 * The layout is a pure function of the team's finished buildings, so it is the same in the simulation, in a
 * replay and after loading a save. The simulation keeps it and blocks the cells the towers stand on; the
 * renderer draws it (render/cityView.ts). Nothing here touches the simulation's random generator: the
 * variety comes from hashing cell coordinates.
 */
import { BUILDING_HABITAT, BUILDING_HQ, CELL, GRID } from './defs';

/** Cells from one street line to the next: ten cells of block and two cells of street. */
export const BLOCK = 12;
/** Cells across a street: 16 m. */
export const STREET = 2;
/** Every third cell of a street carries a lamp: 24 m apart. */
export const LAMP_EVERY = 3;
/** How far outside the built-up bounds the wall stands, in cells. */
export const WALL_GAP = 2;

export const SLAB_APRON = 0;
export const SLAB_STREET_X = 1;
export const SLAB_STREET_Z = 2;

/** What a city is called at each level, for the interface. */
export const CITY_NAMES = ['营地', '前哨', '城镇', '城市', '都市'];

export const MAX_TOWERS = 140;
export const MAX_LAMPS = 360;
export const MAX_WALLS = 400;

export interface Tower {
  /** Footprint in cells: x, z and how many cells square. */
  x: number;
  z: number;
  size: number;
  height: number;
  /** Which of the tower shapes. */
  kind: number;
  seed: number;
}

export interface Lamp {
  /** Where it stands, in metres, and which way its arm reaches (toward the street). */
  x: number;
  z: number;
  dx: number;
  dz: number;
}

export interface WallSeg {
  /** One run of wall along x or along z, in metres. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Gate {
  x: number;
  z: number;
  /** True when the wall it interrupts runs along x. */
  alongX: boolean;
}

export interface CityPlan {
  version: number;
  level: number;
  /** The city's extent in cells: x0, z0, x1, z1 (the second pair exclusive). */
  bounds: number[];
  /** Paved ground, as runs of x, z, w, h (cells) and kind. */
  slabs: number[];
  towers: Tower[];
  lamps: Lamp[];
  walls: WallSeg[];
  gates: Gate[];
  /** The cells the towers stand on. */
  cells: number[];
}

/** What a team with this many finished buildings and habitats has grown into. */
export function cityLevel(buildings: number, habitats: number): number {
  if (buildings >= 20 && habitats >= 4) return 4;
  if (buildings >= 14 && habitats >= 2) return 3;
  if (buildings >= 9 && habitats >= 1) return 2;
  if (buildings >= 5) return 1;
  return 0;
}

function hash(x: number, z: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 362437)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const empty = (version: number): CityPlan => ({
  version,
  level: 0,
  bounds: [0, 0, 0, 0],
  slabs: [],
  towers: [],
  lamps: [],
  walls: [],
  gates: [],
  cells: [],
});

/**
 * Lay out the city of one team.
 *
 * @param buildings the team's finished buildings, as runs of x, z, size, kind
 * @param base 1 where a rock or a building stands
 */
export function layoutCity(team: number, buildings: readonly number[], base: Uint8Array, level: number, version: number): CityPlan {
  const plan = empty(version);
  plan.level = level;
  const n = buildings.length >> 2;
  if (n === 0) return plan;

  let hq = 0;
  for (let i = 0; i < n; i++) if (buildings[i * 4 + 3] === BUILDING_HQ) hq = i;
  const hx = buildings[hq * 4];
  const hz = buildings[hq * 4 + 1];
  let bx0 = GRID;
  let bz0 = GRID;
  let bx1 = 0;
  let bz1 = 0;
  for (let i = 0; i < n; i++) {
    const cx = buildings[i * 4];
    const cz = buildings[i * 4 + 1];
    const size = buildings[i * 4 + 2];
    bx0 = Math.min(bx0, cx);
    bz0 = Math.min(bz0, cz);
    bx1 = Math.max(bx1, cx + size);
    bz1 = Math.max(bz1, cz + size);
  }
  /* The built-up bounds, and the mask that also covers the wall line outside them. */
  const x0 = Math.max(2, bx0 - 4);
  const z0 = Math.max(2, bz0 - 4);
  const x1 = Math.min(GRID - 2, bx1 + 4);
  const z1 = Math.min(GRID - 2, bz1 + 4);
  plan.bounds = [x0, z0, x1, z1];
  const mx0 = x0 - WALL_GAP;
  const mz0 = z0 - WALL_GAP;
  const mw = x1 - x0 + WALL_GAP * 2;
  const mh = z1 - z0 + WALL_GAP * 2;
  const inside = (x: number, z: number): boolean => x >= mx0 && z >= mz0 && x < mx0 + mw && z < mz0 + mh;
  const at = (x: number, z: number): number => (z - mz0) * mw + (x - mx0);
  /* Cells a tower may not stand on: a building and the one-cell walk around it. */
  const keep = new Uint8Array(mw * mh);
  for (let i = 0; i < n; i++) {
    const cx = buildings[i * 4];
    const cz = buildings[i * 4 + 1];
    const size = buildings[i * 4 + 2];
    for (let z = cz - 1; z <= cz + size; z++) {
      for (let x = cx - 1; x <= cx + size; x++) if (inside(x, z)) keep[at(x, z)] = 1;
    }
  }
  const street = new Uint8Array(mw * mh);
  const used = new Uint8Array(mw * mh);
  const walled = level >= 2;
  const free = (x: number, z: number): boolean => inside(x, z) && base[z * GRID + x] === 0;

  /** A street along z, two cells wide from x = sx, from z = a up to z = e. */
  const streetZ = (sx: number, a: number, e: number): void => {
    let start = -1;
    for (let z = a; z <= e; z++) {
      const ok = z < e && free(sx, z) && free(sx + 1, z);
      if (ok) {
        street[at(sx, z)] = 1;
        street[at(sx + 1, z)] = 1;
        if (start < 0) start = z;
      }
      if (!ok && start >= 0) {
        plan.slabs.push(sx, start, STREET, z - start, SLAB_STREET_Z);
        start = -1;
      }
    }
  };
  /** A street along x, two cells wide from z = sz, from x = a up to x = e. */
  const streetX = (sz: number, a: number, e: number): void => {
    let start = -1;
    for (let x = a; x <= e; x++) {
      const ok = x < e && free(x, sz) && free(x, sz + 1);
      if (ok) {
        street[at(x, sz)] = 1;
        street[at(x, sz + 1)] = 1;
        if (start < 0) start = x;
      }
      if (!ok && start >= 0) {
        plan.slabs.push(start, sz, x - start, STREET, SLAB_STREET_X);
        start = -1;
      }
    }
  };

  if (level >= 1) {
    /* The street grid is placed so the base core stands in the middle of a block. */
    const ox = (((hx - 5) % BLOCK) + BLOCK) % BLOCK;
    const oz = (((hz - 5) % BLOCK) + BLOCK) % BLOCK;
    for (let sx = ox + Math.floor((mx0 - ox) / BLOCK) * BLOCK; sx < mx0 + mw; sx += BLOCK) {
      if (sx < x0 || sx + STREET > x1) continue;
      let a = GRID;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const cx = buildings[i * 4];
        const size = buildings[i * 4 + 2];
        if (cx - 5 > sx + 1 || cx + size + 5 < sx) continue;
        a = Math.min(a, buildings[i * 4 + 1] - 4);
        e = Math.max(e, buildings[i * 4 + 1] + size + 4);
      }
      if (e <= a) continue;
      /* A walled town runs its streets from wall to wall; a camp keeps them near the buildings. */
      a = walled ? mz0 : Math.max(a, z0);
      e = walled ? mz0 + mh : Math.min(e, z1);
      streetZ(sx, a, e);
      for (let z = a + 1, k = 0; z < e - 1 && plan.lamps.length < MAX_LAMPS; z += LAMP_EVERY, k++) {
        const east = k % 2 === 0;
        const kerb = east ? sx + STREET : sx - 1;
        if (!free(kerb, z)) continue;
        plan.lamps.push({ x: (east ? sx + STREET : sx) * CELL, z: (z + 0.5) * CELL, dx: east ? -1 : 1, dz: 0 });
      }
    }
    for (let sz = oz + Math.floor((mz0 - oz) / BLOCK) * BLOCK; sz < mz0 + mh; sz += BLOCK) {
      if (sz < z0 || sz + STREET > z1) continue;
      let a = GRID;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const cz = buildings[i * 4 + 1];
        const size = buildings[i * 4 + 2];
        if (cz - 5 > sz + 1 || cz + size + 5 < sz) continue;
        a = Math.min(a, buildings[i * 4] - 4);
        e = Math.max(e, buildings[i * 4] + size + 4);
      }
      if (e <= a) continue;
      a = walled ? mx0 : Math.max(a, x0);
      e = walled ? mx0 + mw : Math.min(e, x1);
      streetX(sz, a, e);
      for (let x = a + 1, k = 0; x < e - 1 && plan.lamps.length < MAX_LAMPS; x += LAMP_EVERY, k++) {
        const south = k % 2 === 0;
        const kerb = south ? sz + STREET : sz - 1;
        if (!free(x, kerb)) continue;
        plan.lamps.push({ x: (x + 0.5) * CELL, z: (south ? sz + STREET : sz) * CELL, dx: 0, dz: south ? -1 : 1 });
      }
    }
  }

  /* Aprons: a paved cell around every building, except where a street runs. */
  for (let i = 0; i < n; i++) {
    const cx = buildings[i * 4];
    const cz = buildings[i * 4 + 1];
    const size = buildings[i * 4 + 2];
    for (let z = cz - 1; z <= cz + size; z++) {
      let start = -1;
      for (let x = cx - 1; x <= cx + size + 1; x++) {
        const inFoot = x >= cx && x < cx + size && z >= cz && z < cz + size;
        const ok = x <= cx + size && !inFoot && free(x, z) && street[at(x, z)] === 0;
        if (ok && start < 0) start = x;
        if (!ok && start >= 0) {
          plan.slabs.push(start, z, x - start, 1, SLAB_APRON);
          start = -1;
        }
      }
    }
  }

  /* A district of towers around every habitat. */
  for (let i = 0; i < n; i++) {
    if (buildings[i * 4 + 3] !== BUILDING_HABITAT) continue;
    const cx = buildings[i * 4] + 1;
    const cz = buildings[i * 4 + 1] + 1;
    const want = Math.min(20, 8 + 3 * level);
    let got = 0;
    for (let r = 2; r <= 12 && got < want && plan.towers.length < MAX_TOWERS; r++) {
      for (let dz = -r; dz <= r && got < want; dz++) {
        for (let dx = -r; dx <= r && got < want; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx;
          const z = cz + dz;
          if (hash(x, z, team * 7 + 3) % 100 >= 58) continue;
          let ok = true;
          for (let zz = z; zz < z + 2 && ok; zz++) {
            for (let xx = x; xx < x + 2; xx++) {
              const inTown = xx >= x0 && zz >= z0 && xx < x1 && zz < z1;
              if (!inTown || base[zz * GRID + xx] !== 0 || keep[at(xx, zz)] !== 0 || street[at(xx, zz)] !== 0 || used[at(xx, zz)] !== 0) {
                ok = false;
                break;
              }
            }
          }
          if (!ok) continue;
          for (let zz = z; zz < z + 2; zz++) for (let xx = x; xx < x + 2; xx++) used[at(xx, zz)] = 1;
          const tall = 9 + (hash(x, z, 11) % 20);
          plan.towers.push({
            x,
            z,
            size: 2,
            height: Math.round(tall * (0.75 + 0.17 * level)),
            kind: hash(x, z, 17) % 4,
            seed: hash(x, z, 29),
          });
          for (let zz = z; zz < z + 2; zz++) for (let xx = x; xx < x + 2; xx++) plan.cells.push(zz * GRID + xx);
          got++;
        }
      }
    }
  }

  if (walled) {
    const isStreet = (x: number, z: number): boolean => inside(x, z) && street[at(x, z)] === 1;
    const solid = (x: number, z: number): boolean => x >= 1 && z >= 1 && x < GRID - 1 && z < GRID - 1 && base[z * GRID + x] === 0;
    const top = mz0;
    const bottom = mz0 + mh - 1;
    const left = mx0;
    const right = mx0 + mw - 1;
    /* Four sides, each walked from one corner to the other; a cell where a street meets the wall is a gate. */
    const sides: Array<[number, number, number, boolean]> = [
      [left, top, mw, true],
      [left, bottom, mw, true],
      [left, top, mh, false],
      [right, top, mh, false],
    ];
    for (const [ax, az, steps, alongX] of sides) {
      let start = -1;
      for (let s = 0; s <= steps; s++) {
        const x = alongX ? ax + s : ax;
        const z = alongX ? az : az + s;
        const gate = s < steps && (alongX ? isStreet(x, az === top ? z + 1 : z - 1) : isStreet(ax === left ? x + 1 : x - 1, z));
        const wall = s < steps && !gate && solid(x, z);
        if (gate) plan.gates.push({ x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, alongX });
        if (wall && start < 0) start = s;
        if (!wall && start >= 0) {
          if (plan.walls.length < MAX_WALLS) {
            if (alongX) plan.walls.push({ x0: (ax + start) * CELL, z0: (az + 0.5) * CELL, x1: (ax + s) * CELL, z1: (az + 0.5) * CELL });
            else plan.walls.push({ x0: (ax + 0.5) * CELL, z0: (az + start) * CELL, x1: (ax + 0.5) * CELL, z1: (az + s) * CELL });
          }
          start = -1;
        }
      }
    }
  }
  return plan;
}