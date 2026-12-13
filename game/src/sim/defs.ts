/** The numbers of the battle: every value a designer would tune lives in this file. */

/** The battlefield: 4 km square, 8 m cells (docs/03 §3.5). */
export const MAP_SIZE = 4000;
export const CELL = 8;
export const GRID = MAP_SIZE / CELL;

export const MAX_UNITS = 1024;
export const MAX_BUILDINGS = 128;
/** A target id below this is a unit; from here up it is a building. */
export const BUILDING_ID_BASE = MAX_UNITS;

export const ORDER_IDLE = 0;
export const ORDER_MOVE = 1;
export const ORDER_ATTACK_MOVE = 2;
export const ORDER_ATTACK_UNIT = 3;
/** Driven by the player's own input instead of an order (the hero). */
export const ORDER_HERO = 4;

/**
 * A shot: a = x, b = z where it was fired from, c = x, d = z where it hit, e = the weapon: its kind of
 * damage (DMG_*), plus SHOT_BEAST when a beast fired it. The other shot events below carry the same.
 */
export const EV_SHOT = 1;
export const EV_UNIT_DIED = 2;
export const EV_BUILDING_PLACED = 3;
export const EV_BUILDING_DONE = 4;
export const EV_BUILDING_DIED = 5;
export const EV_UNIT_SPAWNED = 6;
/** A warship in orbit firing down at the ground: a = x, b = z, c = kind, d = team. */
export const EV_ORBIT_SHOT = 7;
/** A unit earned a higher rank: a = x, b = z, c = the new rank, d = team. */
export const EV_RANK_UP = 8;
/** A drop mech came down: a = x, b = z, c = kind, d = team. */
export const EV_DROP = 9;
/** A technology was researched: a = team, b = the technology. */
export const EV_TECH = 11;
/* A shot with one end in the air: the renderer raises that end of the tracer. */
export const EV_SHOT_UP = 29;
export const EV_SHOT_DOWN = 10;
export const EV_SHOT_AIR = 12;
/** A husk was smelted: a = x, b = z, c = tier, d = evolution points. */
export const EV_SMELT = 13;
/** The hero filled a stage of the body: a = realm, b = stage. */
export const EV_STAGE = 14;
/** The hero broke into a new realm: a = realm. */
export const EV_REALM = 15;
/** An art was cast: a = the art, b = x, c = z, d = radius. */
export const EV_SKILL = 16;
/** A strike fell: a = x, b = z, c = radius. */
export const EV_STRIKE = 17;
/** A wave of the tide set out from the edge of the map: a = the wave number. */
export const EV_TIDE_WAVE = 18;
/** The well was lit and the tide began: a = x, b = z. */
export const EV_WELL_LIT = 19;
/** The tide is over: its master is dead: a = how many waves came. */
export const EV_TIDE_END = 20;
/** The two human strongholds are at war: a = the side that struck first, b = the other. */
export const EV_WAR = 21;
/** A stronghold was absorbed by the player's side: a = the team, b = how many of its people joined. */
export const EV_ABSORB = 22;
/** One of the act's goals was reached: a = which (sim/act.ts). */
export const EV_OBJECTIVE = 23;
/** The player's base core came back online: a = x, b = z. */
export const EV_CORE_ONLINE = 24;
/** The quest line moved on to another step: a = the new step (sim/guide.ts). */
export const EV_GUIDE = 25;
/** The player's side bought an alliance with a stronghold: a = the team. */
export const EV_ALLY = 26;
/** The player's side talked a stronghold round: a = the team. */
export const EV_PERSUADE = 27;
/** The hero took husks into its store instead of smelting them: a = x, b = z, c = how many. */
export const EV_STORE = 28;
/** The sky turned: a = the new weather (sim/weather.ts WEATHER_*). */
export const EV_WEATHER = 30;
/** An encounter in the wild (sim/encounters.ts): a = its kind, b = what happened (ENC_EV_*), c, d = where, e = a count or a number of seconds. */
export const EV_ENCOUNTER = 31;
/** The wild fights back (sim/warband.ts): a = what happened (WB_EV_*), b, c = where, d = how many, e = what it answers (see Sim.raidNote), f = the tier it favoured. */
export const EV_WARBAND = 32;
/** The hero fell or got up again: a = what happened (HERO_*), b, c = where, d = how many husks it dropped. */
export const EV_HERO = 33;
/** The hero's body fell and there is no machine to carry on in: it gets up at the base core in a while. */
export const HERO_DOWN = 0;
/** The hero got up again at the base core, in a new command machine. */
export const HERO_UP = 1;
/** The pilot fell while the command machine stood: the hero carries on in it, by remote. */
export const HERO_REMOTE = 2;
/** The master of the tide (sim.ts updateBoss): a = what happened (BOSS_*), b, c = where, d = a radius or a phase, e = seconds or a count. */
export const EV_BOSS = 34;
/** A missile silo fired: a, b = where it falls, c = seconds until it does, d = the side that fired. */
export const EV_SILO = 35;
/**
 * A beast's signature skill (sim.ts updateSkill): a = what happened (BEAST_*), b = the skill (SKILL_*),
 * c, d = where, e = its radius, f = the seconds before it lands or the number it caught.
 */
export const EV_BEAST = 36;
/** The warning of a skill is on the ground. */
export const BEAST_WARN = 0;
/** It landed. */
export const BEAST_HIT = 1;
/** Hurt past a threshold: it puts on its ice and calls its guard. d = the phase it is now in. */
export const BOSS_PHASE = 0;
/** A frost burst is gathering on a point: d = its radius, e = the seconds before it breaks. */
export const BOSS_WARN = 1;
/** The burst breaks: d = its radius, e = how many it caught. */
export const BOSS_NOVA = 2;
/** The ice falls away. */
export const BOSS_THAW = 3;

/*
 * Height layers. A weapon reaches the layers its `hits` mask names: a tank shoots at what hovers over the
 * field, a missile battery reaches orbit, and nothing on the ground can touch a warship up there.
 */
export const LAYER_GROUND = 0;
export const LAYER_AIR = 1;
export const LAYER_ORBIT = 2;
export const HITS_GROUND = 1;
export const HITS_AIR = 2;
export const HITS_ORBIT = 4;
export const HITS_SURFACE = HITS_GROUND | HITS_AIR;
export const HITS_ALL = HITS_GROUND | HITS_AIR | HITS_ORBIT;
/** How high a warship climbs to reach orbit, in metres above the ground. */
export const ORBIT_ALT = 1.8e5;
/** How fast it climbs there, in metres a second: a launch takes about twenty seconds. */
export const CLIMB_RATE = 9000;
/*
 * The kind of battlefield (docs/02 §10.8). On the surface everything stands on the ground or flies over it.
 * In an orbit arena there is no ground: every unit is in the orbit layer, every weapon reaches every layer,
 * and the weather and the dark have nothing to say.
 */
export const ARENA_GROUND = 0;
export const ARENA_ORBIT = 1;
/** How far from the middle of the battlefield an orbit arena reaches, in metres. */
export const ARENA_ORBIT_R = 1900;

/*
 * Armour and damage (docs/02 §9.1). Four kinds of armour, three kinds of damage; each kind of damage
 * is strong against some armour and weak against the rest, so what an army is made of matters as much
 * as how much of it there is.
 */
export const ARMOR_LIGHT = 0;
export const ARMOR_HEAVY = 1;
export const ARMOR_SHIELD = 2;
export const ARMOR_STRUCTURE = 3;
export const ARMOR_NAMES = ['轻甲', '重甲', '护盾', '结构'];
export const DMG_KINETIC = 0;
export const DMG_ENERGY = 1;
export const DMG_EXPLOSIVE = 2;
export const DMG_NAMES = ['动能', '能量', '爆炸'];
/** Added to the weapon of a shot event when a beast fired it: its blow is a spray of crystal, not a round. */
export const SHOT_BEAST = 4;
/** ARMOR_MATRIX[armor][damage]: what a point of damage of one kind does to one point of armour of another. */
export const ARMOR_MATRIX: number[][] = [
  /* 动能, 能量, 爆炸 */
  [1.25, 0.75, 1.5], /* 轻甲: bullets and shells both cut it down, a beam scatters on it */
  [1.25, 1.25, 0.6], /* 重甲: a shaped charge is what it shrugs off */
  [0.5, 1.5, 1.0], /* 护盾: tuned against energy, hard to stop with a bullet */
  [0.6, 0.75, 1.5], /* 结构: a building falls to demolition, not to small arms */
];
/** The same table flattened for the simulation: ARMOR_TABLE[armor * 3 + damage]. */
export const ARMOR_TABLE = new Float32Array(12);
for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) ARMOR_TABLE[a * 3 + d] = ARMOR_MATRIX[a][d];

/*
 * Experience and ranks (docs/02 §9.1). A unit earns experience for the damage it deals and for every
 * kill, and climbs three ranks above the rookie it starts as.
 */
export const RANK_MAX = 3;
export const RANK_NAMES = ['新兵', '老兵', '精锐', '王牌'];
/** Total experience needed for each rank; a unit starts at rank 0. */
export const RANK_XP = [0, 60, 200, 500];
/** What each rank multiplies the damage a unit deals by. */
export const RANK_DAMAGE = [1, 1.15, 1.3, 1.5];
/** What each rank multiplies the damage a unit takes by. */
export const RANK_ARMOR = [1, 0.92, 0.85, 0.78];
/** Experience per point of damage dealt. */
export const XP_PER_DAMAGE = 0.25;
/** Experience for a kill: a flat part, plus a tenth of what the victim cost. */
export const XP_KILL_BASE = 30;
export const XP_KILL_COST = 0.1;

/*
 * The commander's aura (docs/02 §9.1): friendly units fighting near a command machine hit harder and
 * take less. It reaches no further than a rifle shot carries across a street.
 */
export const AURA_RADIUS = 120;
export const AURA_DAMAGE = 0.15;
export const AURA_ARMOR = 0.15;
/** How often the fog of war is brought up to date, in steps. */
export const FOG_EVERY = 6;

/* The economy (docs/02 §8.1). */
/** What a base can hold before any storage is built. */
export const BASE_MINERAL_CAP = 3000;
/** How much of a power shortfall one storage station covers. */
export const BUFFER_PER_STATION = 150;
/** How much less damage a unit takes inside the field of a shield generator. */
export const SHIELD_STRENGTH = 0.35;
/** What the refining technology adds to the yield of a rare-element extractor. */
export const RARE_YIELD_BONUS = 0.5;

/* The technologies of the first three eras (docs/02 §8.4). */
export const TECH_GRID = 0;
export const TECH_SOLAR = 1;
export const TECH_HEAVY = 2;
export const TECH_MARKSMAN = 3;
export const TECH_LOGISTICS = 4;
export const TECH_GEOLOGY = 5;
export const TECH_FUSION = 6;
export const TECH_RAILGUN = 7;
export const TECH_AA = 8;
export const TECH_ARTILLERY = 9;
export const TECH_LIGHTMECH = 10;
export const TECH_ALLOY = 11;
export const TECH_COMMS = 12;
export const TECH_AIRFIELD = 13;
export const TECH_DROPMECH = 14;
export const TECH_SHIELD = 15;
export const TECH_COMMAND = 16;
export const TECH_SILO = 17;
export const TECH_COUNT = 18;
/** What a technology costs and what it needs (sim/tech.ts holds the list). */
export const TECH_COST = [150, 200, 200, 220, 180, 280, 500, 450, 400, 450, 500, 400, 700, 800, 800, 750, 700, 1000];
export const TECH_RARE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 15, 20, 20, 25, 15, 40];
/** Seconds of research at speed 1. */
export const TECH_TIME = [20, 24, 24, 26, 22, 30, 40, 38, 36, 40, 42, 36, 55, 60, 60, 55, 50, 80];
/** The technologies that must be known first. */
export const TECH_NEEDS: number[][] = [
  [], [], [], [], [], [],
  [TECH_GRID, TECH_SOLAR],
  [TECH_GRID],
  [TECH_MARKSMAN],
  [TECH_HEAVY],
  [TECH_HEAVY],
  [TECH_GEOLOGY],
  [TECH_FUSION],
  [TECH_AA],
  [TECH_LIGHTMECH],
  [TECH_RAILGUN],
  [TECH_ARTILLERY],
  [TECH_FUSION, TECH_RAILGUN],
];
/** The era each technology belongs to: 1 survival, 2 military, 3 heavy industry. */
export const TECH_ERA = [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3];

export interface UnitDef {
  name: string;
  label: string;
  hp: number;
  dmg: number;
  range: number;
  /** Seconds between shots. */
  reload: number;
  speed: number;
  radius: number;
  height: number;
  cost: number;
  /** Rare elements on top of the minerals. */
  rare: number;
  /** Seconds to build. */
  time: number;
  /** The layer it lives on: on the ground, hovering over it, or in orbit. */
  layer: number;
  /** Metres above the ground it hovers at. */
  alt: number;
  /** The layers it can shoot at. */
  hits: number;
  /** Troops it carries and drops on a target (the lander). */
  carry: number;
  /** What kind of armour it wears, and what kind of damage its weapon does. */
  armor: number;
  dmgType: number;
  /** How far it sees, in metres. Never less than its range plus what it may chase. */
  sight: number;
  /** The technology that must be known before it can be trained, or -1. */
  tech: number;
  /** Seconds between two air-drops, for a unit that can be dropped anywhere it has been seen. */
  drop: number;
  /** The tier of the husk it leaves where it dies, or 0 when it leaves none (sim/husks.ts). */
  husk: number;
}

export const UNIT_HERO = 0;
export const UNIT_SOLDIER = 1;
export const UNIT_SCOUT = 2;
export const UNIT_TANK = 3;
export const UNIT_MECH = 4;
/** The pilot on foot: the player's own body outside the machine (docs/02 §3). */
export const UNIT_FOOT = 5;
export const UNIT_ENGINEER = 6;
export const UNIT_LAUNCHER = 7;
export const UNIT_HOVER = 8;
export const UNIT_LANDER = 9;
export const UNIT_FRIGATE = 10;
export const UNIT_DESTROYER = 11;
export const UNIT_CRUISER = 12;
export const UNIT_HEAVY = 13;
export const UNIT_SNIPER = 14;
export const UNIT_ARTILLERY = 15;
export const UNIT_AATRACK = 16;
export const UNIT_LIGHTMECH = 17;
export const UNIT_DROPMECH = 18;
export const UNIT_DRONE = 19;
export const UNIT_FIGHTER = 20;
/* The star beasts: six tiers of crystalline life, and the first act's master (docs/01 §1.2.1). */
export const UNIT_SHARDLING = 21;
export const UNIT_PRISMHORN = 22;
export const UNIT_SPINECASTER = 23;
export const UNIT_SKYDISC = 24;
export const UNIT_CLUSTERTITAN = 25;
export const UNIT_STAREATER = 26;
export const UNIT_FROSTSPINE = 27;
/** The three that are no tier at all: they come with the nests and with the tide (docs/02 §7.5). */
export const UNIT_BURROWER = 28;
export const UNIT_WARDEN = 29;
export const UNIT_BURSTER = 30;
/** A unit kind from here up is a beast. The first six are the tiers, in order. */
export const UNIT_BEAST_FIRST = 21;
export const UNIT_BEAST_COUNT = 10;

const ground = { layer: LAYER_GROUND, alt: 0, carry: 0 };
/** What every unit that needs no technology and cannot be dropped has. */
const plain = { rare: 0, tech: -1, drop: 0, husk: 0 };

export const UNIT_DEFS: UnitDef[] = [
  { name: 'hero', label: '指挥机甲', hp: 1200, dmg: 45, range: 95, reload: 0.3, speed: 16, radius: 5, height: 12, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_HEAVY, dmgType: DMG_ENERGY, sight: 260 },
  { name: 'soldier', label: '外骨骼士兵', hp: 120, dmg: 9, range: 70, reload: 0.5, speed: 8, radius: 1.6, height: 2.4, cost: 60, time: 4, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 180 },
  { name: 'scout', label: '侦察车', hp: 220, dmg: 12, range: 85, reload: 0.4, speed: 24, radius: 3, height: 3, cost: 120, time: 5, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 320 },
  { name: 'tank', label: '主战坦克', hp: 560, dmg: 36, range: 115, reload: 1.4, speed: 11, radius: 4.5, height: 3.6, cost: 260, time: 9, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_HEAVY, dmgType: DMG_KINETIC, sight: 200 },
  { name: 'mech', label: '重型机甲', hp: 760, dmg: 58, range: 95, reload: 1.0, speed: 12, radius: 5, height: 11, cost: 420, time: 12, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_HEAVY, dmgType: DMG_EXPLOSIVE, sight: 200 },
  { name: 'pilot', label: '驾驶员', hp: 400, dmg: 8, range: 60, reload: 0.35, speed: 7, radius: 0.6, height: 1.9, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 160 },
  { name: 'engineer', label: '工程车', hp: 300, dmg: 8, range: 60, reload: 0.6, speed: 14, radius: 3.4, height: 3.4, cost: 180, time: 7, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 200 },
  { name: 'launcher', label: '导弹车', hp: 260, dmg: 70, range: 190, reload: 3.2, speed: 9, radius: 4, height: 4.2, cost: 340, time: 11, ...ground, ...plain, hits: HITS_ALL, armor: ARMOR_LIGHT, dmgType: DMG_EXPLOSIVE, sight: 280 },
  /* Surface ships: they hover over the field and fly across everything on it. */
  { name: 'hover', label: '悬浮战舰', hp: 1500, dmg: 85, range: 230, reload: 2.2, speed: 22, radius: 9, height: 7, cost: 620, time: 16, layer: LAYER_AIR, alt: 26, hits: HITS_SURFACE, carry: 0, ...plain, armor: ARMOR_SHIELD, dmgType: DMG_ENERGY, sight: 320 },
  { name: 'lander', label: '登陆舰', hp: 900, dmg: 16, range: 120, reload: 0.8, speed: 27, radius: 8, height: 8, cost: 460, time: 12, layer: LAYER_AIR, alt: 40, hits: HITS_SURFACE, carry: 6, ...plain, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 260 },
  /* Warships: they climb to orbit and strike the ground from there. Their range is how far around their own position they reach. */
  { name: 'frigate', label: '护卫舰', hp: 2200, dmg: 180, range: 520, reload: 2.6, speed: 520, radius: 40, height: 22, cost: 900, time: 20, layer: LAYER_ORBIT, alt: 0, hits: HITS_GROUND | HITS_ORBIT, carry: 0, ...plain, armor: ARMOR_SHIELD, dmgType: DMG_KINETIC, sight: 600 },
  { name: 'destroyer', label: '驱逐舰', hp: 4200, dmg: 420, range: 700, reload: 3.6, speed: 400, radius: 80, height: 40, cost: 1500, time: 28, layer: LAYER_ORBIT, alt: 0, hits: HITS_GROUND | HITS_ORBIT, carry: 0, ...plain, armor: ARMOR_SHIELD, dmgType: DMG_EXPLOSIVE, sight: 800 },
  { name: 'cruiser', label: '巡洋舰', hp: 9000, dmg: 950, range: 950, reload: 5, speed: 300, radius: 180, height: 70, cost: 2600, time: 40, layer: LAYER_ORBIT, alt: 0, hits: HITS_GROUND | HITS_ORBIT, carry: 0, ...plain, armor: ARMOR_SHIELD, dmgType: DMG_ENERGY, sight: 1100 },
  /* The units of the first three eras (docs/02 §8.3). */
  { name: 'heavy', label: '重装兵', hp: 280, dmg: 16, range: 70, reload: 0.6, speed: 6, radius: 1.8, height: 2.6, cost: 110, time: 6, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_HEAVY, dmgType: DMG_KINETIC, sight: 180, tech: TECH_HEAVY },
  { name: 'sniper', label: '狙击手', hp: 80, dmg: 90, range: 240, reload: 3.5, speed: 7, radius: 0.9, height: 2.0, cost: 150, time: 7, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 320, tech: TECH_MARKSMAN },
  { name: 'artillery', label: '炮兵车', hp: 240, dmg: 110, range: 420, reload: 5, speed: 8, radius: 4.5, height: 3.8, cost: 380, time: 11, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_EXPLOSIVE, sight: 480, tech: TECH_ARTILLERY },
  { name: 'aatrack', label: '防空车', hp: 300, dmg: 26, range: 260, reload: 0.35, speed: 12, radius: 3.6, height: 4.2, cost: 300, time: 9, ...ground, ...plain, hits: HITS_AIR, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 330, tech: TECH_AA },
  { name: 'lightmech', label: '轻型机甲', hp: 420, dmg: 34, range: 95, reload: 0.7, speed: 18, radius: 3, height: 5.5, cost: 300, rare: 5, time: 8, ...ground, tech: TECH_LIGHTMECH, drop: 0, husk: 0, hits: HITS_SURFACE, armor: ARMOR_HEAVY, dmgType: DMG_KINETIC, sight: 220 },
  { name: 'dropmech', label: '空降机甲', hp: 700, dmg: 55, range: 105, reload: 1.0, speed: 12, radius: 4.2, height: 8.5, cost: 520, rare: 15, time: 13, ...ground, tech: TECH_DROPMECH, drop: 25, husk: 0, hits: HITS_SURFACE, armor: ARMOR_HEAVY, dmgType: DMG_EXPLOSIVE, sight: 220 },
  { name: 'drone', label: '无人机群', hp: 60, dmg: 8, range: 70, reload: 0.3, speed: 30, radius: 2, height: 1.2, cost: 40, time: 3, layer: LAYER_AIR, alt: 60, hits: HITS_SURFACE, carry: 0, ...plain, armor: ARMOR_LIGHT, dmgType: DMG_KINETIC, sight: 200, tech: TECH_AIRFIELD },
  { name: 'fighter', label: '战机', hp: 320, dmg: 60, range: 150, reload: 0.8, speed: 60, radius: 6.5, height: 3.6, cost: 500, rare: 20, time: 12, layer: LAYER_AIR, alt: 120, hits: HITS_SURFACE, carry: 0, armor: ARMOR_LIGHT, dmgType: DMG_ENERGY, sight: 320, tech: TECH_AIRFIELD, drop: 0, husk: 0 },
  /*
   * The star beasts (docs/02 §7). Nobody trains them and they cost nothing; each leaves a husk of its
   * own tier, and everything they throw is energy, because they are crystal.
   */
  { name: 'shardling', label: '碎晶兽', hp: 90, dmg: 12, range: 4, reload: 1, speed: 9, radius: 1.2, height: 1.4, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_ENERGY, sight: 140, husk: 1 },
  { name: 'prismhorn', label: '棱甲兽', hp: 420, dmg: 30, range: 6, reload: 1.4, speed: 7, radius: 2.6, height: 2.8, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_HEAVY, dmgType: DMG_ENERGY, sight: 160, husk: 2 },
  { name: 'spinecaster', label: '棘晶兽', hp: 300, dmg: 45, range: 90, reload: 2, speed: 6, radius: 2.2, height: 3.2, cost: 0, time: 0, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_LIGHT, dmgType: DMG_ENERGY, sight: 220, husk: 3 },
  { name: 'skydisc', label: '浮晶兽', hp: 500, dmg: 40, range: 120, reload: 2, speed: 16, radius: 3.5, height: 1.2, cost: 0, time: 0, layer: LAYER_AIR, alt: 30, carry: 0, ...plain, hits: HITS_ALL, armor: ARMOR_SHIELD, dmgType: DMG_ENERGY, sight: 260, husk: 4 },
  { name: 'clustertitan', label: '晶簇巨兽', hp: 3000, dmg: 120, range: 160, reload: 3, speed: 5, radius: 14, height: 16, cost: 0, time: 0, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_STRUCTURE, dmgType: DMG_ENERGY, sight: 300, husk: 5 },
  { name: 'stareater', label: '蚀星兽', hp: 40000, dmg: 600, range: MAP_SIZE, reload: 4, speed: 0, radius: 120, height: 90, cost: 0, time: 0, ...ground, ...plain, hits: HITS_ALL, armor: ARMOR_STRUCTURE, dmgType: DMG_ENERGY, sight: MAP_SIZE, husk: 6 },
  /* The master of the first act: a fifth-tier variant that never leaves the main well. */
  { name: 'frostspine', label: '霜脊', hp: 36000, dmg: 70, range: 160, reload: 2.6, speed: 0, radius: 17, height: 20, cost: 0, time: 0, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_STRUCTURE, dmgType: DMG_ENERGY, sight: 400, husk: 5 },
  /*
   * The three that are no tier at all (docs/02 §7.5). A burrower goes under the snow and comes up under
   * what it hunts; a warden throws its shield over the beasts beside it; a burster runs in and bursts.
   */
  { name: 'burrower', label: '潜地兽', hp: 260, dmg: 22, range: 6, reload: 1.6, speed: 10, radius: 2.4, height: 1.5, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_HEAVY, dmgType: DMG_ENERGY, sight: 200, husk: 2 },
  { name: 'warden', label: '护盾兽', hp: 380, dmg: 18, range: 60, reload: 2, speed: 7, radius: 2.6, height: 3.4, cost: 0, time: 0, ...ground, ...plain, hits: HITS_SURFACE, armor: ARMOR_SHIELD, dmgType: DMG_ENERGY, sight: 220, husk: 3 },
  { name: 'burster', label: '爆裂兽', hp: 150, dmg: 0, range: 6, reload: 1, speed: 13, radius: 2, height: 2, cost: 0, time: 0, ...ground, ...plain, hits: HITS_GROUND, armor: ARMOR_LIGHT, dmgType: DMG_EXPLOSIVE, sight: 180, husk: 2 },
];

/*
 * The people of a stronghold are helpers, not the main force: they cost less and train faster than the
 * army of the old design (docs/02 §8.3). The hero and the pilot are not troops and stay as they are.
 */
const TROOP_COST = 0.75;
const TROOP_TIME = 0.6;
for (let i = UNIT_SOLDIER; i < UNIT_BEAST_FIRST; i++) {
  if (i === UNIT_FOOT) continue;
  const def = UNIT_DEFS[i];
  def.cost = Math.round((def.cost * TROOP_COST) / 5) * 5;
  def.time = Math.max(1, Math.round(def.time * TROOP_TIME));
}

export interface BuildingDef {
  name: string;
  label: string;
  /** Footprint in cells. */
  size: number;
  /** How tall it stands, in metres: the greybox box uses it and the model is built to it. */
  height: number;
  hp: number;
  cost: number;
  /** Rare elements on top of the minerals. */
  rare: number;
  time: number;
  /** Positive produces power, negative uses it. */
  power: number;
  /** Minerals per second. */
  income: number;
  /** Rare elements per second. */
  rareIncome: number;
  /** Unit kinds this building can train. */
  trains: number[];
  dmg: number;
  range: number;
  reload: number;
  /** The layers its weapon reaches. */
  hits: number;
  /** How many people it houses. */
  pop: number;
  /** What kind of armour it is, and what kind of damage its weapon does. */
  armor: number;
  dmgType: number;
  /** How far it sees, in metres. */
  sight: number;
  /** How much of a power shortfall it covers. */
  buffer: number;
  /** How much more the team can hold. */
  cap: number;
  /** How far its shield reaches, in metres; 0 when it has none. */
  shield: number;
  /** What it adds to the speed of research. */
  research: number;
  /** The technology that must be known before it can be built, or -1. */
  tech: number;
}

export const BUILDING_HQ = 0;
export const BUILDING_POWER = 1;
export const BUILDING_BARRACKS = 2;
export const BUILDING_REFINERY = 3;
export const BUILDING_FACTORY = 4;
export const BUILDING_TURRET = 5;
export const BUILDING_DEPOT = 6;
export const BUILDING_RADAR = 7;
export const BUILDING_MISSILE = 8;
export const BUILDING_MINE = 9;
export const BUILDING_HABITAT = 10;
export const BUILDING_SHIPYARD = 11;
export const BUILDING_ORBITAL = 12;
export const BUILDING_FUSION = 13;
export const BUILDING_SOLAR = 14;
export const BUILDING_BATTERY = 15;
export const BUILDING_STORAGE = 16;
export const BUILDING_RARE = 17;
export const BUILDING_AIRFIELD = 18;
export const BUILDING_COMMAND = 19;
export const BUILDING_COMMS = 20;
export const BUILDING_LAB = 21;
export const BUILDING_COMPUTE = 22;
export const BUILDING_RAILGUN = 23;
export const BUILDING_SHIELD = 24;
export const BUILDING_AA = 25;
export const BUILDING_SILO = 26;
/** A beast's nest: it stands in the wild from the start and nobody can build one. */
export const BUILDING_NEST = 27;

/** What a building has when it has nothing special. */
const NONE = {
  trains: [] as number[],
  dmg: 0,
  range: 0,
  reload: 0,
  hits: 0,
  pop: 0,
  armor: ARMOR_STRUCTURE,
  dmgType: DMG_KINETIC,
  sight: 160,
  rare: 0,
  rareIncome: 0,
  buffer: 0,
  cap: 0,
  shield: 0,
  research: 0,
  tech: -1,
};

export const BUILDING_DEFS: BuildingDef[] = [
  { name: 'hq', label: '基地核心', size: 4, height: 26, hp: 4000, cost: 0, time: 1, power: 50, income: 2, ...NONE, sight: 320 },
  { name: 'power', label: '地热电站', size: 2, height: 12, hp: 600, cost: 150, time: 6, power: 100, income: 0, ...NONE },
  { name: 'barracks', label: '兵营', size: 3, height: 10, hp: 900, cost: 200, time: 8, power: -20, income: 0, ...NONE, trains: [UNIT_SOLDIER, UNIT_SCOUT, UNIT_HEAVY, UNIT_SNIPER], sight: 200 },
  { name: 'refinery', label: '精炼厂', size: 3, height: 14, hp: 900, cost: 250, time: 8, power: -20, income: 4, ...NONE, sight: 180 },
  { name: 'factory', label: '机甲工厂', size: 3, height: 16, hp: 1200, cost: 400, time: 10, power: -40, income: 0, ...NONE, trains: [UNIT_TANK, UNIT_MECH, UNIT_LIGHTMECH, UNIT_DROPMECH], sight: 200 },
  { name: 'turret', label: '机炮塔', size: 2, height: 18, hp: 800, cost: 180, time: 6, power: -30, income: 0, ...NONE, dmg: 30, range: 150, reload: 0.6, hits: HITS_SURFACE, sight: 240 },
  { name: 'depot', label: '车辆工厂', size: 3, height: 14, hp: 1100, cost: 350, time: 9, power: -30, income: 0, ...NONE, trains: [UNIT_ENGINEER, UNIT_LAUNCHER, UNIT_ARTILLERY, UNIT_AATRACK], sight: 180 },
  { name: 'radar', label: '雷达站', size: 2, height: 20, hp: 500, cost: 220, time: 7, power: -40, income: 0, ...NONE, sight: 700 },
  { name: 'missile', label: '导弹塔', size: 2, height: 15, hp: 700, cost: 300, time: 8, power: -40, income: 0, ...NONE, dmg: 85, range: 240, reload: 3, hits: HITS_ALL, dmgType: DMG_EXPLOSIVE, sight: 320 },
  { name: 'mine', label: '矿井', size: 3, height: 9, hp: 800, cost: 200, time: 7, power: -25, income: 3, ...NONE },
  { name: 'habitat', label: '居住舱', size: 3, height: 18, hp: 700, cost: 220, time: 8, power: -15, income: 0, ...NONE, pop: 6 },
  { name: 'shipyard', label: '地表船坞', size: 5, height: 22, hp: 1800, cost: 650, time: 14, power: -60, income: 0, ...NONE, trains: [UNIT_HOVER, UNIT_LANDER], sight: 260 },
  { name: 'orbital', label: '轨道船坞', size: 5, height: 34, hp: 2400, cost: 1400, time: 22, power: -120, income: 0, ...NONE, trains: [UNIT_FRIGATE, UNIT_DESTROYER, UNIT_CRUISER], sight: 420 },
  /* The buildings of the first three eras (docs/02 §8.2). */
  { name: 'fusion', label: '聚变电站', size: 3, height: 16, hp: 1400, cost: 700, time: 16, power: 250, income: 0, ...NONE, rare: 20, sight: 180, tech: TECH_FUSION },
  { name: 'solar', label: '太阳能阵列', size: 4, height: 6, hp: 600, cost: 260, time: 8, power: 80, income: 0, ...NONE, sight: 180, tech: TECH_SOLAR },
  { name: 'battery', label: '储能站', size: 2, height: 10, hp: 700, cost: 240, time: 8, power: -10, income: 0, ...NONE, buffer: BUFFER_PER_STATION, tech: TECH_GRID },
  { name: 'storage', label: '仓储', size: 3, height: 12, hp: 900, cost: 280, time: 8, power: -10, income: 0, ...NONE, cap: 2000, tech: TECH_LOGISTICS },
  { name: 'rare', label: '稀有元素提取站', size: 3, height: 20, hp: 800, cost: 450, time: 12, power: -50, income: 0, ...NONE, rareIncome: 0.5, sight: 180, tech: TECH_GEOLOGY },
  { name: 'airfield', label: '机场', size: 4, height: 12, hp: 1300, cost: 600, time: 12, power: -50, income: 0, ...NONE, trains: [UNIT_DRONE, UNIT_FIGHTER], sight: 260, tech: TECH_AIRFIELD },
  { name: 'command', label: '指挥中心', size: 4, height: 24, hp: 1800, cost: 800, time: 14, power: -60, income: 0, ...NONE, sight: 320, tech: TECH_COMMAND },
  { name: 'comms', label: '通讯阵列', size: 2, height: 26, hp: 600, cost: 500, time: 10, power: -60, income: 0, ...NONE, sight: 1000, tech: TECH_COMMS },
  { name: 'lab', label: '科研所', size: 3, height: 16, hp: 900, cost: 350, time: 10, power: -40, income: 0, ...NONE, sight: 200 },
  { name: 'compute', label: '算力中心', size: 3, height: 14, hp: 900, cost: 650, time: 12, power: -80, income: 0, ...NONE, research: 0.5, sight: 180 },
  { name: 'railgun', label: '磁轨炮', size: 3, height: 20, hp: 1100, cost: 550, time: 12, power: -70, income: 0, ...NONE, rare: 10, dmg: 160, range: 380, reload: 2.4, hits: HITS_SURFACE, dmgType: DMG_ENERGY, sight: 400, tech: TECH_RAILGUN },
  { name: 'shield', label: '护盾发生器', size: 2, height: 14, hp: 700, cost: 500, time: 12, power: -90, income: 0, ...NONE, rare: 15, shield: 160, sight: 200, tech: TECH_SHIELD },
  { name: 'aa', label: '防空阵列', size: 2, height: 16, hp: 800, cost: 300, time: 8, power: -40, income: 0, ...NONE, dmg: 22, range: 300, reload: 0.25, hits: HITS_AIR, sight: 340, tech: TECH_AA },
  { name: 'silo', label: '导弹发射井', size: 4, height: 22, hp: 2000, cost: 1500, time: 20, power: -150, income: 0, ...NONE, rare: 40, sight: 240, tech: TECH_SILO },
  /* The model is 35 metres across and 21 metres tall; the footprint is the next whole number of cells. */
  { name: 'nest', label: '晶巢', size: 5, height: 22, hp: 2600, cost: 0, time: 1, power: 0, income: 0, ...NONE, sight: 200 },
];

/** How far past its own range a unit looks for something to shoot when it is allowed to chase. */
export const ACQUIRE_CHASE = 70;

/** The four human strongholds, and the beasts, which are hostile to all of them (docs/01 §1.2.1, §1.3). */
export const TEAM_HUMAN = 4;
export const TEAM_BEAST = 4;
export const TEAM_COUNT = 5;
/** 铁脊: the oligarch's industrial stronghold; it can be bought, or overthrown. */
export const TEAM_IRON = 2;
/** 静井: the keepers of the wells, who will not let anyone light one. */
export const TEAM_STILL = 3;

/** How two strongholds stand toward each other. */
export const STANCE_PEACE = 0;
export const STANCE_WAR = 1;
/** Its core fell in a war: its people, its facilities and its stores are the player's now. */
export const STANCE_ABSORBED = 2;
/** 铁脊: bought for a share of the player's minerals; it fights beside the player. */
export const STANCE_ALLY = 3;
/** 静井: talked round; it stands aside and lets the wells be lit. */
export const STANCE_PERSUADED = 4;

/** The strongholds by team: 灰砧 is the player's, 赤垒 the warlord's, 铁脊 the oligarch's, 静井 the keepers'. */
export const STRONGHOLD_NAMES = ['灰砧', '赤垒', '铁脊', '静井'];

/* The star beasts (docs/02 §7). */
/** How far a guard may go from its nest, in metres. */
export const NEST_LEASH = 150;
/** Seconds between two births at a nest, and how many living beasts one nest keeps. */
export const NEST_EVERY = 40;
export const NEST_CAP = 5;
/** How far from home a wanderer strays, and how far it will follow before it turns back, in metres. */
export const WANDER_RADIUS = 70;
export const WANDER_CHASE = 260;
/** Seconds between two waves of the tide, and from the lighting of the well to the first. */
export const TIDE_EVERY = 30;
export const TIDE_FIRST = 12;
/**
 * How far from the well a wave of the tide comes in, in metres (no further than the edge of the map):
 * close enough that the first waves reach the fight with the master of the tide.
 */
export const TIDE_REACH = 750;
/** Only the wild this close to the well answers its light, in metres; what lives further out stays home. */
export const TIDE_CALL = 1000;
/** A wave is not sent while this many beasts of the tide are still on their feet: the pressure has a ceiling. */
export const TIDE_CAP = 14;
/*
 * The master of the tide (docs/02 §7.4). At each fraction of its life in BOSS_PHASES it puts on ice for
 * ICE_TIME seconds, under which it takes only 1 - ICE_CUT of every hit, and calls BOSS_GUARD[phase] beasts
 * up out of the well. Every NOVA_EVERY seconds (less in each later phase) it marks a point by one of its
 * attackers, and NOVA_WARN seconds later a frost burst breaks there, hurting all within the radius.
 */
export const BOSS_PHASES = [2 / 3, 1 / 3];
/** Left alone for BOSS_REGEN_DELAY seconds it heals BOSS_REGEN_RATE of its life a second, as the hero does: one body that keeps falling back cannot wear it down. */
export const BOSS_REGEN_DELAY = 25;
export const BOSS_REGEN_RATE = 0.03;
export const ICE_TIME = 14;
export const ICE_CUT = 0.9;
export const BOSS_GUARD = [3, 5];
export const NOVA_FIRST = 6;
export const NOVA_EVERY = 11;
export const NOVA_QUICKER = 2;
export const NOVA_WARN = 3.4;
export const NOVA_RADIUS = 16;
export const NOVA_GROW = 3;
export const NOVA_DAMAGE = 360;
/** It marks only what is this close to it, in metres. */
export const NOVA_REACH = 260;
/** How far from the light a beast of the tide is content to stand, in metres. */
export const TIDE_GATHER = 60;
/**
 * Where the nests stand and how strong each one is: [cell x, cell z, tier]. The first eight ring the
 * player's base at a growing distance, so the first act has a shape whatever the seed; the rest lie
 * deep in the wild, clear of the other base. A site a rock is sitting on moves to the nearest clear
 * ground when the battle is set up.
 */
/**
 * The nest on the far shore of the southern lake: a fifth-tier nest with a titan standing at it, a long
 * way round on foot. Artillery outranges its guard (420 metres against a leash of 150), and mechs can be
 * dropped beside it, so the line of the act sends the player to take it with one or the other.
 */
export const FAR_NEST_SITE: number[] = [48, 292, 5];
/** How far from its site a nest may come to stand (it moves off whatever blocks the spot), in cells. */
export const FAR_NEST_REACH = 20;
export const NEST_SITES: number[][] = [
  [78, 58, 1],
  [56, 84, 1],
  [104, 84, 2],
  [88, 122, 2],
  [140, 96, 3],
  [112, 160, 3],
  [176, 140, 4],
  [150, 200, 5],
  [240, 240, 4],
  [300, 180, 3],
  [200, 320, 4],
  [330, 330, 5],
  [400, 300, 4],
  [300, 400, 3],
  FAR_NEST_SITE,
];
/**
 * The signature skill of every kind of beast (docs/02 §7.5). Each one shows on the ground before it
 * lands, so that it can be read and stepped out of, as the master's frost burst can.
 */
export const SKILL_NONE = 0;
/** 棱甲兽: a line along the ground, then a charge down it. `radius` is the length of the line. */
export const SKILL_CHARGE = 1;
/** 棘晶兽: three small circles where its shards come down. */
export const SKILL_BARRAGE = 2;
/** 浮晶兽: it swoops over a circle and drops its load there. */
export const SKILL_DIVE = 3;
/** 晶簇巨兽: a ring round itself that fills, then a shockwave. */
export const SKILL_STOMP = 4;
/** 蚀星兽: it swallows a husk and heals. */
export const SKILL_DRAIN = 5;
/** 潜地兽: it goes under the snow, where nothing can touch it, and comes up under what it hunts. */
export const SKILL_BURROW = 6;
/** 护盾兽: its shield stands over the beasts beside it for as long as it lives. */
export const SKILL_WARD = 7;
/** 爆裂兽: a fuse, then it bursts. */
export const SKILL_BURST = 8;

export interface BeastSkill {
  skill: number;
  /** Seconds the warning is on the ground before it lands. */
  wind: number;
  /** Seconds before the same beast may use it again. */
  every: number;
  /** How far from the beast its target may be for it to start. */
  reach: number;
  /** The length of a charge, or the radius of everything else. */
  radius: number;
  damage: number;
}

/** One row for each kind of beast, in the order of the kinds. */
export const BEAST_SKILLS: BeastSkill[] = [
  { skill: SKILL_NONE, wind: 0, every: 0, reach: 0, radius: 0, damage: 0 },
  { skill: SKILL_CHARGE, wind: 1.0, every: 9, reach: 60, radius: 44, damage: 55 },
  { skill: SKILL_BARRAGE, wind: 1.6, every: 8, reach: 150, radius: 7, damage: 45 },
  { skill: SKILL_DIVE, wind: 1.4, every: 10, reach: 150, radius: 10, damage: 55 },
  { skill: SKILL_STOMP, wind: 2.2, every: 12, reach: 34, radius: 30, damage: 110 },
  { skill: SKILL_DRAIN, wind: 1.5, every: 10, reach: 220, radius: 0, damage: 0 },
  /* The master of the first act fights with its ice and its frost bursts (sim.ts updateBoss). */
  { skill: SKILL_NONE, wind: 0, every: 0, reach: 0, radius: 0, damage: 0 },
  { skill: SKILL_BURROW, wind: 0, every: 12, reach: 80, radius: 7, damage: 50 },
  { skill: SKILL_WARD, wind: 0, every: 0, reach: 0, radius: 28, damage: 0 },
  { skill: SKILL_BURST, wind: 0.9, every: 999, reach: 12, radius: 12, damage: 100 },
];
/** How much of every hit a beast inside a warden's shield lets through. */
export const WARD_CUT = 0.4;
/** Seconds a burrower stays under the snow, and how much faster it goes there. */
export const BURROW_TIME = 3;
export const BURROW_SPEED = 2.2;
/** Seconds the dash of a charge lasts, and how wide its line is. */
export const CHARGE_TIME = 0.45;
export const CHARGE_WIDTH = 4.5;
/** How far apart the three circles of a barrage fall. */
export const BARRAGE_SPREAD = 13;
/** What a stareater takes from a husk: the share of its life it heals. */
export const DRAIN_HEAL = 0.04;
/**
 * The beasts standing at a nest of each tier when the battle begins, as offsets from the first beast
 * (0 shardling, 1 prismhorn, 2 spinecaster, 3 skydisc, 4 cluster titan, 7 burrower, 8 warden, 9 burster).
 * No nest is one kind any more: what comes with the tier is mixed with what has no tier of its own.
 */
export const NEST_BROOD: number[][] = [
  [0, 0, 0],
  [1, 1, 0, 9],
  [2, 2, 1, 7],
  [3, 2, 1, 8],
  [4, 2, 1, 8, 9],
];
/** The share of births at a nest of the second tier or more that are one of the three kinds without a tier. */
export const NEST_NEW_BIRTH = 0.25;
/**
 * What a nest of each tier gives birth to, as an offset from the first beast. A titan's nest breeds
 * spinecasters: the titan itself comes only once, and leaves its nest only with the tide.
 */
export const NEST_BIRTH = [0, 1, 2, 3, 2];
/** The main well of the first act, in cells: the frostspine sleeps on it and the tide gathers on it. */
export const WELL_CX = 120;
export const WELL_CZ = 104;
/** The same well in metres, the middle of its cell. */
export const WELL_X = WELL_CX * CELL + CELL / 2;
export const WELL_Z = WELL_CZ * CELL + CELL / 2;
/** The people a base houses before any habitat is built. */
export const BASE_POP = 5;
/**
 * The two strongholds of the first act that are neither the player's nor the warlord's (docs/01 §1.3):
 * [team, the cell its core stands on, the units standing around it]. 铁脊 keeps to the north-east;
 * 静井 watches the main well from a few hundred metres off, and will not let anyone light it. Both
 * stand clear of every nest, so that their garrisons and the wild leave each other alone.
 */
export const STRONGHOLDS: number[][] = [
  [TEAM_IRON, 240, 90, UNIT_SOLDIER, UNIT_SOLDIER, UNIT_SOLDIER, UNIT_TANK, UNIT_TANK, UNIT_MECH],
  [TEAM_STILL, 160, 58, UNIT_SOLDIER, UNIT_SOLDIER, UNIT_SOLDIER, UNIT_SOLDIER, UNIT_SNIPER, UNIT_SNIPER],
];
/** How close the hero must stand to a stronghold's core to talk to its people, in metres. */
export const TALK_RANGE = 60;
/** The realm the hero must have reached before the keepers of the still well will hear him out. */
export const PERSUADE_REALM = 2;
/** What an alliance with 铁脊 costs in minerals, and the rare elements it brings in return. */
export const ALLY_COST = 800;
export const ALLY_RARE = 40;
