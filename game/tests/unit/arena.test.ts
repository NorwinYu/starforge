import { describe, expect, it } from 'vitest';
import {
  ARENA_GROUND,
  ARENA_ORBIT,
  ARENA_ORBIT_R,
  EV_WEATHER,
  HITS_ALL,
  HITS_ORBIT,
  LAYER_GROUND,
  LAYER_ORBIT,
  MAP_SIZE,
  ORBIT_ALT,
  ORDER_ATTACK_UNIT,
  ORDER_IDLE,
  TEAM_BEAST,
  UNIT_DEFS,
  UNIT_FRIGATE,
  UNIT_SKYDISC,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { WEATHER_CLEAR } from '../../src/sim/weather';
import { Sim } from '../../src/sim/sim';

/* The orbit arena (docs/02 §10.8): no ground, no sky, everything in the orbit layer. */

const orbit = (seed: number): Sim => new Sim(seed, true, false, false, ARENA_ORBIT);

function run(sim: Sim, steps: number): void {
  for (let i = 0; i < steps; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** The layer and the reach the simulation itself uses; they are private to it, so they are opened here. */
function rules(sim: Sim): { layerOf(kind: number): number; hitsOf(def: { hits: number }): number } {
  return sim as unknown as { layerOf(kind: number): number; hitsOf(def: { hits: number }): number };
}

function alive(sim: Sim): number[] {
  const out: number[] = [];
  for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1) out.push(i);
  return out;
}

describe('sim: the orbit arena', () => {
  it('leaves the surface battlefield as it was: the layer and the reach come from the unit table', () => {
    const sim = new Sim(11, false);
    expect(sim.arena).toBe(ARENA_GROUND);
    expect(rules(sim).layerOf(UNIT_TANK)).toBe(LAYER_GROUND);
    expect(rules(sim).layerOf(UNIT_FRIGATE)).toBe(LAYER_ORBIT);
    expect(rules(sim).hitsOf(UNIT_DEFS[UNIT_TANK])).toBe(UNIT_DEFS[UNIT_TANK].hits);
  });

  it('puts every kind of unit in orbit and lets every weapon reach every layer', () => {
    const sim = orbit(12);
    expect(sim.arena).toBe(ARENA_ORBIT);
    for (const kind of [UNIT_TANK, UNIT_SOLDIER, UNIT_FRIGATE, UNIT_SKYDISC]) expect(rules(sim).layerOf(kind)).toBe(LAYER_ORBIT);
    /* The table itself says a tank cannot reach orbit: up here that no longer holds. */
    expect(UNIT_DEFS[UNIT_TANK].hits & HITS_ORBIT).toBe(0);
    expect(rules(sim).hitsOf(UNIT_DEFS[UNIT_TANK])).toBe(HITS_ALL);
  });

  it('lets a tank hurt a warship, which it cannot do on the surface', () => {
    const sim = orbit(13);
    const tank = sim.spawnUnit(UNIT_TANK, 0, 1900, 2000);
    const frigate = sim.spawnUnit(UNIT_FRIGATE, 1, 2000, 2000);
    sim.issue({ t: 'attack', team: 0, ids: [tank], target: frigate });
    /* Orders are applied at the next step. */
    run(sim, 1);
    expect(sim.uOrder[tank]).toBe(ORDER_ATTACK_UNIT);
    run(sim, 600);
    expect(sim.uAlive[frigate] === 0 || sim.uHp[frigate] < UNIT_DEFS[UNIT_FRIGATE].hp).toBe(true);

    const ground = new Sim(13, false);
    const gTank = ground.spawnUnit(UNIT_TANK, 0, 1900, 2000);
    const gFrigate = ground.spawnUnit(UNIT_FRIGATE, 1, 2000, 2000);
    ground.issue({ t: 'attack', team: 0, ids: [gTank], target: gFrigate });
    run(ground, 1);
    expect(ground.uOrder[gTank]).toBe(ORDER_IDLE);
  });

  it('has no ground: nothing blocks the way, not even where rock stands on the surface', () => {
    const ground = new Sim(14, false);
    let rock = -1;
    let rocks = 0;
    for (let cz = 1; cz < 499 && rock < 0; cz++) {
      for (let cx = 1; cx < 499; cx++) {
        const x = (cx + 0.5) * 8;
        const z = (cz + 0.5) * 8;
        if (!ground.grid.isBlockedAt(x, z)) continue;
        rocks++;
        if (rock < 0 && Math.hypot(x - 2000, z - 2000) < 1500) rock = cz * 500 + cx;
      }
    }
    expect(rocks).toBeGreaterThan(0);
    expect(rock).toBeGreaterThanOrEqual(0);
    const sim = orbit(14);
    let blocked = 0;
    for (let cz = 1; cz < 499; cz += 3) for (let cx = 1; cx < 499; cx += 3) if (sim.grid.isBlockedAt((cx + 0.5) * 8, (cz + 0.5) * 8)) blocked++;
    expect(blocked).toBe(0);
    const x = ((rock % 500) + 0.5) * 8;
    const z = (((rock / 500) | 0) + 0.5) * 8;
    const ship = sim.spawnUnit(UNIT_FRIGATE, 0, x - 400, z);
    sim.issue({ t: 'move', team: 0, ids: [ship], x, z, attack: false });
    run(sim, 3600);
    expect(Math.hypot(sim.uX[ship] - x, sim.uZ[ship] - z)).toBeLessThan(6);
  });

  it('puts everything in orbit at once, the hero included', () => {
    const sim = orbit(15);
    expect(sim.hero.realm).toBe(4);
    run(sim, 600);
    const units = alive(sim);
    expect(units.length).toBeGreaterThan(20);
    for (const i of units) expect(sim.uAlt[i]).toBe(ORBIT_ALT);
  });

  it('turns back whatever leaves the arena', () => {
    const sim = orbit(16);
    const ids = alive(sim).filter((i) => sim.uTeam[i] === 0 && sim.uKind[i] !== 0);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    sim.issue({ t: 'move', team: 0, ids, x: MAP_SIZE - 50, z: MAP_SIZE - 50, attack: false });
    run(sim, 900);
    for (const i of alive(sim)) expect(Math.hypot(sim.uX[i] - MAP_SIZE / 2, sim.uZ[i] - MAP_SIZE / 2)).toBeLessThanOrEqual(ARENA_ORBIT_R + 1);
  });

  it('has no weather and no night: the sky never turns and sight is plain', () => {
    const sim = orbit(17);
    expect(sim.sightMul(0)).toBe(1);
    let turned = 0;
    for (let i = 0; i < 12000; i++) {
      sim.stepOnce();
      for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_WEATHER) turned++;
      sim.ev.clear();
    }
    expect(turned).toBe(0);
    expect(sim.weather).toBe(WEATHER_CLEAR);
  });

  it('saves an orbit battle and loads it back exactly', () => {
    const a = orbit(18);
    run(a, 300);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    expect(saved.version).toBe(17);
    expect(saved.arena).toBe(ARENA_ORBIT);
    const b = orbit(18);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
    run(a, 300);
    run(b, 300);
    expect(b.hash()).toBe(a.hash());
  });

  it('refuses a save of the other kind of battlefield', () => {
    const onTheGround = JSON.parse(JSON.stringify(new Sim(19, false).snapshot()));
    expect(() => orbit(19).restore(onTheGround)).toThrow(/another arena/);
    const up = JSON.parse(JSON.stringify(orbit(19).snapshot()));
    expect(() => new Sim(19, false).restore(up)).toThrow(/another arena/);
  });

  it('reads a save from before the arena was recorded as a battle on the surface', () => {
    const a = new Sim(20, false);
    run(a, 60);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    saved.version = 16;
    delete saved.arena;
    const b = new Sim(20, false);
    b.restore(saved);
    expect(b.hash()).toBe(a.hash());
  });

  it('gives the same battle for the same seed and the same orders', () => {
    const play = (): number => {
      const sim = orbit(21);
      sim.issue({ t: 'move', team: 0, ids: alive(sim).filter((i) => sim.uTeam[i] === 0), x: 2400, z: 2200, attack: true });
      run(sim, 600);
      return sim.hash();
    };
    expect(play()).toBe(play());
  });

  it('runs a long fight with no core, no nest and no winner', () => {
    const sim = orbit(22);
    run(sim, 3000);
    expect(sim.teams[0].hq).toBe(-1);
    expect(sim.bHigh).toBe(0);
    expect(sim.winner).toBe(-1);
    expect(alive(sim).filter((i) => sim.uTeam[i] === TEAM_BEAST).length).toBeGreaterThan(0);
  });
});
