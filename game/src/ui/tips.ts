import { FAMILIES, cssColorOf, familyOf } from '../data/buildings';
import { KNOWLEDGE, buildingIcon, unitIcon, type Icon } from './icons';
import {
  ARMOR_NAMES,
  BUILDING_DEFS,
  BUILDING_LAB,
  BUILDING_SILO,
  DMG_NAMES,
  HITS_AIR,
  HITS_GROUND,
  HITS_ORBIT,
  LAYER_AIR,
  LAYER_ORBIT,
  STRONGHOLD_NAMES,
  TEAM_HUMAN,
  TECH_COST,
  TECH_ERA,
  TECH_NEEDS,
  TECH_RARE,
  TECH_TIME,
  UNIT_DEFS,
} from '../sim/defs';
import { LINK_INFO, LINK_WANTS, RADIUS_INFO } from '../sim/links';
import { QUEUE_MAX, type Sim } from '../sim/sim';
import { ERA_NAMES, TECH_INFO, needsMet, techEffect } from '../sim/tech';

/*
 * What the card under the pointer says (docs/02 §8.9). Every figure is read from the simulation's own
 * numbers, and for a building on the field from what that building is doing now, so the card can never
 * drift from the rules. The interface only draws what it is given.
 */

/** What a card is about: a build button, a technology, a unit to train, or a building standing on the field. */
export type TipSource =
  | { what: 'building'; kind: number }
  | { what: 'tech'; id: number }
  | { what: 'unit'; kind: number }
  | { what: 'field'; k: number };

export interface TipCard {
  title: string;
  /** The drawing on the badge, the colour of its family, and the family, layer or era it belongs to. */
  icon: Icon;
  color: string;
  tag: string;
  /** Figures, as label and value. */
  rows: Array<[string, string]>;
  /** Lines under the figures: links, what it reaches over, what it is doing now. */
  notes: string[];
  /** What stands in the way, when the player cannot have it yet; empty when nothing does. */
  locked: string;
}

const LAYER_NAMES = ['地面', '空中', '轨道'];
const LAYER_COLORS = ['#c9d4de', '#7fd0f0', '#b79cf0'];

/** A number as it is written on a card: whole when it is whole, otherwise one or two decimals. */
function num(v: number, places = 1): string {
  return Math.abs(v - Math.round(v)) < 0.005 ? String(Math.round(v)) : v.toFixed(places);
}

function hitsName(hits: number): string {
  const parts: string[] = [];
  if ((hits & HITS_GROUND) !== 0) parts.push('地面');
  if ((hits & HITS_AIR) !== 0) parts.push('空中');
  if ((hits & HITS_ORBIT) !== 0) parts.push('轨道');
  return parts.join('、');
}

function costOf(cost: number, rare: number): string {
  return cost + ' 矿物' + (rare > 0 ? ' + ' + rare + ' 稀有' : '');
}

/** The card for a source, or null when there is nothing to say (the building has gone). */
export function tipCard(src: TipSource, sim: Sim): TipCard | null {
  switch (src.what) {
    case 'building':
      return buildingCard(src.kind, sim, -1);
    case 'field':
      return sim.bAlive[src.k] === 1 ? buildingCard(sim.bKind[src.k], sim, src.k) : null;
    case 'tech':
      return techCard(src.id, sim);
    case 'unit':
      return unitCard(src.kind, sim);
  }
}

function buildingCard(kind: number, sim: Sim, k: number): TipCard {
  const def = BUILDING_DEFS[kind];
  /* A building on the field that is finished: its figures are what it does now. */
  const live = k >= 0 && sim.bProgress[k] >= 1;
  const rows: Array<[string, string]> = [];
  const notes: string[] = [];

  rows.push(['花费', costOf(def.cost, def.rare)]);
  rows.push(['建造', def.time + ' 秒 · 生命 ' + def.hp + ' · ' + ARMOR_NAMES[def.armor]]);
  const power = live ? sim.powerOf(k) : def.power;
  if (power !== 0) rows.push(['电力', power > 0 ? '产出 +' + num(power) : '消耗 ' + num(-power)]);
  const income = live ? sim.incomeOf(k) : def.income;
  if (income !== 0 || def.rareIncome !== 0) {
    let v = (income > 0 ? '+' : '') + num(income) + ' 矿物/秒';
    if (def.rareIncome !== 0) v += ' · ' + (def.rareIncome > 0 ? '+' : '') + num(def.rareIncome) + ' 稀有/秒';
    rows.push(['收入', v]);
  }
  if (def.pop > 0) rows.push(['人口', '+' + def.pop]);
  if (def.cap > 0) rows.push(['矿物上限', '+' + def.cap]);
  if (def.buffer > 0) rows.push(['储能', def.buffer + ' 电力']);
  if (def.shield > 0) rows.push(['护盾', def.shield + ' 米']);
  if (def.dmg > 0) {
    const dmg = live ? sim.buildingDamage(k) : def.dmg;
    const reload = live ? sim.buildingReload(k) : def.reload;
    const range = live ? sim.buildingRange(k) : def.range;
    rows.push(['武器', num(dmg) + ' ' + DMG_NAMES[def.dmgType] + ' · 每 ' + num(reload, 2) + ' 秒']);
    rows.push(['射程', Math.round(range) + ' 米 · 可打 ' + hitsName(def.hits)]);
    rows.push(['视野', def.sight + ' 米']);
  }
  if (def.trains.length > 0) rows.push(['训练', def.trains.map((u) => UNIT_DEFS[u].label).join('、')]);
  const research = live ? sim.researchOf(k) : def.research;
  if (research !== 0) rows.push(['研究', '+' + num(research, 2)]);

  let locked = '';
  if (k >= 0) {
    const team = sim.bTeam[k];
    if (team >= TEAM_HUMAN) notes.push('星兽的巢');
    else if (team !== 0) notes.push(STRONGHOLD_NAMES[team] + ' 的建筑');
    const hp = Math.ceil(sim.bHp[k]);
    if (hp < def.hp) notes.push('生命 ' + hp + ' / ' + def.hp);
    if (!live) notes.push('建造中 ' + Math.floor(sim.bProgress[k] * 100) + '%');
    if (live && kind === BUILDING_SILO) {
      notes.push(sim.bCd[k] <= 0 ? '已充能：按 K 指定落点' : '充能中：还要 ' + Math.ceil(sim.bCd[k]) + ' 秒');
    }
    if (live && sim.bQueue[k] > 0) {
      /* Every kind in the queue, first one first; the same kind twice is named once. */
      const names: string[] = [];
      for (let j = 0; j < sim.bQueue[k]; j++) {
        const label = UNIT_DEFS[sim.bQueueKinds[k * QUEUE_MAX + j]].label;
        if (!names.includes(label)) names.push(label);
      }
      notes.push('训练中：' + names.join('、') + '，队列 ' + sim.bQueue[k]);
    }
    if (live && def.trains.length > 0) notes.push('训练速度 ×' + num(sim.trainRateOf(k), 2));
    const f = sim.links.flags[k];
    for (const bit of LINK_WANTS[kind] ?? []) {
      const info = LINK_INFO[bit];
      notes.push(((f & bit) !== 0 ? '已联动「' : '还差「') + info.with + '」：' + info.what);
    }
  } else {
    for (const bit of LINK_WANTS[kind] ?? []) {
      const info = LINK_INFO[bit];
      notes.push('挨着「' + info.with + '」：' + info.what);
    }
    if (def.tech >= 0 && !sim.knowsTech(0, def.tech)) locked = '需要知识：' + TECH_INFO[def.tech].label;
  }
  const radius = RADIUS_INFO[kind];
  if (radius) notes.push(radius);

  return {
    title: def.label,
    icon: buildingIcon(kind),
    color: cssColorOf(kind),
    tag: FAMILIES[familyOf(kind)].name,
    rows,
    notes,
    locked,
  };
}

function unitCard(kind: number, sim: Sim): TipCard {
  const def = UNIT_DEFS[kind];
  const rows: Array<[string, string]> = [];
  const notes: string[] = [];
  rows.push(['花费', costOf(def.cost, def.rare)]);
  rows.push(['训练', def.time + ' 秒 · 生命 ' + def.hp + ' · ' + ARMOR_NAMES[def.armor]]);
  if (def.dmg > 0) {
    rows.push(['武器', def.dmg + ' ' + DMG_NAMES[def.dmgType] + ' · 每 ' + num(def.reload, 2) + ' 秒']);
    rows.push(['射程', def.range + ' 米 · 可打 ' + hitsName(def.hits)]);
  }
  rows.push(['机动', def.speed + ' 米/秒 · 视野 ' + def.sight + ' 米']);
  if (def.carry > 0) rows.push(['载员', def.carry + ' 人']);
  if (def.drop > 0) rows.push(['空投', '每 ' + def.drop + ' 秒一次']);
  if (def.layer === LAYER_AIR) notes.push('飞行器：只有对空武器打得到；停在机场旁会回血');
  else if (def.layer === LAYER_ORBIT) notes.push('轨道舰：在轨道上，地面武器打不到');
  const locked = def.tech >= 0 && !sim.knowsTech(0, def.tech) ? '需要知识：' + TECH_INFO[def.tech].label : '';
  return {
    title: def.label,
    icon: unitIcon(kind),
    color: LAYER_COLORS[def.layer],
    tag: LAYER_NAMES[def.layer],
    rows,
    notes,
    locked,
  };
}

function techCard(id: number, sim: Sim): TipCard {
  const info = TECH_INFO[id];
  const st = sim.teams[0];
  const rows: Array<[string, string]> = [];
  const notes: string[] = [];
  rows.push(['花费', costOf(TECH_COST[id], TECH_RARE[id])]);
  rows.push(['研究', TECH_TIME[id] + ' 秒']);
  rows.push(['解锁', info.unlocks]);
  const effect = techEffect(id);
  if (effect) notes.push('战场效果：' + effect);
  if (info.needsBuilding >= 0) notes.push('需要建成：' + BUILDING_DEFS[info.needsBuilding].label);
  const needs = TECH_NEEDS[id];
  if (needs.length > 0) notes.push('先修知识：' + needs.map((n) => TECH_INFO[n].label).join('、'));

  let locked = '';
  if (sim.knowsTech(0, id)) notes.push('已掌握');
  else if (st.researching === id) {
    notes.push('研究中 ' + Math.floor(Math.min(1, st.researchProgress / TECH_TIME[id]) * 100) + '%');
  } else if (sim.canResearch(0, id)) notes.push('可以研究');
  else {
    const why: string[] = [];
    if (!sim.coreOnline) why.push('据点核心离线');
    if (st.researching >= 0) why.push('正在研究「' + TECH_INFO[st.researching].label + '」（一次一项）');
    if (sim.hasBuilding(0, BUILDING_LAB) < 0) why.push('需要研习所');
    if (!needsMet(sim.tech[0], id)) why.push('先修知识未掌握');
    if (info.needsBuilding >= 0 && sim.hasBuilding(0, info.needsBuilding) < 0) {
      why.push('还没有' + BUILDING_DEFS[info.needsBuilding].label);
    }
    if (st.minerals < TECH_COST[id]) why.push('矿物不足');
    if (st.rare < TECH_RARE[id]) why.push('稀有元素不足');
    locked = '还不能研究：' + (why.length > 0 ? why.join('；') : '条件未满足');
  }

  return {
    title: info.label,
    icon: KNOWLEDGE,
    color: '#b07cf0',
    tag: '时代' + ERA_NAMES[TECH_ERA[id]],
    rows,
    notes,
    locked,
  };
}
