import { CELL, GRID, MAP_SIZE } from './defs';
import { Noise2 } from '../engine/noise';
import { scatterRocks, type Rock } from './rocks';
import { LAKES, PROP_COLUMNS, PROP_SPIRE, biomesFor } from './biome';

export { Noise2 };

/** Height samples per side: one every cell, plus the far edge. */
export const TERRAIN_RES = GRID + 1;
const HALF = MAP_SIZE / 2;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The ground of one battlefield: a height field generated from the seed. Units and buildings stand on
 * it; the simulation's navigation stays a flat grid, and the heights are for drawing and, later, for
 * line of sight.
 *
 * Building a footprint levels the ground under it; the heights as generated are kept, so a destroyed
 * building can give the ground back.
 */
export class Terrain {
  readonly seed: number;
  readonly res = TERRAIN_RES;
  /** Heights as generated, in metres. */
  readonly base: Float32Array;
  /** Heights in use, in metres. */
  readonly h: Float32Array;
  readonly rocks: readonly Rock[];
  /** Bumped whenever the heights in use change. */
  version = 0;

  constructor(seed: number) {
    this.seed = seed;
    const res = this.res;
    const h = new Float32Array(res * res);
    const hills = new Noise2(seed ^ 0x51ed270b);
    const ridges = new Noise2(seed ^ 0x2545f491);
    const bumps = new Noise2(seed ^ 0x7f4a7c15);

    for (let j = 0; j < res; j++) {
      const z = j * CELL;
      for (let i = 0; i < res; i++) {
        const x = i * CELL;
        /*
         * Rolling ground everywhere, and a ring of ridges around it. The relief is laid out on circles,
         * not on the square of the map, so the battlefield is a round basin whose rim is the flat plain.
         */
        let y = hills.fbm(x / 950, z / 950, 5) * 36;
        const rad = Math.hypot(x - HALF, z - HALF) / HALF;
        const r = ridges.ridged(x / 700 + 3.1, z / 700 - 1.7, 4);
        y += r * r * 78 * smooth(0.42, 0.7, rad) * (1 - smooth(0.72, 0.9, rad));
        y += bumps.fbm(x / 85, z / 85, 3) * 2.4;
        /* Well before the edge of the map the ground is down to the level of the plain beyond it. */
        y *= 1 - smooth(0.8, 0.95, rad);
        h[j * res + i] = y;
      }
    }

    /*
     * The kinds of ground shape it too (sim/biome.ts): the rift is torn by fissures and heaved into
     * rough basalt, the old town stands on terraces, and each lake is frozen flat at a level of its own.
     */
    const bio = biomesFor(seed);
    const rift = new Noise2(seed ^ 0x3c6ef372);
    const levels = LAKES.map(([lx, lz, lr]) => {
      let sum = 0;
      let n = 0;
      const reach = Math.floor(lr * 0.6);
      for (let j = lz - reach; j <= lz + reach; j++) {
        for (let i = lx - reach; i <= lx + reach; i++) {
          if (Math.hypot(i - lx, j - lz) > reach) continue;
          sum += h[j * res + i];
          n++;
        }
      }
      return sum / n - 4;
    });
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const o = (Math.min(j, GRID - 1) * GRID + Math.min(i, GRID - 1)) * 4;
        const wr = bio.weight[o + 1];
        const wu = bio.weight[o + 2];
        const wl = bio.weight[o + 3];
        if (wr + wu + wl <= 0) continue;
        const x = i * CELL;
        const z = j * CELL;
        const k = j * res + i;
        let y = h[k];
        if (wr > 0) {
          const crest = rift.ridged(x / 260 + 7.3, z / 260 - 2.1, 3);
          y += (rift.fbm(x / 90, z / 90, 3) * 5 - Math.pow(crest, 8) * 10) * wr;
        }
        if (wu > 0) {
          const step = 5;
          const q = Math.floor(y / step) * step;
          const terrace = q + smooth(0.4, 0.6, (y - q) / step) * step;
          y += (terrace - y) * wu * 0.8;
        }
        if (wl > 0) {
          let lake = 0;
          let near = Infinity;
          for (let n = 0; n < LAKES.length; n++) {
            const d = Math.hypot(i - LAKES[n][0], j - LAKES[n][1]);
            if (d < near) {
              near = d;
              lake = n;
            }
          }
          y += (levels[lake] - y) * smooth(0, 0.85, wl);
        }
        h[k] = y;
      }
    }

    /* Level ground under the two bases. */
    this.level(h, 42 * CELL, 42 * CELL, 44, 78);
    this.level(h, (GRID - 42) * CELL, (GRID - 42) * CELL, 44, 78);

    /* The ground swells under each rock, so the outcrop does not sit on a flat plain. */
    for (const rock of scatterRocks(seed)) {
      const cx = (rock.cx + 0.5) * CELL;
      const cz = (rock.cz + 0.5) * CELL;
      const reach = (rock.r + 2.2) * CELL;
      const i0 = Math.max(0, Math.floor((cx - reach) / CELL));
      const i1 = Math.min(res - 1, Math.ceil((cx + reach) / CELL));
      const j0 = Math.max(0, Math.floor((cz - reach) / CELL));
      const j1 = Math.min(res - 1, Math.ceil((cz + reach) / CELL));
      const top = 3 + rock.r * 2.6;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(i * CELL - cx, j * CELL - cz);
          const w = 1 - smooth(0, reach, d);
          if (w <= 0) continue;
          h[j * res + i] += top * w * (0.8 + 0.2 * bumps.at(i * 0.9, j * 0.9));
        }
      }
    }

    /* And under the crystal spires and the basalt, as under the rocks. */
    for (const p of bio.props) {
      if (p.kind !== PROP_SPIRE && p.kind !== PROP_COLUMNS) continue;
      const cx = (p.cx + 0.5) * CELL;
      const cz = (p.cz + 0.5) * CELL;
      const reach = (p.r + 2.5) * CELL;
      const top = p.kind === PROP_SPIRE ? 4 : 2;
      const i0 = Math.max(0, Math.floor((cx - reach) / CELL));
      const i1 = Math.min(res - 1, Math.ceil((cx + reach) / CELL));
      const j0 = Math.max(0, Math.floor((cz - reach) / CELL));
      const j1 = Math.min(res - 1, Math.ceil((cz + reach) / CELL));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const w = 1 - smooth(0, reach, Math.hypot(i * CELL - cx, j * CELL - cz));
          if (w > 0) h[j * res + i] += top * w;
        }
      }
    }

    this.base = h;
    this.h = h.slice();
    this.rocks = scatterRocks(seed);
  }

  /** Flatten toward the height at the centre, fully inside r0 cells and not at all beyond r1. */
  private level(h: Float32Array, cx: number, cz: number, r0: number, r1: number): void {
    const res = this.res;
    const target = h[Math.round(cz / CELL) * res + Math.round(cx / CELL)];
    const i0 = Math.max(0, Math.floor((cx - r1 * CELL) / CELL));
    const i1 = Math.min(res - 1, Math.ceil((cx + r1 * CELL) / CELL));
    const j0 = Math.max(0, Math.floor((cz - r1 * CELL) / CELL));
    const j1 = Math.min(res - 1, Math.ceil((cz + r1 * CELL) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i * CELL - cx, j * CELL - cz) / CELL;
        const w = 1 - smooth(r0, r1, d);
        if (w <= 0) continue;
        const k = j * res + i;
        h[k] += (target - h[k]) * w;
      }
    }
  }

  /** Height at a point of the simulation, in metres. */
  heightAt(x: number, z: number): number {
    const res = this.res;
    const fx = Math.min(res - 1.001, Math.max(0, x / CELL));
    const fz = Math.min(res - 1.001, Math.max(0, z / CELL));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const k = j * res + i;
    const h = this.h;
    const a = h[k] + (h[k + 1] - h[k]) * u;
    const b = h[k + res] + (h[k + res + 1] - h[k + res]) * u;
    return a + (b - a) * v;
  }

  /**
   * Where a ray meets the ground. The origin and the direction are in simulation coordinates, and the
   * direction need not be normalised. False when the ray never comes down to the ground.
   */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, out: { x: number; y: number; z: number }): boolean {
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-9) return false;
    dx /= len;
    dy /= len;
    dz /= len;
    let t = 0;
    let step = 4;
    let prev = 0;
    for (let i = 0; i < 4000; i++) {
      const x = ox + dx * t;
      const y = oy + dy * t;
      const z = oz + dz * t;
      if (y < this.heightAt(x, z)) {
        /* Between prev and t: close in by halving. */
        let lo = prev;
        let hi = t;
        for (let k = 0; k < 12; k++) {
          const mid = (lo + hi) * 0.5;
          if (oy + dy * mid < this.heightAt(ox + dx * mid, oz + dz * mid)) hi = mid;
          else lo = mid;
        }
        out.x = ox + dx * hi;
        out.y = oy + dy * hi;
        out.z = oz + dz * hi;
        return true;
      }
      if (dy > 0 && y > 400) return false;
      if (x < -CELL || z < -CELL || x > MAP_SIZE + CELL || z > MAP_SIZE + CELL) {
        if (dy >= 0) return false;
      }
      prev = t;
      t += step;
      /* Take longer strides the further the ray is from the ground. */
      step = Math.min(64, Math.max(4, (y - this.heightAt(x, z)) * 0.5));
    }
    return false;
  }

  /** Level the ground under a building footprint (in cells), or give the generated ground back. */
  setFootprint(cx: number, cz: number, size: number, on: boolean): void {
    const res = this.res;
    const margin = 4;
    const i0 = Math.max(0, cx - margin);
    const i1 = Math.min(res - 1, cx + size + margin);
    const j0 = Math.max(0, cz - margin);
    const j1 = Math.min(res - 1, cz + size + margin);
    if (i1 < i0 || j1 < j0) return;
    /* The level is the height of the generated ground at the middle of the footprint. */
    const mid = Math.min(res - 1, cz + (size >> 1)) * res + Math.min(res - 1, cx + (size >> 1));
    const target = this.base[mid];
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = Math.max(cx - i, 0, i - (cx + size - 1));
        const dz = Math.max(cz - j, 0, j - (cz + size - 1));
        const w = on ? 1 - smooth(1, margin, Math.hypot(dx, dz)) : 0;
        const k = j * res + i;
        this.h[k] = this.base[k] + (target - this.base[k]) * w;
      }
    }
    this.version++;
  }
}
