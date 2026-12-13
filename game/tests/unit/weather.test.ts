import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import { BUILDING_NEST, EV_WEATHER, TEAM_BEAST, UNIT_DEFS, UNIT_SOLDIER } from '../../src/sim/defs';
import { Sim } from '../../src/sim/sim';
import {
  AURORA_ARTS,
  DAY_SECONDS,
  DAY_STEPS,
  FIRST_CLEAR,
  NIGHT_SIGHT,
  STORM_SPEED,
  WEATHER_AURORA,
  WEATHER_CLEAR,
  WEATHER_STORM,
  WeatherPlan,
  hourAt,
  nightAt,
  sightAt,
  type WeatherMix,
} from '../../src/sim/weather';

function step(sim: Sim): void {
  sim.stepOnce();
  sim.ev.clear();
}

/** A battle moved on to a few seconds into the first spell of this kind. */
function under(kind: number, seed = 7, wild = false): Sim {
  const sim = new Sim(seed, wild);
  sim.step = kind === WEATHER_CLEAR ? 60 : sim.weatherPlan.nextOf(kind, 0) + 60;
  step(sim);
  expect(sim.weather).toBe(kind);
  return sim;
}

describe('weather', () => {
  it('opens clear, puts a clear sky between every two others, and is the same for the same seed', () => {
    for (const seed of [1, 7, 42, 9001]) {
      const a = new WeatherPlan(seed);
      expect(new WeatherPlan(seed).starts).toEqual(a.starts);
      expect(new WeatherPlan(seed).kinds).toEqual(a.kinds);
      expect(a.kinds[0]).toBe(WEATHER_CLEAR);
      expect(a.starts[1]).toBeGreaterThanOrEqual(FIRST_CLEAR * SIM_HZ);
      if (a.kinds[1] !== WEATHER_AURORA) expect(a.starts[1]).toBe(FIRST_CLEAR * SIM_HZ);
      const seen = [0, 0, 0];
      for (let i = 0; i < 40; i++) {
        seen[a.kinds[i]]++;
        if (i % 2 === 0) expect(a.kinds[i]).toBe(WEATHER_CLEAR);
        else expect(a.kinds[i]).not.toBe(WEATHER_CLEAR);
        /* Never the same storm or night three times running. */
        if (i >= 5 && i % 2 === 1) expect(a.kinds[i] === a.kinds[i - 2] && a.kinds[i] === a.kinds[i - 4]).toBe(false);
        if (i === 0) continue;
        const seconds = (a.starts[i + 1] - a.starts[i]) / SIM_HZ;
        const [lo, hi] = a.kinds[i] === WEATHER_CLEAR ? [240, 360] : a.kinds[i] === WEATHER_STORM ? [120, 180] : [180, 240];
        expect(seconds).toBeGreaterThanOrEqual(lo - 0.1);
        /* The clear sky before an aurora night lasts until dusk, which can be most of a day away. */
        if (a.kinds[i] === WEATHER_CLEAR && a.kinds[i + 1] === WEATHER_AURORA) expect(seconds).toBeLessThanOrEqual(hi + DAY_SECONDS + 0.1);
        else expect(seconds).toBeLessThanOrEqual(hi + 0.1);
        if (a.kinds[i] === WEATHER_AURORA) expect(nightAt(a.starts[i])).toBeCloseTo(0.5, 5);
      }
      expect(seen[WEATHER_STORM]).toBeGreaterThan(3);
      expect(seen[WEATHER_AURORA]).toBeGreaterThan(3);
    }
  });

  it('turns the day in eight minutes and opens every aurora at dusk', () => {
    const noon = Math.round(0.13 * DAY_STEPS);
    const dusk = Math.round(0.38 * DAY_STEPS);
    const midnight = Math.round(0.63 * DAY_STEPS);
    const dawn = Math.round(0.88 * DAY_STEPS);
    expect(nightAt(0)).toBe(0);
    expect(nightAt(noon)).toBe(0);
    expect(nightAt(dusk)).toBeCloseTo(0.5, 5);
    expect(nightAt(midnight)).toBe(1);
    expect(nightAt(dawn)).toBeCloseTo(0.5, 5);
    expect(nightAt(DAY_STEPS)).toBe(nightAt(0));
    expect(hourAt(noon)).toBeCloseTo(12, 5);
    expect(hourAt(dusk)).toBeCloseTo(18, 5);
    expect(hourAt(midnight)).toBeCloseTo(0, 5);
    /* No jump anywhere in the day: a tenth of a second never moves the dark by more than a little. */
    let last = nightAt(0);
    for (let s = 0; s < DAY_STEPS; s += 6) {
      expect(Math.abs(nightAt(s) - last)).toBeLessThan(0.05);
      last = nightAt(s);
    }
    /* Under a clear sky the dark alone cuts what the player sees, and a save at midnight comes back dark. */
    const sim = new Sim(7, false);
    sim.step = midnight;
    const id = sim.spawnUnit(UNIT_SOLDIER, 0, 2000, 1400);
    const r = UNIT_DEFS[UNIT_SOLDIER].sight;
    for (let i = 0; i < 12; i++) step(sim);
    expect(sim.fog[0].isVisible(sim.uX[id] + r * 0.9, sim.uZ[id])).toBe(false);
    expect(sim.fog[0].isVisible(sim.uX[id] + r * 0.7, sim.uZ[id])).toBe(true);
    const back = new Sim(7, false);
    back.restore(sim.snapshot());
    expect(sightAt(back.weather, back.step)).toBeCloseTo(NIGHT_SIGHT, 5);
  });

  it('fades the picture from one spell to the next around the change', () => {
    const plan = new WeatherPlan(7);
    const storm = plan.nextOf(WEATHER_STORM, 0);
    const end = plan.endAt(storm);
    const m: WeatherMix = { storm: 0, night: 0 };
    expect(plan.mix(storm - 20 * SIM_HZ, m).storm).toBe(0);
    expect(plan.mix(storm, m).storm).toBeCloseTo(0.5, 5);
    expect(plan.mix((storm + end) / 2, m).storm).toBe(1);
    expect(plan.mix(end, m).storm).toBeCloseTo(0.5, 5);
    expect(plan.mix(end + 20 * SIM_HZ, m).storm).toBe(0);
    /* No jump anywhere: a tenth of a second never moves either amount by more than a little. */
    let last = plan.mix(0, m).storm + plan.mix(0, m).night;
    for (let s = 0; s < plan.starts[12]; s += 6) {
      plan.mix(s, m);
      expect(m.storm + m.night).toBeLessThanOrEqual(1 + 1e-9);
      expect(Math.abs(m.storm + m.night - last)).toBeLessThan(0.05);
      last = m.storm + m.night;
    }
  });

  it('tells the battle when the sky turns, and comes back right from a save', () => {
    const sim = new Sim(7, false);
    sim.step = sim.weatherPlan.endAt(0) - 1;
    sim.stepOnce();
    expect(sim.weather).toBe(WEATHER_CLEAR);
    sim.ev.clear();
    sim.stepOnce();
    expect(sim.weather).not.toBe(WEATHER_CLEAR);
    let told = -1;
    for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_WEATHER) told = sim.ev.a[e];
    expect(told).toBe(sim.weather);
    const back = new Sim(7, false);
    back.restore(sim.snapshot());
    expect(back.weather).toBe(sim.weather);
  });

  it('slows what walks in a blizzard, but not the beasts', () => {
    const moved = (sim: Sim, team: number): number => {
      const id = sim.spawnUnit(UNIT_SOLDIER, team, 2000, 2000);
      const x = sim.uX[id];
      sim['moveBy'](id, 1, 0, 10);
      return sim.uX[id] - x;
    };
    const clear = moved(under(WEATHER_CLEAR), 0);
    expect(moved(under(WEATHER_STORM), 0) / clear).toBeCloseTo(STORM_SPEED, 5);
    expect(moved(under(WEATHER_STORM), TEAM_BEAST) / clear).toBeCloseTo(1, 5);
  });

  it('cuts short what the player sees in a blizzard and at night', () => {
    const sees = (kind: number, share: number): boolean => {
      const sim = under(kind);
      const id = sim.spawnUnit(UNIT_SOLDIER, 0, 2000, 1400);
      const r = UNIT_DEFS[UNIT_SOLDIER].sight * share;
      for (let i = 0; i < 12; i++) step(sim);
      return sim.fog[0].isVisible(sim.uX[id] + r, sim.uZ[id]);
    };
    expect(sees(WEATHER_CLEAR, 0.9)).toBe(true);
    expect(sees(WEATHER_STORM, 0.9)).toBe(false);
    expect(sees(WEATHER_STORM, 0.45)).toBe(true);
    expect(sees(WEATHER_AURORA, 0.9)).toBe(false);
    expect(sees(WEATHER_AURORA, 0.7)).toBe(true);
  });

  it('brings the arts back sooner and the nests to birth sooner under the aurora', () => {
    const after = (kind: number): { cd: number; nest: number } => {
      const sim = under(kind, 7, true);
      let nest = -1;
      for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] && sim.bKind[k] === BUILDING_NEST) nest = k;
      sim.hero.skillCd[0] = 10;
      sim.beasts.nestTimer[nest] = 10;
      for (let i = 0; i < SIM_HZ; i++) step(sim);
      return { cd: sim.hero.skillCd[0], nest: sim.beasts.nestTimer[nest] };
    };
    const clear = after(WEATHER_CLEAR);
    const night = after(WEATHER_AURORA);
    expect(clear.cd).toBeCloseTo(9, 3);
    expect(night.cd).toBeCloseTo(10 - AURORA_ARTS, 3);
    expect(clear.nest).toBeCloseTo(9, 3);
    expect(night.nest).toBeCloseTo(10 - 1 / 0.6, 3);
  });
});
