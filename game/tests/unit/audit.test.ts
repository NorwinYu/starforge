import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import {
  BUILDING_BARRACKS,
  BUILDING_HQ,
  BUILDING_ID_BASE,
  BUILDING_NEST,
  BUILDING_TURRET,
  CELL,
  DMG_EXPLOSIVE,
  GRID,
  MAX_BUILDINGS,
  TEAM_BEAST,
  TEAM_STILL,
  UNIT_BURROWER,
  UNIT_SCOUT,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

/*
 * What the audit of 2026-12-13 found in the simulation layer, each as a test that fails without its fix.
 */

const STEPS_PER_SECOND = 60;

function run(sim: Sim, seconds: number, each?: () => void): void {
  const n = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < n; i++) {
    each?.();
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** A walkable world position near (x, z). */
function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

/** What the simulation keeps to itself; the tests reach in the way a bug would. */
interface Inner {
  damage(attacker: number, target: number, base: number, type: number, side?: number): void;
  addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number;
  spawnBeast(kind: number, x: number, z: number, spread: number, role: number, nest: number, homeX: number, homeZ: number): number;
}
const innerOf = (sim: Sim): Inner => sim as unknown as Inner;

describe('audit: a fallen core', () => {
  it('is no longer the core, whatever takes its place', () => {
    const sim = new Sim(31, false);
    const inner = innerOf(sim);
    const hq = sim.teams[TEAM_STILL].hq;
    expect(hq).toBeGreaterThanOrEqual(0);
    expect(sim.blockaded()).toBe(true);
    /* Beasts kill it while the two sides are at peace. */
    inner.damage(-1, BUILDING_ID_BASE + hq, 1e9, DMG_EXPLOSIVE, TEAM_BEAST);
    expect(sim.bAlive[hq]).toBe(0);
    expect(sim.teams[TEAM_STILL].hq).toBe(-1);
    expect(sim.blockaded()).toBe(false);
    /* The slot is handed out again: the new building must not be taken for the core. */
    const k = inner.addBuilding(BUILDING_BARRACKS, 0, sim.bCx[hq], sim.bCz[hq], true);
    expect(k).toBe(hq);
    expect(sim.teams[TEAM_STILL].hq).toBe(-1);
    expect(sim.blockaded()).toBe(false);
  });
});

describe('audit: the training queue', () => {
  it('trains the units in the order they were queued, each of its own kind', () => {
    const sim = new Sim(32, false);
    const hq = sim.teams[0].hq;
    const spot = sim.findSpot(BUILDING_BARRACKS, sim.bCz[hq] * GRID + sim.bCx[hq], 5, 14);
    expect(spot).toBeGreaterThanOrEqual(0);
    sim.issue({ t: 'build', team: 0, kind: BUILDING_BARRACKS, cx: spot % GRID, cz: (spot / GRID) | 0 });
    run(sim, 12);
    const barracks = sim.bHigh - 1;
    expect(sim.bProgress[barracks]).toBe(1);
    sim.teams[0].minerals = 5000;
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(true);
    expect(sim.train(barracks, UNIT_SCOUT, 0)).toBe(true);
    expect(sim.bQueue[barracks]).toBe(2);
    const seen = new Set<number>();
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1) seen.add(i);
    const born: number[] = [];
    for (let s = 0; s < 40 * STEPS_PER_SECOND && born.length < 2; s++) {
      sim.stepOnce();
      sim.ev.clear();
      for (let i = 0; i < sim.uHigh; i++) {
        if (sim.uAlive[i] === 1 && !seen.has(i)) {
          seen.add(i);
          if (sim.uTeam[i] === 0) born.push(sim.uKind[i]);
        }
      }
    }
    expect(born).toEqual([UNIT_SOLDIER, UNIT_SCOUT]);
    expect(sim.bQueue[barracks]).toBe(0);
  });
});

describe('audit: a unit slot that is used again', () => {
  it('starts with nothing of the beast that held it', () => {
    const sim = new Sim(33, false);
    const inner = innerOf(sim);
    const at = freeNear(sim, 1000, 1000);
    const i = inner.spawnBeast(UNIT_BURROWER, at.x, at.z, 0, 0, -1, at.x, at.z);
    expect(i).toBeGreaterThanOrEqual(0);
    /* Killed while it is under the snow, in the middle of a dash. */
    sim.beasts.under[i] = 1;
    sim.beasts.skillGo[i] = 1.5;
    sim.beasts.skillX[i] = at.x + 400;
    inner.damage(-1, i, 1e9, DMG_EXPLOSIVE, 0);
    expect(sim.uAlive[i]).toBe(0);
    const free = (sim as unknown as { uFree: number[] }).uFree;
    expect(free[free.length - 1]).toBe(i);
    const j = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    expect(j).toBe(i);
    expect(sim.beasts.under[j]).toBe(0);
    expect(sim.beasts.skillGo[j]).toBe(0);
    expect(sim.beasts.skillX[j]).toBe(0);
    expect(sim.beasts.nest[j]).toBe(-1);
  });
});

describe('audit: a save of another map', () => {
  it('is refused', () => {
    const a = new Sim(34, false);
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(35, false);
    expect(() => b.restore(snap)).toThrow(/another map/);
  });
});

describe('audit: a building that has lost its target', () => {
  it('does not fire at the unit that takes the target slot', () => {
    const sim = new Sim(36, false);
    const inner = innerOf(sim);
    const hq = sim.teams[0].hq;
    const k = inner.addBuilding(BUILDING_TURRET, 0, sim.bCx[hq] + 6, sim.bCz[hq] + 6, true);
    const tx = (sim.bCx[k] + 1) * CELL;
    const tz = (sim.bCz[k] + 1) * CELL;
    const e = sim.spawnUnit(UNIT_TANK, 1, tx + 60, tz);
    sim.bTarget[k] = e;
    sim.bCd[k] = 0;
    inner.damage(-1, e, 1e9, DMG_EXPLOSIVE, 0);
    expect(sim.uAlive[e]).toBe(0);
    const f = sim.spawnUnit(UNIT_TANK, 0, tx + 60, tz);
    expect(f).toBe(e);
    const hp = sim.uHp[f];
    sim.stepOnce();
    expect(sim.bTarget[k]).toBe(-1);
    expect(sim.uHp[f]).toBe(hp);
  });
});

describe('audit: what may be built', () => {
  it('never a core or a nest', () => {
    const sim = new Sim(37, false);
    const hq = sim.teams[0].hq;
    const spot = sim.findSpot(BUILDING_HQ, sim.bCz[hq] * GRID + sim.bCx[hq], 5, 14);
    expect(spot).toBeGreaterThanOrEqual(0);
    const before = sim.teams[0].minerals;
    expect(sim.placeBuilding(BUILDING_HQ, 0, spot % GRID, (spot / GRID) | 0)).toBe(-1);
    expect(sim.placeBuilding(BUILDING_NEST, 0, spot % GRID, (spot / GRID) | 0)).toBe(-1);
    expect(sim.teams[0].hq).toBe(hq);
    expect(sim.teams[0].minerals).toBe(before);
  });

  it('takes nothing and announces nothing when the battlefield is full', () => {
    const sim = new Sim(38, false);
    const inner = innerOf(sim);
    let n = 0;
    while (sim.bHigh < MAX_BUILDINGS) {
      const k = inner.addBuilding(BUILDING_BARRACKS, 1, 300 + (n % 16) * 8, 300 + Math.floor(n / 16) * 8, true);
      if (k < 0) break;
      n++;
    }
    expect(sim.bHigh).toBe(MAX_BUILDINGS);
    const hq = sim.teams[0].hq;
    const spot = sim.findSpot(BUILDING_BARRACKS, sim.bCz[hq] * GRID + sim.bCx[hq], 5, 14);
    expect(spot).toBeGreaterThanOrEqual(0);
    sim.teams[0].minerals = 1000;
    sim.ev.clear();
    expect(sim.placeBuilding(BUILDING_BARRACKS, 0, spot % GRID, (spot / GRID) | 0)).toBe(-1);
    expect(sim.teams[0].minerals).toBe(1000);
    expect(sim.ev.count).toBe(0);
  });
});

describe('audit: the state hash', () => {
  it('tells two battles apart when only where a unit is going differs', () => {
    const a = new Sim(39, false);
    const b = new Sim(39, false);
    const at = freeNear(a, 1000, 1000);
    const u = a.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    b.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    expect(a.hash()).toBe(b.hash());
    a.uDestX[u] = at.x + 100;
    expect(a.hash()).not.toBe(b.hash());
  });
});

describe('audit: an opponent across a save', () => {
  it('gets its memory back', () => {
    const sim = new Sim(40);
    const ai = new Ai(1);
    run(sim, 120, () => ai.update(sim));
    const memory = ai.pack();
    expect(memory[0]).toBeGreaterThan(0);
    const other = new Ai(1);
    other.unpack(memory);
    expect(other.pack()).toEqual(memory);
  });
});
