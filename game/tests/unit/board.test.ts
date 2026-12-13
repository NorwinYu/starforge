import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import {
  DMG_ENERGY,
  UNIT_DEFS,
  UNIT_FIGHTER,
  UNIT_FOOT,
  UNIT_FRIGATE,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import { Sim, type SimSnapshot } from '../../src/sim/sim';

/** Somewhere in the middle of the map, far from both bases. */
const MID = 2000;

/** Run the battle for a while. */
function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * SIM_HZ);
  for (let i = 0; i < n; i++) sim.stepOnce();
}

/** A blow from nowhere, as a beast's would land. */
function hit(sim: Sim, target: number, amount: number): void {
  (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, target, amount, DMG_ENERGY);
}

/** A battle with the hero standing alone in the open, and a machine of the team beside it. */
function field(kind: number, wounded: number): { sim: Sim; mech: number; pilot: number; machine: number } {
  const sim = new Sim(11, false);
  const mech = sim.heroId;
  sim.husks.clear();
  sim.uX[mech] = MID - 60;
  sim.uZ[mech] = MID;
  sim.uDestX[mech] = MID - 60;
  sim.uDestZ[mech] = MID;
  sim.uCd[mech] = 1e9;
  const pilot = sim.spawnUnit(UNIT_FOOT, 0, MID, MID);
  const machine = sim.spawnUnit(kind, 0, MID + 12, MID);
  sim.uHp[machine] = UNIT_DEFS[kind].hp * wounded;
  sim.setHero(pilot);
  return { sim, mech, pilot, machine };
}

describe('坐进任意载具', () => {
  it('坦克与战机：坐进去时伤口按比例带到新载具，出来时按比例还回去', () => {
    for (const kind of [UNIT_TANK, UNIT_FIGHTER]) {
      const { sim, pilot, machine } = field(kind, 0.5);
      sim.setHero(machine);
      expect(sim.heroId).toBe(machine);
      expect(sim.uHp[machine] / sim.heroMaxHp(machine)).toBeCloseTo(0.5, 5);
      sim.setHero(pilot);
      expect(sim.uHp[machine] / UNIT_DEFS[kind].hp).toBeCloseTo(0.5, 5);
    }
  });

  it('只有己方的载具和飞行器能坐：步兵、轨道舰和别人的单位都不行', () => {
    const { sim, machine, pilot } = field(UNIT_TANK, 1);
    expect(sim.canBoard(machine)).toBe(true);
    expect(sim.canBoard(pilot)).toBe(false);
    expect(sim.canBoard(sim.heroId)).toBe(false);
    const soldier = sim.spawnUnit(UNIT_SOLDIER, 0, MID + 30, MID);
    expect(sim.canBoard(soldier)).toBe(false);
    const frigate = sim.spawnUnit(UNIT_FRIGATE, 0, MID - 90, MID);
    expect(sim.canBoard(frigate)).toBe(false);
    const theirs = sim.spawnUnit(UNIT_TANK, 1, MID + 60, MID);
    expect(sim.canBoard(theirs)).toBe(false);
    expect(sim.canBoard(-1)).toBe(false);
  });

  it('开着的载具被打爆：驾驶员被弹到旁边步行，不算倒下，星骸还在身上', () => {
    const { sim, mech, machine } = field(UNIT_TANK, 1);
    sim.setHero(machine);
    sim.hero.husks[0] = 2;
    hit(sim, machine, 1e9);
    const out = sim.heroId;
    expect(out).toBeGreaterThanOrEqual(0);
    expect(sim.uAlive[out]).toBe(1);
    expect(sim.uKind[out]).toBe(UNIT_FOOT);
    expect(sim.uHp[out]).toBeCloseTo(sim.heroMaxHp(out) * 0.6, 3);
    expect(Math.hypot(sim.uX[out] - MID - 12, sim.uZ[out] - MID)).toBeLessThan(20);
    expect(sim.hero.respawn).toBe(0);
    expect(sim.hero.husks[0]).toBe(2);
    /* The command machine is untouched, and the pilot goes on from where it was thrown out. */
    expect(sim.hero.mech).toBe(mech);
    run(sim, 0.5);
    expect(sim.heroId).toBe(out);
  });

  it('指挥机甲被打爆仍然算倒下：主角在据点核心重生', () => {
    const sim = new Sim(11, false);
    const mech = sim.heroId;
    hit(sim, mech, 1e9);
    run(sim, 0.1);
    expect(sim.heroId).toBe(-1);
    expect(sim.hero.respawn).toBeGreaterThan(0);
  });

  it('飞行器：空格上升、C 下降，高度夹在最低与最高之间', () => {
    const { sim, machine } = field(UNIT_FIGHTER, 1);
    sim.setHero(machine);
    const start = sim.uAlt[machine];
    expect(start).toBeGreaterThan(0);
    sim.heroControl(0, 0, 1, 0, false, 1);
    run(sim, 1);
    const up = sim.uAlt[machine];
    expect(up).toBeGreaterThan(start + 10);
    sim.heroControl(0, 0, 1, 0, false, 1);
    run(sim, 20);
    expect(sim.uAlt[machine]).toBe(160);
    sim.heroControl(0, 0, 1, 0, false, -1);
    run(sim, 20);
    expect(sim.uAlt[machine]).toBe(8);
    /* Handed back to the command layer, nothing climbs any more. */
    sim.heroControl(0, 0, 1, 0, false, 1);
    sim.releaseHero();
    run(sim, 1);
    expect(sim.uAlt[machine]).toBe(8);
  });

  it('地面载具不理会升降', () => {
    const { sim, machine } = field(UNIT_TANK, 1);
    sim.setHero(machine);
    sim.heroControl(0, 0, 1, 0, false, 1);
    run(sim, 1);
    expect(sim.uAlt[machine]).toBe(0);
  });

  it('存档读回来：主角还坐在同一辆载具里，指挥机甲也还是原来那台，之后完全相同', () => {
    const { sim, mech, machine } = field(UNIT_TANK, 0.5);
    sim.setHero(machine);
    run(sim, 0.5);
    const saved = JSON.parse(JSON.stringify(sim.snapshot())) as SimSnapshot;
    const copy = new Sim(11, false);
    copy.restore(saved);
    expect(copy.heroId).toBe(machine);
    expect(copy.uKind[machine]).toBe(UNIT_TANK);
    expect(copy.hero.mech).toBe(mech);
    expect(copy.hash()).toBe(sim.hash());
    run(sim, 2);
    run(copy, 2);
    expect(copy.heroId).toBe(sim.heroId);
    expect(copy.hash()).toBe(sim.hash());
  });
});
