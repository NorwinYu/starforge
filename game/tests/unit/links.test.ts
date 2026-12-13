import { describe, expect, it } from 'vitest';
import { BEAST_LURK } from '../../src/sim/beasts';
import {
  BUILDING_BARRACKS,
  BUILDING_COMMAND,
  BUILDING_DEFS,
  BUILDING_FACTORY,
  BUILDING_MINE,
  BUILDING_POWER,
  BUILDING_RADAR,
  BUILDING_REFINERY,
  BUILDING_SILO,
  BUILDING_STORAGE,
  BUILDING_TURRET,
  CELL,
  DMG_KINETIC,
  GRID,
  MAX_BUILDINGS,
  TEAM_BEAST,
  TECH_COMMAND,
  TECH_DROPMECH,
  TECH_HEAVY,
  TECH_LIGHTMECH,
  TECH_SILO,
  UNIT_DEFS,
  UNIT_LIGHTMECH,
  UNIT_SHARDLING,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import {
  CITY_INCOME,
  COMMAND_ARMOR,
  L_ORE,
  L_ORE_IN,
  L_POWERED,
  L_RADAR,
  L_STORE,
  Links,
  ORE_BONUS,
  POWERED_RELOAD,
  RADAR_RANGE,
  SILO_CHARGE,
  SILO_DELAY,
  TECHFX_HEAVY_ARMOR,
  TECHFX_LIGHTMECH_SPEED,
} from '../../src/sim/links';
import { Sim } from '../../src/sim/sim';

function step(sim: Sim, n = 1): void {
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** The top left cell of an open stretch of ground, w by h cells, away from both bases. */
function open(sim: Sim, w: number, h: number): [number, number] {
  for (let cz = 90; cz < GRID - 90; cz += 3) {
    for (let cx = 90; cx < GRID - 90; cx += 3) {
      let clear = true;
      for (let z = cz; z < cz + h && clear; z++) for (let x = cx; x < cx + w && clear; x++) if (sim.grid.isBlockedCell(x, z)) clear = false;
      if (clear) return [cx, cz];
    }
  }
  throw new Error('no open ground');
}

/** A finished building put down where the test says. */
function put(sim: Sim, kind: number, cx: number, cz: number, team = 0): number {
  const k = (sim as unknown as { addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number }).addBuilding(kind, team, cx, cz, true);
  expect(k).toBeGreaterThanOrEqual(0);
  return k;
}

function hit(sim: Sim, target: number, amount: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number, side?: number): void }).damage(-1, target, amount, DMG_KINETIC, TEAM_BEAST);
}

/** Buildings for the Links class alone. */
function source(list: [kind: number, team: number, cx: number, cz: number, done?: boolean][]) {
  const s = {
    bHigh: list.length,
    bAlive: new Uint8Array(MAX_BUILDINGS),
    bKind: new Uint8Array(MAX_BUILDINGS),
    bTeam: new Uint8Array(MAX_BUILDINGS),
    bCx: new Int16Array(MAX_BUILDINGS),
    bCz: new Int16Array(MAX_BUILDINGS),
    bProgress: new Float32Array(MAX_BUILDINGS),
  };
  list.forEach(([kind, team, cx, cz, done], k) => {
    s.bAlive[k] = 1;
    s.bKind[k] = kind;
    s.bTeam[k] = team;
    s.bCx[k] = cx;
    s.bCz[k] = cz;
    s.bProgress[k] = done === false ? 0.5 : 1;
  });
  return s;
}

describe('links: what buildings do for each other', () => {
  it('pairs neighbours of one side, finished, and nothing further off', () => {
    const links = new Links();
    /* A mine and a refinery two cells apart; a second mine twelve cells off; a third of another side; a refinery and storage still going up. */
    const s = source([
      [BUILDING_MINE, 0, 100, 100],
      [BUILDING_REFINERY, 0, 105, 100],
      [BUILDING_MINE, 0, 120, 100],
      [BUILDING_MINE, 1, 100, 104],
      [BUILDING_STORAGE, 0, 105, 105, false],
    ]);
    links.ensure(s);
    expect(links.flags[0] & L_ORE).toBe(L_ORE);
    expect(links.flags[1] & L_ORE_IN).toBe(L_ORE_IN);
    expect(links.flags[1] & L_STORE).toBe(0);
    expect(links.flags[2]).toBe(0);
    expect(links.flags[3]).toBe(0);
    /* The storage is finished: the refinery gains it, worked out again on its own. */
    s.bProgress[4] = 1;
    links.ensure(s);
    expect(links.flags[1] & L_STORE).toBe(L_STORE);
    /* The refinery falls: the mine is on its own again. */
    s.bAlive[1] = 0;
    links.ensure(s);
    expect(links.flags[0] & L_ORE).toBe(0);
  });

  it('makes a mine beside a refinery pay half again, and the city adds its share', () => {
    const sim = new Sim(31, false);
    const [cx, cz] = open(sim, 20, 6);
    const mine = put(sim, BUILDING_MINE, cx, cz);
    const far = put(sim, BUILDING_MINE, cx + 14, cz);
    put(sim, BUILDING_REFINERY, cx + 4, cz);
    step(sim, 31);
    expect(sim.links.flags[mine] & L_ORE).toBe(L_ORE);
    expect(sim.incomeOf(mine)).toBeCloseTo(BUILDING_DEFS[BUILDING_MINE].income * (1 + ORE_BONUS), 6);
    expect(sim.incomeOf(far)).toBe(BUILDING_DEFS[BUILDING_MINE].income);
    let sum = 0;
    for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] && sim.bTeam[k] === 0 && sim.bProgress[k] >= 1) sum += sim.incomeOf(k);
    expect(sim.teams[0].income).toBeCloseTo(sum * (1 + CITY_INCOME * sim.teams[0].cityLevel), 6);
  });

  it('fires a powered defence sooner, and one under a radar further', () => {
    const sim = new Sim(32, false);
    const [cx, cz] = open(sim, 40, 6);
    const lone = put(sim, BUILDING_TURRET, cx + 34, cz);
    const turret = put(sim, BUILDING_TURRET, cx, cz);
    put(sim, BUILDING_POWER, cx + 3, cz);
    step(sim, 2);
    const def = BUILDING_DEFS[BUILDING_TURRET];
    expect(sim.links.flags[turret] & L_POWERED).toBe(L_POWERED);
    expect(sim.buildingReload(turret)).toBeCloseTo(def.reload * (1 - POWERED_RELOAD), 6);
    expect(sim.buildingReload(lone)).toBe(def.reload);
    expect(sim.buildingRange(turret)).toBe(def.range);
    put(sim, BUILDING_RADAR, cx + 10, cz);
    step(sim, 2);
    expect(sim.links.flags[turret] & L_RADAR).toBe(L_RADAR);
    expect(sim.buildingRange(turret)).toBeCloseTo(def.range * (1 + RADAR_RANGE), 4);
  });

  it('lets a radar pick out an ambush under the snow', () => {
    const sim = new Sim(33, false);
    const [cx, cz] = open(sim, 4, 4);
    const x = (cx + 30) * CELL;
    const z = (cz + 2) * CELL;
    const beast = sim.spawnUnit(UNIT_SHARDLING, TEAM_BEAST, x, z);
    sim.beasts.role[beast] = BEAST_LURK;
    expect(sim.hiddenFrom(beast, 0)).toBe(true);
    put(sim, BUILDING_RADAR, cx, cz);
    step(sim, 1);
    expect(sim.hiddenFrom(beast, 0)).toBe(false);
    expect(sim.hiddenFrom(beast, 1)).toBe(true);
  });

  it('shields what stands in a command centre’s field, and heavy-infantry knowledge shields infantry', () => {
    const sim = new Sim(34, false);
    const [cx, cz] = open(sim, 6, 6);
    put(sim, BUILDING_COMMAND, cx, cz);
    step(sim, 1);
    const near = sim.spawnUnit(UNIT_TANK, 0, (cx + 8) * CELL, (cz + 2) * CELL);
    const away = sim.spawnUnit(UNIT_TANK, 0, (cx + 80) * CELL, (cz + 2) * CELL);
    const hp = UNIT_DEFS[UNIT_TANK].hp;
    hit(sim, near, 100);
    hit(sim, away, 100);
    expect((hp - sim.uHp[near]) / (hp - sim.uHp[away])).toBeCloseTo(1 - COMMAND_ARMOR, 5);
    const soldier = sim.spawnUnit(UNIT_SOLDIER, 0, (cx + 80) * CELL, (cz + 6) * CELL);
    expect(sim.guardMul(soldier)).toBe(1);
    sim.tech[0][TECH_HEAVY] = 1;
    expect(sim.guardMul(soldier)).toBeCloseTo(1 - TECHFX_HEAVY_ARMOR, 6);
  });

  it('mends machines beside a works', () => {
    const sim = new Sim(35, false);
    const [cx, cz] = open(sim, 6, 6);
    put(sim, BUILDING_FACTORY, cx, cz);
    step(sim, 1);
    const near = sim.spawnUnit(UNIT_TANK, 0, (cx + 6) * CELL, (cz + 1) * CELL);
    const away = sim.spawnUnit(UNIT_TANK, 0, (cx + 80) * CELL, (cz + 1) * CELL);
    hit(sim, near, 300);
    hit(sim, away, 300);
    const was = sim.uHp[away];
    step(sim, 300);
    expect(sim.uHp[near]).toBeGreaterThan(sim.uHp[away] + 50);
    expect(sim.uHp[away]).toBe(was);
  });

  it('drops what is trained on the rally point once air-drop assault is known', () => {
    const sim = new Sim(36, false);
    const hq = sim.teams[0].hq;
    const barracks = put(sim, BUILDING_BARRACKS, sim.bCx[hq], sim.bCz[hq] + 8);
    const rx = sim.buildingX(hq) + 60;
    const rz = sim.buildingZ(hq) - 20;
    sim.issue({ t: 'rally', team: 0, building: barracks, x: rx, z: rz });
    sim.tech[0][TECH_DROPMECH] = 1;
    sim.teams[0].minerals = 5000;
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(true);
    const before = sim.uHigh;
    step(sim, (UNIT_DEFS[UNIT_SOLDIER].time + 1) * 60);
    let id = -1;
    for (let i = before - 1; i < sim.uHigh; i++) if (i >= 0 && sim.uAlive[i] && sim.uKind[i] === UNIT_SOLDIER && sim.uTeam[i] === 0) id = i;
    expect(id).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(sim.uX[id] - rx, sim.uZ[id] - rz)).toBeLessThan(6 * CELL);
  });

  it('speeds up mechs with light-mech knowledge and adds experience with campaign command', () => {
    const run = (known: boolean): number => {
      const sim = new Sim(37, false);
      const [cx, cz] = open(sim, 40, 4);
      const id = sim.spawnUnit(UNIT_LIGHTMECH, 0, (cx + 2) * CELL, (cz + 2) * CELL);
      if (known) sim.tech[0][TECH_LIGHTMECH] = 1;
      sim.issue({ t: 'move', team: 0, ids: [id], x: (cx + 38) * CELL, z: (cz + 2) * CELL, attack: false });
      step(sim, 60);
      return sim.uX[id] - (cx + 2) * CELL;
    };
    expect(run(true) / run(false)).toBeCloseTo(1 + TECHFX_LIGHTMECH_SPEED, 1);
    const sim = new Sim(38, false);
    const a = sim.spawnUnit(UNIT_SOLDIER, 0, 900, 900);
    const b = sim.spawnUnit(UNIT_SOLDIER, 1, 900, 1000);
    const addXp = (sim as unknown as { addXp(i: number, xp: number): void }).addXp.bind(sim);
    addXp(a, 1);
    sim.tech[1][TECH_COMMAND] = 1;
    addXp(b, 1);
    expect(sim.uXp[b] / sim.uXp[a]).toBeCloseTo(1.5, 6);
  });

  it('charges a silo, fires it where the side has seen, and keeps the missile through a save', () => {
    const sim = new Sim(39, false);
    sim.tech[0][TECH_SILO] = 1;
    const hq = sim.teams[0].hq;
    const silo = put(sim, BUILDING_SILO, sim.bCx[hq] - 10, sim.bCz[hq] + 10);
    expect(sim.siloReady(0)).toBe(silo);
    const x = sim.buildingX(hq) + 120;
    const z = sim.buildingZ(hq);
    const beast = sim.spawnUnit(UNIT_SHARDLING, TEAM_BEAST, x, z);
    step(sim, 10);
    sim.issue({ t: 'silo', team: 0, x, z });
    step(sim, 1);
    expect(sim.siloReady(0)).toBe(-1);
    expect(sim.siloLeft(0)).toBeGreaterThan(SILO_CHARGE - 1);
    /* A second order does nothing while it charges. */
    sim.issue({ t: 'silo', team: 0, x, z });
    step(sim, 1);
    const copy = new Sim(39, false);
    copy.restore(sim.snapshot());
    /* The same field with the missile taken out of the air: the beast lives through it. */
    const spared = new Sim(39, false);
    const snap = sim.snapshot();
    snap.strikes = [];
    spared.restore(snap);
    step(spared, Math.ceil(SILO_DELAY * 60) + 2);
    expect(spared.uAlive[beast]).toBe(1);
    step(sim, Math.ceil(SILO_DELAY * 60) + 2);
    step(copy, Math.ceil(SILO_DELAY * 60) + 2);
    expect(sim.uAlive[beast]).toBe(0);
    expect(copy.uAlive[beast]).toBe(0);
    /* Nothing is fired into the dark. */
    const dark = new Sim(40, false);
    dark.tech[0][TECH_SILO] = 1;
    const k = put(dark, BUILDING_SILO, dark.bCx[dark.teams[0].hq] - 10, dark.bCz[dark.teams[0].hq] + 10);
    step(dark, 2);
    dark.issue({ t: 'silo', team: 0, x: GRID * CELL - 200, z: GRID * CELL - 900 });
    step(dark, 1);
    expect(dark.siloReady(0)).toBe(k);
  });
});
