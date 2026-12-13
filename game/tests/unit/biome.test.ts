import { describe, expect, it } from 'vitest';
import { BIOME_COUNT, BIOME_CRYSTAL, BIOME_FROST, BIOME_LAKE, BIOME_RIFT, BIOME_RUINS, Biomes, PROP_KINDS, propCells } from '../../src/sim/biome';
import { BUILDING_POWER, CELL, GRID, NEST_SITES, STRONGHOLDS, UNIT_SOLDIER, WELL_CX, WELL_CZ } from '../../src/sim/defs';
import { Sim } from '../../src/sim/sim';

function step(sim: Sim): void {
  sim.stepOnce();
  sim.ev.clear();
}

describe('biomes', () => {
  it('lays out every kind of ground and the same map for the same seed', () => {
    const t0 = performance.now();
    const a = new Biomes(7);
    const ms = performance.now() - t0;
    const b = new Biomes(7);
    expect(b.kind).toEqual(a.kind);
    expect(b.props).toEqual(a.props);
    const area = new Array<number>(BIOME_COUNT).fill(0);
    for (const k of a.kind) area[k]++;
    const props = new Array<number>(PROP_KINDS).fill(0);
    for (const p of a.props) props[p.kind]++;
    console.log('biome cells', area, 'props', props, 'ms', ms.toFixed(1));
    for (const k of area) expect(k).toBeGreaterThan(1000);
    for (const n of props) expect(n).toBeGreaterThan(0);
    /* The ground the act is built on keeps its kind whatever the seed. */
    expect(a.kind[WELL_CZ * GRID + WELL_CX]).toBe(BIOME_RIFT);
    expect(a.kind[60 * GRID + 60]).toBe(BIOME_FROST);
    expect(a.kind[275 * GRID + 265]).toBe(BIOME_CRYSTAL);
    expect(a.kind[392 * GRID + 92]).toBe(BIOME_RUINS);
    expect(a.kind[160 * GRID + 385]).toBe(BIOME_LAKE);
  });

  it('keeps the bases, the strongholds, the nests and the well clear of anything that blocks', () => {
    for (const seed of [1, 7, 42]) {
      const cells: number[] = [];
      for (const p of new Biomes(seed).props) propCells(p, cells);
      for (const c of cells) {
        const x = c % GRID;
        const z = (c / GRID) | 0;
        expect(Math.hypot(x - 60, z - 60)).toBeGreaterThan(50);
        expect(Math.hypot(x - (GRID - 60), z - (GRID - 60))).toBeGreaterThan(50);
        expect(Math.hypot(x - WELL_CX, z - WELL_CZ)).toBeGreaterThan(16);
        for (const s of STRONGHOLDS) expect(Math.hypot(x - s[1], z - s[2])).toBeGreaterThan(24);
        for (const n of NEST_SITES) expect(Math.hypot(x - n[0], z - n[1])).toBeGreaterThan(10);
      }
    }
  });

  it('blocks the cells its props stand on', () => {
    const sim = new Sim(7, false);
    const cells: number[] = [];
    for (const p of sim.biomes.props) propCells(p, cells);
    for (const c of cells.slice(0, 400)) expect(sim.grid.isBlockedAt(((c % GRID) + 0.5) * CELL, (((c / GRID) | 0) + 0.5) * CELL)).toBe(true);
  });

  it('gives a power plant in the rift half again as much power', () => {
    const sim = new Sim(7, false);
    const before = sim.teams[0].power;
    /* Put down a plant on the rift and one on the frost, with all the money in the world. */
    const spots: number[] = [];
    for (const want of [BIOME_RIFT, BIOME_FROST]) {
      for (let c = 0; c < GRID * GRID; c++) {
        const cx = c % GRID;
        const cz = (c / GRID) | 0;
        if (sim.biomes.kind[(cz + 1) * GRID + cx + 1] !== want) continue;
        if (Math.hypot(cx - 120, cz - 104) > 80 || !sim.canPlace(BUILDING_POWER, cx, cz)) continue;
        spots.push(cx, cz);
        break;
      }
    }
    expect(spots.length).toBe(4);
    const rift = sim['addBuilding'](BUILDING_POWER, 0, spots[0], spots[1], true);
    expect(sim.buildingBiome(rift)).toBe(BIOME_RIFT);
    for (let i = 0; i < 31; i++) step(sim);
    const withRift = sim.teams[0].power;
    const frost = sim['addBuilding'](BUILDING_POWER, 0, spots[2], spots[3], true);
    expect(sim.buildingBiome(frost)).toBe(BIOME_FROST);
    for (let i = 0; i < 31; i++) step(sim);
    expect(withRift - before).toBeCloseTo(150, 5);
    expect(sim.teams[0].power - withRift).toBeCloseTo(100, 5);
  });

  it('lets ground units cross lake ice faster', () => {
    const run = (x: number, z: number): number => {
      const sim = new Sim(7, false);
      const id = sim.spawnUnit(UNIT_SOLDIER, 0, x, z);
      sim.issue({ t: 'move', team: 0, ids: [id], x: x + 120, z, attack: false });
      for (let i = 0; i < 120; i++) step(sim);
      return sim.uX[id] - x;
    };
    const onIce = run(370 * CELL, 160 * CELL);
    const onSnow = run(60 * CELL, 160 * CELL);
    expect(onIce / onSnow).toBeGreaterThan(1.15);
  });
});
