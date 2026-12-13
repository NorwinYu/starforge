import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import { BUILDING_BARRACKS, BUILDING_FACTORY, CELL, GRID, ORDER_IDLE, UNIT_SOLDIER, UNIT_TANK } from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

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

describe('sim: movement', () => {
  it('walks a unit to where it was sent, around the rocks', () => {
    const sim = new Sim(11, false);
    const from = freeNear(sim, 1000, 1000);
    const to = freeNear(sim, 1700, 1300);
    const id = sim.spawnUnit(UNIT_TANK, 0, from.x, from.z);
    sim.issue({ t: 'move', team: 0, ids: [id], x: to.x, z: to.z, attack: false });
    run(sim, 120);
    expect(Math.hypot(sim.uX[id] - to.x, sim.uZ[id] - to.z)).toBeLessThan(12);
    expect(sim.uOrder[id]).toBe(ORDER_IDLE);
  });

  it('keeps a group from collapsing into one point', () => {
    const sim = new Sim(12, false);
    const at = freeNear(sim, 900, 900);
    const ids = [0, 1, 2, 3, 4].map(() => sim.spawnUnit(UNIT_TANK, 0, at.x, at.z));
    const to = freeNear(sim, at.x + 200, at.z);
    sim.issue({ t: 'move', team: 0, ids, x: to.x, z: to.z, attack: false });
    run(sim, 60);
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        const d = Math.hypot(sim.uX[ids[a]] - sim.uX[ids[b]], sim.uZ[ids[a]] - sim.uZ[ids[b]]);
        expect(d).toBeGreaterThan(4);
      }
    }
  });
});

describe('sim: combat', () => {
  it('destroys the weaker side and reports the shots', () => {
    const sim = new Sim(13, false);
    const a = freeNear(sim, 1200, 1200);
    const b = freeNear(sim, a.x + 70, a.z);
    const tank = sim.spawnUnit(UNIT_TANK, 0, a.x, a.z);
    const soldier = sim.spawnUnit(UNIT_SOLDIER, 1, b.x, b.z);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: soldier });
    let shots = 0;
    for (let i = 0; i < 30 * STEPS_PER_SECOND; i++) {
      sim.stepOnce();
      shots += sim.ev.count;
      sim.ev.clear();
    }
    expect(sim.uAlive[soldier]).toBe(0);
    expect(sim.uAlive[tank]).toBe(1);
    expect(shots).toBeGreaterThan(0);
  });

  it('ends the battle when a base core falls', () => {
    const sim = new Sim(14, false);
    const hq = sim.teams[1].hq;
    /* Put a strong force right next to the enemy base. */
    const ids: number[] = [];
    for (let i = 0; i < 12; i++) {
      const at = freeNear(sim, (sim.bCx[hq] + 6) * CELL, (sim.bCz[hq] + 6) * CELL);
      ids.push(sim.spawnUnit(UNIT_TANK, 0, at.x, at.z));
    }
    sim.issue({ t: 'move', team: 0, ids, x: (sim.bCx[hq] + 2) * CELL, z: (sim.bCz[hq] + 2) * CELL, attack: true });
    run(sim, 180);
    expect(sim.winner).toBe(0);
  });
});

describe('sim: economy', () => {
  it('builds, powers and trains', () => {
    const sim = new Sim(15, false);
    const hq = sim.teams[0].hq;
    const hqCell = sim.bCz[hq] * GRID + sim.bCx[hq];
    const before = sim.teams[0].minerals;
    const spot = sim.findSpot(BUILDING_BARRACKS, hqCell, 5, 14);
    expect(spot).toBeGreaterThanOrEqual(0);
    sim.issue({ t: 'build', team: 0, kind: BUILDING_BARRACKS, cx: spot % GRID, cz: (spot / GRID) | 0 });
    run(sim, 1);
    expect(sim.teams[0].minerals).toBeLessThan(before);
    run(sim, 12);
    /* The base core and the power plant give 150; the barracks takes 20. */
    expect(sim.teams[0].power).toBe(130);
    const barracks = sim.bHigh - 1;
    expect(sim.bProgress[barracks]).toBe(1);
    sim.issue({ t: 'train', team: 0, building: barracks, kind: UNIT_SOLDIER });
    run(sim, 1);
    expect(sim.bQueue[barracks]).toBe(1);
    const unitsBefore = sim.teams[0].units;
    run(sim, 8);
    expect(sim.teams[0].units).toBe(unitsBefore + 1);
  });

  it('slows down when power runs short', () => {
    const sim = new Sim(16, false);
    const hq = sim.teams[0].hq;
    const hqCell = sim.bCz[hq] * GRID + sim.bCx[hq];
    /* Three factories take 120; the base makes 150, so one more factory tips it over. */
    for (let n = 0; n < 4; n++) {
      const spot = sim.findSpot(BUILDING_FACTORY, hqCell, 5, 20);
      expect(spot).toBeGreaterThanOrEqual(0);
      sim.teams[0].minerals = 1000;
      sim.issue({ t: 'build', team: 0, kind: BUILDING_FACTORY, cx: spot % GRID, cz: (spot / GRID) | 0 });
      run(sim, 12);
    }
    expect(sim.teams[0].power).toBeLessThan(0);
    const factory = sim.bHigh - 1;
    sim.teams[0].minerals = 1000;
    sim.issue({ t: 'train', team: 0, building: factory, kind: UNIT_TANK });
    run(sim, 1);
    const full = sim.bTimer[factory];
    run(sim, 2);
    /* At 40% speed, two seconds add about 0.8 s of work. */
    expect(sim.bTimer[factory] - full).toBeGreaterThan(0.7);
    expect(sim.bTimer[factory] - full).toBeLessThan(0.9);
  });
});

describe('sim: determinism and saving', () => {
  it('gives the same battle for the same seed and the same orders', { timeout: 120_000 }, () => {
    const a = new Sim(21);
    const b = new Sim(21);
    const aiA = [new Ai(0), new Ai(1)];
    const aiB = [new Ai(0), new Ai(1)];
    for (let s = 0; s < 90; s++) {
      run(a, 1, () => aiA.forEach((ai) => ai.update(a)));
      run(b, 1, () => aiB.forEach((ai) => ai.update(b)));
      if (s % 10 === 9) expect(b.hash()).toBe(a.hash());
    }
    expect(a.step).toBe(b.step);
  });

  it('gives a different map for a different seed', () => {
    const a = new Sim(21);
    const b = new Sim(22);
    let different = 0;
    for (let c = 0; c < a.grid.blocked.length; c++) if (a.grid.blocked[c] !== b.grid.blocked[c]) different++;
    expect(different).toBeGreaterThan(100);
  });

  it('continues exactly the same after a save and load', { timeout: 120_000 }, () => {
    const a = new Sim(23);
    const aiA = [new Ai(0), new Ai(1)];
    /* Long enough for both sides to have sent an army and to have given up on places. */
    run(a, 100, () => aiA.forEach((ai) => ai.update(a)));
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const memory = aiA.map((ai) => ai.pack());
    const b = new Sim(23);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    /* As the game does it: the same minds, given back what they remembered. */
    const aiB = [new Ai(0), new Ai(1)];
    aiB.forEach((ai, i) => ai.unpack(memory[i]));
    run(a, 60, () => aiA.forEach((ai) => ai.update(a)));
    run(b, 60, () => aiB.forEach((ai) => ai.update(b)));
    expect(b.hash()).toBe(a.hash());
  });

  it('refuses a snapshot it does not understand', () => {
    const sim = new Sim(24);
    const snap = sim.snapshot() as unknown as { version: number };
    snap.version = 99;
    expect(() => sim.restore(snap as never)).toThrow(/version/);
  });
});

describe('sim: two AIs', () => {
  it('build, train and fight for five minutes without anything breaking', { timeout: 120_000 }, () => {
    const sim = new Sim(31);
    const ais = [new Ai(0), new Ai(1)];
    const built = [0, 0];
    const spawned = [0, 0];
    for (let i = 0; i < 5 * 60 * STEPS_PER_SECOND; i++) {
      ais.forEach((ai) => ai.update(sim));
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) {
        if (sim.ev.type[e] === 6) spawned[sim.ev.d[e]]++;
      }
      sim.ev.clear();
      if (i % 600 === 0) {
        for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k]) built[sim.bTeam[k]]++;
        for (let u = 0; u < sim.uHigh; u++) {
          if (sim.uAlive[u]) expect(Number.isFinite(sim.uX[u]) && Number.isFinite(sim.uZ[u])).toBe(true);
        }
      }
      if (sim.winner >= 0) break;
    }
    expect(built[0]).toBeGreaterThanOrEqual(4);
    expect(built[1]).toBeGreaterThanOrEqual(4);
    expect(spawned[0] + spawned[1]).toBeGreaterThan(10);
  });
});
