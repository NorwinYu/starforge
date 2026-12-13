import { CELL, GRID, MAP_SIZE } from './defs';

/** Eight directions, clockwise from east; odd indices are the diagonals. */
export const DIR_X = [1, 1, 0, -1, -1, -1, 0, 1];
export const DIR_Z = [0, 1, 1, 1, 0, -1, -1, -1];
const DIR4_X = [1, 0, -1, 0];
const DIR4_Z = [0, 1, 0, -1];

export const cellOf = (x: number, z: number): number => {
  const cx = Math.min(GRID - 1, Math.max(0, Math.floor(x / CELL)));
  const cz = Math.min(GRID - 1, Math.max(0, Math.floor(z / CELL)));
  return cz * GRID + cx;
};

interface Field {
  /** Steps to the target per cell, -1 where there is no way. */
  dist: Int32Array;
  version: number;
  stamp: number;
}

const MAX_FIELDS = 40;

/**
 * Walkability and flow fields over the cell map. One flow field serves every unit that was sent to the
 * same cell, so a group order costs one search and not one per unit.
 *
 * A field is a breadth-first distance map (4 neighbours). A unit reads its direction from it on demand
 * by picking the neighbour with the smallest distance (8 neighbours, no corner cutting), so building a
 * field is one pass over the cells and nothing more.
 *
 * Fields are computed the moment they are asked for, never deferred: a deferred search would make the
 * battle depend on which fields happen to be cached, and a save loaded into a fresh simulation would
 * then diverge from the battle it was saved from. The cost is a few milliseconds per new destination.
 */
export class NavGrid {
  /** What units must walk around: a rock, a building or a city tower. */
  readonly blocked = new Uint8Array(GRID * GRID);
  /** 1 where a rock or a building stands. */
  readonly base = new Uint8Array(GRID * GRID);
  /** 1 where the city stands (sim/city.ts). It is cleared and laid again whenever the city is rebuilt. */
  readonly decor = new Uint8Array(GRID * GRID);
  /** 1 where what blocks a cell is low enough to be jumped: a vent, a slab of ice, a low cluster of crystal. */
  readonly low = new Uint8Array(GRID * GRID);
  /** Bumped whenever a cell changes, so cached fields are known to be stale. */
  version = 1;
  private readonly fields = new Map<number, Field>();
  private readonly queue = new Int32Array(GRID * GRID);
  private stamp = 0;

  reset(): void {
    this.base.fill(0);
    this.decor.fill(0);
    this.low.fill(0);
    this.blocked.fill(0);
    this.fields.clear();
    this.version++;
  }

  private apply(c: number): void {
    this.blocked[c] = this.base[c] | this.decor[c];
  }

  /** A rock, a building or a prop on one cell; `low` when it is short enough to jump over. */
  setCell(x: number, z: number, on: boolean, low = false): void {
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) return;
    const c = z * GRID + x;
    this.base[c] = on ? 1 : 0;
    this.low[c] = on && low ? 1 : 0;
    this.apply(c);
    this.version++;
  }

  setRect(cx: number, cz: number, size: number, blocked: boolean): void {
    for (let z = cz; z < cz + size; z++) {
      for (let x = cx; x < cx + size; x++) {
        if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
        const c = z * GRID + x;
        this.base[c] = blocked ? 1 : 0;
        this.apply(c);
      }
    }
    this.version++;
  }

  /** City fabric on one cell: it can be taken away again without touching the buildings underneath. */
  setDecor(cell: number, on: boolean): void {
    if (cell < 0 || cell >= GRID * GRID) return;
    this.decor[cell] = on ? 1 : 0;
    this.apply(cell);
    this.version++;
  }

  isBlockedCell(cx: number, cz: number): boolean {
    if (cx < 0 || cz < 0 || cx >= GRID || cz >= GRID) return true;
    return this.blocked[cz * GRID + cx] !== 0;
  }

  isBlockedAt(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) return true;
    return this.blocked[cellOf(x, z)] !== 0;
  }

  /** Blocked by something low: a body in the air passes over it. */
  isLowAt(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) return false;
    return this.low[cellOf(x, z)] !== 0;
  }

  /** The closest walkable cell to a cell, searching outward in rings. -1 when nothing is free nearby. */
  nearestFree(cell: number, maxRing = 24): number {
    if (!this.blocked[cell]) return cell;
    const cx = cell % GRID;
    const cz = (cell / GRID) | 0;
    for (let r = 1; r <= maxRing; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx;
          const z = cz + dz;
          if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
          const c = z * GRID + x;
          if (!this.blocked[c]) return c;
        }
      }
    }
    return -1;
  }

  /** The distance map toward a cell, or null when the cell is walled in. */
  field(target: number): Int32Array | null {
    const have = this.fields.get(target);
    if (have && have.version === this.version) return have.dist;
    const start = this.nearestFree(target);
    if (start < 0) return null;
    const dist = this.compute(start);
    if (this.fields.size >= MAX_FIELDS) {
      /* Drop the field nobody asked for the longest. */
      let oldest = target;
      let oldestStamp = Infinity;
      for (const [cell, f] of this.fields) {
        if (f.stamp < oldestStamp) {
          oldestStamp = f.stamp;
          oldest = cell;
        }
      }
      this.fields.delete(oldest);
    }
    this.fields.set(target, { dist, version: this.version, stamp: ++this.stamp });
    return dist;
  }

  /** The direction to step from a cell toward a field's target, or -1 when there is no way from there. */
  dirAt(dist: Int32Array, cell: number): number {
    const here = dist[cell];
    if (here <= 0) return -1;
    const cx = cell % GRID;
    const cz = (cell / GRID) | 0;
    const blocked = this.blocked;
    let best = -1;
    let bestCost = here;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DIR_X[k];
      const nz = cz + DIR_Z[k];
      if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
      const nd = dist[nz * GRID + nx];
      if (nd < 0) continue;
      /* A diagonal may not squeeze between two blocked cells. */
      if ((k & 1) !== 0 && (blocked[cz * GRID + nx] !== 0 || blocked[nz * GRID + cx] !== 0)) continue;
      const cost = nd + ((k & 1) !== 0 ? 0.5 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = k;
      }
    }
    return best;
  }

  private compute(start: number): Int32Array {
    const dist = new Int32Array(GRID * GRID).fill(-1);
    const queue = this.queue;
    const blocked = this.blocked;
    let head = 0;
    let tail = 0;
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
      const c = queue[head++];
      const cx = c % GRID;
      const cz = (c / GRID) | 0;
      const d = dist[c] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = cx + DIR4_X[k];
        const nz = cz + DIR4_Z[k];
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        const n = nz * GRID + nx;
        if (dist[n] !== -1 || blocked[n]) continue;
        dist[n] = d;
        queue[tail++] = n;
      }
    }
    return dist;
  }
}
