import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import { OBJ_BLOCKADE, OBJ_BOSS, OBJ_COUNT, OBJ_NEST, OBJ_REALM, OBJ_WELL } from '../../src/sim/act';
import {
  ALLY_COST,
  ALLY_RARE,
  BUILDING_ID_BASE,
  BUILDING_NEST,
  CELL,
  DMG_EXPLOSIVE,
  DMG_KINETIC,
  EV_ABSORB,
  EV_ALLY,
  EV_OBJECTIVE,
  EV_PERSUADE,
  EV_WAR,
  GRID,
  ORDER_ATTACK_MOVE,
  STANCE_ABSORBED,
  STANCE_ALLY,
  STANCE_PEACE,
  STANCE_PERSUADED,
  STANCE_WAR,
  TEAM_BEAST,
  TEAM_IRON,
  TEAM_STILL,
  UNIT_DEFS,
  UNIT_FROSTSPINE,
  UNIT_SOLDIER,
  UNIT_TANK,
  WELL_X,
  WELL_Z,
} from '../../src/sim/defs';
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

/** A walkable world position near (x, z). */
function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

function nests(sim: Sim): number[] {
  const out: number[] = [];
  for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] === 1 && sim.bKind[k] === BUILDING_NEST) out.push(k);
  return out;
}

function master(sim: Sim): number {
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uKind[i] === UNIT_FROSTSPINE) return i;
  return -1;
}

/** The units of a team that are standing. */
function unitsOf(sim: Sim, team: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === team) out.push(i);
  return out;
}

/** Put the hero down beside the core of a stronghold, inside speaking distance. */
function standAt(sim: Sim, team: number): void {
  const hq = sim.teams[team].hq;
  const i = sim.heroId;
  sim.uX[i] = sim.buildingX(hq) + 40;
  sim.uZ[i] = sim.buildingZ(hq);
}

/** What a nest becomes when it is destroyed, without an army to do it. */
function raze(sim: Sim, k: number): void {
  (sim as unknown as { killBuilding(index: number): void }).killBuilding(k);
}

/** One hit from nowhere, for a test that needs something dead at once. */
function strike(sim: Sim, target: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, 1e9, DMG_EXPLOSIVE);
}

/** One hit from a unit of ours, which is what starts a war. */
function hit(sim: Sim, attacker: number, target: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(attacker, target, 1, DMG_KINETIC);
}

describe('the first act: its goals', () => {
  it('starts with nothing reached, and keeps the well shut until a nest is cleared, the hero has broken through and the blockade is lifted', () => {
    const sim = new Sim(201, true, false);
    expect(Array.from(sim.obj)).toEqual(new Array<number>(OBJ_COUNT).fill(0));
    expect(sim.canLightWell()).toBe(false);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    raze(sim, nests(sim)[0]);
    run(sim, 0.1);
    expect(sim.obj[OBJ_NEST]).toBe(1);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    sim.hero.realm = 2;
    run(sim, 0.1);
    expect(sim.obj[OBJ_REALM]).toBe(1);
    /* The keepers of the still well still say no. */
    expect(sim.blockaded()).toBe(true);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    standAt(sim, TEAM_STILL);
    expect(sim.persuade()).toBe(true);
    run(sim, 0.1);
    expect(sim.obj[OBJ_BLOCKADE]).toBe(1);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(true);
    run(sim, 0.1);
    expect(sim.obj[OBJ_WELL]).toBe(1);
  });

  it('is won when the well is lit and the master is dead', () => {
    const sim = new Sim(202, true, false);
    raze(sim, nests(sim)[0]);
    sim.hero.realm = 2;
    standAt(sim, TEAM_STILL);
    sim.persuade();
    run(sim, 0.1);
    sim.lightWell(WELL_X, WELL_Z);
    run(sim, 1);
    expect(sim.winner).toBe(-1);
    const boss = master(sim);
    expect(boss).toBeGreaterThanOrEqual(0);
    strike(sim, boss);
    run(sim, 0.2);
    expect(sim.obj[OBJ_WELL]).toBe(1);
    expect(sim.obj[OBJ_BOSS]).toBe(1);
    expect(sim.winner).toBe(0);
  });

  it('announces each goal once', () => {
    const sim = new Sim(203, true, false);
    let seen = 0;
    const count = (): void => {
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_OBJECTIVE) seen++;
      sim.ev.clear();
    };
    raze(sim, nests(sim)[0]);
    sim.stepOnce();
    count();
    expect(seen).toBe(1);
    run(sim, 1);
    expect(seen).toBe(1);
  });

  it('is lost when the player stronghold core falls', () => {
    const sim = new Sim(204, true, false);
    strike(sim, BUILDING_ID_BASE + sim.teams[0].hq);
    expect(sim.winner).toBe(1);
  });
});

describe('the strongholds', () => {
  it('are at peace: neither shoots the other until one of them is struck', () => {
    const sim = new Sim(205, false, false);
    const at = freeNear(sim, 2000, 2000);
    const mine = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    const theirs = sim.spawnUnit(UNIT_TANK, 1, at.x + 30, at.z);
    run(sim, 5);
    expect(sim.uHp[mine]).toBe(UNIT_DEFS[UNIT_TANK].hp);
    expect(sim.uHp[theirs]).toBe(UNIT_DEFS[UNIT_TANK].hp);
    sim.issue({ t: 'attack', team: 0, ids: [mine], target: theirs });
    run(sim, 6);
    expect(sim.stanceAt(0, 1)).toBe(STANCE_WAR);
    expect(sim.uHp[theirs]).toBeLessThan(UNIT_DEFS[UNIT_TANK].hp);
    /* And now it fights back. */
    expect(sim.uHp[mine]).toBeLessThan(UNIT_DEFS[UNIT_TANK].hp);
  });

  it('all four stand on the map, the two neutral ones with a garrison, and all of them shoot beasts', () => {
    const sim = new Sim(206, true, false);
    for (let t = 1; t < 4; t++) {
      expect(sim.teams[t].hq).toBeGreaterThanOrEqual(0);
      expect(sim.hostile(t, TEAM_BEAST)).toBe(true);
      expect(sim.hostile(TEAM_BEAST, t)).toBe(true);
      expect(sim.hostile(0, t)).toBe(false);
      expect(sim.stanceAt(0, t)).toBe(STANCE_PEACE);
    }
    /* The warlord trains his own army; the other two are kept by a garrison that stands from the first step. */
    expect(unitsOf(sim, 1).length).toBe(0);
    for (const t of [TEAM_IRON, TEAM_STILL]) expect(unitsOf(sim, t).length).toBeGreaterThanOrEqual(4);
    expect(sim.hostile(0, 0)).toBe(false);
  });

  it('the other stronghold is absorbed when its core falls at war, and nobody wins by it', () => {
    const sim = new Sim(207, false, false);
    const at = freeNear(sim, 2000, 2000);
    const mine = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    const theirs = sim.spawnUnit(UNIT_SOLDIER, 1, at.x + 20, at.z);
    hit(sim, mine, theirs);
    expect(sim.stanceAt(0, 1)).toBe(STANCE_WAR);
    const hq = sim.teams[1].hq;
    strike(sim, BUILDING_ID_BASE + hq);
    let absorbed = -1;
    let joined = -1;
    for (let e = 0; e < sim.ev.count; e++) {
      if (sim.ev.type[e] !== EV_ABSORB) continue;
      absorbed = sim.ev.a[e];
      joined = sim.ev.b[e];
    }
    expect(absorbed).toBe(1);
    expect(joined).toBeGreaterThanOrEqual(1);
    expect(sim.winner).toBe(-1);
    expect(sim.stanceAt(0, 1)).toBe(STANCE_ABSORBED);
    expect(sim.teams[1].hq).toBe(-1);
    expect(sim.uTeam[theirs]).toBe(0);
    for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] === 1 && k !== sim.teams[0].hq) expect(sim.bTeam[k]).not.toBe(1);
    /* What was theirs is ours now: it fights for us. */
    expect(sim.hostile(0, 1)).toBe(false);
  });

  it('under the old rule the fall of the other core wins the battle', () => {
    const sim = new Sim(208, false);
    expect(sim.stanceAt(0, 1)).toBe(STANCE_WAR);
    strike(sim, BUILDING_ID_BASE + sim.teams[1].hq);
    expect(sim.winner).toBe(0);
  });

  it('an opponent at peace builds and hunts beasts, and never starts a war', () => {
    const sim = new Sim(209, true, false);
    const ai = new Ai(1);
    let war = false;
    for (let i = 0; i < 180 * STEPS_PER_SECOND; i++) {
      ai.update(sim);
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_WAR) war = true;
      sim.ev.clear();
    }
    expect(war).toBe(false);
    expect(sim.teams[1].units).toBeGreaterThan(3);
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === 0 && i !== sim.heroId) expect(sim.uHp[i]).toBe(UNIT_DEFS[sim.uKind[i]].hp);
    }
  });

  it('a garrison builds nothing and never leaves its own ground', () => {
    const sim = new Sim(211, true, false);
    const ai = new Ai(TEAM_IRON, true);
    const before = sim.teams[TEAM_IRON].units;
    for (let i = 0; i < 180 * STEPS_PER_SECOND; i++) {
      ai.update(sim);
      sim.stepOnce();
      sim.ev.clear();
    }
    expect(sim.teams[TEAM_IRON].units).toBe(before);
    for (const i of unitsOf(sim, TEAM_IRON)) {
      expect(Math.hypot(sim.uX[i] - sim.buildingX(sim.teams[TEAM_IRON].hq), sim.uZ[i] - sim.buildingZ(sim.teams[TEAM_IRON].hq))).toBeLessThan(600);
    }
  });

  it('saves and restores the war and the goals', () => {
    const a = new Sim(210, true, false);
    raze(a, nests(a)[0]);
    a.hero.realm = 2;
    run(a, 1);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(210, true, false);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    expect(Array.from(b.obj)).toEqual(Array.from(a.obj));
    run(a, 5);
    run(b, 5);
    expect(b.hash()).toBe(a.hash());
  });
});

describe('the blockade of the still well', () => {
  it('is lifted by persuasion, and only by one who has broken through', () => {
    const sim = new Sim(212, true, false);
    standAt(sim, TEAM_STILL);
    expect(sim.talkTarget()).toBe(TEAM_STILL);
    expect(sim.canPersuade()).toBe(false);
    expect(sim.persuade()).toBe(false);
    expect(sim.blockaded()).toBe(true);
    sim.hero.realm = 2;
    expect(sim.persuade()).toBe(true);
    expect(sim.blockaded()).toBe(false);
    expect(sim.stanceAt(0, TEAM_STILL)).toBe(STANCE_PERSUADED);
    /* Talked round once, they cannot be talked round again. */
    expect(sim.talkTarget()).toBe(-1);
    let told = 0;
    for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_PERSUADE) told++;
    expect(told).toBe(1);
  });

  it('is lifted by force as well: their core falls in a war and the stronghold is absorbed', () => {
    const sim = new Sim(213, true, false);
    const at = freeNear(sim, sim.buildingX(sim.teams[TEAM_STILL].hq) + 120, sim.buildingZ(sim.teams[TEAM_STILL].hq));
    const mine = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    const keeper = unitsOf(sim, TEAM_STILL)[0];
    hit(sim, mine, keeper);
    expect(sim.stanceAt(0, TEAM_STILL)).toBe(STANCE_WAR);
    expect(sim.blockaded()).toBe(true);
    strike(sim, BUILDING_ID_BASE + sim.teams[TEAM_STILL].hq);
    expect(sim.blockaded()).toBe(false);
    expect(sim.stanceAt(0, TEAM_STILL)).toBe(STANCE_ABSORBED);
    expect(sim.winner).toBe(-1);
  });

  it('is lifted when the keepers are simply gone: beasts raze their core, and nobody is at war', () => {
    const sim = new Sim(215, true, false);
    expect(sim.blockaded()).toBe(true);
    strike(sim, BUILDING_ID_BASE + sim.teams[TEAM_STILL].hq);
    expect(sim.blockaded()).toBe(false);
    expect(sim.winner).toBe(-1);
    run(sim, 0.1);
    expect(sim.obj[OBJ_BLOCKADE]).toBe(1);
  });
});

describe('an alliance with 铁脊', () => {
  it('costs minerals, brings rare elements, and its army comes when the well is lit', () => {
    const sim = new Sim(214, true, false);
    standAt(sim, TEAM_IRON);
    expect(sim.talkTarget()).toBe(TEAM_IRON);
    /* Four hundred minerals are not enough. */
    expect(sim.canAlly()).toBe(false);
    expect(sim.ally()).toBe(false);
    sim.teams[0].minerals = ALLY_COST;
    expect(sim.ally()).toBe(true);
    expect(sim.teams[0].minerals).toBe(0);
    expect(sim.teams[0].rare).toBe(ALLY_RARE);
    expect(sim.stanceAt(0, TEAM_IRON)).toBe(STANCE_ALLY);
    expect(sim.hostile(0, TEAM_IRON)).toBe(false);
    expect(sim.hostile(TEAM_IRON, TEAM_BEAST)).toBe(true);
    let told = 0;
    for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_ALLY) told++;
    expect(told).toBe(1);

    /* The tide is called, and their army marches to the well. */
    raze(sim, nests(sim)[0]);
    sim.hero.realm = 2;
    standAt(sim, TEAM_STILL);
    sim.persuade();
    run(sim, 0.1);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(true);
    sim.stepOnce();
    sim.ev.clear();
    const army = unitsOf(sim, TEAM_IRON);
    expect(army.length).toBeGreaterThanOrEqual(4);
    for (const i of army) {
      expect(sim.uOrder[i]).toBe(ORDER_ATTACK_MOVE);
      expect(sim.uDestX[i]).toBe(WELL_X);
      expect(sim.uDestZ[i]).toBe(WELL_Z);
    }
  });
});
