import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import { BEAST_HERD, BEAST_LURK, BEAST_WANDER } from '../../src/sim/beasts';
import {
  CELL,
  DMG_EXPLOSIVE,
  EV_WARBAND,
  GRID,
  HITS_AIR,
  TEAM_BEAST,
  UNIT_BEAST_FIRST,
  UNIT_DEFS,
  UNIT_SOLDIER,
  WELL_X,
  WELL_Z,
} from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';
import {
  AMBUSH_SIZE,
  AMBUSH_START,
  LURK_SENSE,
  LURK_SPRING,
  NEST_RAID,
  NEST_WARBAND,
  RAID_DELAY,
  RAID_IDLE,
  RAID_ON,
  WB_EV_AMBUSH,
  WB_EV_RAID,
  WB_EV_REPELLED,
  WB_EV_WITHDRAW,
  counterTier,
  emptyProfile,
  favouredTier,
  raidSize,
  raidTop,
  type ArmyProfile,
} from '../../src/sim/warband';
import { WEATHER_AURORA } from '../../src/sim/weather';

function freeNear(sim: Sim, x: number, z: number): { x: number; z: number } {
  const cell = sim.grid.nearestFree(cellOf(x, z));
  return { x: ((cell % GRID) + 0.5) * CELL, z: (((cell / GRID) | 0) + 0.5) * CELL };
}

/** Run, and gather the warband events (what each said happened, and its count) along the way. */
function run(sim: Sim, seconds: number, until?: number): { a: number; b: number; c: number; d: number }[] {
  const out: { a: number; b: number; c: number; d: number }[] = [];
  for (let n = 0; n < seconds * SIM_HZ; n++) {
    sim.stepOnce();
    let stop = false;
    for (let e = 0; e < sim.ev.count; e++) {
      if (sim.ev.type[e] !== EV_WARBAND) continue;
      out.push({ a: sim.ev.a[e], b: sim.ev.b[e], c: sim.ev.c[e], d: sim.ev.d[e] });
      if (sim.ev.a[e] === until) stop = true;
    }
    sim.ev.clear();
    if (stop) break;
  }
  return out;
}

function marked(sim: Sim, nest: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && sim.beasts.nest[i] === nest) out.push(i);
  return out;
}

function lurkers(sim: Sim): number[] {
  return marked(sim, NEST_WARBAND).filter((i) => sim.beasts.role[i] === BEAST_LURK);
}

function strike(sim: Sim, target: number, amount: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, amount, DMG_EXPLOSIVE);
}

/** A battle moved on to the start of its first aurora night, and run until the raid of that night sets out. */
function raided(seed: number): Sim {
  const sim = new Sim(seed);
  sim.step = sim.weatherPlan.nextOf(WEATHER_AURORA, 0);
  const evs = run(sim, RAID_DELAY + 5, WB_EV_RAID);
  expect(evs.some((e) => e.a === WB_EV_RAID)).toBe(true);
  expect(sim.warbands.phase).toBe(RAID_ON);
  return sim;
}

function profile(dmg: [number, number, number], air = 0): ArmyProfile {
  const p = emptyProfile();
  p.dmg = dmg;
  p.air = air;
  p.dps = dmg[0] + dmg[1] + dmg[2];
  return p;
}

describe('warbands: what the wild sends', () => {
  it('favours beasts whose armour shrugs off what the player fights with, and fliers against the air', () => {
    const kinetic = favouredTier(profile([10, 0, 0]), 5);
    const explosive = favouredTier(profile([0, 0, 10]), 5);
    expect(kinetic).not.toBe(explosive);
    /* Against a side mostly in the air, the favourite can hit the air. */
    const flier = favouredTier(profile([10, 0, 0], 0.9), 5);
    expect(UNIT_DEFS[UNIT_BEAST_FIRST + flier - 1].hits & HITS_AIR).not.toBe(0);
    /* The draw leans toward the favourite, and never past the top it is given. */
    const seen = [0, 0, 0, 0, 0, 0];
    for (let n = 0; n < 1000; n++) seen[counterTier(profile([0, 10, 0]), 3, n / 1000)]++;
    const best = favouredTier(profile([0, 10, 0]), 3);
    expect(Math.max(...seen)).toBe(seen[best]);
    expect(seen[4] + seen[5] + seen[0]).toBe(0);
    /* An army with no firepower at all is answered evenly. */
    const even = [0, 0, 0, 0];
    for (let n = 0; n < 900; n++) even[counterTier(emptyProfile(), 3, n / 900)]++;
    expect(Math.min(even[1], even[2], even[3])).toBeGreaterThan(100);
  });

  it('sends bigger raids, with higher tiers, the more it has raided and the bigger the player\'s army', () => {
    expect(raidSize(1, 0)).toBeGreaterThan(raidSize(0, 0));
    expect(raidSize(0, 40)).toBeGreaterThan(raidSize(0, 0));
    expect(raidSize(9, 200)).toBe(16);
    expect(raidTop(0)).toBe(2);
    expect(raidTop(9)).toBe(4);
  });
});

describe('warbands: ambush', () => {
  it('lays a few ambushes from the start, out of the player\'s sight and hidden even where the player can see', () => {
    const sim = new Sim(201);
    const lying = lurkers(sim);
    expect(lying.length).toBe(AMBUSH_START * AMBUSH_SIZE);
    for (const i of lying) {
      expect(sim.hiddenFrom(i, 0)).toBe(true);
      expect(sim.hiddenFrom(i, 1)).toBe(true);
      expect(sim.hiddenFrom(i, TEAM_BEAST)).toBe(false);
      expect(Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z)).toBeGreaterThan(250);
    }
  });

  it('springs on what comes close: the whole ambush bursts out and fights', () => {
    const sim = new Sim(202);
    const lying = lurkers(sim);
    const first = lying[0];
    const at = freeNear(sim, sim.uX[first] + 40, sim.uZ[first]);
    const bait = sim.spawnUnit(UNIT_SOLDIER, 0, at.x, at.z);
    sim.uHp[bait] = 1e6;
    sim.uCd[bait] = 1e9;
    const evs = run(sim, 3, WB_EV_AMBUSH);
    const ambush = evs.find((e) => e.a === WB_EV_AMBUSH);
    expect(ambush).toBeDefined();
    expect(ambush!.d).toBeGreaterThanOrEqual(2);
    const sprung = lying.filter((i) => Math.hypot(sim.uX[i] - sim.uX[first], sim.uZ[i] - sim.uZ[first]) < 50);
    for (const i of sprung) {
      expect(sim.beasts.role[i]).toBe(BEAST_WANDER);
      expect(sim.hiddenFrom(i, 0)).toBe(false);
    }
    run(sim, 6);
    expect(sim.uHp[bait]).toBeLessThan(1e6);
    /* The other ambushes lie on, undisturbed. */
    expect(lurkers(sim).length).toBe(lying.length - sprung.length);
  });

  it('is not picked out by anyone of itself, sensed or not, but can be ordered to be shot at once sensed', () => {
    const sim = new Sim(204);
    const lying = lurkers(sim);
    const i = lying[0];
    const h = sim.heroId;
    sim.hero.realm = 2;
    /* Stand off on the side where no member of the ambush is within reach of the spring, whatever way it lies. */
    let at = { x: 0, z: 0 };
    let away = 0;
    let bestClear = -1;
    for (let a = 0; a < 16; a++) {
      const angle = (a / 16) * Math.PI * 2;
      const p = freeNear(sim, sim.uX[i] + Math.cos(angle) * 64, sim.uZ[i] + Math.sin(angle) * 64);
      let clear = Infinity;
      for (const j of lying) clear = Math.min(clear, Math.hypot(sim.uX[j] - p.x, sim.uZ[j] - p.z));
      if (clear > bestClear) {
        bestClear = clear;
        at = p;
        away = angle;
      }
    }
    expect(bestClear).toBeGreaterThan(LURK_SPRING);
    sim.uX[h] = sim.uX[i] + Math.cos(away) * 100;
    sim.uZ[h] = sim.uZ[i] + Math.sin(away) * 100;
    sim.uCd[h] = 1e9;
    const soldier = sim.spawnUnit(UNIT_SOLDIER, 0, at.x, at.z);
    run(sim, 3);
    expect(sim.hiddenFrom(i, 0)).toBe(false);
    expect(sim.beasts.role[i]).toBe(BEAST_LURK);
    expect(sim.uTarget[soldier]).not.toBe(i);
    sim.issue({ t: 'attack', team: 0, ids: [soldier], target: i });
    run(sim, 3);
    expect(sim.beasts.role[i]).not.toBe(BEAST_LURK);
  });

  it('springs when it is hit, and is sensed by the hero from the second realm, closer than sight', () => {
    const sim = new Sim(203);
    const i = lurkers(sim)[0];
    const h = sim.heroId;
    sim.uX[h] = sim.uX[i] + LURK_SENSE[2] - 20;
    sim.uZ[h] = sim.uZ[i];
    sim.hero.realm = 1;
    expect(sim.hiddenFrom(i, 0)).toBe(true);
    sim.hero.realm = 2;
    expect(sim.hiddenFrom(i, 0)).toBe(false);
    /* Sensed by the hero is not seen by the other side. */
    expect(sim.hiddenFrom(i, 1)).toBe(true);
    sim.uX[h] = sim.uX[i] + LURK_SENSE[2] + 20;
    expect(sim.hiddenFrom(i, 0)).toBe(true);
    strike(sim, i, 1);
    expect(sim.beasts.role[i]).toBe(BEAST_WANDER);
    expect(sim.hiddenFrom(i, 1)).toBe(false);
  });
});

describe('warbands: raid', () => {
  it('raids once on an aurora night, in two prongs, at one of the player\'s buildings', () => {
    const sim = raided(211);
    const w = sim.warbands;
    const raiders = marked(sim, NEST_RAID);
    expect(raiders.length).toBe(w.size);
    expect(raiders.length).toBe(raidSize(0, sim.armyProfile(0, emptyProfile()).units));
    expect(sim.bTeam[w.target]).toBe(0);
    /* Two prongs, well apart, both far out from what they are after. */
    expect(Math.hypot(w.ax - w.bx, w.az - w.bz)).toBeGreaterThan(300);
    let nearA = 0;
    let nearB = 0;
    for (const i of raiders) {
      expect(sim.beasts.role[i]).toBe(BEAST_HERD);
      expect(sim.uKind[i] - UNIT_BEAST_FIRST + 1).toBeLessThanOrEqual(raidTop(0));
      if (Math.hypot(sim.uX[i] - w.ax, sim.uZ[i] - w.az) < 80) nearA++;
      if (Math.hypot(sim.uX[i] - w.bx, sim.uZ[i] - w.bz) < 80) nearB++;
      expect(Math.hypot(sim.uX[i] - w.tx, sim.uZ[i] - w.tz)).toBeGreaterThan(500);
    }
    expect(nearA).toBeGreaterThan(0);
    expect(nearB).toBeGreaterThan(0);
    expect(nearA + nearB).toBe(raiders.length);
    /* They close in on it, those that are still raiders (a slot freed by a death is given to the next one born). */
    const far = (): number => {
      const now = marked(sim, NEST_RAID);
      let sum = 0;
      for (const i of now) sum += Math.hypot(sim.uX[i] - w.tx, sim.uZ[i] - w.tz);
      return sum / now.length;
    };
    const before = far();
    run(sim, 20);
    expect(far()).toBeLessThan(before - 100);
  });

  it('is beaten off when every raider is dead, and does not come again the same night', () => {
    const sim = raided(212);
    for (const i of marked(sim, NEST_RAID)) strike(sim, i, 1e9);
    const evs = run(sim, 1, WB_EV_REPELLED);
    expect(evs.some((e) => e.a === WB_EV_REPELLED)).toBe(true);
    expect(sim.warbands.phase).toBe(RAID_IDLE);
    const later = run(sim, RAID_DELAY + 10);
    expect(later.some((e) => e.a === WB_EV_RAID)).toBe(false);
    expect(sim.warbands.raids).toBe(1);
  });

  it('slinks back into the wild at dawn, and stays there as a roaming pack', () => {
    const sim = raided(213);
    const raiders = marked(sim, NEST_RAID);
    sim.step = sim.weatherPlan.endAt(sim.step) - 2;
    const evs = run(sim, 1, WB_EV_WITHDRAW);
    expect(evs.some((e) => e.a === WB_EV_WITHDRAW)).toBe(true);
    expect(marked(sim, NEST_RAID).length).toBe(0);
    for (const i of raiders) {
      if (sim.uAlive[i] !== 1) continue;
      expect(sim.beasts.nest[i]).toBe(NEST_WARBAND);
      expect(sim.beasts.role[i]).toBe(BEAST_WANDER);
    }
  });

  it('survives a save and a load in the middle of a raid', () => {
    const a = raided(214);
    run(a, 5);
    const b = new Sim(214);
    b.restore(JSON.parse(JSON.stringify(a.snapshot())));
    expect(b.hash()).toBe(a.hash());
    expect(b.warbands.pack()).toEqual(a.warbands.pack());
    run(a, 20);
    run(b, 20);
    expect(b.hash()).toBe(a.hash());
  });

  it('reads a save from before the warbands as a night already raided', () => {
    const a = new Sim(215);
    a.step = a.weatherPlan.nextOf(WEATHER_AURORA, 0) + 5 * SIM_HZ;
    run(a, 1);
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    delete snap.warband;
    snap.version = 9;
    const b = new Sim(215);
    b.restore(snap);
    expect(b.warbands.phase).toBe(RAID_IDLE);
    expect(run(b, RAID_DELAY + 10).some((e) => e.a === WB_EV_RAID)).toBe(false);
  });
});
