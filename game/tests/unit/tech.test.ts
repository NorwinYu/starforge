import { describe, expect, it } from 'vitest';
import {
  BASE_MINERAL_CAP,
  BUILDING_AIRFIELD,
  BUILDING_BARRACKS,
  BUILDING_BATTERY,
  BUILDING_COMPUTE,
  BUILDING_DEFS,
  BUILDING_FACTORY,
  BUILDING_LAB,
  BUILDING_RARE,
  BUILDING_SHIELD,
  BUILDING_SOLAR,
  BUILDING_STORAGE,
  BUFFER_PER_STATION,
  CELL,
  EV_TECH,
  GRID,
  RARE_YIELD_BONUS,
  SHIELD_STRENGTH,
  TECH_ALLOY,
  TECH_COMMS,
  TECH_COUNT,
  TECH_COST,
  TECH_ERA,
  TECH_GRID,
  TECH_NEEDS,
  TECH_RARE,
  TECH_SOLAR,
  TECH_TIME,
  UNIT_AATRACK,
  UNIT_ARTILLERY,
  UNIT_DEFS,
  UNIT_DROPMECH,
  UNIT_HEAVY,
  UNIT_HOVER,
  UNIT_LIGHTMECH,
  UNIT_SNIPER,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';
import { TECH_INFO } from '../../src/sim/tech';
import { LAB_RESEARCH, L_LAB, TECHFX_LOGISTICS_CAP } from '../../src/sim/links';

const STEPS_PER_SECOND = 60;
const MID = 2000;

function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

/** A rich team: enough of everything to build and research whatever the test is about. */
function rich(sim: Sim, team = 0): void {
  sim.teams[team].minerals = 1e6;
  sim.teams[team].rare = 1e6;
}

/** Build a building next to the team's base and wait for it to be finished. */
function raise(sim: Sim, kind: number, team = 0): number {
  const hq = sim.teams[team].hq;
  const spot = sim.findSpot(kind, sim.bCz[hq] * GRID + sim.bCx[hq], 5, 30);
  expect(spot).toBeGreaterThanOrEqual(0);
  rich(sim, team);
  const k = sim.placeBuilding(kind, team, spot % GRID, (spot / GRID) | 0);
  expect(k).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < 120 * STEPS_PER_SECOND && sim.bProgress[k] < 1; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
  expect(sim.bProgress[k]).toBe(1);
  return k;
}

/** A technology known without paying for it: what a test needs when it is not about research itself. */
function learn(sim: Sim, id: number, team = 0): void {
  sim.tech[team][id] = 1;
}

describe('tech: the tree', () => {
  it('is well formed: every technology sits in an era, builds on its own era or an earlier one, and unlocks something', () => {
    expect(TECH_INFO.length).toBe(TECH_COUNT);
    const used = new Set<number>([TECH_ALLOY]);
    for (const d of BUILDING_DEFS) if (d.tech >= 0) used.add(d.tech);
    for (const d of UNIT_DEFS) if (d.tech >= 0) used.add(d.tech);
    expect(used.size).toBe(TECH_COUNT);
    for (let id = 0; id < TECH_COUNT; id++) {
      expect(TECH_ERA[id]).toBeGreaterThanOrEqual(1);
      expect(TECH_ERA[id]).toBeLessThanOrEqual(3);
      expect(TECH_INFO[id].label.length).toBeGreaterThan(0);
      expect(TECH_INFO[id].unlocks.length).toBeGreaterThan(0);
      for (const need of TECH_NEEDS[id]) {
        expect(need).toBeLessThan(id);
        expect(TECH_ERA[need]).toBeLessThanOrEqual(TECH_ERA[id]);
      }
    }
    /* The third era is the one that needs the computing centre. */
    for (let id = 0; id < TECH_COUNT; id++) {
      if (TECH_ERA[id] === 3) expect(TECH_INFO[id].needsBuilding).toBe(BUILDING_COMPUTE);
      else expect(TECH_INFO[id].needsBuilding).toBe(-1);
    }
  });

  it('can be finished: every technology is reachable from an empty start', () => {
    const sim = new Sim(81, false);
    rich(sim);
    raise(sim, BUILDING_LAB);
    raise(sim, BUILDING_COMPUTE);
    let started = 0;
    for (let guard = 0; guard < TECH_COUNT * 2; guard++) {
      let id = -1;
      for (let i = 0; i < TECH_COUNT && id < 0; i++) if (sim.canResearch(0, i)) id = i;
      if (id < 0) break;
      rich(sim);
      expect(sim.research(0, id)).toBe(true);
      started++;
      run(sim, TECH_TIME[id] / sim.teams[0].researchSpeed + 1);
      expect(sim.knowsTech(0, id)).toBe(true);
    }
    expect(started).toBe(TECH_COUNT);
    for (let i = 0; i < TECH_COUNT; i++) expect(sim.knowsTech(0, i)).toBe(true);
  });

  it('needs a laboratory, takes one technology at a time, and pays for it', () => {
    const sim = new Sim(82, false);
    rich(sim);
    expect(sim.canResearch(0, TECH_GRID)).toBe(false);
    raise(sim, BUILDING_LAB);
    const before = sim.teams[0].minerals;
    expect(sim.research(0, TECH_GRID)).toBe(true);
    expect(sim.teams[0].minerals).toBe(before - TECH_COST[TECH_GRID]);
    expect(sim.teams[0].researching).toBe(TECH_GRID);
    /* A second one waits its turn, and the same one cannot be bought twice. */
    expect(sim.canResearch(0, TECH_COMMS)).toBe(false);
    expect(sim.canResearch(0, TECH_GRID)).toBe(false);
    let done = 0;
    for (let i = 0; i < 40 * STEPS_PER_SECOND && done === 0; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_TECH) done++;
      sim.ev.clear();
    }
    expect(done).toBe(1);
    expect(sim.teams[0].researching).toBe(-1);
    expect(sim.teams[0].researchProgress).toBe(0);
    /* The last era costs rare elements, and needs the computing centre. */
    expect(sim.canResearch(0, TECH_COMMS)).toBe(false);
    learn(sim, TECH_NEEDS[TECH_COMMS][0]);
    sim.teams[0].rare = TECH_RARE[TECH_COMMS] - 1;
    expect(sim.canResearch(0, TECH_COMMS)).toBe(false);
    sim.teams[0].rare = TECH_RARE[TECH_COMMS];
    expect(sim.canResearch(0, TECH_COMMS)).toBe(false);
    raise(sim, BUILDING_COMPUTE);
    expect(sim.canResearch(0, TECH_COMMS)).toBe(true);
  });

  it('runs faster with a computing centre and slower in a brown-out', () => {
    const sim = new Sim(83, false);
    rich(sim);
    raise(sim, BUILDING_LAB);
    expect(sim.teams[0].researchSpeed).toBe(1);
    const compute = raise(sim, BUILDING_COMPUTE);
    /* A computing centre beside the lab works with it (sim/links.ts). */
    const speed = 1.5 + ((sim.links.flags[compute] & L_LAB) !== 0 ? LAB_RESEARCH : 0);
    expect(sim.teams[0].researchSpeed).toBe(speed);
    rich(sim);
    sim.research(0, TECH_GRID);
    run(sim, 5);
    expect(sim.teams[0].researchProgress).toBeCloseTo(5 * speed, 1);
    /* Four factories on a base that makes 150: a shortfall of 10, and research slows to 40%. */
    for (let n = 0; n < 4; n++) raise(sim, BUILDING_FACTORY);
    run(sim, 1);
    expect(sim.teams[0].power).toBeLessThan(0);
    rich(sim);
    const id = sim.teams[0].researching < 0 ? TECH_SOLAR : -1;
    expect(id).toBeGreaterThanOrEqual(0);
    sim.research(0, id);
    run(sim, 5);
    expect(sim.teams[0].researchProgress).toBeCloseTo(5 * speed * 0.4, 1);
  });

  it('holds back buildings and units until their technology is known', () => {
    const sim = new Sim(84, false);
    rich(sim);
    const hq = sim.teams[0].hq;
    const hqCell = sim.bCz[hq] * GRID + sim.bCx[hq];
    const spot = sim.findSpot(BUILDING_SOLAR, hqCell, 5, 30);
    expect(sim.buildingUnlocked(0, BUILDING_SOLAR)).toBe(false);
    expect(sim.placeBuilding(BUILDING_SOLAR, 0, spot % GRID, (spot / GRID) | 0)).toBe(-1);
    const barracks = raise(sim, BUILDING_BARRACKS);
    expect(sim.unitUnlocked(0, UNIT_HEAVY)).toBe(false);
    expect(sim.train(barracks, UNIT_HEAVY, 0)).toBe(false);
    for (let i = 0; i < TECH_COUNT; i++) learn(sim, i);
    expect(sim.buildingUnlocked(0, BUILDING_SOLAR)).toBe(true);
    expect(sim.unitUnlocked(0, UNIT_HEAVY)).toBe(true);
    expect(sim.train(barracks, UNIT_HEAVY, 0)).toBe(true);
    const spot2 = sim.findSpot(BUILDING_SOLAR, hqCell, 5, 30);
    expect(sim.placeBuilding(BUILDING_SOLAR, 0, spot2 % GRID, (spot2 / GRID) | 0)).toBeGreaterThanOrEqual(0);
  });
});

describe('tech: the economy', () => {
  it('caps what a base can hold, and a storage raises the cap', () => {
    const sim = new Sim(85, false);
    sim.teams[0].minerals = 9000;
    run(sim, 1);
    expect(sim.teams[0].minerals).toBeLessThanOrEqual(BASE_MINERAL_CAP);
    learn(sim, BUILDING_DEFS[BUILDING_STORAGE].tech);
    raise(sim, BUILDING_STORAGE);
    run(sim, 1);
    /* Logistics, which the storage needs, adds to the cap on its own. */
    expect(sim.teams[0].mineralCap).toBe(BASE_MINERAL_CAP + 2000 + TECHFX_LOGISTICS_CAP);
    expect(sim.teams[0].minerals).toBeLessThanOrEqual(BASE_MINERAL_CAP + 2000 + TECHFX_LOGISTICS_CAP);
  });

  it('lets a storage station cover a power shortfall', () => {
    const sim = new Sim(86, false);
    for (let n = 0; n < 4; n++) raise(sim, BUILDING_FACTORY);
    run(sim, 1);
    expect(sim.teams[0].power).toBe(-10);
    learn(sim, BUILDING_DEFS[BUILDING_BATTERY].tech);
    raise(sim, BUILDING_BATTERY);
    run(sim, 1);
    expect(sim.teams[0].powerBuffer).toBe(BUFFER_PER_STATION);
    /* The grid knowledge the station needs also lifts what the core makes, so there may be power to spare. */
    expect(sim.teams[0].power).toBeGreaterThanOrEqual(0);
  });

  it('mines rare elements, refines them, and asks for them', () => {
    const sim = new Sim(87, false);
    learn(sim, BUILDING_DEFS[BUILDING_RARE].tech);
    raise(sim, BUILDING_RARE);
    sim.teams[0].rare = 0;
    run(sim, 60);
    expect(sim.teams[0].rare).toBeCloseTo(30, 0);
    learn(sim, TECH_ALLOY);
    const before = sim.teams[0].rare;
    run(sim, 60);
    expect(sim.teams[0].rare - before).toBeCloseTo(30 * (1 + RARE_YIELD_BONUS), 0);
    /* A light mech costs five of them. */
    const factory = raise(sim, BUILDING_FACTORY);
    learn(sim, UNIT_DEFS[UNIT_LIGHTMECH].tech);
    sim.teams[0].rare = 4;
    expect(sim.train(factory, UNIT_LIGHTMECH, 0)).toBe(false);
    sim.teams[0].rare = 5;
    expect(sim.train(factory, UNIT_LIGHTMECH, 0)).toBe(true);
    expect(sim.teams[0].rare).toBe(0);
  });
});

describe('tech: the new units and buildings', () => {
  it('trains every new unit from its building', () => {
    const sim = new Sim(88, false);
    rich(sim);
    for (let i = 0; i < TECH_COUNT; i++) learn(sim, i);
    const barracks = raise(sim, BUILDING_BARRACKS);
    const factory = raise(sim, BUILDING_FACTORY);
    const airfield = raise(sim, BUILDING_AIRFIELD);
    /* Six kinds in a row, and a base houses five: room for the people first. */
    raise(sim, BUILDING_DEFS.findIndex((d) => d.name === 'habitat'));
    raise(sim, BUILDING_DEFS.findIndex((d) => d.name === 'habitat'));
    const pairs: Array<[number, number]> = [
      [barracks, UNIT_HEAVY],
      [barracks, UNIT_SNIPER],
      [factory, UNIT_LIGHTMECH],
      [factory, UNIT_DROPMECH],
      [airfield, UNIT_DEFS.findIndex((d) => d.name === 'drone')],
      [airfield, UNIT_DEFS.findIndex((d) => d.name === 'fighter')],
    ];
    for (const [building, kind] of pairs) {
      sim.teams[0].rare = 1e4;
      const before = sim.teams[0].units;
      expect(sim.train(building, kind, 0)).toBe(true);
      run(sim, UNIT_DEFS[kind].time + 2);
      expect(sim.teams[0].units).toBe(before + 1);
    }
  });

  it('gives the sniper and the artillery their reach, and keeps the anti-air off the ground', () => {
    const sim = new Sim(89, false);
    for (const [kind, gap] of [[UNIT_SNIPER, 200], [UNIT_ARTILLERY, 380]] as Array<[number, number]>) {
      const a = freeNear(sim, MID, MID);
      const b = freeNear(sim, MID + gap, MID);
      const shooter = sim.spawnUnit(kind, 1, a.x, a.z);
      const target = sim.spawnUnit(UNIT_TANK, 0, b.x, b.z);
      sim.issue({ t: 'attack', team: 1, ids: [shooter], target });
      run(sim, 3);
      expect(sim.uHp[target]).toBeLessThan(UNIT_DEFS[UNIT_TANK].hp);
      /* It fired from where it stood. */
      expect(Math.hypot(sim.uX[shooter] - a.x, sim.uZ[shooter] - a.z)).toBeLessThan(3);
    }
    /* Anti-air in a battle of its own: nothing else is shooting. */
    const air = new Sim(93, false);
    const a = freeNear(air, MID, MID);
    const b = freeNear(air, MID + 60, MID);
    const flak = air.spawnUnit(UNIT_AATRACK, 1, a.x, a.z);
    const tank = air.spawnUnit(UNIT_TANK, 0, b.x, b.z);
    air.issue({ t: 'attack', team: 1, ids: [flak], target: tank });
    run(air, 5);
    expect(air.uHp[tank]).toBe(UNIT_DEFS[UNIT_TANK].hp);
    const hover = air.spawnUnit(UNIT_HOVER, 0, b.x + 30, b.z);
    air.issue({ t: 'attack', team: 1, ids: [flak], target: hover });
    run(air, 3);
    expect(air.uHp[hover]).toBeLessThan(UNIT_DEFS[UNIT_HOVER].hp);
  });

  it('shelters units inside a shield generator, and only inside', () => {
    const sim = new Sim(90, false);
    /* No command machine about: the aura would confuse the numbers. */
    sim.despawnUnit(sim.heroId);
    learn(sim, BUILDING_DEFS[BUILDING_SHIELD].tech);
    const shield = raise(sim, BUILDING_SHIELD);
    const sx = sim.buildingX(shield);
    const sz = sim.buildingZ(shield);
    const near = freeNear(sim, sx + 30, sz + 30);
    const far = freeNear(sim, sx + 300, sz + 300);
    const base = UNIT_DEFS[UNIT_TANK].dmg * 1.25;
    for (const [at, expected] of [[near, base * (1 - SHIELD_STRENGTH)], [far, base]] as Array<[{ x: number; z: number }, number]>) {
      const soldier = sim.spawnUnit(UNIT_SOLDIER, 0, at.x, at.z);
      const to = freeNear(sim, at.x + 50, at.z);
      const tank = sim.spawnUnit(UNIT_TANK, 1, to.x, to.z);
      const before = sim.uHp[soldier];
      sim.issue({ t: 'attack', team: 1, ids: [tank], target: soldier });
      let dealt = 0;
      for (let i = 0; i < 6 * STEPS_PER_SECOND && dealt === 0; i++) {
        sim.stepOnce();
        sim.ev.clear();
        dealt = before - sim.uHp[soldier];
      }
      expect(dealt).toBeCloseTo(expected, 3);
    }
  });

  it('drops a drop mech anywhere the team has been, once every so often', () => {
    const sim = new Sim(91, false);
    const hq = sim.teams[0].hq;
    const a = freeNear(sim, sim.buildingX(hq) + 60, sim.buildingZ(hq) + 60);
    const mech = sim.spawnUnit(UNIT_DROPMECH, 0, a.x, a.z);
    const dark = freeNear(sim, MID, MID);
    sim.issue({ t: 'drop', team: 0, ids: [mech], x: dark.x, z: dark.z });
    run(sim, 1);
    expect(Math.hypot(sim.uX[mech] - dark.x, sim.uZ[mech] - dark.z)).toBeGreaterThan(100);
    /* Seen from the air: a scout of ours has been there. */
    const eyes = sim.spawnUnit(UNIT_DEFS.findIndex((d) => d.name === 'scout'), 0, dark.x + 20, dark.z);
    expect(eyes).toBeGreaterThanOrEqual(0);
    run(sim, 1);
    sim.issue({ t: 'drop', team: 0, ids: [mech], x: dark.x, z: dark.z });
    run(sim, 1);
    expect(Math.hypot(sim.uX[mech] - dark.x, sim.uZ[mech] - dark.z)).toBeLessThan(12);
    expect(sim.uDropCd[mech]).toBeGreaterThan(0);
    const home = freeNear(sim, sim.buildingX(hq) - 60, sim.buildingZ(hq) + 60);
    sim.issue({ t: 'drop', team: 0, ids: [mech], x: home.x, z: home.z });
    run(sim, 1);
    /* Too soon: it has to wait out the cooldown. */
    expect(Math.hypot(sim.uX[mech] - home.x, sim.uZ[mech] - home.z)).toBeGreaterThan(100);
    run(sim, UNIT_DEFS[UNIT_DROPMECH].drop + 1);
    sim.issue({ t: 'drop', team: 0, ids: [mech], x: home.x, z: home.z });
    run(sim, 1);
    expect(Math.hypot(sim.uX[mech] - home.x, sim.uZ[mech] - home.z)).toBeLessThan(12);
    /* Nothing that cannot be dropped moves. */
    const tank = sim.spawnUnit(UNIT_TANK, 0, a.x, a.z);
    sim.issue({ t: 'drop', team: 0, ids: [tank], x: dark.x, z: dark.z });
    run(sim, 1);
    expect(Math.hypot(sim.uX[tank] - a.x, sim.uZ[tank] - a.z)).toBeLessThan(12);
  });

  it('keeps technologies and rare elements across a save and a load', () => {
    const a = new Sim(92, false);
    rich(a);
    raise(a, BUILDING_LAB);
    a.research(0, TECH_GRID);
    a.teams[0].rare = 77;
    run(a, 5);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(92, false);
    b.restore(saved);
    expect(b.teams[0].researching).toBe(TECH_GRID);
    expect(b.teams[0].researchProgress).toBe(a.teams[0].researchProgress);
    expect(b.teams[0].rare).toBe(77);
    run(a, TECH_TIME[TECH_GRID]);
    run(b, TECH_TIME[TECH_GRID]);
    expect(b.knowsTech(0, TECH_GRID)).toBe(true);
    expect(b.hash()).toBe(a.hash());
  });
});
