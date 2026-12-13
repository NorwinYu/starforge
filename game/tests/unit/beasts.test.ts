import { describe, expect, it } from 'vitest';
import { BEAST_GUARD, BEAST_HERD, BEAST_ROOT, BEAST_WANDER, tideSize } from '../../src/sim/beasts';
import {
  BOSS_NOVA,
  BOSS_PHASE,
  BOSS_PHASES,
  BOSS_GUARD,
  BOSS_THAW,
  BOSS_WARN,
  EV_BOSS,
  ICE_CUT,
  ICE_TIME,
  NOVA_FIRST,
  NOVA_RADIUS,
  NOVA_WARN,
  BUILDING_NEST,
  BUILDING_DEFS,
  CELL,
  DMG_EXPLOSIVE,
  GRID,
  EV_TIDE_END,
  EV_TIDE_WAVE,
  EV_UNIT_DIED,
  NEST_CAP,
  NEST_EVERY,
  NEST_LEASH,
  NEST_SITES,
  TEAM_BEAST,
  TEAM_STILL,
  TIDE_CALL,
  TIDE_CAP,
  TIDE_EVERY,
  TIDE_FIRST,
  TIDE_REACH,
  UNIT_BEAST_FIRST,
  UNIT_DEFS,
  UNIT_FROSTSPINE,
  UNIT_SKYDISC,
  UNIT_SOLDIER,
  UNIT_TANK,
  WANDER_CHASE,
  WANDER_RADIUS,
  WELL_X,
  WELL_Z,
} from '../../src/sim/defs';
import {
  BARRAGE_SPREAD,
  BEAST_HIT,
  BEAST_SKILLS,
  BEAST_WARN,
  BURROW_TIME,
  CHARGE_TIME,
  DRAIN_HEAL,
  EV_BEAST,
  NEST_BIRTH,
  NEST_BROOD,
  SKILL_BARRAGE,
  SKILL_BURROW,
  SKILL_BURST,
  SKILL_CHARGE,
  SKILL_DIVE,
  SKILL_DRAIN,
  SKILL_STOMP,
  UNIT_BURROWER,
  UNIT_BURSTER,
  UNIT_CLUSTERTITAN,
  UNIT_PRISMHORN,
  UNIT_SHARDLING,
  UNIT_SPINECASTER,
  UNIT_STAREATER,
  UNIT_WARDEN,
  WARD_CUT,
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

/** The same, but counts the events of one kind along the way. */
function runCounting(sim: Sim, seconds: number, type: number): number {
  let n = 0;
  const steps = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < steps; i++) {
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === type) n++;
    sim.ev.clear();
  }
  return n;
}

/** A walkable world position near (x, z). */
function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

function beasts(sim: Sim): number[] {
  const out: number[] = [];
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST) out.push(i);
  return out;
}

function nests(sim: Sim): number[] {
  const out: number[] = [];
  for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] === 1 && sim.bKind[k] === BUILDING_NEST) out.push(k);
  return out;
}

/** The beasts that belong to a nest. */
function broodOf(sim: Sim, k: number): number[] {
  return beasts(sim).filter(function (i) {
    return sim.beasts.nest[i] === k;
  });
}

function master(sim: Sim): number {
  for (const i of beasts(sim)) if (sim.uKind[i] === UNIT_FROSTSPINE) return i;
  return -1;
}

function huskTiers(sim: Sim): number[] {
  const out: number[] = [];
  for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k] === 1) out.push(sim.husks.tier[k]);
  return out;
}

/** What a nest becomes when it is destroyed, without an army to do it. */
function raze(sim: Sim, k: number): void {
  (sim as unknown as { killBuilding(index: number): void }).killBuilding(k);
}

/** Clear a nest, break through and talk the keepers of the still well round: what the well waits for before it can be lit (sim/act.ts). */
function ready(sim: Sim): void {
  raze(sim, nests(sim)[0]);
  sim.hero.realm = 2;
  const still = sim.teams[TEAM_STILL].hq;
  sim.uX[sim.heroId] = sim.buildingX(still) + 20;
  sim.uZ[sim.heroId] = sim.buildingZ(still);
  sim.persuade();
  sim.stepOnce();
  sim.ev.clear();
}

/** One hit from nowhere, for a test that needs something dead at once. */
function strike(sim: Sim, target: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, 1e9, DMG_EXPLOSIVE);
}

/** A hit of a given size from nowhere. */
function wound(sim: Sim, target: number, amount: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, amount, DMG_EXPLOSIVE);
}

/** The battlefield with nothing of the wild on it but the master asleep on its well. */
function bare(seed: number): Sim {
  const sim = new Sim(seed);
  for (const i of beasts(sim)) if (sim.uKind[i] !== UNIT_FROSTSPINE) sim.despawnUnit(i);
  for (const k of nests(sim)) raze(sim, k);
  return sim;
}

/** A beast of a kind at a spot, with no nest and no pack, that never lands an ordinary blow. */
function lone(sim: Sim, kind: number, x: number, z: number, role: number = BEAST_GUARD): number {
  const i = (sim as unknown as { spawnBeast(kind: number, x: number, z: number, spread: number, role: number, nest: number, homeX: number, homeZ: number): number }).spawnBeast(kind, x, z, 0, role, -1, x, z);
  if (i < 0) throw new Error('no room on the field for a beast');
  sim.uCd[i] = 1e9;
  return i;
}

/** Open ground: a corridor `reach` long to the east of a spot, with no building, nobody and no husk near it. */
function clearing(sim: Sim, reach: number): { x: number; z: number } {
  const far = reach + 80;
  for (let cz = 24; cz < GRID - 24; cz += 2) {
    for (let cx = 24; cx < GRID - 24 - Math.ceil(reach / CELL); cx += 2) {
      const x = (cx + 0.5) * CELL;
      const z = (cz + 0.5) * CELL;
      let open = true;
      for (let dz = -32; dz <= 32 && open; dz += CELL / 2) {
        for (let dx = -48; dx <= reach; dx += CELL / 2) {
          if (sim.grid.isBlockedAt(x + dx, z + dz)) {
            open = false;
            break;
          }
        }
      }
      if (!open) continue;
      let empty = true;
      for (let k = 0; k < sim.bHigh && empty; k++) {
        if (sim.bAlive[k] === 1 && Math.hypot(sim.buildingX(k) - x, sim.buildingZ(k) - z) < far) empty = false;
      }
      for (let i = 0; i < sim.uHigh && empty; i++) {
        if (sim.uAlive[i] === 1 && Math.hypot(sim.uX[i] - x, sim.uZ[i] - z) < far) empty = false;
      }
      for (let k = 0; k < sim.husks.high && empty; k++) {
        if (sim.husks.alive[k] === 1 && Math.hypot(sim.husks.x[k] - x, sim.husks.z[k] - z) < far) empty = false;
      }
      if (empty) return { x, z };
    }
  }
  throw new Error('no open ground on the map');
}

/** Steps until something is true, and gives back what the beasts announced on the way: rows of [what, skill, x, z, radius, who]. */
function stepUntil(sim: Sim, seconds: number, done: () => boolean): number[][] {
  const out: number[][] = [];
  const steps = Math.round(seconds * STEPS_PER_SECOND);
  for (let n = 0; n < steps; n++) {
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) {
      if (sim.ev.type[e] === EV_BEAST) out.push([sim.ev.a[e], sim.ev.b[e], sim.ev.c[e], sim.ev.d[e], sim.ev.e[e], sim.ev.f[e]]);
    }
    sim.ev.clear();
    if (done()) return out;
  }
  return out;
}

/** What the beasts have marked on the ground, as rows of [skill, x, z, radius, dx, dz, how far it has run, the beast]. */
function omens(sim: Sim): number[][] {
  const flat = sim.beasts.omens;
  const rows: number[][] = [];
  for (let at = 0; at + 7 < flat.length; at += 8) rows.push(flat.slice(at, at + 8));
  return rows;
}

describe('beasts: the wild', () => {
  it('is populated: a nest at every site with its brood, and the master on the well', () => {
    const sim = new Sim(101);
    const all = nests(sim);
    expect(all.length).toBe(NEST_SITES.length);
    for (const k of all) {
      const tier = sim.beasts.nestTier[k];
      expect(tier).toBeGreaterThanOrEqual(1);
      /* No nest is one kind any more: what stands at it is the mixture its tier calls for. */
      const brood = broodOf(sim, k);
      expect(brood.length).toBe(NEST_BROOD[tier - 1].length);
      expect(brood.map((i) => sim.uKind[i] - UNIT_BEAST_FIRST).sort((a, b) => a - b)).toEqual([...NEST_BROOD[tier - 1]].sort((a, b) => a - b));
    }
    const boss = master(sim);
    expect(boss).toBeGreaterThanOrEqual(0);
    expect(sim.beasts.role[boss]).toBe(BEAST_ROOT);
    expect(Math.hypot(sim.uX[boss] - WELL_X, sim.uZ[boss] - WELL_Z)).toBeLessThan(1);
    expect(sim.beasts.lit).toBe(false);
  });

  it('keeps the nests clear of every stronghold, and lets nobody build one', () => {
    const sim = new Sim(102);
    for (const k of nests(sim)) {
      for (let t = 0; t < 4; t++) {
        const hq = sim.teams[t].hq;
        expect(Math.hypot(sim.buildingX(k) - sim.buildingX(hq), sim.buildingZ(k) - sim.buildingZ(hq))).toBeGreaterThan(200);
      }
    }
    expect(sim.buildingUnlocked(0, BUILDING_NEST)).toBe(false);
    expect(sim.buildingUnlocked(1, BUILDING_NEST)).toBe(false);
  });

  it('keeps the master asleep, and unhurt, until the well is lit', () => {
    const sim = new Sim(103);
    const boss = master(sim);
    const at = freeNear(sim, WELL_X + 70, WELL_Z);
    const tank = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: boss });
    run(sim, 10);
    /* The order came to nothing, and the tank found something else to shoot: not the master. */
    expect(sim.uTarget[tank]).not.toBe(boss);
    expect(sim.uHp[boss]).toBe(UNIT_DEFS[UNIT_FROSTSPINE].hp);
    /* The well waits for the first act's earlier goals (sim/act.ts). */
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    ready(sim);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(true);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: boss });
    run(sim, 6);
    expect(sim.uHp[boss]).toBeLessThan(UNIT_DEFS[UNIT_FROSTSPINE].hp);
  });

  it('lets a nest give birth up to its cap, and a nest that falls gives no more and leaves a husk', { timeout: 60_000 }, () => {
    const sim = new Sim(104);
    const k = nests(sim)[0];
    const tier = sim.beasts.nestTier[k];
    for (const i of broodOf(sim, k)) sim.despawnUnit(i);
    expect(broodOf(sim, k).length).toBe(0);
    run(sim, NEST_EVERY * 3);
    expect(broodOf(sim, k).length).toBe(3);
    run(sim, NEST_EVERY * 8);
    expect(broodOf(sim, k).length).toBe(NEST_CAP);
    const husksBefore = huskTiers(sim).length;
    raze(sim, k);
    expect(sim.beasts.nestTier[k]).toBe(0);
    expect(huskTiers(sim).length).toBe(husksBefore + 1);
    expect(huskTiers(sim)).toContain(tier);
    /* No more are born to it; what is left may still die in the wild, out of its nest's leash. */
    const left = broodOf(sim, k).length;
    run(sim, NEST_EVERY * 3);
    expect(broodOf(sim, k).length).toBeLessThanOrEqual(left);
  });
});

describe('beasts: how they live', () => {
  it('sends wanderers after what they see, and brings them home again', () => {
    const sim = new Sim(105);
    /* The first site is a first-tier nest: its brood is a pack of shardlings that roams. */
    const k = nests(sim)[0];
    const pack = broodOf(sim, k);
    expect(pack.length).toBe(3);
    const hx = sim.buildingX(k);
    const hz = sim.buildingZ(k);
    const at = freeNear(sim, hx + 110, hz);
    const bait = sim.spawnUnit(UNIT_SOLDIER, 0, at.x, at.z);
    sim.uCd[bait] = 1e9;
    /* Too tough to die while it is watched: its slot would be given to the next one born. */
    sim.uHp[bait] = 1e6;
    run(sim, 25);
    expect(sim.uHp[bait]).toBeLessThan(1e6);
    sim.despawnUnit(bait);
    run(sim, 90);
    for (const i of pack) {
      if (sim.uAlive[i] === 0) continue;
      expect(Math.hypot(sim.uX[i] - hx, sim.uZ[i] - hz)).toBeLessThan(WANDER_RADIUS + 40);
    }
  });

  it('keeps guards within the leash of their nest', () => {
    const sim = new Sim(106);
    /* A third-tier nest: spinecasters and prismhorns stand guard, and a burrower roams. */
    const k = nests(sim).find(function (n) {
      return sim.beasts.nestTier[n] === 3;
    }) as number;
    const hx = sim.buildingX(k);
    const hz = sim.buildingZ(k);
    const brood = broodOf(sim, k);
    const guards = brood.filter(function (i) {
      return sim.beasts.role[i] === BEAST_GUARD;
    });
    expect(guards.length).toBeGreaterThan(0);
    const at = freeNear(sim, hx + NEST_LEASH - 30, hz);
    const tank = sim.spawnUnit(UNIT_TANK, 0, at.x, at.z);
    sim.uCd[tank] = 1e9;
    run(sim, 6);
    expect(guards.some(function (i) {
      return sim.uAlive[i] === 1 && sim.uTarget[i] >= 0;
    })).toBe(true);
    /* Now it drives off: they may follow it to the end of the leash and no further. */
    sim.issue({ t: 'move', team: 0, ids: [tank], x: hx + NEST_LEASH + 400, z: hz, attack: false });
    run(sim, 40);
    for (const i of guards) {
      if (sim.uAlive[i] === 0) continue;
      expect(Math.hypot(sim.uX[i] - hx, sim.uZ[i] - hz)).toBeLessThan(NEST_LEASH + 40);
    }
    /* What roams has a longer leash than what guards, and no further than that either. */
    for (const i of brood) {
      if (sim.uAlive[i] === 0 || sim.beasts.role[i] !== BEAST_WANDER) continue;
      expect(Math.hypot(sim.uX[i] - hx, sim.uZ[i] - hz)).toBeLessThan(WANDER_CHASE + 40);
    }
  });

  it('leaves a husk of its own tier, and earns no experience for a kill', () => {
    const sim = new Sim(109);
    const k = nests(sim)[0];
    const pack = broodOf(sim, k);
    const husksBefore = huskTiers(sim).length;
    /* A soldier of the other human team, who never gets to fire: the pack does the killing. */
    const at = freeNear(sim, sim.buildingX(k) + 70, sim.buildingZ(k));
    const bait = sim.spawnUnit(UNIT_SOLDIER, 1, at.x, at.z);
    sim.uCd[bait] = 1e9;
    /* Its slot is given to the next beast born once it is dead, so its death is read from the events. */
    let died = false;
    for (let i = 0; i < 25 * STEPS_PER_SECOND && !died; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_UNIT_DIED && sim.ev.d[e] === 1) died = true;
      sim.ev.clear();
    }
    expect(died).toBe(true);
    for (const i of pack) if (sim.uAlive[i] === 1) expect(sim.uXp[i]).toBe(0);
    /* And one of them, killed, leaves a husk of its own tier. */
    strike(sim, pack[0]);
    expect(huskTiers(sim).length).toBe(husksBefore + 1);
    expect(huskTiers(sim)).toContain(UNIT_DEFS[sim.uKind[pack[0]]].husk);
  });
});

describe('beasts: the tide', () => {
  it('comes in waves from out in the wild, each stronger than the last, up to a ceiling', { timeout: 60_000 }, () => {
    const sim = new Sim(107);
    ready(sim);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(true);
    expect(sim.lightWell(WELL_X, WELL_Z)).toBe(false);
    /* The wild near the light sets out for it; the master and what lives far out stay where they are. */
    let stayed = 0;
    for (const i of beasts(sim)) {
      if (sim.uKind[i] === UNIT_FROSTSPINE) continue;
      const near = Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z) <= TIDE_CALL;
      if (near) expect(sim.beasts.role[i]).toBe(BEAST_HERD);
      else if (sim.beasts.role[i] !== BEAST_HERD) stayed++;
    }
    expect(stayed).toBeGreaterThan(0);
    const marching = beasts(sim).filter((i) => sim.beasts.role[i] === BEAST_HERD);
    let far = 0;
    for (const i of marching) far += Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z);
    run(sim, TIDE_FIRST - 1);
    let near = 0;
    for (const i of marching) if (sim.uAlive[i] === 1) near += Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z);
    expect(near).toBeLessThan(far * 0.95);
    /* With the marchers gone, the waves come: from no further out than TIDE_REACH, one wave's worth each. */
    for (const i of marching) if (sim.uAlive[i] === 1) strike(sim, i);
    /* And with nobody on the field — the hero included, and no guns of any side — nothing thins them out but this test. */
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] !== TEAM_BEAST) strike(sim, i);
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1 || sim.bTeam[k] === TEAM_BEAST) continue;
      if (k === sim.teams[sim.bTeam[k]].hq || BUILDING_DEFS[sim.bKind[k]].dmg <= 0) continue;
      raze(sim, k);
    }
    const seen = new Set(beasts(sim));
    const fresh = (): number[] => beasts(sim).filter((i) => !seen.has(i) && sim.beasts.nest[i] === -1);
    const herd = (): number => beasts(sim).filter((i) => sim.beasts.role[i] === BEAST_HERD).length;
    expect(runCounting(sim, 2, EV_TIDE_WAVE)).toBe(1);
    const first = fresh();
    expect(first.length).toBe(tideSize(1));
    for (const i of first) expect(Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z)).toBeLessThan(TIDE_REACH + 60);
    expect(runCounting(sim, TIDE_EVERY * 2, EV_TIDE_WAVE)).toBe(2);
    /* From the second wave on the sky comes with it (docs/02 §7.3); a wave may find no free ground to stand on where it comes in. */
    expect(fresh().some((i) => sim.uKind[i] === UNIT_SKYDISC)).toBe(true);
    /* That is the ceiling: no wave while the herd stands at it, the next as soon as they are down. */
    for (let n = herd(); n < TIDE_CAP + 3; n++) {
      const at = freeNear(sim, WELL_X + 200, WELL_Z + 200);
      const i = sim.spawnUnit(UNIT_BEAST_FIRST, TEAM_BEAST, at.x, at.z);
      if (i < 0) break;
      sim.beasts.role[i] = BEAST_HERD;
      sim.beasts.nest[i] = -1;
      sim.beasts.homeX[i] = WELL_X;
      sim.beasts.homeZ[i] = WELL_Z;
    }
    expect(herd()).toBeGreaterThanOrEqual(TIDE_CAP);
    expect(runCounting(sim, TIDE_EVERY, EV_TIDE_WAVE)).toBe(0);
    for (const i of beasts(sim)) if (sim.beasts.role[i] === BEAST_HERD) strike(sim, i);
    expect(runCounting(sim, TIDE_EVERY, EV_TIDE_WAVE)).toBe(1);
    expect(sim.beasts.wave).toBe(4);
    /* The fourth wave brings something above the first tier. */
    expect(fresh().some((i) => sim.uKind[i] >= UNIT_BEAST_FIRST + 1)).toBe(true);
  });
  it('ends when its master is dead', { timeout: 60_000 }, () => {
    const sim = new Sim(108);
    ready(sim);
    sim.lightWell(WELL_X, WELL_Z);
    run(sim, TIDE_EVERY + 2);
    const boss = master(sim);
    strike(sim, boss);
    expect(sim.uAlive[boss]).toBe(0);
    expect(runCounting(sim, 1, EV_TIDE_END)).toBe(1);
    expect(sim.beasts.boss).toBe(-1);
    expect(runCounting(sim, TIDE_EVERY * 3, EV_TIDE_WAVE)).toBe(0);
    for (const i of beasts(sim)) expect(sim.beasts.role[i]).not.toBe(BEAST_HERD);
  });

  it('survives a save and a load in the middle of it', { timeout: 60_000 }, () => {
    const a = new Sim(110);
    ready(a);
    a.lightWell(WELL_X, WELL_Z);
    run(a, 45);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Sim(110);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    run(a, 45);
    run(b, 45);
    expect(b.hash()).toBe(a.hash());
  });
});

describe('beasts: the master of the tide', () => {
  /** A lit well with nothing else of the wild left on the field but the master. */
  function alone(seed: number): { sim: Sim; boss: number } {
    const sim = new Sim(seed);
    ready(sim);
    sim.lightWell(WELL_X, WELL_Z);
    const boss = master(sim);
    for (const i of beasts(sim)) if (i !== boss) strike(sim, i);
    /* No waves and no births: what they would bring would get in the way of what is measured. */
    sim.beasts.timer = 1e9;
    for (const k of nests(sim)) raze(sim, k);
    for (const i of beasts(sim)) if (i !== boss) strike(sim, i);
    /* The hero out of reach, so the bursts go for the troops these tests put down. */
    sim.uX[sim.heroId] = 200;
    sim.uZ[sim.heroId] = 200;
    sim.uDestX[sim.heroId] = 200;
    sim.uDestZ[sim.heroId] = 200;
    return { sim, boss };
  }

  function bossEvents(sim: Sim, seconds: number): number[][] {
    const out: number[][] = [];
    const steps = Math.round(seconds * STEPS_PER_SECOND);
    for (let n = 0; n < steps; n++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) {
        if (sim.ev.type[e] === EV_BOSS) out.push([sim.ev.a[e], sim.ev.b[e], sim.ev.c[e], sim.ev.d[e], sim.ev.e[e]]);
      }
      sim.ev.clear();
    }
    return out;
  }

  const hit = (sim: Sim, target: number, amount: number): void =>
    (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, amount, DMG_EXPLOSIVE);

  it('puts on ice and calls its guard at each threshold of its life, and the ice takes most of every hit', () => {
    const { sim, boss } = alone(121);
    const max = UNIT_DEFS[UNIT_FROSTSPINE].hp;
    const before = beasts(sim).length;
    sim.uHp[boss] = max * BOSS_PHASES[0] - 1;
    const ev = bossEvents(sim, 0.05);
    expect(ev.filter((e) => e[0] === BOSS_PHASE).map((e) => e[3])).toEqual([1]);
    expect(sim.beasts.bossPhase).toBe(1);
    expect(sim.beasts.bossIce).toBeGreaterThan(ICE_TIME - 0.1);
    const guard = beasts(sim).filter((i) => i !== boss);
    expect(guard.length).toBe(before - 1 + BOSS_GUARD[0]);
    for (const i of guard) expect(Math.hypot(sim.uX[i] - sim.uX[boss], sim.uZ[i] - sim.uZ[boss])).toBeLessThan(80);
    /* Under the ice a hit does 1 - ICE_CUT of what it does after. */
    let hp = sim.uHp[boss];
    hit(sim, boss, 100);
    const iced = hp - sim.uHp[boss];
    expect(bossEvents(sim, ICE_TIME).some((e) => e[0] === BOSS_THAW)).toBe(true);
    hp = sim.uHp[boss];
    hit(sim, boss, 100);
    const bare = hp - sim.uHp[boss];
    expect(iced / bare).toBeCloseTo(1 - ICE_CUT, 5);
    /* The second threshold, once only. */
    sim.uHp[boss] = max * BOSS_PHASES[1] - 1;
    const second = bossEvents(sim, 1).filter((e) => e[0] === BOSS_PHASE);
    expect(second.map((e) => e[3])).toEqual([2]);
    expect(bossEvents(sim, 1).filter((e) => e[0] === BOSS_PHASE)).toEqual([]);
  });

  it('marks a frost burst on one of its attackers, and it hurts only what is still inside when it breaks', () => {
    const { sim, boss } = alone(122);
    /* Two troops out of reach of its claws but in reach of its bursts, far apart. */
    const a = sim.spawnUnit(UNIT_TANK, 0, sim.uX[boss] + 190, sim.uZ[boss]);
    const b = sim.spawnUnit(UNIT_TANK, 0, sim.uX[boss] - 230, sim.uZ[boss]);
    const ev = bossEvents(sim, NOVA_FIRST + 0.1);
    const warn = ev.find((e) => e[0] === BOSS_WARN);
    expect(warn).toBeDefined();
    expect(Math.hypot(warn![1] - sim.uX[a], warn![2] - sim.uZ[a])).toBeLessThan(1);
    expect(warn![3]).toBe(NOVA_RADIUS);
    expect(warn![4]).toBeCloseTo(NOVA_WARN, 5);
    const hpA = sim.uHp[a];
    const hpB = sim.uHp[b];
    const broke = bossEvents(sim, NOVA_WARN).find((e) => e[0] === BOSS_NOVA);
    expect(broke).toBeDefined();
    expect(broke![4]).toBe(1);
    expect(sim.uHp[a]).toBeLessThan(hpA);
    expect(sim.uHp[b]).toBe(hpB);
    /* The next one: the marked tank is taken out of the ring before it breaks, and nothing is hurt. */
    const next = bossEvents(sim, 12).find((e) => e[0] === BOSS_WARN);
    expect(next).toBeDefined();
    const marked = Math.hypot(next![1] - sim.uX[a], next![2] - sim.uZ[a]) < 1 ? a : b;
    sim.uX[marked] += next![3] + 20;
    const hp = sim.uHp[marked];
    const miss = bossEvents(sim, NOVA_WARN + 0.1).find((e) => e[0] === BOSS_NOVA);
    expect(miss![4]).toBe(0);
    expect(sim.uHp[marked]).toBe(hp);
  });

  it('carries its fight through a save and a load', () => {
    const { sim, boss } = alone(123);
    sim.uHp[boss] = UNIT_DEFS[UNIT_FROSTSPINE].hp * 0.5;
    sim.spawnUnit(UNIT_TANK, 0, sim.uX[boss] + 190, sim.uZ[boss]);
    run(sim, NOVA_FIRST + 1);
    expect(sim.beasts.bossPhase).toBe(1);
    expect(sim.beasts.novaWarn).toBeGreaterThan(0);
    const copy = new Sim(123);
    copy.restore(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(copy.hash()).toBe(sim.hash());
    expect(copy.beasts.bossIce).toBe(sim.beasts.bossIce);
    run(sim, 10);
    run(copy, 10);
    expect(copy.hash()).toBe(sim.hash());
  });
});

describe('beasts: what each kind does', () => {
  it('draws a line before a prismhorn charges, and runs down only what stands on it', () => {
    const sim = bare(131);
    const at = clearing(sim, 60);
    const horn = lone(sim, UNIT_PRISMHORN, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 30, at.z);
    sim.uCd[victim] = 1e9;
    const sk = BEAST_SKILLS[UNIT_PRISMHORN - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[horn] > 0);
    const mark = announced.find((e) => e[0] === BEAST_WARN && e[1] === SKILL_CHARGE);
    expect(mark).toBeDefined();
    expect(mark![2]).toBeCloseTo(sim.uX[horn], 3);
    expect(mark![3]).toBeCloseTo(sim.uZ[horn], 3);
    expect(mark![4]).toBe(sk.radius);
    /* The line on the ground is what the renderer draws, and it points at what the horn marked. */
    const line = omens(sim).find((r) => r[0] === SKILL_CHARGE);
    expect(line).toBeDefined();
    const toX = sim.uX[victim] - sim.uX[horn];
    const toZ = sim.uZ[victim] - sim.uZ[horn];
    const toD = Math.hypot(toX, toZ);
    expect(line![4] * (toX / toD) + line![5] * (toZ / toD)).toBeCloseTo(1, 3);
    /* A second tank is put beside the line once it is drawn: off the line, it is not touched. */
    const aside = sim.spawnUnit(UNIT_TANK, 0, at.x + 20, at.z + 25);
    sim.uCd[aside] = 1e9;
    const hp = sim.uHp[victim];
    const hpAside = sim.uHp[aside];
    const startX = sim.uX[horn];
    run(sim, sk.wind + CHARGE_TIME + 0.2);
    expect(sim.uHp[victim]).toBeLessThan(hp);
    expect(sim.uHp[aside]).toBe(hpAside);
    /* And then it is down the line it drew, to the far end of it. */
    expect(sim.uX[horn] - startX).toBeGreaterThan(sk.radius - 12);
  });

  it('marks three circles where a spinecaster throws its shards', () => {
    const sim = bare(132);
    const at = clearing(sim, 140);
    const caster = lone(sim, UNIT_SPINECASTER, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 120, at.z);
    sim.uCd[victim] = 1e9;
    const sk = BEAST_SKILLS[UNIT_SPINECASTER - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[caster] > 0);
    expect(announced.some((e) => e[0] === BEAST_WARN && e[1] === SKILL_BARRAGE)).toBe(true);
    /* Three circles on the ground, in a row across the way it throws. */
    const circles = omens(sim).filter((r) => r[0] === SKILL_BARRAGE);
    expect(circles.length).toBe(3);
    expect(circles.map((r) => Math.round(r[2] - sim.uZ[caster])).sort((a, b) => a - b)).toEqual([-BARRAGE_SPREAD, 0, BARRAGE_SPREAD]);
    for (const c of circles) expect(c[3]).toBe(sk.radius);
    /* Something a little way off the row is out of all three. */
    const away = sim.spawnUnit(UNIT_TANK, 0, at.x + 120, at.z + 30);
    sim.uCd[away] = 1e9;
    const hp = sim.uHp[victim];
    const hpAway = sim.uHp[away];
    run(sim, sk.wind + 0.1);
    expect(sim.uHp[victim]).toBeLessThan(hp);
    expect(sim.uHp[away]).toBe(hpAway);
  });

  it('fills a ring round a titan before the ground shakes', () => {
    const sim = bare(133);
    const at = clearing(sim, 60);
    const titan = lone(sim, UNIT_CLUSTERTITAN, at.x, at.z);
    const near = sim.spawnUnit(UNIT_TANK, 0, at.x + 20, at.z);
    const far = sim.spawnUnit(UNIT_TANK, 0, at.x + 45, at.z);
    sim.uCd[near] = 1e9;
    sim.uCd[far] = 1e9;
    const sk = BEAST_SKILLS[UNIT_CLUSTERTITAN - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[titan] > 0);
    expect(announced.some((e) => e[0] === BEAST_WARN && e[1] === SKILL_STOMP)).toBe(true);
    const ring = omens(sim).find((r) => r[0] === SKILL_STOMP);
    expect(ring).toBeDefined();
    expect(ring![1]).toBeCloseTo(sim.uX[titan], 3);
    expect(ring![2]).toBeCloseTo(sim.uZ[titan], 3);
    expect(ring![3]).toBe(sk.radius);
    const hpNear = sim.uHp[near];
    const hpFar = sim.uHp[far];
    run(sim, sk.wind + 0.1);
    expect(sim.uHp[near]).toBeLessThan(hpNear);
    expect(sim.uHp[far]).toBe(hpFar);
  });

  it('swoops a skydisc over a circle and drops its load there', () => {
    const sim = bare(134);
    const at = clearing(sim, 120);
    const disc = lone(sim, UNIT_SKYDISC, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 100, at.z);
    sim.uCd[victim] = 1e9;
    const sk = BEAST_SKILLS[UNIT_SKYDISC - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[disc] > 0);
    const mark = announced.find((e) => e[0] === BEAST_WARN && e[1] === SKILL_DIVE);
    expect(mark).toBeDefined();
    expect(mark![2]).toBeCloseTo(sim.uX[victim], 3);
    expect(mark![3]).toBeCloseTo(sim.uZ[victim], 3);
    const before = Math.hypot(sim.uX[disc] - mark![2], sim.uZ[disc] - mark![3]);
    const hp = sim.uHp[victim];
    run(sim, sk.wind + 0.1);
    expect(sim.uHp[victim]).toBeLessThan(hp);
    /* It has come down over the circle while the warning ran. */
    expect(Math.hypot(sim.uX[disc] - mark![2], sim.uZ[disc] - mark![3])).toBeLessThan(before - 40);
  });

  it('has a stareater swallow a husk of its own kind and heal by it', () => {
    const sim = bare(135);
    const at = clearing(sim, 40);
    const prey = lone(sim, UNIT_SHARDLING, at.x + 30, at.z);
    strike(sim, prey);
    const husksBefore = huskTiers(sim).length;
    const eater = lone(sim, UNIT_STAREATER, at.x, at.z, BEAST_ROOT);
    const max = UNIT_DEFS[UNIT_STAREATER].hp;
    sim.uHp[eater] = max / 2;
    const hp = sim.uHp[eater];
    const sk = BEAST_SKILLS[UNIT_STAREATER - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[eater] > 0);
    expect(announced.some((e) => e[0] === BEAST_WARN && e[1] === SKILL_DRAIN)).toBe(true);
    run(sim, sk.wind + 0.1);
    expect(huskTiers(sim).length).toBe(husksBefore - 1);
    expect(sim.uHp[eater]).toBeCloseTo(hp + max * DRAIN_HEAL, 0);
  });

  it('puts a burrower under the snow, where nothing can be sent at it, and brings it up under what it hunts', () => {
    const sim = bare(136);
    const at = clearing(sim, 80);
    const burrower = lone(sim, UNIT_BURROWER, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 60, at.z);
    sim.uCd[victim] = 1e9;
    stepUntil(sim, 3, () => sim.beasts.under[burrower] === 1);
    expect(sim.beasts.under[burrower]).toBe(1);
    expect(omens(sim).some((r) => r[0] === SKILL_BURROW)).toBe(true);
    /* A tank is ordered onto it and finds nothing to shoot at. */
    const tank = sim.spawnUnit(UNIT_TANK, 0, at.x - 40, at.z);
    sim.uCd[tank] = 1e9;
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: burrower });
    run(sim, 0.2);
    expect(sim.uTarget[tank]).not.toBe(burrower);
    const hp = sim.uHp[victim];
    const surfaced = stepUntil(sim, BURROW_TIME + 0.5, () => sim.beasts.under[burrower] === 0);
    expect(sim.beasts.under[burrower]).toBe(0);
    expect(surfaced.some((e) => e[0] === BEAST_HIT && e[1] === SKILL_BURROW)).toBe(true);
    expect(sim.uHp[victim]).toBeLessThan(hp);
    expect(Math.hypot(sim.uX[burrower] - sim.uX[victim], sim.uZ[burrower] - sim.uZ[victim])).toBeLessThan(16);
  });

  it('throws a warden shield over the beasts beside it', () => {
    const sim = bare(137);
    const at = clearing(sim, 70);
    lone(sim, UNIT_WARDEN, at.x, at.z);
    const guarded = lone(sim, UNIT_SHARDLING, at.x + 12, at.z);
    const alone = lone(sim, UNIT_SHARDLING, at.x + 60, at.z);
    run(sim, 0.2);
    expect(sim.beasts.warded[guarded]).toBe(1);
    expect(sim.beasts.warded[alone]).toBe(0);
    const hpGuarded = sim.uHp[guarded];
    const hpAlone = sim.uHp[alone];
    wound(sim, guarded, 100);
    wound(sim, alone, 100);
    expect((hpGuarded - sim.uHp[guarded]) / (hpAlone - sim.uHp[alone])).toBeCloseTo(1 - WARD_CUT, 5);
  });

  it('lights the fuse of a burster and goes up with it', () => {
    const sim = bare(138);
    const at = clearing(sim, 30);
    const burster = lone(sim, UNIT_BURSTER, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 8, at.z);
    sim.uCd[victim] = 1e9;
    const sk = BEAST_SKILLS[UNIT_BURSTER - UNIT_BEAST_FIRST];
    const announced = stepUntil(sim, 3, () => sim.beasts.skillWind[burster] > 0);
    expect(announced.some((e) => e[0] === BEAST_WARN && e[1] === SKILL_BURST)).toBe(true);
    const hp = sim.uHp[victim];
    run(sim, sk.wind + 0.1);
    expect(sim.uAlive[burster]).toBe(0);
    expect(sim.uHp[victim]).toBeLessThan(hp);
  });

  it('breeds the kinds that have no tier of their own at every nest above the first', { timeout: 120_000 }, () => {
    const sim = new Sim(140);
    const k = nests(sim).find((n) => sim.beasts.nestTier[n] === 2) as number;
    const kinds = new Set<number>();
    for (let n = 0; n < 10; n++) {
      for (const i of broodOf(sim, k)) sim.despawnUnit(i);
      run(sim, NEST_EVERY);
      for (const i of broodOf(sim, k)) kinds.add(sim.uKind[i]);
    }
    expect(kinds.has(UNIT_BURROWER) || kinds.has(UNIT_WARDEN) || kinds.has(UNIT_BURSTER)).toBe(true);
    expect(kinds.has(UNIT_BEAST_FIRST + NEST_BIRTH[1])).toBe(true);
  });

  it('carries a skill in flight through a save and a load', () => {
    const sim = bare(139);
    const at = clearing(sim, 60);
    const horn = lone(sim, UNIT_PRISMHORN, at.x, at.z);
    const victim = sim.spawnUnit(UNIT_TANK, 0, at.x + 30, at.z);
    sim.uCd[victim] = 1e9;
    stepUntil(sim, 3, () => sim.beasts.skillWind[horn] > 0);
    run(sim, 0.3);
    expect(sim.beasts.skillWind[horn]).toBeGreaterThan(0);
    const copy = new Sim(139);
    copy.restore(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(copy.hash()).toBe(sim.hash());
    expect(copy.beasts.skillWind[horn]).toBe(sim.beasts.skillWind[horn]);
    expect(copy.beasts.skillX[horn]).toBe(sim.beasts.skillX[horn]);
    run(sim, 3);
    run(copy, 3);
    expect(copy.hash()).toBe(sim.hash());
  });
});
