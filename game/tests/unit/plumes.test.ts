// @ts-expect-error there are no node types in this project; the test only needs readFileSync
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNIT_CRUISER, UNIT_DESTROYER, UNIT_FRIGATE } from '../../src/sim/defs';
import { FLAME_CAP, NOZZLES, PLUME_LENGTH } from '../../src/render/nozzles';

/** Column-major 4x4 product. */
const mul = (a: number[], b: number[]): number[] => {
  const o = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};

/** A node's local matrix, from its matrix or its translation, rotation and scale. */
const local = (n: { matrix?: number[]; rotation?: number[]; scale?: number[]; translation?: number[] }): number[] => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
};

interface Bounds {
  lo: number[];
  hi: number[];
}

/**
 * The bounds of a built model, in its own space: of the whole model, and of the parts that are the
 * glow inside the engine bells (the material the generators call `thrust`).
 */
function model(file: string): { all: Bounds; glow: Bounds } {
  const buf = readFileSync(new URL(file, import.meta.url));
  const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const names = (gltf.materials ?? []).map((m: { name?: string }) => m.name ?? '');
  const grow = (b: Bounds, lo: number[], hi: number[]): void => {
    for (let k = 0; k < 3; k++) {
      b.lo[k] = Math.min(b.lo[k], lo[k]);
      b.hi[k] = Math.max(b.hi[k], hi[k]);
    }
  };
  const all: Bounds = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
  const glow: Bounds = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
  const walk = (index: number, parent: number[]): void => {
    const n = gltf.nodes[index];
    const m = mul(parent, local(n));
    if (n.mesh !== undefined) {
      for (const prim of gltf.meshes[n.mesh].primitives) {
        const acc = gltf.accessors[prim.attributes.POSITION];
        const lo = [1e9, 1e9, 1e9];
        const hi = [-1e9, -1e9, -1e9];
        for (let c = 0; c < 8; c++) {
          const p = [c & 1 ? acc.max[0] : acc.min[0], c & 2 ? acc.max[1] : acc.min[1], c & 4 ? acc.max[2] : acc.min[2]];
          for (let k = 0; k < 3; k++) {
            const v = m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k];
            lo[k] = Math.min(lo[k], v);
            hi[k] = Math.max(hi[k], v);
          }
        }
        grow(all, lo, hi);
        if (/thrust/i.test(names[prim.material] ?? '')) grow(glow, lo, hi);
      }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  const root = gltf.scenes[gltf.scene ?? 0];
  for (const index of root.nodes) walk(index, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { all, glow };
}

describe('the warships’ engines', () => {
  const ships = [
    [UNIT_FRIGATE, 'frigate'],
    [UNIT_DESTROYER, 'destroyer'],
    [UNIT_CRUISER, 'cruiser'],
  ] as const;

  for (const [kind, name] of ships) {
    it(`${name}: every plume starts at a nozzle’s mouth`, () => {
      const { all, glow } = model(`../../public/assets/units/${name}.glb`);
      const nozzles = NOZZLES[kind];
      expect(nozzles, `${name} has no nozzles in the table`).toBeDefined();
      expect(nozzles!.length).toBeGreaterThan(0);
      for (const [x, y, z, r] of nozzles!) {
        /* Inside the glow of the engine bells, and at the stern end of them. */
        expect(x).toBeGreaterThanOrEqual(glow.lo[0] - 0.05);
        expect(x).toBeLessThanOrEqual(glow.hi[0] + 0.05);
        expect(y).toBeGreaterThanOrEqual(glow.lo[1] - 0.05);
        expect(y).toBeLessThanOrEqual(glow.hi[1] + 0.05);
        expect(Math.abs(z - glow.lo[2])).toBeLessThan(0.6);
        /* A plume that burned forward would be drawn through the ship. */
        expect(z).toBeLessThan(0);
        expect(r).toBeGreaterThan(0);
        expect(r).toBeLessThanOrEqual((glow.hi[1] - glow.lo[1]) / 2 + 0.05);
        /* And short enough to stay a plume: it must not reach the length of the hull. */
        expect(r * PLUME_LENGTH).toBeLessThan(all.hi[2] - all.lo[2]);
      }
      /* No two nozzles share a place. */
      const places = new Set(nozzles!.map(([x, y]) => `${x},${y}`));
      expect(places.size).toBe(nozzles!.length);
    });
  }

  it('has room for the plumes of a whole fleet', () => {
    const most = Math.max(...ships.map(([kind]) => NOZZLES[kind]!.length));
    expect(FLAME_CAP).toBeGreaterThanOrEqual(most * 40);
  });
});
