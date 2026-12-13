import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import {
  BUILDING_BARRACKS,
  BUILDING_DEFS,
  BUILDING_HABITAT,
  BUILDING_MISSILE,
  BUILDING_SHIPYARD,
  CELL,
  EV_ORBIT_SHOT,
  GRID,
  ORBIT_ALT,
  UNIT_DEFS,
  UNIT_FRIGATE,
  UNIT_HOVER,
  UNIT_LANDER,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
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

function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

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

describe('sim: ships', () => {
  it('a hover ship flies straight over the buildings', () => {
    const sim = new Sim(51, false);
    const hq = sim.teams[0].hq;
    const hx = (sim.bCx[hq] + 2) * CELL;
    const hz = (sim.bCz[hq] + 2) * CELL;
    const from = freeNear(sim, hx + 220, hz);
    const ship = sim.spawnUnit(UNIT_HOVER, 0, from.x, from.z);
    /* The middle of the base core: a tank could never get there. */
    sim.issue({ t: 'move', team: 0, ids: [ship], x: hx, z: hz, attack: false });
    run(sim, 25);
    expect(Math.hypot(sim.uX[ship] - hx, sim.uZ[ship] - hz)).toBeLessThan(6);
    expect(sim.uAlt[ship]).toBe(UNIT_DEFS[UNIT_HOVER].alt);
  });

  it('nothing on the ground can hit a warship in orbit, and a missile battery can', () => {
    const sim = new Sim(52, false);
    const at = freeNear(sim, 2000, 2000);
    const frigate = sim.spawnUnit(UNIT_FRIGATE, 1, at.x, at.z);
    sim.uAlt[frigate] = ORBIT_ALT;
    const tanks: number[] = [];
    for (let i = 0; i < 8; i++) {
      const p = freeNear(sim, at.x + 60 + i * 12, at.z + 40);
      tanks.push(sim.spawnUnit(UNIT_TANK, 0, p.x, p.z));
    }
    sim.issue({ t: 'move', team: 0, ids: tanks, x: at.x, z: at.z, attack: true });
    run(sim, 20);
    expect(sim.uAlive[frigate]).toBe(1);
    expect(sim.uHp[frigate]).toBe(UNIT_DEFS[UNIT_FRIGATE].hp);
    raise(sim, BUILDING_MISSILE);
    run(sim, 30);
    expect(sim.uHp[frigate]).toBeLessThan(UNIT_DEFS[UNIT_FRIGATE].hp);
  });

  it('a warship climbs to orbit and bombards the ground from there', () => {
    const sim = new Sim(53, false);
    const mine = sim.teams[0].hq;
    const theirs = sim.teams[1].hq;
    const frigate = sim.spawnUnit(UNIT_FRIGATE, 0, (sim.bCx[mine] + 2) * CELL, (sim.bCz[mine] + 2) * CELL);
    expect(sim.uAlt[frigate]).toBe(0);
    const tx = (sim.bCx[theirs] + 2) * CELL;
    const tz = (sim.bCz[theirs] + 2) * CELL;
    sim.issue({ t: 'move', team: 0, ids: [frigate], x: tx, z: tz, attack: true });
    let shots = 0;
    const hpBefore = sim.bHp[theirs];
    for (let i = 0; i < 60 * STEPS_PER_SECOND; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_ORBIT_SHOT) shots++;
      sim.ev.clear();
    }
    expect(sim.uAlt[frigate]).toBe(ORBIT_ALT);
    expect(shots).toBeGreaterThan(0);
    expect(sim.bAlive[theirs] === 0 || sim.bHp[theirs] < hpBefore).toBe(true);
  });

  it('a lander drops its six soldiers where it is sent, and fills up again over a shipyard', () => {
    const sim = new Sim(54, false);
    const from = freeNear(sim, 1500, 1500);
    const to = freeNear(sim, 1700, 1500);
    const lander = sim.spawnUnit(UNIT_LANDER, 0, from.x, from.z);
    expect(sim.uCarry[lander]).toBe(UNIT_DEFS[UNIT_LANDER].carry);
    const before = sim.teams[0].units;
    sim.issue({ t: 'move', team: 0, ids: [lander], x: to.x, z: to.z, attack: true });
    run(sim, 40);
    let soldiers = 0;
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] && sim.uTeam[i] === 0 && sim.uKind[i] === UNIT_SOLDIER) soldiers++;
    expect(soldiers).toBe(UNIT_DEFS[UNIT_LANDER].carry);
    expect(sim.uCarry[lander]).toBe(0);
    expect(sim.teams[0].units).toBeGreaterThanOrEqual(before + soldiers);

    const yard = raise(sim, BUILDING_SHIPYARD);
    sim.issue({ t: 'move', team: 0, ids: [lander], x: (sim.bCx[yard] + 2.5) * CELL, z: (sim.bCz[yard] + 2.5) * CELL, attack: false });
    run(sim, 90);
    expect(sim.uCarry[lander]).toBe(UNIT_DEFS[UNIT_LANDER].carry);
  });

  it('a habitat raises how many units a base can field', () => {
    const sim = new Sim(55, false);
    const barracks = raise(sim, BUILDING_BARRACKS);
    run(sim, 1);
    const cap = sim.teams[0].popCap;
    sim.teams[0].minerals = 1e5;
    /* Five fit in the queue at a time: keep filling it until the people are all at work. */
    let trained = 0;
    for (let round = 0; round < 8 && sim.teams[0].units < cap; round++) {
      while (sim.train(barracks, UNIT_SOLDIER, 0)) trained++;
      run(sim, 25);
    }
    expect(trained).toBe(cap - 1);
    expect(sim.teams[0].units).toBe(cap);
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(false);
    raise(sim, BUILDING_HABITAT);
    run(sim, 1);
    expect(sim.teams[0].popCap).toBe(cap + BUILDING_DEFS[BUILDING_HABITAT].pop);
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(true);
  });

  it('a save with a city and ships in orbit loads back exactly', () => {
    const a = new Sim(56, false);
    const aiA = [new Ai(0), new Ai(1)];
    run(a, 60, () => aiA.forEach((ai) => ai.update(a)));
    const hq = a.teams[0].hq;
    const frigate = a.spawnUnit(UNIT_FRIGATE, 0, (a.bCx[hq] + 2) * CELL, (a.bCz[hq] + 2) * CELL);
    const hover = a.spawnUnit(UNIT_HOVER, 0, (a.bCx[hq] + 8) * CELL, (a.bCz[hq] + 2) * CELL);
    a.issue({ t: 'move', team: 0, ids: [frigate, hover], x: 2000, z: 2000, attack: true });
    run(a, 30, () => aiA.forEach((ai) => ai.update(a)));
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const memory = aiA.map((ai) => ai.pack());
    const b = new Sim(56, false);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    /* The same streets, towers and lamps; only the change counter differs. */
    expect(JSON.stringify({ ...b.city[0], version: 0 })).toBe(JSON.stringify({ ...a.city[0], version: 0 }));
    expect(b.uAlt[frigate]).toBe(a.uAlt[frigate]);
    const aiB = [new Ai(0), new Ai(1)];
    aiB.forEach((ai, i) => ai.unpack(memory[i]));
    run(a, 30, () => aiA.forEach((ai) => ai.update(a)));
    run(b, 30, () => aiB.forEach((ai) => ai.update(b)));
    expect(b.hash()).toBe(a.hash());
  });
});
