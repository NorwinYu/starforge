import { describe, expect, it } from 'vitest';
import {
  BUILDING_BARRACKS,
  BUILDING_MINE,
  BUILDING_NEST,
  BUILDING_RADAR,
  DMG_EXPLOSIVE,
  DMG_KINETIC,
  EV_CORE_ONLINE,
  EV_GUIDE,
  GRID,
  TEAM_BEAST,
  TEAM_STILL,
  UNIT_FROSTSPINE,
  UNIT_SHARDLING,
  UNIT_SOLDIER,
  WELL_X,
  WELL_Z,
} from '../../src/sim/defs';
import {
  BUILD_GOAL,
  CORE_REPAIR_TIME,
  GUIDE_BLOCKADE,
  GUIDE_BOSS,
  GUIDE_BUILD,
  GUIDE_CORE,
  GUIDE_COUNT,
  GUIDE_CREW,
  GUIDE_FAR_NEST,
  GUIDE_FIRST_GOAL,
  GUIDE_HUNT,
  GUIDE_NEST,
  GUIDE_RADAR,
  GUIDE_REALM,
  GUIDE_SMELT,
  GUIDE_WAKE,
  GUIDE_WELL,
} from '../../src/sim/guide';
import { cellOf } from '../../src/sim/grid';
import { smeltTime } from '../../src/sim/hero';
import { Sim } from '../../src/sim/sim';

const STEPS_PER_SECOND = 60;

/** Step the battle, collecting what it announced. */
function run(sim: Sim, seconds: number, announced: number[] = []): number[] {
  const n = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) {
      if (sim.ev.type[e] === EV_GUIDE) announced.push(sim.ev.a[e]);
      if (sim.ev.type[e] === EV_CORE_ONLINE) announced.push(-1);
    }
    sim.ev.clear();
  }
  return announced;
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

/** What a nest becomes when it is destroyed, without an army to do it. */
function raze(sim: Sim, k: number): void {
  (sim as unknown as { killBuilding(index: number): void }).killBuilding(k);
}

/** One hit from nowhere (or from a building of `side`), for a test that needs something dead at once. */
function strike(sim: Sim, target: number, side = -1): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number, side?: number): void }).damage(-1, target, 1e9, DMG_EXPLOSIVE, side);
}

/** One hit from the hero's own machine. */
function heroHits(sim: Sim, target: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(sim.heroId, target, 1e9, DMG_KINETIC);
}

/** Put the hero down at a point. */
function standAt(sim: Sim, x: number, z: number): void {
  const i = sim.heroId;
  sim.uX[i] = x;
  sim.uZ[i] = z;
  sim.uOrder[i] = 0;
  sim.uDestX[i] = x;
  sim.uDestZ[i] = z;
  sim.uDestCell[i] = cellOf(x, z);
}

/** The first husk lying on the ground. */
function firstHusk(sim: Sim): number {
  for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k] === 1) return k;
  return -1;
}

/** A beast of the wild that is not the master. */
function anyBeast(sim: Sim): number {
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && sim.uKind[i] !== UNIT_FROSTSPINE) return i;
  return -1;
}

/** Take every beast but the master out of the battle, so that a test of one step is not overtaken by the next. */
function clearBeasts(sim: Sim): void {
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && sim.uKind[i] !== UNIT_FROSTSPINE) strike(sim, i);
}

/** A beast a little way from the hero, for the test to do something with. */
function beastNear(sim: Sim): number {
  const i = sim.heroId;
  return sim.spawnUnit(UNIT_SHARDLING, TEAM_BEAST, sim.uX[i] + 30, sim.uZ[i]);
}

/** Raise a building of a kind near the base core, and return it. */
function raise(sim: Sim, kind: number): number {
  const hq = sim.teams[0].hq;
  const spot = sim.findSpot(kind, cellOf(sim.buildingX(hq), sim.buildingZ(hq)), 3, 14);
  return spot < 0 ? -1 : sim.placeBuilding(kind, 0, spot % GRID, (spot / GRID) | 0);
}

/** Walk the hero a few steps, which is all the first step of the line asks for. */
function walk(sim: Sim, announced: number[] = []): void {
  const i = sim.heroId;
  sim.issue({ t: 'move', team: 0, ids: [i], x: sim.uX[i] + 20, z: sim.uZ[i], attack: false });
  run(sim, 3, announced);
}

describe('the quest line of the first act', () => {
  it('opens with the base core asleep: no income, and nothing can be built, trained or researched', () => {
    const sim = new Sim(301, false, false, true);
    expect(sim.coreOnline).toBe(false);
    expect(sim.guideStep).toBe(GUIDE_WAKE);
    const minerals = sim.teams[0].minerals;
    run(sim, 3);
    expect(sim.teams[0].minerals).toBe(minerals);
    expect(sim.teams[0].income).toBe(0);
    expect(raise(sim, BUILDING_MINE)).toBe(-1);
    expect(sim.built).toBe(0);
    expect(sim.canResearch(0, 0)).toBe(false);
    /* An order to build is dropped as well, not only a direct call. */
    const hq = sim.teams[0].hq;
    const spot = sim.findSpot(BUILDING_MINE, cellOf(sim.buildingX(hq), sim.buildingZ(hq)), 3, 14);
    sim.issue({ t: 'build', team: 0, kind: BUILDING_MINE, cx: spot % GRID, cz: (spot / GRID) | 0 });
    run(sim, 0.2);
    expect(sim.built).toBe(0);
  });

  it('moves on when the hero has walked, and then points at the nearest husk', () => {
    const sim = new Sim(302, false, false, true);
    const target = { x: 0, z: 0, label: '' };
    expect(sim.guideTarget(target)).toBe(false);
    walk(sim);
    expect(sim.guideStep).toBe(GUIDE_SMELT);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('星骸');
    const husk = firstHusk(sim);
    expect(Math.hypot(target.x - sim.husks.x[husk], target.z - sim.husks.z[husk])).toBeLessThan(1);
  });

  it('passes the smelting step when a husk has been smelted', () => {
    const sim = new Sim(303, false, false, true);
    clearBeasts(sim);
    walk(sim);
    const husk = firstHusk(sim);
    standAt(sim, sim.husks.x[husk] + 1, sim.husks.z[husk]);
    expect(sim.startSmelt()).toBe(true);
    run(sim, smeltTime(1) + 0.5);
    expect(sim.smelted).toBe(1);
    expect(sim.guideStep).toBe(GUIDE_HUNT);
    /* And now it points at a beast to hunt. */
    const beast = beastNear(sim);
    const target = { x: 0, z: 0, label: '' };
    expect(sim.guideTarget(target)).toBe(true);
    expect(Math.hypot(target.x - sim.uX[beast], target.z - sim.uZ[beast])).toBeLessThan(1);
    expect(target.label).toBe('星兽');
  });

  it('passes the hunting step when a beast is killed, by the hero or by a building of ours', () => {
    const a = new Sim(304, false, false, true);
    clearBeasts(a);
    walk(a);
    a.smelted = 1;
    run(a, 0.1);
    expect(a.guideStep).toBe(GUIDE_HUNT);
    heroHits(a, beastNear(a));
    run(a, 0.1);
    expect(a.kills).toBe(1);
    expect(a.guideStep).toBe(GUIDE_CORE);

    const b = new Sim(304, false, false, true);
    clearBeasts(b);
    walk(b);
    b.smelted = 1;
    run(b, 0.1);
    expect(b.guideStep).toBe(GUIDE_HUNT);
    strike(b, beastNear(b), 0);
    run(b, 0.1);
    expect(b.kills).toBe(1);
    expect(b.guideStep).toBe(GUIDE_CORE);

    /* A beast the other stronghold kills, or that dies to nothing, is not the player's doing. */
    const c = new Sim(304, false, false, true);
    clearBeasts(c);
    walk(c);
    c.smelted = 1;
    run(c, 0.1);
    strike(c, beastNear(c), 1);
    run(c, 0.1);
    expect(c.kills).toBe(0);
    expect(c.guideStep).toBe(GUIDE_HUNT);
  });

  it('wakes the core only beside it, after a few seconds of standing still', () => {
    const sim = new Sim(305, false, false, true);
    clearBeasts(sim);
    walk(sim);
    sim.smelted = 1;
    sim.kills = 1;
    run(sim, 0.1);
    expect(sim.guideStep).toBe(GUIDE_CORE);
    const hq = sim.teams[0].hq;
    const hx = sim.buildingX(hq);
    const hz = sim.buildingZ(hq);
    /* Too far: nothing starts. */
    standAt(sim, hx + 120, hz);
    expect(sim.canRepairCore()).toBe(false);
    expect(sim.startRepair()).toBe(false);
    /* Beside it: it starts, and walking away puts an end to it. */
    standAt(sim, hx + 30, hz);
    expect(sim.startRepair()).toBe(true);
    run(sim, 1);
    expect(sim.repair).toBeGreaterThan(0);
    sim.heroControl(0, 1, 0, 1, false);
    run(sim, 0.1);
    expect(sim.repair).toBe(0);
    expect(sim.coreOnline).toBe(false);
    /* Standing still for the whole time brings it online, and the base starts to earn. */
    sim.heroControl(0, 0, 0, 1, false);
    expect(sim.startRepair()).toBe(true);
    const announced = run(sim, CORE_REPAIR_TIME + 0.2);
    expect(sim.coreOnline).toBe(true);
    expect(announced).toContain(-1);
    expect(sim.guideStep).toBe(GUIDE_BUILD);
    run(sim, 2);
    expect(sim.teams[0].income).toBeGreaterThan(0);
    const target = { x: 0, z: 0, label: '' };
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('据点');
  });

  it('then asks for two buildings and one trained unit', () => {
    const sim = new Sim(306, false, false, true);
    clearBeasts(sim);
    walk(sim);
    sim.smelted = 1;
    sim.kills = 1;
    sim.coreOnline = true;
    sim.teams[0].minerals = 3000;
    run(sim, 0.1);
    expect(sim.guideStep).toBe(GUIDE_BUILD);
    expect(raise(sim, BUILDING_MINE)).toBeGreaterThanOrEqual(0);
    run(sim, 0.1);
    expect(sim.guideStep).toBe(GUIDE_BUILD);
    const barracks = raise(sim, BUILDING_BARRACKS);
    expect(barracks).toBeGreaterThanOrEqual(0);
    expect(sim.built).toBe(BUILD_GOAL);
    run(sim, 0.1);
    expect(sim.guideStep).toBe(GUIDE_CREW);
    /* A building that is still a foundation trains nobody. */
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(false);
    sim.bProgress[barracks] = 1;
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(true);
    expect(sim.trained).toBe(1);
    run(sim, 0.1);
    expect(sim.guideStep).toBe(GUIDE_NEST);
  });

  it('runs from the first step to the end of the act, announcing every step once', () => {
    const sim = new Sim(307, true, false, true);
    const announced: number[] = [];
    const target = { x: 0, z: 0, label: '' };
    walk(sim, announced);
    const husk = firstHusk(sim);
    standAt(sim, sim.husks.x[husk] + 1, sim.husks.z[husk]);
    expect(sim.startSmelt()).toBe(true);
    run(sim, smeltTime(1) + 0.5, announced);
    heroHits(sim, anyBeast(sim));
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_CORE);
    const hq = sim.teams[0].hq;
    standAt(sim, sim.buildingX(hq) + 30, sim.buildingZ(hq));
    expect(sim.startRepair()).toBe(true);
    run(sim, CORE_REPAIR_TIME + 0.2, announced);
    sim.teams[0].minerals = 3000;
    raise(sim, BUILDING_MINE);
    const barracks = raise(sim, BUILDING_BARRACKS);
    sim.bProgress[barracks] = 1;
    expect(sim.train(barracks, UNIT_SOLDIER, 0)).toBe(true);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_NEST);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('晶巢');
    raze(sim, nests(sim)[0]);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_REALM);
    sim.hero.realm = 2;
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_RADAR);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('据点');
    /* A foundation is not a radar station: the step waits for the building to stand. */
    const radar = raise(sim, BUILDING_RADAR);
    expect(radar).toBeGreaterThanOrEqual(0);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_RADAR);
    sim.bProgress[radar] = 1;
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_FAR_NEST);
    const far = sim.farNest();
    expect(far).toBeGreaterThanOrEqual(0);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('冰湖对岸的晶巢');
    expect(Math.hypot(target.x - sim.buildingX(far), target.z - sim.buildingZ(far))).toBeLessThan(1);
    /* The nests nearer the base do not count for this step. */
    for (const k of nests(sim)) if (k !== far) raze(sim, k);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_FAR_NEST);
    raze(sim, far);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_BLOCKADE);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('静井');
    /* The well is still shut: standing at their core and talking them round is what lifts the blockade. */
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    const still = sim.teams[TEAM_STILL].hq;
    standAt(sim, sim.buildingX(still) + 20, sim.buildingZ(still));
    expect(sim.persuade()).toBe(true);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_WELL);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('地脉井');
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(true);
    run(sim, 0.1, announced);
    expect(sim.guideStep).toBe(GUIDE_BOSS);
    const boss = master(sim);
    expect(sim.guideTarget(target)).toBe(true);
    expect(target.label).toBe('霜脊');
    expect(Math.hypot(target.x - sim.uX[boss], target.z - sim.uZ[boss])).toBeLessThan(1);
    strike(sim, boss);
    run(sim, 0.2, announced);
    expect(sim.guideStep).toBe(GUIDE_COUNT);
    expect(sim.winner).toBe(0);
    expect(sim.guideTarget(target)).toBe(false);
    /* Every step from the second to the last was announced once, in order. */
    expect(announced.filter((n) => n >= 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it('starts at the first goal when the opening is skipped', () => {
    const sim = new Sim(308, true, false);
    expect(sim.coreOnline).toBe(true);
    expect(sim.guideStep).toBe(GUIDE_FIRST_GOAL);
    run(sim, 1);
    expect(sim.guideStep).toBe(GUIDE_NEST);
  });

  it('saves and restores the line, and the two runs stay identical', () => {
    const a = new Sim(309, true, false, true);
    walk(a);
    const husk = firstHusk(a);
    standAt(a, a.husks.x[husk] + 1, a.husks.z[husk]);
    expect(a.startSmelt()).toBe(true);
    run(a, 1);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(309, true, false, true);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    expect(b.guideStep).toBe(a.guideStep);
    expect(b.coreOnline).toBe(false);
    run(a, 6);
    run(b, 6);
    expect(b.hash()).toBe(a.hash());
    expect(b.guideStep).toBe(a.guideStep);
  });

  it('refuses a snapshot of an older version', () => {
    const sim = new Sim(310, true, false, true);
    const saved = JSON.parse(JSON.stringify(sim.snapshot())) as { version: number };
    saved.version = 6;
    expect(() => new Sim(310, true, false, true).restore(saved as never)).toThrow(/unsupported snapshot version/);
  });
});
