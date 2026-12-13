import { describe, expect, it } from 'vitest';
import * as defs from '../../src/sim/defs';
import {
  CELL,
  DMG_ENERGY,
  DMG_EXPLOSIVE,
  EV_SHOT,
  EV_SHOT_UP,
  GRID,
  SHOT_BEAST,
  TEAM_BEAST,
  UNIT_HOVER,
  UNIT_LAUNCHER,
  UNIT_MECH,
  UNIT_SHARDLING,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

const MID = 2000;

function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

/** Run until the first shot of one of these types and return the weapon it carried, or -1. */
function firstShot(sim: Sim, types: number[], seconds = 8): { type: number; weapon: number } {
  for (let i = 0; i < seconds * 60; i++) {
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) {
      if (types.includes(sim.ev.type[e])) return { type: sim.ev.type[e], weapon: sim.ev.e[e] };
    }
    sim.ev.clear();
  }
  return { type: -1, weapon: -1 };
}

describe('events', () => {
  it('gives every kind of event its own number', () => {
    const seen = new Map<number, string>();
    for (const [name, value] of Object.entries(defs)) {
      if (!name.startsWith('EV_') || typeof value !== 'number') continue;
      expect(seen.get(value), `${name} and ${seen.get(value)} share ${value}`).toBeUndefined();
      seen.set(value, name);
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it('says which weapon fired each shot, so the picture can draw it', () => {
    const sim = new Sim(71, false);
    const a = freeNear(sim, MID, MID);
    const b = freeNear(sim, MID + 60, MID);
    const mech = sim.spawnUnit(UNIT_MECH, 1, a.x, a.z);
    const tank = sim.spawnUnit(UNIT_TANK, 0, b.x, b.z);
    sim.issue({ t: 'attack', team: 1, ids: [mech], target: tank });
    expect(firstShot(sim, [EV_SHOT])).toEqual({ type: EV_SHOT, weapon: DMG_EXPLOSIVE });
  });

  it('says which unit fired, so the picture can throw it back', () => {
    const sim = new Sim(74, false);
    const a = freeNear(sim, MID, MID);
    const b = freeNear(sim, MID + 60, MID);
    const tank = sim.spawnUnit(UNIT_TANK, 1, a.x, a.z);
    const target = sim.spawnUnit(UNIT_MECH, 0, b.x, b.z);
    sim.issue({ t: 'attack', team: 1, ids: [tank], target });
    let shooter = -2;
    for (let i = 0; i < 8 * 60 && shooter === -2; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_SHOT && sim.ev.c[e] === sim.uX[target]) shooter = sim.ev.f[e];
      sim.ev.clear();
    }
    expect(shooter).toBe(tank);
  });

  it('carries the weapon on a shot at something in the air too', () => {
    const sim = new Sim(72, false);
    const a = freeNear(sim, MID, MID);
    const b = freeNear(sim, MID + 80, MID);
    const launcher = sim.spawnUnit(UNIT_LAUNCHER, 1, a.x, a.z);
    const hover = sim.spawnUnit(UNIT_HOVER, 0, b.x, b.z);
    sim.issue({ t: 'attack', team: 1, ids: [launcher], target: hover });
    expect(firstShot(sim, [EV_SHOT_UP])).toEqual({ type: EV_SHOT_UP, weapon: DMG_EXPLOSIVE });
  });

  it('marks a beast\'s blow as a beast\'s', () => {
    const sim = new Sim(73, false);
    const a = freeNear(sim, MID, MID);
    const b = freeNear(sim, MID + 4, MID);
    sim.spawnUnit(UNIT_SHARDLING, TEAM_BEAST, a.x, a.z);
    sim.spawnUnit(UNIT_SOLDIER, 0, b.x, b.z);
    let weapon = -1;
    for (let i = 0; i < 8 * 60 && weapon < 0; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_SHOT && sim.ev.e[e] >= SHOT_BEAST) weapon = sim.ev.e[e];
      sim.ev.clear();
    }
    expect(weapon).toBe(DMG_ENERGY + SHOT_BEAST);
  });
});
