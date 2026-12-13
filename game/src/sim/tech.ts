import {
  BUILDING_COMPUTE,
  RARE_YIELD_BONUS,
  TECH_AA,
  TECH_AIRFIELD,
  TECH_ALLOY,
  TECH_ARTILLERY,
  TECH_COMMAND,
  TECH_COMMS,
  TECH_COUNT,
  TECH_DROPMECH,
  TECH_FUSION,
  TECH_GEOLOGY,
  TECH_GRID,
  TECH_HEAVY,
  TECH_LIGHTMECH,
  TECH_LOGISTICS,
  TECH_MARKSMAN,
  TECH_NEEDS,
  TECH_RAILGUN,
  TECH_SHIELD,
  TECH_SILO,
  TECH_SOLAR,
} from './defs';
import {
  SILO_CHARGE,
  TECHFX_AA_DAMAGE,
  TECHFX_AIR_DAMAGE,
  TECHFX_ARTILLERY_RANGE,
  TECHFX_COMMAND_XP,
  TECHFX_COMMS_SIGHT,
  TECHFX_FUSION_MEND,
  TECHFX_GEOLOGY_MINE,
  TECHFX_GRID_POWER,
  TECHFX_HEAVY_ARMOR,
  TECHFX_LIGHTMECH_SPEED,
  TECHFX_LOGISTICS_CAP,
  TECHFX_LOGISTICS_TRAIN,
  TECHFX_MARKSMAN_RANGE,
  TECHFX_MARKSMAN_TURRET,
  TECHFX_RAILGUN_DAMAGE,
  TECHFX_SHIELD_ARMOR,
  TECHFX_SOLAR_CORE,
} from './links';

// What each technology is called and what it brings; the numbers are in defs.ts.
export interface TechInfo {
  label: string;
  // What it unlocks, for the interface.
  unlocks: string;
  // A finished building the team must have before it can be researched, or -1.
  needsBuilding: number;
}

export const TECH_INFO: TechInfo[] = [
  // 时代一 生存
  { label: '电网调度', unlocks: '储能站', needsBuilding: -1 },
  { label: '光伏阵列', unlocks: '太阳能阵列', needsBuilding: -1 },
  { label: '重装步兵', unlocks: '重装兵', needsBuilding: -1 },
  { label: '精确射击', unlocks: '狙击手', needsBuilding: -1 },
  { label: '后勤仓储', unlocks: '仓储', needsBuilding: -1 },
  { label: '地质勘探', unlocks: '稀有元素提取站', needsBuilding: -1 },
  // 时代二 军工
  { label: '聚变发电', unlocks: '聚变电站', needsBuilding: -1 },
  { label: '磁轨炮', unlocks: '磁轨炮', needsBuilding: -1 },
  { label: '防空作战', unlocks: '防空阵列、防空车', needsBuilding: -1 },
  { label: '远程炮兵', unlocks: '炮兵车', needsBuilding: -1 },
  { label: '轻型机甲', unlocks: '轻型机甲', needsBuilding: -1 },
  { label: '稀有提纯', unlocks: '稀有元素产量 +50%', needsBuilding: -1 },
  // 时代三 重工
  { label: '深空通讯', unlocks: '通讯阵列', needsBuilding: BUILDING_COMPUTE },
  { label: '制空力量', unlocks: '机场、无人机群、战机', needsBuilding: BUILDING_COMPUTE },
  { label: '空降突击', unlocks: '空降机甲（可空投到已探索的任意位置）', needsBuilding: BUILDING_COMPUTE },
  { label: '区域护盾', unlocks: '护盾发生器', needsBuilding: BUILDING_COMPUTE },
  { label: '战役指挥', unlocks: '指挥中心', needsBuilding: BUILDING_COMPUTE },
  { label: '战略打击', unlocks: '导弹发射井', needsBuilding: BUILDING_COMPUTE },
];

export const ERA_NAMES = ['', '生存', '军工', '重工'];

if (TECH_INFO.length !== TECH_COUNT) throw new Error('the technology list does not match TECH_COUNT');

// Are the technologies this one builds on already known?
export function needsMet(known: Uint8Array, id: number): boolean {
  const needs = TECH_NEEDS[id];
  for (let i = 0; i < needs.length; i++) if (known[needs[i]] === 0) return false;
  return true;
}

const pct = (v: number): string => Math.round(v * 100) + '%';

/** What a technology does on the field besides what it unlocks, in words made of the numbers the simulation uses. */
export function techEffect(id: number): string {
  switch (id) {
    case TECH_GRID:
      return '所有发电建筑发电 +' + pct(TECHFX_GRID_POWER);
    case TECH_SOLAR:
      return '据点核心电力 +' + TECHFX_SOLAR_CORE;
    case TECH_HEAVY:
      return '步兵（外骨骼士兵、重装兵、狙击手）受伤 −' + pct(TECHFX_HEAVY_ARMOR);
    case TECH_MARKSMAN:
      return '步兵射程 +' + pct(TECHFX_MARKSMAN_RANGE) + '；防御设施伤害 +' + pct(TECHFX_MARKSMAN_TURRET);
    case TECH_LOGISTICS:
      return '训练速度 +' + pct(TECHFX_LOGISTICS_TRAIN) + '；矿物上限 +' + TECHFX_LOGISTICS_CAP;
    case TECH_GEOLOGY:
      return '每座矿井收入 +' + TECHFX_GEOLOGY_MINE;
    case TECH_FUSION:
      return '所有建筑每秒自修 ' + (TECHFX_FUSION_MEND * 100).toFixed(1) + '% 生命';
    case TECH_RAILGUN:
      return '车辆伤害 +' + pct(TECHFX_RAILGUN_DAMAGE);
    case TECH_AA:
      return '对空伤害 +' + pct(TECHFX_AA_DAMAGE) + '（单位与防御设施都算）';
    case TECH_ARTILLERY:
      return '炮兵车、导弹车射程 +' + pct(TECHFX_ARTILLERY_RANGE);
    case TECH_LIGHTMECH:
      return '所有机甲移动速度 +' + pct(TECHFX_LIGHTMECH_SPEED);
    case TECH_ALLOY:
      return '稀有元素产量 +' + pct(RARE_YIELD_BONUS);
    case TECH_COMMS:
      return '全阵营视野再 +' + pct(TECHFX_COMMS_SIGHT);
    case TECH_AIRFIELD:
      return '飞行器伤害 +' + pct(TECHFX_AIR_DAMAGE);
    case TECH_DROPMECH:
      return '兵营与工厂训练出的地面单位直接空投到集结点（集结点须已探索）';
    case TECH_SHIELD:
      return '所有建筑受伤 −' + pct(TECHFX_SHIELD_ARMOR);
    case TECH_COMMAND:
      return '获得经验 +' + pct(TECHFX_COMMAND_XP);
    case TECH_SILO:
      return '解锁后可按 K 发射，' + SILO_CHARGE + ' 秒充能一次';
    default:
      return '';
  }
}
