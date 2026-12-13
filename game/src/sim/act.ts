/**
 * The goals of the first act (docs/01 §2, docs/02 §10.2). They are read off the state of the battle
 * rather than kept as a sequence of steps: any of them may be reached in any order, except that the
 * well cannot be lit before the hero has cleared a nest, broken through and lifted the blockade of the
 * still well, which is what makes the player learn the loop of clearing, smelting and growing before
 * the finale.
 */
export const OBJ_NEST = 0;
export const OBJ_REALM = 1;
export const OBJ_BLOCKADE = 2;
export const OBJ_WELL = 3;
export const OBJ_BOSS = 4;
export const OBJ_COUNT = 5;

export const ACT_NAME = '第一幕 · 夺回';

export interface Objective {
  label: string;
  /** What the player is told when they point at it. */
  hint: string;
}

export const OBJECTIVES: Objective[] = [
  { label: '清剿一座晶巢', hint: '晶巢在据点外围，由近及远；摧毁它会留下一具星骸' },
  { label: '铸身突破到熔炉境', hint: '熔炼星骸攒进化点，三重修满后用三具一阶星骸突破' },
  { label: '解除静井的封锁', hint: '走到静井核心旁按 C 说服岑寂（需要熔炉境），或者把静井的核心拆掉' },
  { label: '点燃地脉井主井', hint: '主角走到主井的光环里按 L' },
  { label: '击杀霜脊', hint: '它盘踞在主井里，井点燃后才会醒来' },
];
