import { describe, expect, it } from 'vitest';
import { SLAB_APRON, SLAB_STREET_X, SLAB_STREET_Z } from '../../src/sim/city';
import { BUILDING_BARRACKS, BUILDING_FACTORY, BUILDING_HABITAT, BUILDING_REFINERY, CELL, GRID } from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

const STEPS_PER_SECOND = 60;

function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** Build a building next to a team's base core and wait until it stands. */
function raise(sim: Sim, kind: number, team = 0): number {
  const hq = sim.teams[team].hq;
  const spot = sim.findSpot(kind, sim.bCz[hq] * GRID + sim.bCx[hq], 5, 26);
  expect(spot).toBeGreaterThanOrEqual(0);
  sim.teams[team].minerals = 1e5;
  const k = sim.placeBuilding(kind, team, spot % GRID, (spot / GRID) | 0);
  expect(k).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < 90 * STEPS_PER_SECOND && sim.bProgress[k] < 1; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
  expect(sim.bProgress[k]).toBe(1);
  return k;
}

describe('sim: the city', () => {
  it('starts as a camp: paved aprons and nothing else', () => {
    const sim = new Sim(41);
    const plan = sim.city[0];
    expect(plan.level).toBe(0);
    expect(plan.slabs.length).toBeGreaterThan(0);
    for (let i = 4; i < plan.slabs.length; i += 5) expect(plan.slabs[i]).toBe(SLAB_APRON);
    expect(plan.towers.length).toBe(0);
    expect(plan.lamps.length).toBe(0);
    expect(plan.walls.length).toBe(0);
  });

  it('lays streets and lamps once five buildings stand', () => {
    const sim = new Sim(42);
    raise(sim, BUILDING_BARRACKS);
    raise(sim, BUILDING_REFINERY);
    raise(sim, BUILDING_FACTORY);
    run(sim, 1);
    const plan = sim.city[0];
    expect(sim.teams[0].cityLevel).toBe(1);
    expect(plan.level).toBe(1);
    const kinds = new Set<number>();
    for (let i = 4; i < plan.slabs.length; i += 5) kinds.add(plan.slabs[i]);
    expect(kinds.has(SLAB_STREET_X) || kinds.has(SLAB_STREET_Z)).toBe(true);
    expect(plan.lamps.length).toBeGreaterThan(0);
    expect(plan.walls.length).toBe(0);
  });

  it('raises a district of towers around a habitat, and the ground under them is blocked', () => {
    const sim = new Sim(43);
    const habitat = raise(sim, BUILDING_HABITAT);
    run(sim, 1);
    const plan = sim.city[0];
    expect(plan.towers.length).toBeGreaterThanOrEqual(6);
    expect(plan.cells.length).toBe(plan.towers.length * 4);
    for (const c of plan.cells) {
      expect(sim.grid.base[c]).toBe(0);
      expect(sim.grid.blocked[c]).toBe(1);
    }
    /* Nothing of the district stands on a street. */
    const streets = new Set<number>();
    for (let i = 0; i < plan.slabs.length; i += 5) {
      if (plan.slabs[i + 4] === SLAB_APRON) continue;
      for (let z = plan.slabs[i + 1]; z < plan.slabs[i + 1] + plan.slabs[i + 3]; z++) {
        for (let x = plan.slabs[i]; x < plan.slabs[i] + plan.slabs[i + 2]; x++) streets.add(z * GRID + x);
      }
    }
    for (const c of plan.cells) expect(streets.has(c)).toBe(false);

    /* And the district goes when the habitat does. */
    (sim as unknown as { killBuilding(k: number): void }).killBuilding(habitat);
    run(sim, 1);
    expect(sim.city[0].towers.length).toBe(0);
    for (const c of plan.cells) expect(sim.grid.blocked[c]).toBe(0);
  });

  it('walls a town, and leaves a gate where each street meets the wall', () => {
    const sim = new Sim(44);
    for (const kind of [BUILDING_BARRACKS, BUILDING_REFINERY, BUILDING_FACTORY, BUILDING_HABITAT, BUILDING_BARRACKS, BUILDING_REFINERY, BUILDING_FACTORY]) {
      raise(sim, kind);
    }
    run(sim, 1);
    const plan = sim.city[0];
    expect(plan.level).toBeGreaterThanOrEqual(2);
    expect(plan.walls.length).toBeGreaterThan(0);
    expect(plan.gates.length).toBeGreaterThan(0);
    /* The wall is a thing to look at, not an obstacle: nothing on its line is blocked. */
    for (const w of plan.walls) {
      const c = cellOf((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2);
      expect(sim.grid.blocked[c]).toBe(0);
    }
  });

  it('lays the same city for the same buildings', () => {
    const a = new Sim(45);
    const b = new Sim(45);
    for (const sim of [a, b]) {
      for (const kind of [BUILDING_BARRACKS, BUILDING_REFINERY, BUILDING_FACTORY, BUILDING_HABITAT]) raise(sim, kind);
      run(sim, 1);
    }
    expect(JSON.stringify(b.city[0])).toBe(JSON.stringify(a.city[0]));
    expect(a.city[0].towers.length).toBeGreaterThan(0);
  });

  it('moves a unit out of the way when a tower goes up where it stands', () => {
    const sim = new Sim(46);
    const hq = sim.teams[0].hq;
    /* Stand a soldier a few cells from the base core, then build the habitat beside it. */
    const cell = sim.grid.nearestFree(sim.bCz[hq] * GRID + sim.bCx[hq] + 8);
    const soldier = sim.spawnUnit(1, 0, ((cell % GRID) + 0.5) * CELL, (((cell / GRID) | 0) + 0.5) * CELL);
    const habitat = raise(sim, BUILDING_HABITAT);
    run(sim, 1);
    const plan = sim.city[0];
    expect(plan.towers.length).toBeGreaterThan(0);
    expect(sim.grid.blocked[cellOf(sim.uX[soldier], sim.uZ[soldier])]).toBe(0);
    expect(sim.bAlive[habitat]).toBe(1);
  });
});
