import { MAP_SIZE } from './defs';

/** One fog cell covers two of the simulation's 8 m cells: fine enough for a soft edge, coarse enough to be cheap. */
export const FOG_CELL = 16;
export const FOG_N = MAP_SIZE / FOG_CELL;

/**
 * What one team knows of the battlefield. `visible` is what its units and buildings see right now;
 * `seen` is everything it has ever seen. A unit can only shoot at what is visible, so the fog binds the
 * opponent exactly as it binds the player (docs/02 §9.2).
 */
export class Fog {
  readonly visible = new Uint8Array(FOG_N * FOG_N);
  readonly seen = new Uint8Array(FOG_N * FOG_N);
  /** Bumped whenever either array changes, so a renderer knows when to redraw its texture. */
  version = 0;
  /** The rows stamped since the last begin(): all that end() has to fold, and usually a small part of the map. */
  private lo = FOG_N;
  private hi = -1;

  /** Start a new look at the battlefield: nothing is visible until something stamps it. */
  begin(): void {
    this.visible.fill(0);
    this.lo = FOG_N;
    this.hi = -1;
  }

  /** Mark everything within `radius` metres of a point as visible. */
  stamp(x: number, z: number, radius: number): void {
    const r = radius / FOG_CELL;
    const cx = Math.floor(x / FOG_CELL);
    const cz = Math.floor(z / FOG_CELL);
    const span = Math.ceil(r);
    const v = this.visible;
    for (let dz = -span; dz <= span; dz++) {
      const row = cz + dz;
      if (row < 0 || row >= FOG_N) continue;
      if (row < this.lo) this.lo = row;
      if (row > this.hi) this.hi = row;
      const half = Math.floor(Math.sqrt(Math.max(0, r * r - dz * dz)));
      const from = Math.max(0, cx - half);
      const to = Math.min(FOG_N - 1, cx + half);
      const o = row * FOG_N;
      for (let c = from; c <= to; c++) v[o + c] = 1;
    }
  }

  /** Fold what is visible now into what has been seen. */
  end(): void {
    const v = this.visible;
    const s = this.seen;
    for (let row = this.lo; row <= this.hi; row++) {
      const o = row * FOG_N;
      for (let c = 0; c < FOG_N; c++) if (v[o + c] === 1) s[o + c] = 1;
    }
    this.version++;
  }

  /** Can the team see this point right now? */
  isVisible(x: number, z: number): boolean {
    const cx = Math.floor(x / FOG_CELL);
    const cz = Math.floor(z / FOG_CELL);
    if (cx < 0 || cz < 0 || cx >= FOG_N || cz >= FOG_N) return false;
    return this.visible[cz * FOG_N + cx] === 1;
  }

  /** Has the team ever seen this point? */
  isSeen(x: number, z: number): boolean {
    const cx = Math.floor(x / FOG_CELL);
    const cz = Math.floor(z / FOG_CELL);
    if (cx < 0 || cz < 0 || cx >= FOG_N || cz >= FOG_N) return false;
    return this.seen[cz * FOG_N + cx] === 1;
  }

  /** Run-length encode: [zeros, ones, zeros, ones, …] as counts. A fog map is long runs, so this is small. */
  static pack(a: Uint8Array): number[] {
    const runs: number[] = [];
    let value = 0;
    let count = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === value) {
        count++;
        continue;
      }
      runs.push(count);
      value = a[i];
      count = 1;
    }
    runs.push(count);
    return runs;
  }

  static unpack(runs: readonly number[], into: Uint8Array): void {
    let value = 0;
    let o = 0;
    for (const count of runs) {
      if (value === 1) into.fill(1, o, o + count);
      else into.fill(0, o, o + count);
      o += count;
      value = 1 - value;
    }
    if (o !== into.length) throw new Error('fog runs do not cover the map: ' + o + ' of ' + into.length);
  }
}
