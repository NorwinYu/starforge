import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import { EV_ENCOUNTER, TEAM_BEAST, UNIT_SOLDIER } from '../../src/sim/defs';
import {
  ENC_ACTIVE,
  ENC_CLEAR,
  ENC_COUNT,
  ENC_EV_ANNOUNCE,
  ENC_EV_ARRIVE,
  ENC_EV_DONE,
  ENC_EV_STIR,
  ENC_FAR,
  ENC_FIRST,
  ENC_IDLE,
  ENC_METEOR,
  ENC_NEAR,
  ENC_RUIN,
  ENC_STAMPEDE,
  ENC_WARN,
  ENC_WRECK,
  Encounters,
  METEOR_MINERALS,
  METEOR_RARE,
  NEST_STAMPEDE,
  RUIN_READ,
  WRECK_RARE,
  WRECK_WORK,
  herdSize,
} from '../../src/sim/encounters';
import { BIOME_RUINS } from '../../src/sim/biome';
import { Sim } from '../../src/sim/sim';

/** Step the battle, and collect what it said about encounters: [what happened, a count]. */
function run(sim: Sim, steps: number, seen: number[][] = []): number[][] {
  for (let s = 0; s < steps; s++) {
    sim.stepOnce();
    const ev = sim.ev;
    for (let e = 0; e < ev.count; e++) if (ev.type[e] === EV_ENCOUNTER) seen.push([ev.a[e], ev.b[e], ev.e[e], ev.f[e]]);
    ev.clear();
  }
  return seen;
}

/** A battle with an encounter of one kind just announced. */
function start(kind: number, seed = 7): Sim {
  const sim = new Sim(seed, true);
  const n = sim.encounters;
  sim.step = ENC_FIRST * SIM_HZ;
  n.next = sim.step;
  n.bag = ((1 << ENC_COUNT) - 1) & ~(1 << kind);
  const seen = run(sim, 1);
  expect(seen[0].slice(0, 2)).toEqual([kind, ENC_EV_ANNOUNCE]);
  expect(n.kind).toBe(kind);
  return sim;
}

/** The warning is over: the thing comes down, or comes in, on the next step. */
function skipWarning(sim: Sim): number[][] {
  sim.encounters.timer = 0.001;
  return run(sim, 1);
}

describe('encounters', () => {
  it('draw all four kinds before any comes again, the same for the same seed', () => {
    const a = new Encounters(3);
    const b = new Encounters(3);
    for (let round = 0; round < 5; round++) {
      const kinds = [a.draw(), a.draw(), a.draw(), a.draw()];
      expect([...kinds].sort()).toEqual([0, 1, 2, 3]);
      expect([b.draw(), b.draw(), b.draw(), b.draw()]).toEqual(kinds);
    }
  });

  it('wait for the first five minutes, then put the first one out on the ice, clear of the bases', () => {
    const sim = new Sim(11, true);
    sim.step = ENC_FIRST * SIM_HZ - 2;
    const seen = run(sim, 1);
    expect(seen).toEqual([]);
    expect(sim.encounters.phase).toBe(ENC_IDLE);
    run(sim, 2, seen);
    expect(seen.length).toBe(1);
    expect(seen[0][1]).toBe(ENC_EV_ANNOUNCE);
    const n = sim.encounters;
    expect(n.phase).not.toBe(ENC_IDLE);
    const hq = sim.teams[0].hq;
    const d = Math.hypot(n.x - sim.buildingX(hq), n.z - sim.buildingZ(hq));
    if (n.kind === ENC_RUIN) {
      expect(sim.biomes.kindAt(n.x, n.z, 8)).toBe(BIOME_RUINS);
    } else {
      expect(d).toBeGreaterThanOrEqual(ENC_NEAR - 8);
      expect(d).toBeLessThanOrEqual(ENC_FAR + 8);
      for (let k = 0; k < sim.bHigh; k++) {
        if (sim.bAlive[k] === 1) expect(Math.hypot(sim.buildingX(k) - n.x, sim.buildingZ(k) - n.z)).toBeGreaterThan(ENC_CLEAR);
      }
    }
  });

  it('a meteor hurts what stands under it, and its crystal goes to the first of the player’s units to reach it', () => {
    const sim = start(ENC_METEOR);
    const n = sim.encounters;
    expect(n.phase).toBe(ENC_WARN);
    const under = sim.spawnUnit(UNIT_SOLDIER, 1, n.x + 5, n.z);
    const hp = sim.uHp[under];
    expect(skipWarning(sim).map((e) => e[1])).toContain(ENC_EV_ARRIVE);
    expect(sim.uAlive[under] === 0 || sim.uHp[under] < hp).toBe(true);
    expect(n.phase).toBe(ENC_ACTIVE);
    const st = sim.teams[0];
    st.minerals = 0;
    const rare = st.rare;
    sim.spawnUnit(UNIT_SOLDIER, 0, n.x, n.z + 4);
    const seen = run(sim, 2);
    expect(seen.map((e) => e[1])).toContain(ENC_EV_DONE);
    expect(st.rare).toBe(rare + METEOR_RARE);
    expect(st.minerals).toBeGreaterThanOrEqual(METEOR_MINERALS);
    expect(n.phase).toBe(ENC_IDLE);
    expect(n.next).toBeGreaterThan(sim.step);
  });

  it('a herd comes in at one edge and is gone once it reaches the other', () => {
    const sim = start(ENC_STAMPEDE);
    const n = sim.encounters;
    skipWarning(sim);
    expect(n.phase).toBe(ENC_ACTIVE);
    expect(n.size).toBe(herdSize(1));
    const herd: number[] = [];
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && sim.beasts.nest[i] === NEST_STAMPEDE) herd.push(i);
    expect(herd.length).toBe(n.size);
    /* Every one of them on the edge of the map, nowhere near the site. */
    for (const i of herd) expect(Math.hypot(sim.uX[i] - n.ax, sim.uZ[i] - n.az)).toBeLessThan(120);
    /* One is killed, the rest are put at the far edge. */
    sim.uHp[herd[0]] = 0.01;
    sim.uAlive[herd[0]] = 0;
    for (const i of herd.slice(1)) {
      sim.uX[i] = n.bx;
      sim.uZ[i] = n.bz;
    }
    const seen = run(sim, 30);
    const done = seen.find((e) => e[1] === ENC_EV_DONE)!;
    expect(done).toBeDefined();
    expect(done[2]).toBe(1);
    expect(done[3]).toBe(herd.length - 1);
    for (const i of herd.slice(1)) expect(sim.uAlive[i] === 0 || sim.beasts.nest[i] !== NEST_STAMPEDE).toBe(true);
  });

  it('the hero reads a signal by standing at it, and the relic is left on the ground', () => {
    const sim = start(ENC_RUIN);
    const n = sim.encounters;
    expect(n.phase).toBe(ENC_ACTIVE);
    let guards = 0;
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && Math.hypot(sim.uX[i] - n.x, sim.uZ[i] - n.z) < 60) guards++;
    expect(guards).toBeGreaterThanOrEqual(3);
    /* The guards are put to sleep for good: this is about the reading. */
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && Math.hypot(sim.uX[i] - n.x, sim.uZ[i] - n.z) < 60) sim.uAlive[i] = 0;
    const h = sim.heroId;
    sim.uX[h] = n.x;
    sim.uZ[h] = n.z;
    sim.uDestX[h] = n.x;
    sim.uDestZ[h] = n.z;
    const seen = run(sim, Math.ceil(RUIN_READ * SIM_HZ) + 2);
    expect(seen.map((e) => e[1])).toContain(ENC_EV_DONE);
    let relic = false;
    for (let k = 0; k < sim.husks.high; k++) {
      if (sim.husks.alive[k] === 1 && sim.husks.relic[k] === 1 && Math.hypot(sim.husks.x[k] - n.x, sim.husks.z[k] - n.z) < 1) relic = true;
    }
    expect(relic).toBe(true);
  });

  it('a wreck is taken apart by the units standing at it, brings beasts halfway, and pays out', () => {
    const sim = start(ENC_WRECK);
    const n = sim.encounters;
    skipWarning(sim);
    expect(n.phase).toBe(ENC_ACTIVE);
    const crew: number[] = [];
    for (let k = 0; k < 6; k++) crew.push(sim.spawnUnit(UNIT_SOLDIER, 0, n.x + (k - 3) * 4, n.z + 6));
    const st = sim.teams[0];
    const rare = st.rare;
    const seen: number[][] = [];
    /* Four units at most do the work: 40 unit-seconds take 10 seconds. The crew is kept alive and in place. */
    for (let s = 0; s < (WRECK_WORK / 4 + 1) * SIM_HZ && !seen.some((e) => e[1] === ENC_EV_DONE); s++) {
      for (const [k, i] of crew.entries()) {
        sim.uHp[i] = 1e6;
        sim.uX[i] = n.x + (k - 3) * 4;
        sim.uZ[i] = n.z + 6;
      }
      run(sim, 1, seen);
    }
    const kinds = seen.map((e) => e[1]);
    expect(kinds).toContain(ENC_EV_STIR);
    expect(kinds).toContain(ENC_EV_DONE);
    expect(st.rare).toBe(rare + WRECK_RARE);
    expect(sim.step - ENC_FIRST * SIM_HZ).toBeLessThan((WRECK_WORK / 4 + 2) * SIM_HZ);
  });

  it('a save in the middle of an encounter goes on exactly the same, and an older save loads with none under way', () => {
    for (const kind of [ENC_METEOR, ENC_STAMPEDE, ENC_WRECK]) {
      const a = start(kind);
      run(a, 30);
      const snap = JSON.parse(JSON.stringify(a.snapshot()));
      const b = new Sim(7, true);
      b.restore(snap);
      expect(b.hash()).toBe(a.hash());
      run(a, 20 * SIM_HZ);
      run(b, 20 * SIM_HZ);
      expect(b.hash()).toBe(a.hash());
      expect(b.encounters.pack()).toEqual(a.encounters.pack());
    }
    const a = start(ENC_METEOR);
    const old = JSON.parse(JSON.stringify(a.snapshot()));
    old.version = 8;
    delete old.encounters;
    const b = new Sim(7, true);
    b.restore(old);
    expect(b.encounters.phase).toBe(ENC_IDLE);
    expect(b.encounters.next).toBeGreaterThan(b.step);
  });
});
