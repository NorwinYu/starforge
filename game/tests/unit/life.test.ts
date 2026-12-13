import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import { DMG_ENERGY, EV_HERO, HERO_DOWN, HERO_REMOTE, HERO_UP, UNIT_FOOT, UNIT_HERO } from '../../src/sim/defs';
import { REGEN_DELAY, REGEN_RATE, RESPAWN_TIME } from '../../src/sim/hero';
import { Sim, type SimSnapshot } from '../../src/sim/sim';

/** Somewhere in the middle of the map, far from both bases. */
const MID = 2000;

/** Run the battle for a while; the hero events seen on the way, in order. */
function run(sim: Sim, seconds: number): number[] {
  const seen: number[] = [];
  const n = Math.round(seconds * SIM_HZ);
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) if (sim.ev.type[e] === EV_HERO) seen.push(sim.ev.a[e]);
    sim.ev.clear();
  }
  return seen;
}

/** A blow from nowhere, as a beast's would land. */
function hit(sim: Sim, target: number, amount: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, amount, DMG_ENERGY);
}

/** A battle with the hero standing alone in the open, carrying a few husks. */
function field(seed = 11): { sim: Sim; hero: number } {
  const sim = new Sim(seed, false);
  const hero = sim.heroId;
  sim.husks.clear();
  sim.uX[hero] = MID;
  sim.uZ[hero] = MID;
  sim.uDestX[hero] = MID;
  sim.uDestZ[hero] = MID;
  sim.uCd[hero] = 1e9;
  sim.hero.husks[0] = 3;
  sim.hero.husks[1] = 1;
  return { sim, hero };
}

describe('主角的倒下与重生', () => {
  it('没有机甲可接管时倒下：星骸散落原地，10 秒后在据点核心的新机甲里满血站起', () => {
    const { sim, hero } = field();
    expect(sim.hero.mech).toBe(hero);
    hit(sim, hero, 1e9);
    expect(run(sim, 0.1)).toEqual([HERO_DOWN]);
    expect(sim.heroId).toBe(-1);
    expect(sim.hero.mech).toBe(-1);
    expect(sim.hero.husks).toEqual([0, 0, 0, 0, 0, 0]);
    let near = 0;
    for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k] && Math.hypot(sim.husks.x[k] - MID, sim.husks.z[k] - MID) < 12) near++;
    expect(near).toBe(4);
    expect(run(sim, RESPAWN_TIME - 0.5)).toEqual([]);
    expect(sim.heroId).toBe(-1);
    expect(run(sim, 1)).toEqual([HERO_UP]);
    const i = sim.heroId;
    expect(i).toBeGreaterThanOrEqual(0);
    expect(sim.uKind[i]).toBe(UNIT_HERO);
    expect(sim.hero.mech).toBe(i);
    expect(sim.uHp[i]).toBe(sim.heroMaxHp(i));
    const hq = sim.teams[0].hq;
    expect(Math.hypot(sim.uX[i] - sim.buildingX(hq), sim.uZ[i] - sim.buildingZ(hq))).toBeLessThan(80);
    /* The realm and the arts are the body's, not the machine's: they are kept. */
    expect(sim.hero.realm).toBe(1);
  });

  it('驾驶员倒下而机甲还在：主角改由机甲远程接管，不进入重生', () => {
    const { sim, hero } = field();
    const pilot = sim.spawnUnit(UNIT_FOOT, 0, MID + 30, MID);
    sim.setHero(pilot);
    hit(sim, pilot, 1e9);
    expect(run(sim, 0.1)).toEqual([HERO_REMOTE]);
    expect(sim.heroId).toBe(hero);
    expect(sim.hero.respawn).toBe(0);
    expect(sim.hero.husks[0]).toBe(3);
  });

  it('机甲在驾驶员下车时被毁，它的编号被别的单位占用后也不会被当成机甲', () => {
    const { sim, hero } = field();
    const pilot = sim.spawnUnit(UNIT_FOOT, 0, MID + 30, MID);
    sim.setHero(pilot);
    hit(sim, hero, 1e9);
    run(sim, 0.1);
    expect(sim.hero.mech).toBe(-1);
    const other = sim.spawnUnit(UNIT_FOOT, 0, MID - 30, MID);
    expect(other).toBe(hero);
    hit(sim, pilot, 1e9);
    expect(run(sim, 0.1)).toEqual([HERO_DOWN]);
    expect(sim.heroId).toBe(-1);
  });

  it('脱离战斗一段时间后主角慢慢回血，挨打就重新计时', () => {
    const { sim, hero } = field();
    const max = sim.heroMaxHp(hero);
    hit(sim, hero, max * 0.5);
    const low = sim.uHp[hero];
    run(sim, REGEN_DELAY - 0.5);
    expect(sim.uHp[hero]).toBe(low);
    run(sim, 2);
    const healed = sim.uHp[hero] - low;
    expect(healed).toBeGreaterThan(max * REGEN_RATE * 1.2);
    expect(healed).toBeLessThan(max * REGEN_RATE * 1.8);
    hit(sim, hero, 1);
    const again = sim.uHp[hero];
    run(sim, REGEN_DELAY - 0.5);
    expect(sim.uHp[hero]).toBe(again);
    run(sim, 60);
    expect(sim.uHp[hero]).toBe(max);
  });

  it('重生到一半存档再读回来，之后完全相同；旧版存档读进来时机甲就是主角所在的单位', () => {
    const { sim, hero } = field();
    hit(sim, hero, 1e9);
    run(sim, 4);
    const saved = JSON.parse(JSON.stringify(sim.snapshot())) as SimSnapshot;
    const copy = new Sim(11, false);
    copy.restore(saved);
    expect(copy.hash()).toBe(sim.hash());
    run(sim, 10);
    run(copy, 10);
    expect(copy.heroId).toBe(sim.heroId);
    expect(copy.hash()).toBe(sim.hash());

    const old = JSON.parse(JSON.stringify(new Sim(12, false).snapshot())) as SimSnapshot;
    old.version = 10;
    const body = old.body as unknown as Record<string, unknown>;
    delete body.mech;
    delete body.respawn;
    delete body.hurtAt;
    const loaded = new Sim(12, false);
    loaded.hero.mech = 99;
    loaded.restore(old);
    expect(loaded.hero.mech).toBe(loaded.heroId);
    expect(loaded.hero.respawn).toBe(0);
  });
});
