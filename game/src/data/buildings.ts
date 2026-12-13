import {
  BUILDING_AA,
  BUILDING_AIRFIELD,
  BUILDING_BARRACKS,
  BUILDING_BATTERY,
  BUILDING_COMMAND,
  BUILDING_COMMS,
  BUILDING_COMPUTE,
  BUILDING_DEPOT,
  BUILDING_FACTORY,
  BUILDING_FUSION,
  BUILDING_HABITAT,
  BUILDING_HQ,
  BUILDING_LAB,
  BUILDING_MINE,
  BUILDING_MISSILE,
  BUILDING_NEST,
  BUILDING_ORBITAL,
  BUILDING_POWER,
  BUILDING_RADAR,
  BUILDING_RAILGUN,
  BUILDING_RARE,
  BUILDING_REFINERY,
  BUILDING_SHIELD,
  BUILDING_SHIPYARD,
  BUILDING_SILO,
  BUILDING_SOLAR,
  BUILDING_STORAGE,
  BUILDING_TURRET,
} from '../sim/defs';

/*
 * How a building is told apart at a glance (docs/04 §12): a family with its own colour, which paints the
 * band across the model, the drawing on its badge and its button; and a drawing of its own on both
 * (ui/icons.ts). The colours are sRGB.
 */

export const FAMILY_CORE = 0;
export const FAMILY_POWER = 1;
export const FAMILY_ECONOMY = 2;
export const FAMILY_FORGE = 3;
export const FAMILY_DEFENCE = 4;
export const FAMILY_INTEL = 5;
export const FAMILY_NEST = 6;

export const FAMILIES: ReadonlyArray<{ name: string; color: number }> = [
  { name: '核心', color: 0xffd27a },
  { name: '能源', color: 0xf2d23c },
  { name: '资源', color: 0x5cc96b },
  { name: '生产', color: 0x4f8ef0 },
  { name: '防御', color: 0xe8553f },
  { name: '情报与科研', color: 0xb07cf0 },
  { name: '星兽', color: 0x4fd6f0 },
];

const FAMILY: Record<number, number> = {
  [BUILDING_HQ]: FAMILY_CORE,
  [BUILDING_POWER]: FAMILY_POWER,
  [BUILDING_BARRACKS]: FAMILY_FORGE,
  [BUILDING_REFINERY]: FAMILY_ECONOMY,
  [BUILDING_FACTORY]: FAMILY_FORGE,
  [BUILDING_TURRET]: FAMILY_DEFENCE,
  [BUILDING_DEPOT]: FAMILY_FORGE,
  [BUILDING_RADAR]: FAMILY_INTEL,
  [BUILDING_MISSILE]: FAMILY_DEFENCE,
  [BUILDING_MINE]: FAMILY_ECONOMY,
  [BUILDING_HABITAT]: FAMILY_ECONOMY,
  [BUILDING_SHIPYARD]: FAMILY_FORGE,
  [BUILDING_ORBITAL]: FAMILY_FORGE,
  [BUILDING_FUSION]: FAMILY_POWER,
  [BUILDING_SOLAR]: FAMILY_POWER,
  [BUILDING_BATTERY]: FAMILY_POWER,
  [BUILDING_STORAGE]: FAMILY_ECONOMY,
  [BUILDING_RARE]: FAMILY_ECONOMY,
  [BUILDING_AIRFIELD]: FAMILY_FORGE,
  [BUILDING_COMMAND]: FAMILY_INTEL,
  [BUILDING_COMMS]: FAMILY_INTEL,
  [BUILDING_LAB]: FAMILY_INTEL,
  [BUILDING_COMPUTE]: FAMILY_INTEL,
  [BUILDING_RAILGUN]: FAMILY_DEFENCE,
  [BUILDING_SHIELD]: FAMILY_DEFENCE,
  [BUILDING_AA]: FAMILY_DEFENCE,
  [BUILDING_SILO]: FAMILY_DEFENCE,
  [BUILDING_NEST]: FAMILY_NEST,
};

export function familyOf(kind: number): number {
  return FAMILY[kind] ?? FAMILY_CORE;
}

/** The family colour of a building as CSS. */
export function cssColorOf(kind: number): string {
  return '#' + FAMILIES[familyOf(kind)].color.toString(16).padStart(6, '0');
}
