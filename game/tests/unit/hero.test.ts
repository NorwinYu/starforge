import { describe, expect, it } from 'vitest';
import {
  ARMOR_HEAVY,
  ARMOR_TABLE,
  CELL,
  DMG_ENERGY,
  RANK_ARMOR,
  UNIT_DEFS,
  UNIT_SOLDIER,
  UNIT_TANK,
} from '../../src/sim/defs';
import {
  addEp,
  armorOf,
  BREAK_COUNT,
  breakThrough,
  canBreak,
  canLearn,
  dmgMul,
  epNeeded,
  hpMul,
  huskEp,
  learnSkill,
  newHero,
  REALM_ARMOR,
  REALM_COUNT,
  REALM_DMG,
  REALM_EP,
  REALM_HP,
  REALM_NAMES,
  REALM_SIGHT,
  REALM_SPEED,
  SHIELD_CUT,
  SHIELD_RETURN,
  sightOf,
  skillCost,
  SKILL_COUNT,
  SKILL_MAX_LEVEL,
  SKILLS,
  smeltRadius,
  smeltTime,
  speedMul,
  STAGES,
  stageFull,
} from '../../src/sim/hero';
import { Sim } from '../../src/sim/sim';

const STEPS_PER_SECOND = 60;
/** Somewhere in the middle of the map, far from both bases. */
const MID = 2000;

function run(sim: Sim, seconds: number): void {
  const n = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < n; i++) {
    sim.stepOnce();
    sim.ev.clear();
  }
}

/** A fresh battle with the hero standing in the open, alone, and holding its fire. */
function duel(seed = 7): { sim: Sim; hero: number } {
  const sim = new Sim(seed, false);
  const hero = sim.heroId;
  sim.husks.clear();
  sim.uX[hero] = MID;
  sim.uZ[hero] = MID;
  sim.uDestX[hero] = MID;
  sim.uDestZ[hero] = MID;
  sim.uCd[hero] = 1e9;
  return { sim, hero };
}

describe('铸身', () => {
  it('七阶二十一重，数值只增不减', () => {
    expect(REALM_COUNT).toBe(7);
    expect(STAGES).toBe(3);
    expect(REALM_NAMES.length).toBe(REALM_COUNT + 1);
    for (const table of [REALM_EP, REALM_HP, REALM_DMG, REALM_ARMOR, REALM_SPEED, REALM_SIGHT]) {
      expect(table.length).toBe(REALM_COUNT + 1);
      for (let r = 2; r <= REALM_COUNT; r++) expect(table[r]).toBeGreaterThan(table[r - 1]);
    }
    expect(BREAK_COUNT.length).toBe(REALM_COUNT + 1);
  });

  it('进化点逐重推进，最后一重攒满后停住', () => {
    const h = newHero();
    expect(addEp(h, REALM_EP[1] - 1)).toBe(0);
    expect(h.stage).toBe(0);
    expect(addEp(h, 1)).toBe(1);
    expect(h.stage).toBe(1);
    expect(h.ep).toBe(0);
    expect(addEp(h, REALM_EP[1] * 5)).toBe(1);
    expect(h.stage).toBe(2);
    expect(stageFull(h)).toBe(true);
    expect(h.ep).toBe(REALM_EP[1]);
  });

  it('突破要付星骸，付不起就不行', () => {
    const h = newHero();
    h.stage = 2;
    h.ep = REALM_EP[1];
    expect(canBreak(h)).toBe(false);
    expect(breakThrough(h)).toBe(false);
    h.husks[0] = BREAK_COUNT[2];
    expect(canBreak(h)).toBe(true);
    expect(breakThrough(h)).toBe(true);
    expect(h.realm).toBe(2);
    expect(h.stage).toBe(0);
    expect(h.ep).toBe(0);
    expect(h.husks[0]).toBe(0);
    /* The top realm has nowhere to go. */
    h.realm = REALM_COUNT;
    h.stage = 2;
    h.ep = REALM_EP[REALM_COUNT];
    h.husks[5] = 9;
    expect(canBreak(h)).toBe(false);
  });

  it('倍率随境界与重数增长', () => {
    const h = newHero();
    expect(hpMul(h)).toBeCloseTo(1);
    expect(dmgMul(h)).toBeCloseTo(1);
    expect(armorOf(h)).toBeCloseTo(0);
    expect(speedMul(h)).toBeCloseTo(1);
    h.realm = 3;
    const early = hpMul(h);
    h.stage = 2;
    expect(hpMul(h)).toBeGreaterThan(early);
    expect(armorOf(h)).toBeCloseTo(REALM_ARMOR[3] + 0.04);
    expect(sightOf(h)).toBeGreaterThan(REALM_SIGHT[1]);
  });

  it('星术按境界解锁，用进化点升级', () => {
    const h = newHero();
    h.realm = 2;
    h.ep = skillCost(h) - 1;
    expect(canLearn(h, 0)).toBe(false);
    h.ep = skillCost(h);
    expect(canLearn(h, 0)).toBe(true);
    expect(canLearn(h, 3)).toBe(false);
    expect(learnSkill(h, 0)).toBe(true);
    expect(h.skills[0]).toBe(1);
    expect(h.ep).toBe(0);
    h.ep = 1e6;
    for (let n = 1; n < SKILL_MAX_LEVEL; n++) expect(learnSkill(h, 0)).toBe(true);
    expect(h.skills[0]).toBe(SKILL_MAX_LEVEL);
    expect(canLearn(h, 0)).toBe(false);
    expect(SKILLS.length).toBe(SKILL_COUNT);
  });

  it('突破后主角单位的生命按新境界放大', () => {
    const sim = new Sim(7, false);
    const i = sim.heroId;
    const base = UNIT_DEFS[sim.uKind[i]].hp;
    expect(sim.uHp[i]).toBeCloseTo(base);
    sim.hero.stage = 2;
    sim.hero.ep = epNeeded(sim.hero);
    sim.hero.husks[0] = BREAK_COUNT[2];
    expect(sim.breakthrough()).toBe(true);
    expect(sim.heroMaxHp(i)).toBeCloseTo(base * REALM_HP[2]);
    expect(sim.uHp[i]).toBeCloseTo(base * REALM_HP[2]);
  });

  it('主角的感知随境界扩大', () => {
    const { sim, hero } = duel();
    const x = sim.uX[hero];
    const z = sim.uZ[hero] + 300;
    run(sim, 0.3);
    expect(sim.fog[0].isVisible(x, z)).toBe(false);
    sim.hero.realm = 3;
    run(sim, 0.3);
    expect(sim.fog[0].isVisible(x, z)).toBe(true);
  });
});

describe('熔炼', () => {
  it('读条时间与收益随品阶增长', () => {
    expect(huskEp(1)).toBeLessThan(huskEp(2));
    expect(huskEp(6)).toBeGreaterThan(huskEp(5));
    expect(smeltTime(1)).toBeLessThan(smeltTime(6));
    expect(smeltRadius(1)).toBeLessThan(smeltRadius(6));
    expect(huskEp(1)).toBe(20);
  });

  it('读条满了才结算', () => {
    const { sim, hero } = duel();
    sim.dropHusk(sim.uX[hero], sim.uZ[hero], 1);
    expect(sim.startSmelt()).toBe(true);
    run(sim, smeltTime(1) - 0.2);
    expect(sim.hero.ep).toBe(0);
    run(sim, 0.4);
    expect(sim.hero.ep).toBe(huskEp(1));
    expect(sim.hero.smeltTier).toBe(0);
  });

  it('移动会打断熔炼', () => {
    const { sim, hero } = duel();
    sim.dropHusk(sim.uX[hero], sim.uZ[hero], 1);
    expect(sim.startSmelt()).toBe(true);
    run(sim, 0.5);
    sim.heroControl(1, 0, 0, 1, false);
    run(sim, 0.1);
    expect(sim.hero.smeltTier).toBe(0);
    run(sim, smeltTime(1));
    expect(sim.hero.ep).toBe(0);
  });

  it('身边没有星骸时不能开始', () => {
    const { sim, hero } = duel();
    sim.dropHusk(sim.uX[hero] + smeltRadius(1) + 4, sim.uZ[hero], 1);
    expect(sim.startSmelt()).toBe(false);
  });

  it('一次熔完半径内的全部星骸，按最高品阶读条', () => {
    const { sim, hero } = duel();
    const x = sim.uX[hero];
    const z = sim.uZ[hero];
    sim.dropHusk(x + 2, z, 1);
    sim.dropHusk(x - 2, z, 1);
    sim.dropHusk(x, z + 3, 2);
    sim.dropHusk(x + 40, z, 3);
    expect(sim.startSmelt()).toBe(true);
    expect(sim.hero.smeltTier).toBe(2);
    run(sim, smeltTime(2) + 0.2);
    /* 101 points: one stage of the first realm is 60, so the rest carries into the next. */
    expect(sim.hero.stage).toBe(1);
    expect(sim.hero.ep).toBe(2 * huskEp(1) + huskEp(2) - REALM_EP[1]);
    /* The third-tier husk was out of reach and is still lying there. */
    let left = 0;
    for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k]) left++;
    expect(left).toBe(1);
  });

  it('遗物直接给一项星术的等级', () => {
    const { sim, hero } = duel();
    sim.hero.realm = 2;
    sim.dropHusk(sim.uX[hero], sim.uZ[hero], 1, 1);
    expect(sim.startSmelt()).toBe(true);
    run(sim, smeltTime(1) + 0.2);
    expect(sim.hero.skills[0]).toBe(1);
  });
});

describe('入库', () => {
  it('把身边的星骸收成突破材料，不读条也不给进化点', () => {
    const { sim, hero } = duel();
    const x = sim.uX[hero];
    const z = sim.uZ[hero];
    sim.dropHusk(x + 2, z, 1);
    sim.dropHusk(x - 2, z, 1);
    sim.dropHusk(x, z + 3, 2);
    sim.dropHusk(x + 40, z, 1);
    expect(sim.storeHusks()).toBe(3);
    expect(sim.hero.husks[0]).toBe(2);
    expect(sim.hero.husks[1]).toBe(1);
    expect(sim.hero.ep).toBe(0);
    expect(sim.smelted).toBe(0);
    /* The one out of reach is still lying there. */
    let left = 0;
    for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k]) left++;
    expect(left).toBe(1);
  });

  it('身边没有星骸时什么也收不到', () => {
    const { sim, hero } = duel();
    sim.dropHusk(sim.uX[hero] + smeltRadius(1) + 4, sim.uZ[hero], 1);
    expect(sim.storeHusks()).toBe(0);
  });

  it('熔炼攒满三重、入库攒够材料，突破就走得通', () => {
    const { sim, hero } = duel();
    const x = sim.uX[hero];
    const z = sim.uZ[hero];
    /* Nine first-tier husks are 180 points: three stages of the first realm. */
    for (let n = 0; n < 9; n++) {
      sim.dropHusk(x + 1, z, 1);
      expect(sim.startSmelt()).toBe(true);
      run(sim, smeltTime(1) + 0.2);
    }
    expect(stageFull(sim.hero)).toBe(true);
    expect(sim.breakthrough()).toBe(false);
    /* And three more, kept whole, are what the breakthrough is paid with. */
    for (let n = 0; n < BREAK_COUNT[2]; n++) sim.dropHusk(x + 1, z, 1);
    expect(sim.storeHusks()).toBe(BREAK_COUNT[2]);
    expect(sim.breakthrough()).toBe(true);
    expect(sim.hero.realm).toBe(2);
    expect(sim.hero.husks[0]).toBe(0);
    expect(sim.uHp[hero]).toBeCloseTo(UNIT_DEFS[sim.uKind[hero]].hp * REALM_HP[2]);
  });

  it('入库与存档一起恢复', () => {
    const a = duel();
    a.sim.dropHusk(a.sim.uX[a.hero], a.sim.uZ[a.hero], 1);
    a.sim.dropHusk(a.sim.uX[a.hero], a.sim.uZ[a.hero], 3);
    expect(a.sim.storeHusks()).toBe(2);
    const saved = JSON.parse(JSON.stringify(a.sim.snapshot()));
    const b = new Sim(7, false);
    b.restore(saved);
    expect(b.hero.husks[0]).toBe(1);
    expect(b.hero.husks[2]).toBe(1);
    expect(b.hash()).toBe(a.sim.hash());
  });
});

describe('星术', () => {
  it('没学会不能放，冷却中不能放', () => {
    const { sim } = duel();
    sim.hero.realm = 2;
    expect(sim.castSkill(0, 0, 0)).toBe(false);
    sim.hero.skills[0] = 1;
    expect(sim.castSkill(0, 0, 0)).toBe(true);
    expect(sim.castSkill(0, 0, 0)).toBe(false);
    run(sim, SKILLS[0].cd + 0.2);
    expect(sim.castSkill(0, 0, 0)).toBe(true);
  });

  it('裂空斩只打前方扇形，伤害按境界放大', () => {
    const { sim, hero } = duel();
    sim.hero.realm = 2;
    sim.hero.skills[0] = 1;
    sim.uAimX[hero] = 1;
    sim.uAimZ[hero] = 0;
    const x = sim.uX[hero];
    const z = sim.uZ[hero];
    const front = sim.spawnUnit(UNIT_TANK, 1, x + 8, z);
    const side = sim.spawnUnit(UNIT_TANK, 1, x, z + 8);
    const behind = sim.spawnUnit(UNIT_TANK, 1, x - 8, z);
    run(sim, 0.3);
    const hpFront = sim.uHp[front];
    const hpSide = sim.uHp[side];
    const hpBehind = sim.uHp[behind];
    expect(sim.castSkill(0, 0, 0)).toBe(true);
    const expected =
      UNIT_DEFS[sim.uKind[hero]].dmg * SKILLS[0].mul * dmgMul(sim.hero) * ARMOR_TABLE[ARMOR_HEAVY * 3 + DMG_ENERGY] * RANK_ARMOR[0];
    expect(hpFront - sim.uHp[front]).toBeCloseTo(expected, 3);
    expect(sim.uHp[side]).toBe(hpSide);
    expect(sim.uHp[behind]).toBe(hpBehind);
  });

  it('陨星击先瞄准，过一会儿才落下', () => {
    const { sim } = duel();
    sim.hero.realm = 3;
    sim.hero.skills[2] = 1;
    const foe = sim.spawnUnit(UNIT_TANK, 1, MID + 40, MID);
    run(sim, 0.3);
    const before = sim.uHp[foe];
    expect(sim.castSkill(2, MID + 40, MID)).toBe(true);
    run(sim, SKILLS[2].time - 0.5);
    expect(sim.uHp[foe]).toBe(before);
    run(sim, 1);
    expect(sim.uHp[foe]).toBeLessThan(before);
  });

  it('星罡减伤并把伤害反弹给攻击者', () => {
    const fight = (shield: boolean): { hero: number; foe: number } => {
      const { sim, hero } = duel(9);
      sim.hero.realm = 2;
      const foe = sim.spawnUnit(UNIT_SOLDIER, 1, MID + 10, MID);
      if (shield) {
        sim.hero.skills[1] = 1;
        expect(sim.castSkill(1, 0, 0)).toBe(true);
      }
      run(sim, 3);
      return { hero: sim.uHp[hero], foe: sim.uHp[foe] };
    };
    const plain = fight(false);
    const shielded = fight(true);
    expect(shielded.hero).toBeGreaterThan(plain.hero);
    expect(shielded.foe).toBeLessThan(plain.foe);
    expect(SHIELD_CUT).toBeGreaterThan(0);
    expect(SHIELD_RETURN).toBeGreaterThan(0);
  });

  it('瞬步把主角送到落点附近，不落在障碍里', () => {
    const { sim, hero } = duel();
    sim.hero.realm = 4;
    sim.hero.skills[4] = 1;
    const x0 = sim.uX[hero];
    const z0 = sim.uZ[hero];
    expect(sim.castSkill(4, x0 + 500, z0)).toBe(true);
    const d = Math.hypot(sim.uX[hero] - x0, sim.uZ[hero] - z0);
    expect(d).toBeGreaterThan(SKILLS[4].radius * 0.5);
    expect(d).toBeLessThanOrEqual(SKILLS[4].radius + CELL);
    expect(sim.grid.isBlockedAt(sim.uX[hero], sim.uZ[hero])).toBe(false);
  });

  it('熔流回复生命，并直接熔炼周围的星骸', () => {
    const { sim, hero } = duel();
    sim.hero.realm = 3;
    sim.hero.skills[3] = 1;
    sim.uHp[hero] = 100;
    sim.dropHusk(sim.uX[hero] + 12, sim.uZ[hero], 2);
    expect(sim.castSkill(3, 0, 0)).toBe(true);
    run(sim, SKILLS[3].time + 0.3);
    expect(sim.uHp[hero]).toBeGreaterThan(100 + sim.heroMaxHp(hero) * 0.2);
    let left = 0;
    for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k]) left++;
    expect(left).toBe(0);
    expect(sim.hero.ep).toBe(huskEp(2));
  });

  it('熄星只打半径之内', () => {
    const { sim } = duel();
    sim.hero.realm = 6;
    sim.hero.skills[5] = 1;
    const near = sim.spawnUnit(UNIT_TANK, 1, MID + 60, MID);
    const far = sim.spawnUnit(UNIT_TANK, 1, MID + SKILLS[5].radius + 40, MID);
    run(sim, 0.3);
    const hpNear = sim.uHp[near];
    const hpFar = sim.uHp[far];
    expect(sim.castSkill(5, 0, 0)).toBe(true);
    expect(sim.uHp[near]).toBeLessThan(hpNear);
    expect(sim.uHp[far]).toBe(hpFar);
  });
});

describe('存档', () => {
  it('铸身、星骸与星术读档后一致，并且继续走同一条路', () => {
    const a = new Sim(11, false);
    const hero = a.heroId;
    a.dropHusk(a.uX[hero] + 2, a.uZ[hero], 2);
    expect(a.startSmelt()).toBe(true);
    run(a, smeltTime(2) + 0.5);
    const snap = a.snapshot();
    const b = new Sim(11, false);
    b.restore(snap);
    expect(b.hero.realm).toBe(a.hero.realm);
    expect(b.hero.stage).toBe(a.hero.stage);
    expect(b.hero.ep).toBe(a.hero.ep);
    expect(b.husks.high).toBe(a.husks.high);
    expect(b.hash()).toBe(a.hash());
    run(a, 2);
    run(b, 2);
    expect(b.hash()).toBe(a.hash());
  });
});
