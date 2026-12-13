import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../../src/engine/loop';
import { CELL, DMG_KINETIC, TEAM_BEAST, UNIT_BEAST_FIRST, UNIT_DEFS, UNIT_FOOT } from '../../src/sim/defs';
import {
  CORE_SENSE,
  FOOT_REGEN,
  FOOT_RUN,
  FOOT_RUN_MIN,
  FOOT_STAMINA,
  GLIDE_SPEED,
  JUMP_COST,
  JUMP_HEIGHT,
  JUMP_TIME,
  jumpHeight,
  REALM_GLIDE,
  REALM_SOAR,
  REALM_STAR,
  SOAR_MAX,
  SOAR_SAFE,
} from '../../src/sim/hero';
import { Sim, type SimSnapshot } from '../../src/sim/sim';

/** Somewhere in the middle of the map, far from both bases. */
const MID = 2000;
const WALK = UNIT_DEFS[UNIT_FOOT].speed;

/** Run the battle for a while. */
function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * SIM_HZ);
  for (let i = 0; i < n; i++) sim.stepOnce();
}

/** The pilot alone on open ground, with the machine parked well away from it. */
function walker(): { sim: Sim; pilot: number } {
  const sim = new Sim(11, false);
  const mech = sim.heroId;
  sim.husks.clear();
  sim.uX[mech] = MID - 60;
  sim.uZ[mech] = MID;
  sim.uDestX[mech] = MID - 60;
  sim.uDestZ[mech] = MID;
  sim.uCd[mech] = 1e9;
  /* Nothing but what the test puts in the way. */
  sim.grid.reset();
  const pilot = sim.spawnUnit(UNIT_FOOT, 0, MID + 2, MID + 4);
  sim.setHero(pilot);
  return { sim, pilot };
}

describe('the pilot on foot', () => {
  it('has a body of its own: 400 health, not the machine\'s', () => {
    expect(UNIT_DEFS[UNIT_FOOT].hp).toBe(400);
    const { sim, pilot } = walker();
    expect(sim.uHp[pilot]).toBe(400);
  });

  it('runs while it has breath, faster than it walks, and stops when the breath is gone', () => {
    const { sim, pilot } = walker();
    const x0 = sim.uX[pilot];
    sim.heroControl(1, 0, 1, 0, false, 0, true, false);
    run(sim, 1);
    expect(sim.uX[pilot] - x0).toBeGreaterThan(WALK * 1.5);
    expect(sim.hero.stamina).toBeCloseTo(FOOT_STAMINA - 1, 1);

    /* Out of breath: holding the key on, it walks until it has enough to run again. */
    run(sim, FOOT_STAMINA);
    expect(sim.hero.stamina).toBeLessThan(FOOT_RUN_MIN);
    const x1 = sim.uX[pilot];
    run(sim, 0.5);
    expect(sim.uX[pilot] - x1).toBeLessThan(WALK * 1.2);
    expect(sim.hero.stamina).toBeGreaterThan(0);

    /* Standing still, the breath comes back. */
    sim.heroControl(0, 0, 1, 0, false, 0, false, false);
    const before = sim.hero.stamina;
    run(sim, 1);
    expect(sim.hero.stamina).toBeCloseTo(before + FOOT_REGEN, 1);
    run(sim, 20);
    expect(sim.hero.stamina).toBe(FOOT_STAMINA);
  });

  it('walks at its own pace when it is not running, and a run is FOOT_RUN times that', () => {
    const walked = walker();
    const ran = walker();
    walked.sim.heroControl(1, 0, 1, 0, false);
    ran.sim.heroControl(1, 0, 1, 0, false, 0, true, false);
    run(walked.sim, 1);
    run(ran.sim, 1);
    const walk = walked.sim.uX[walked.pilot] - MID - 2;
    expect(walk).toBeGreaterThan(WALK * 0.5);
    expect(walk).toBeLessThan(WALK * 1.2);
    expect((ran.sim.uX[ran.pilot] - MID - 2) / walk).toBeCloseTo(FOOT_RUN, 1);
    expect(walked.sim.hero.stamina).toBe(FOOT_STAMINA);
  });

  it('jumps: it costs breath, it rises and falls in an arc, and it lands again', () => {
    expect(jumpHeight(0)).toBe(0);
    expect(jumpHeight(JUMP_TIME)).toBe(0);
    expect(jumpHeight(JUMP_TIME / 2)).toBeCloseTo(JUMP_HEIGHT, 5);

    const { sim } = walker();
    sim.heroControl(1, 0, 1, 0, false, 0, false, true);
    run(sim, 1 / SIM_HZ);
    expect(sim.hero.air).toBeCloseTo(JUMP_TIME, 5);
    expect(sim.hero.stamina).toBeCloseTo(FOOT_STAMINA - JUMP_COST, 1);
    run(sim, JUMP_TIME);
    expect(sim.hero.air).toBe(0);
  });

  it('is refused a jump it has no breath for, and does not jump later on its own', () => {
    const { sim } = walker();
    sim.hero.stamina = JUMP_COST - 0.1;
    sim.heroControl(1, 0, 1, 0, false, 0, false, true);
    run(sim, 2);
    expect(sim.hero.air).toBe(0);
  });

  it('walks around what is low, and jumps over it', () => {
    const { sim, pilot } = walker();
    const lane = Math.floor(sim.uZ[pilot] / CELL);
    const wall = Math.floor(sim.uX[pilot] / CELL) + 1;
    sim.grid.setCell(wall, lane, true, true);

    sim.heroControl(1, 0, 1, 0, false);
    run(sim, 2);
    expect(sim.uX[pilot]).toBeLessThan(wall * CELL);

    sim.heroControl(1, 0, 1, 0, false, 0, true, true);
    run(sim, 1.5);
    expect(sim.uX[pilot]).toBeGreaterThan((wall + 1) * CELL);
    expect(sim.grid.isBlockedAt(sim.uX[pilot], sim.uZ[pilot])).toBe(false);
  });

  it('cannot jump over a rock or a building', () => {
    const { sim, pilot } = walker();
    const lane = Math.floor(sim.uZ[pilot] / CELL);
    const wall = Math.floor(sim.uX[pilot] / CELL) + 1;
    sim.grid.setCell(wall, lane, true, false);

    sim.heroControl(1, 0, 1, 0, false);
    run(sim, 2);
    sim.heroControl(1, 0, 1, 0, false, 0, true, true);
    run(sim, 1.5);
    expect(sim.uX[pilot]).toBeLessThan(wall * CELL);
  });

  it('keeps its breath and its jump in a save, and an old save gets both back in full', () => {
    const { sim } = walker();
    sim.heroControl(1, 0, 1, 0, false, 0, true, true);
    run(sim, 0.5);
    const saved = JSON.parse(JSON.stringify(sim.snapshot())) as SimSnapshot;
    expect(saved.version).toBe(17);
    expect(saved.body.stamina).toBeLessThan(FOOT_STAMINA);
    expect(saved.body.air).toBeGreaterThan(0);

    const other = new Sim(11, false);
    other.restore(saved);
    expect(other.hero.stamina).toBe(saved.body.stamina);
    expect(other.hero.air).toBe(saved.body.air);

    const old = JSON.parse(JSON.stringify(saved)) as SimSnapshot;
    (old as { version: number }).version = 14;
    delete (old.body as Partial<typeof old.body>).stamina;
    delete (old.body as Partial<typeof old.body>).air;
    const third = new Sim(11, false);
    third.restore(old);
    expect(third.hero.stamina).toBe(FOOT_STAMINA);
    expect(third.hero.air).toBe(0);
  });

  it('is the same battle for the same hands', () => {
    const play = (): number => {
      const { sim } = walker();
      sim.heroControl(1, 0, 1, 0, false, 0, true, true);
      run(sim, 0.6);
      sim.heroControl(1, 0.4, 1, 0, false, 0, false, true);
      run(sim, 1.4);
      return sim.hash();
    };
    expect(play()).toBe(play());
  });
});

describe('铸身的新动词', () => {
  it('凝核境起能在空中滑翔：落得慢、走得快、耗气；熔炉境不行', () => {
    const low = walker();
    low.sim.hero.realm = 2;
    low.sim.heroControl(1, 0, 1, 0, false, 0, false, true);
    run(low.sim, 1 / SIM_HZ);
    low.sim.heroControl(1, 0, 1, 0, false, 0, false, false, true);
    run(low.sim, JUMP_TIME);
    expect(low.sim.hero.air).toBe(0);

    const high = walker();
    high.sim.hero.realm = REALM_GLIDE;
    high.sim.heroControl(1, 0, 1, 0, false, 0, false, true);
    run(high.sim, 1 / SIM_HZ);
    const x0 = high.sim.uX[high.pilot];
    const breath = high.sim.hero.stamina;
    high.sim.heroControl(1, 0, 1, 0, false, 0, false, false, true);
    run(high.sim, 2);
    expect(high.sim.hero.air).toBeGreaterThan(0);
    expect(high.sim.hero.stamina).toBeLessThan(breath - 1.5);
    expect(high.sim.uX[high.pilot] - x0).toBeGreaterThan(WALK * GLIDE_SPEED * 1.6);
    run(high.sim, 4);
    expect(high.sim.hero.air).toBe(0);
  });

  it('星躯境起按住空格凌空：升到四十米，不耗气，高过十二米时贴身的近战打不到，松开落回', () => {
    const { sim, pilot } = walker();
    sim.hero.realm = REALM_SOAR;
    sim.heroControl(0, 0, 1, 0, false, 0, false, true);
    run(sim, 1 / SIM_HZ);
    sim.heroControl(0, 0, 1, 0, false, 0, false, false, true);
    run(sim, 6);
    expect(sim.hero.soar).toBeCloseTo(SOAR_MAX, 1);
    expect(sim.hero.air).toBeCloseTo(JUMP_TIME / 2, 5);
    expect(sim.hero.stamina).toBeGreaterThan(FOOT_STAMINA - JUMP_COST);

    /* Every blow in the game goes through one function: a hit from a beast that fights at arm's length is refused while the body is high. */
    const beast = sim.spawnUnit(UNIT_BEAST_FIRST, TEAM_BEAST, sim.uX[pilot] + 4, sim.uZ[pilot]);
    expect(UNIT_DEFS[sim.uKind[beast]].range).toBeLessThan(SOAR_SAFE);
    const blow = (): void => (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(beast, pilot, 50, DMG_KINETIC);
    const hp = sim.uHp[pilot];
    blow();
    expect(sim.uHp[pilot]).toBe(hp);

    sim.heroControl(0, 0, 1, 0, false, 0, false, false, false);
    run(sim, 8);
    expect(sim.hero.soar).toBe(0);
    expect(sim.hero.air).toBe(0);

    /* On the ground the same blow lands. */
    const hp2 = sim.uHp[pilot];
    blow();
    expect(sim.uHp[pilot]).toBeLessThan(hp2);
  });

  it('凝核境起星核能感知三公里内的晶巢与据点，熔炉境不能', () => {
    const { sim, pilot } = walker();
    sim.hero.realm = 2;
    expect(sim.coreSenses(sim.uX[pilot] + 1000, sim.uZ[pilot])).toBe(false);
    sim.hero.realm = REALM_GLIDE;
    expect(sim.coreSenses(sim.uX[pilot] + 1000, sim.uZ[pilot])).toBe(true);
    expect(sim.coreSenses(sim.uX[pilot] + CORE_SENSE + 10, sim.uZ[pilot])).toBe(false);
  });

  it('铸星境能点燃或熄灭恒星：昼夜跟着变；界铸境不能', () => {
    const { sim } = walker();
    sim.hero.realm = 6;
    expect(sim.commandStar()).toBe(false);
    sim.hero.realm = REALM_STAR;
    sim.step = Math.round(0.13 * 480 * 60);
    expect(sim.nightNow()).toBeLessThan(0.05);
    expect(sim.commandStar()).toBe(true);
    expect(sim.hero.star).toBe(2);
    expect(sim.nightNow()).toBe(1);
    expect(sim.commandStar()).toBe(true);
    expect(sim.hero.star).toBe(1);
    expect(sim.nightNow()).toBe(0);
  });

  it('滑翔、凌空与掌星都进存档，旧档读回来是默认值', () => {
    const { sim } = walker();
    sim.hero.realm = REALM_STAR;
    sim.heroControl(0, 0, 1, 0, false, 0, false, true);
    run(sim, 1 / SIM_HZ);
    sim.heroControl(0, 0, 1, 0, false, 0, false, false, true);
    run(sim, 1);
    sim.commandStar();
    const saved = JSON.parse(JSON.stringify(sim.snapshot())) as SimSnapshot;
    expect(saved.body.soar).toBeGreaterThan(0);
    expect(saved.body.star).toBe(2);
    const other = new Sim(11, false);
    other.restore(saved);
    expect(other.hero.soar).toBe(saved.body.soar);
    expect(other.hero.star).toBe(2);
    const old = JSON.parse(JSON.stringify(saved)) as SimSnapshot;
    delete (old.body as Partial<typeof old.body>).soar;
    delete (old.body as Partial<typeof old.body>).star;
    const third = new Sim(11, false);
    third.restore(old);
    expect(third.hero.soar).toBe(0);
    expect(third.hero.star).toBe(0);
  });
});
