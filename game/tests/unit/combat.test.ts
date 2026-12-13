import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import {
  ARMOR_HEAVY,
  ARMOR_LIGHT,
  ARMOR_MATRIX,
  ARMOR_SHIELD,
  ARMOR_STRUCTURE,
  ARMOR_TABLE,
  AURA_ARMOR,
  AURA_DAMAGE,
  AURA_RADIUS,
  BUILDING_ID_BASE,
  CELL,
  DMG_ENERGY,
  DMG_EXPLOSIVE,
  DMG_KINETIC,
  EV_RANK_UP,
  GRID,
  RANK_ARMOR,
  RANK_DAMAGE,
  RANK_XP,
  UNIT_DEFS,
  UNIT_HOVER,
  UNIT_MECH,
  UNIT_SCOUT,
  UNIT_SOLDIER,
  UNIT_TANK,
  XP_KILL_BASE,
  XP_KILL_COST,
  XP_PER_DAMAGE,
} from '../../src/sim/defs';
import { Fog, FOG_N } from '../../src/sim/fog';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

const STEPS_PER_SECOND = 60;
/** Somewhere in the middle of the map, far from both bases and from the command machine. */
const MID = 2000;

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

function hpOf(sim: Sim, target: number): number {
  return target >= BUILDING_ID_BASE ? sim.bHp[target - BUILDING_ID_BASE] : sim.uHp[target];
}

/** A unit of one team next to a target of the other, with nothing else around. */
function duel(sim: Sim, attackerKind: number, targetKind: number, gap = 60): { attacker: number; target: number } {
  const a = freeNear(sim, MID, MID);
  const b = freeNear(sim, MID + gap, MID);
  return { attacker: sim.spawnUnit(attackerKind, 1, a.x, a.z), target: sim.spawnUnit(targetKind, 0, b.x, b.z) };
}

/** Order an attack and return how much health the first shot took off the target. */
function firstHit(sim: Sim, attacker: number, target: number, seconds = 6): number {
  const before = hpOf(sim, target);
  sim.issue({ t: 'attack', team: sim.uTeam[attacker], ids: [attacker], target });
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    sim.stepOnce();
    const now = hpOf(sim, target);
    sim.ev.clear();
    if (now < before) return before - now;
  }
  throw new Error('no shot was fired');
}

describe('combat: armour and damage', () => {
  it('gives every kind of damage armour it is strong against and armour it is weak against', () => {
    for (let a = 0; a < 4; a++) {
      for (let d = 0; d < 3; d++) expect(ARMOR_TABLE[a * 3 + d]).toBeCloseTo(ARMOR_MATRIX[a][d], 6);
      const row = ARMOR_MATRIX[a];
      expect(Math.max(...row)).toBeGreaterThan(1);
      expect(Math.min(...row)).toBeLessThan(1);
    }
    for (let d = 0; d < 3; d++) {
      const column = ARMOR_MATRIX.map((row) => row[d]);
      expect(Math.max(...column)).toBeGreaterThan(1);
      expect(Math.min(...column)).toBeLessThan(1);
    }
  });

  it('applies the table to every shot: bullets cut light armour, shells bounce off a shield', () => {
    const cases: Array<[number, number, number, number, number]> = [
      /* attacker, target, damage type, armour, expected */
      [UNIT_SOLDIER, UNIT_SCOUT, DMG_KINETIC, ARMOR_LIGHT, UNIT_DEFS[UNIT_SOLDIER].dmg * 1.25],
      [UNIT_SOLDIER, UNIT_TANK, DMG_KINETIC, ARMOR_HEAVY, UNIT_DEFS[UNIT_SOLDIER].dmg * 1.25],
      [UNIT_SCOUT, UNIT_HOVER, DMG_KINETIC, ARMOR_SHIELD, UNIT_DEFS[UNIT_SCOUT].dmg * 0.5],
      [UNIT_MECH, UNIT_SCOUT, DMG_EXPLOSIVE, ARMOR_LIGHT, UNIT_DEFS[UNIT_MECH].dmg * 1.5],
      [UNIT_MECH, UNIT_TANK, DMG_EXPLOSIVE, ARMOR_HEAVY, UNIT_DEFS[UNIT_MECH].dmg * 0.6],
      [UNIT_HOVER, UNIT_TANK, DMG_ENERGY, ARMOR_HEAVY, UNIT_DEFS[UNIT_HOVER].dmg * 1.25],
      [UNIT_HOVER, UNIT_HOVER, DMG_ENERGY, ARMOR_SHIELD, UNIT_DEFS[UNIT_HOVER].dmg * 1.5],
    ];
    for (const [attackerKind, targetKind, type, armor, expected] of cases) {
      const sim = new Sim(61, false);
      const { attacker, target } = duel(sim, attackerKind, targetKind);
      expect(UNIT_DEFS[attackerKind].dmgType).toBe(type);
      expect(UNIT_DEFS[targetKind].armor).toBe(armor);
      expect(firstHit(sim, attacker, target)).toBeCloseTo(expected, 3);
    }
  });

  it('makes a building fall to demolition and shrug off small arms', () => {
    const sim = new Sim(62, false);
    const hq = sim.teams[0].hq;
    const at = freeNear(sim, sim.buildingX(hq) + 70, sim.buildingZ(hq));
    const tank = sim.spawnUnit(UNIT_TANK, 1, at.x, at.z);
    const mech = sim.spawnUnit(UNIT_MECH, 1, at.x, at.z + 12);
    const hqId = BUILDING_ID_BASE + hq;
    expect(firstHit(sim, tank, hqId)).toBeCloseTo(UNIT_DEFS[UNIT_TANK].dmg * ARMOR_MATRIX[ARMOR_STRUCTURE][DMG_KINETIC], 3);
    const before = sim.bHp[hq];
    sim.issue({ t: 'attack', team: 1, ids: [mech], target: hqId });
    sim.uCd[tank] = 99;
    let dealt = 0;
    for (let i = 0; i < 6 * STEPS_PER_SECOND && dealt === 0; i++) {
      sim.stepOnce();
      sim.ev.clear();
      dealt = before - sim.bHp[hq];
    }
    expect(dealt).toBeCloseTo(UNIT_DEFS[UNIT_MECH].dmg * ARMOR_MATRIX[ARMOR_STRUCTURE][DMG_EXPLOSIVE], 3);
  });
});

describe('combat: experience and ranks', () => {
  it('earns experience for damage and for kills, and climbs three ranks', () => {
    const sim = new Sim(63, false);
    const { attacker, target } = duel(sim, UNIT_SOLDIER, UNIT_SOLDIER);
    sim.issue({ t: 'attack', team: 1, ids: [attacker], target });
    const ranks: number[] = [];
    for (let i = 0; i < 90 * STEPS_PER_SECOND && sim.uAlive[target] === 1; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_RANK_UP) ranks.push(sim.ev.c[e]);
      sim.ev.clear();
    }
    expect(sim.uAlive[target]).toBe(0);
    /* All of the victim's 120 health, a quarter of it as experience, and the bonus for the kill. */
    const victim = UNIT_DEFS[UNIT_SOLDIER];
    expect(sim.uXp[attacker]).toBeCloseTo(victim.hp * XP_PER_DAMAGE + XP_KILL_BASE + XP_KILL_COST * victim.cost, 3);
    expect(ranks).toEqual([1]);
    expect(sim.uRank[attacker]).toBe(1);
    expect(RANK_XP[1]).toBeLessThanOrEqual(sim.uXp[attacker]);
    expect(RANK_XP[2]).toBeGreaterThan(sim.uXp[attacker]);
  });

  it('hits harder and takes less with every rank', () => {
    for (const rank of [0, 1, 2, 3]) {
      const sim = new Sim(64, false);
      const { attacker, target } = duel(sim, UNIT_TANK, UNIT_TANK);
      sim.uRank[attacker] = rank;
      sim.uRank[target] = rank;
      const dealt = firstHit(sim, attacker, target);
      const base = UNIT_DEFS[UNIT_TANK].dmg * ARMOR_MATRIX[ARMOR_HEAVY][DMG_KINETIC];
      expect(dealt).toBeCloseTo(base * RANK_DAMAGE[rank] * RANK_ARMOR[rank], 3);
    }
    expect(RANK_DAMAGE[3]).toBeGreaterThan(RANK_DAMAGE[0]);
    expect(RANK_ARMOR[3]).toBeLessThan(RANK_ARMOR[0]);
  });
});

describe('combat: the commander aura', () => {
  /** A soldier of the commander's team shooting at a scout, with the command machine `gap` metres away. */
  function shotWithHeroAt(gap: number): number {
    const sim = new Sim(65, false);
    const hero = sim.heroId;
    const at = freeNear(sim, MID, MID);
    sim.uX[hero] = at.x + gap;
    sim.uZ[hero] = at.z;
    /* The machine must not join in: only the soldier's shot is being measured. */
    sim.uCd[hero] = 1e9;
    const soldier = sim.spawnUnit(UNIT_SOLDIER, 0, at.x, at.z);
    const to = freeNear(sim, at.x + 50, at.z);
    const scout = sim.spawnUnit(UNIT_SCOUT, 1, to.x, to.z);
    return firstHit(sim, soldier, scout);
  }

  it('lifts the damage of friendly units near the command machine, and only near it', () => {
    const base = UNIT_DEFS[UNIT_SOLDIER].dmg * ARMOR_MATRIX[ARMOR_LIGHT][DMG_KINETIC];
    expect(shotWithHeroAt(AURA_RADIUS - 10)).toBeCloseTo(base * (1 + AURA_DAMAGE), 3);
    expect(shotWithHeroAt(AURA_RADIUS + 10)).toBeCloseTo(base, 3);
  });

  it('shelters friendly units from damage, and does not shelter the machine itself', () => {
    const sim = new Sim(66, false);
    const hero = sim.heroId;
    const at = freeNear(sim, MID, MID);
    sim.uX[hero] = at.x;
    sim.uZ[hero] = at.z;
    const to = freeNear(sim, at.x + 50, at.z);
    const scout = sim.spawnUnit(UNIT_SCOUT, 1, to.x, to.z);
    const base = UNIT_DEFS[UNIT_SCOUT].dmg * ARMOR_MATRIX[ARMOR_HEAVY][DMG_KINETIC];
    /* The machine itself: the aura is for the troops around it. */
    expect(firstHit(sim, scout, hero)).toBeCloseTo(base, 3);
    const friend = sim.spawnUnit(UNIT_TANK, 0, at.x + 14, at.z);
    sim.uCd[hero] = 1e9;
    const before = sim.uHp[friend];
    sim.issue({ t: 'attack', team: 1, ids: [scout], target: friend });
    let dealt = 0;
    for (let i = 0; i < 6 * STEPS_PER_SECOND && dealt === 0; i++) {
      sim.stepOnce();
      sim.ev.clear();
      dealt = before - sim.uHp[friend];
    }
    expect(dealt).toBeCloseTo(base * (1 - AURA_ARMOR), 3);
  });
});

describe('combat: the fog of war', () => {
  it('shows a team its own base and hides the far side of the map', () => {
    const sim = new Sim(67, false);
    const hq = sim.teams[0].hq;
    expect(sim.isVisibleTo(0, sim.buildingX(hq), sim.buildingZ(hq))).toBe(true);
    expect(sim.isSeenBy(0, sim.buildingX(hq), sim.buildingZ(hq))).toBe(true);
    expect(sim.isVisibleTo(0, MID, MID)).toBe(false);
    expect(sim.isSeenBy(0, MID, MID)).toBe(false);
    /* What the enemy sees is its own business. */
    const theirs = sim.teams[1].hq;
    expect(sim.isVisibleTo(1, sim.buildingX(theirs), sim.buildingZ(theirs))).toBe(true);
    expect(sim.isSeenBy(1, sim.buildingX(hq), sim.buildingZ(hq))).toBe(false);
  });

  it('opens up as a unit walks into the dark, and stays explored after it leaves', () => {
    const sim = new Sim(68, false);
    const a = freeNear(sim, 1400, 1500);
    const b = freeNear(sim, 1900, 1500);
    expect(sim.isSeenBy(0, b.x, b.z)).toBe(false);
    const scout = sim.spawnUnit(UNIT_SCOUT, 0, a.x, a.z);
    sim.issue({ t: 'move', team: 0, ids: [scout], x: b.x, z: b.z, attack: false });
    run(sim, 25);
    expect(sim.isVisibleTo(0, b.x, b.z)).toBe(true);
    sim.issue({ t: 'move', team: 0, ids: [scout], x: a.x, z: a.z, attack: false });
    run(sim, 30);
    expect(sim.isVisibleTo(0, b.x, b.z)).toBe(false);
    expect(sim.isSeenBy(0, b.x, b.z)).toBe(true);
  });

  it('lets a unit shoot only at what its team can see', () => {
    const sim = new Sim(69, false);
    const a = freeNear(sim, MID, MID);
    const b = freeNear(sim, MID + 400, MID);
    const tank = sim.spawnUnit(UNIT_TANK, 0, a.x, a.z);
    const scout = sim.spawnUnit(UNIT_SCOUT, 1, b.x, b.z);
    /* In the dark the scout is not there as far as the tank is concerned: the order comes to nothing. */
    expect(sim.isVisibleTo(0, b.x, b.z)).toBe(false);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: scout });
    run(sim, 3);
    expect(sim.uTarget[tank]).toBe(-1);
    expect(sim.uHp[scout]).toBe(UNIT_DEFS[UNIT_SCOUT].hp);
    /* A scout of its own finds the enemy; the order now holds and the tank drives over to fire. */
    const eyes = sim.spawnUnit(UNIT_SCOUT, 0, a.x + 220, a.z + 20);
    expect(eyes).toBeGreaterThanOrEqual(0);
    run(sim, 1);
    expect(sim.isVisibleTo(0, b.x, b.z)).toBe(true);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: scout });
    run(sim, 40);
    expect(sim.uHp[scout]).toBeLessThan(UNIT_DEFS[UNIT_SCOUT].hp);
  });

  /** Eight tanks of the opponent, parked beside its own base: enough for it to march with. */
  function opponentArmy(sim: Sim): number[] {
    const army: number[] = [];
    for (let i = 0; i < 8; i++) {
      const p = freeNear(sim, 3300 + i * 14, 3300);
      army.push(sim.spawnUnit(UNIT_TANK, 1, p.x, p.z));
    }
    return army;
  }

  it('binds the opponent: its army is not sent at what it has not seen', () => {
    const sim = new Sim(70, false);
    const ai = new Ai(1);
    const at = freeNear(sim, MID, MID);
    const scout = sim.spawnUnit(UNIT_SCOUT, 0, at.x, at.z);
    const army = opponentArmy(sim);
    run(sim, 30, () => ai.update(sim));
    expect(sim.isSeenBy(1, at.x, at.z)).toBe(false);
    expect(sim.uHp[scout]).toBe(UNIT_DEFS[UNIT_SCOUT].hp);
    for (const id of army) {
      expect(sim.uTarget[id]).toBe(-1);
      /* Nobody was sent to where the scout stands. */
      expect(Math.hypot(sim.uDestX[id] - at.x, sim.uDestZ[id] - at.z)).toBeGreaterThan(500);
    }
  });

  it('sends the army of the opponent at an enemy it can see', () => {
    const sim = new Sim(73, false);
    const ai = new Ai(1);
    const hq = sim.teams[1].hq;
    const at = freeNear(sim, sim.buildingX(hq) - 250, sim.buildingZ(hq));
    const scout = sim.spawnUnit(UNIT_SCOUT, 0, at.x, at.z);
    const army = opponentArmy(sim);
    run(sim, 3, () => ai.update(sim));
    expect(sim.isVisibleTo(1, at.x, at.z)).toBe(true);
    const sent = army.filter((id) => sim.uOrder[id] === 2);
    expect(sent.length).toBeGreaterThan(0);
    expect(Math.hypot(sim.uDestX[sent[0]] - at.x, sim.uDestZ[sent[0]] - at.z)).toBeLessThan(1);
    expect(sim.uAlive[scout]).toBe(1);
  });

  it('sends a big army in two bodies, one of them swinging out to the side first', () => {
    const sim = new Sim(71, false);
    const ai = new Ai(1);
    const army = opponentArmy(sim);
    run(sim, 1, () => ai.update(sim));
    const spots = new Map<string, number>();
    for (const id of army) {
      const key = `${Math.round(sim.uDestX[id])},${Math.round(sim.uDestZ[id])}`;
      spots.set(key, (spots.get(key) ?? 0) + 1);
    }
    expect(spots.size).toBe(2);
    const [a, b] = [...spots.values()].sort((x, y) => x - y);
    expect(a).toBeGreaterThanOrEqual(2);
    expect(b).toBeGreaterThan(a);
  });

  it('keeps looking until it has found the enemy base', { timeout: 120_000 }, () => {
    const sim = new Sim(71, false);
    const ai = new Ai(1);
    const hq = sim.teams[0].hq;
    const hqX = sim.buildingX(hq);
    const hqZ = sim.buildingZ(hq);
    opponentArmy(sim);
    const seenBefore = sim.fog[1].seen.reduce((n, v) => n + v, 0);
    let found = false;
    for (let s = 0; s < 900 * STEPS_PER_SECOND && !found; s++) {
      ai.update(sim);
      sim.stepOnce();
      sim.ev.clear();
      found = sim.isSeenBy(1, hqX, hqZ);
    }
    expect(found).toBe(true);
    expect(sim.fog[1].seen.reduce((n, v) => n + v, 0)).toBeGreaterThan(seenBefore);
  });

  it('survives a save and a load, runs and all', () => {
    const a = new Sim(72, false);
    run(a, 20);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(72, false);
    b.restore(saved);
    expect(Array.from(b.fog[0].seen)).toEqual(Array.from(a.fog[0].seen));
    expect(Array.from(b.fog[1].visible)).toEqual(Array.from(a.fog[1].visible));
    expect(saved.fog[0].seen.length).toBeLessThan(FOG_N * FOG_N / 20);
  });

  it('packs and unpacks a fog map exactly', () => {
    const fog = new Fog();
    fog.begin();
    fog.stamp(400, 400, 300);
    fog.stamp(3600, 3600, 120);
    fog.end();
    const back = new Fog();
    Fog.unpack(Fog.pack(fog.seen), back.seen);
    expect(Array.from(back.seen)).toEqual(Array.from(fog.seen));
    expect(fog.isVisible(400, 400)).toBe(true);
    expect(fog.isVisible(2000, 2000)).toBe(false);
    expect(fog.isSeen(3600, 3600)).toBe(true);
  });
});
