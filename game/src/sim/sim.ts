import { DT, SIM_HZ } from '../engine/loop';
import { Rng } from '../engine/rng';
import { StateHasher } from '../engine/replay';
import {
  ACQUIRE_CHASE,
  ALLY_COST,
  ALLY_RARE,
  ARENA_GROUND,
  ARENA_ORBIT,
  ARENA_ORBIT_R,
  ARMOR_TABLE,
  AURA_ARMOR,
  AURA_DAMAGE,
  AURA_RADIUS,
  BASE_MINERAL_CAP,
  BASE_POP,
  BUILDING_DEFS,
  BUILDING_LAB,
  BUILDING_COMPUTE,
  BUILDING_MINE,
  BUILDING_REFINERY,
  BUILDING_SILO,
  BUILDING_SOLAR,
  EV_SILO,
  BUILDING_HABITAT,
  BUILDING_HQ,
  BUILDING_NEST,
  BUILDING_RADAR,
  BUILDING_ID_BASE,
  BUILDING_POWER,
  BUILDING_SHIPYARD,
  CELL,
  CLIMB_RATE,
  EV_BUILDING_DIED,
  EV_BUILDING_DONE,
  EV_BUILDING_PLACED,
  EV_DROP,
  EV_ORBIT_SHOT,
  EV_RANK_UP,
  EV_SHOT,
  EV_TECH,
  EV_SHOT_AIR,
  EV_SHOT_DOWN,
  EV_SHOT_UP,
  EV_ABSORB,
  EV_ALLY,
  EV_CORE_ONLINE,
  EV_GUIDE,
  EV_OBJECTIVE,
  EV_PERSUADE,
  EV_TIDE_END,
  EV_TIDE_WAVE,
  EV_WAR,
  EV_WELL_LIT,
  EV_UNIT_DIED,
  EV_UNIT_SPAWNED,
  FOG_EVERY,
  GRID,
  HITS_ALL,
  HITS_GROUND,
  LAYER_AIR,
  LAYER_GROUND,
  LAYER_ORBIT,
  MAP_SIZE,
  MAX_BUILDINGS,
  MAX_UNITS,
  ORBIT_ALT,
  ORDER_ATTACK_MOVE,
  ORDER_ATTACK_UNIT,
  ORDER_HERO,
  ORDER_IDLE,
  ORDER_MOVE,
  PERSUADE_REALM,
  RANK_ARMOR,
  RANK_DAMAGE,
  RANK_MAX,
  RANK_XP,
  RARE_YIELD_BONUS,
  SHIELD_STRENGTH,
  SHOT_BEAST,
  STANCE_ABSORBED,
  STANCE_ALLY,
  STANCE_PEACE,
  STANCE_PERSUADED,
  STANCE_WAR,
  STRONGHOLDS,
  NEST_BROOD,
  NEST_BIRTH,
  NEST_CAP,
  NEST_EVERY,
  NEST_LEASH,
  NEST_SITES,
  FAR_NEST_SITE,
  FAR_NEST_REACH,
  TALK_RANGE,
  TEAM_BEAST,
  TEAM_COUNT,
  TEAM_HUMAN,
  TEAM_IRON,
  TEAM_STILL,
  TIDE_EVERY,
  TIDE_GATHER,
  WANDER_CHASE,
  WANDER_RADIUS,
  WELL_X,
  WELL_Z,
  TECH_AA,
  TECH_AIRFIELD,
  TECH_ALLOY,
  TECH_ARTILLERY,
  TECH_COMMAND,
  TECH_COMMS,
  TECH_DROPMECH,
  TECH_FUSION,
  TECH_GEOLOGY,
  TECH_GRID,
  TECH_HEAVY,
  TECH_LIGHTMECH,
  TECH_LOGISTICS,
  TECH_MARKSMAN,
  TECH_RAILGUN,
  TECH_SHIELD,
  TECH_SOLAR,
  TECH_COST,
  TECH_COUNT,
  TECH_RARE,
  TECH_TIME,
  UNIT_BEAST_FIRST,
  UNIT_CLUSTERTITAN,
  UNIT_DEFS,
  UNIT_FROSTSPINE,
  UNIT_FOOT,
  UNIT_FRIGATE,
  UNIT_DESTROYER,
  UNIT_CRUISER,
  UNIT_HERO,
  UNIT_SHARDLING,
  UNIT_SKYDISC,
  UNIT_SOLDIER,
  UNIT_AATRACK,
  UNIT_ARTILLERY,
  UNIT_DRONE,
  UNIT_DROPMECH,
  UNIT_ENGINEER,
  UNIT_FIGHTER,
  UNIT_HEAVY,
  UNIT_HOVER,
  UNIT_LANDER,
  UNIT_LAUNCHER,
  UNIT_LIGHTMECH,
  UNIT_MECH,
  UNIT_SCOUT,
  UNIT_SNIPER,
  UNIT_TANK,
  UNIT_STAREATER,
  XP_KILL_BASE,
  XP_KILL_COST,
  XP_PER_DAMAGE,
  type BuildingDef,
  type UnitDef,
} from './defs';
import { OBJ_BLOCKADE, OBJ_BOSS, OBJ_COUNT, OBJ_NEST, OBJ_REALM, OBJ_WELL } from './act';
import {
  BUILD_GOAL,
  CORE_REACH,
  CORE_REPAIR_TIME,
  CREW_GOAL,
  GUIDE_BLOCKADE,
  GUIDE_BOSS,
  GUIDE_BUILD,
  GUIDE_CORE,
  GUIDE_COUNT,
  GUIDE_CREW,
  GUIDE_FIRST_GOAL,
  GUIDE_HUNT,
  GUIDE_NEST,
  GUIDE_RADAR,
  GUIDE_FAR_NEST,
  GUIDE_REALM,
  GUIDE_SMELT,
  GUIDE_WAKE,
  GUIDE_WELL,
  WAKE_STEPS,
} from './guide';
import { cityLevel, layoutCity, type CityPlan } from './city';
import { Fog } from './fog';
import {
  BATTERY_BONUS,
  COMMAND_ARMOR,
  COMMAND_AURA,
  COMMAND_DAMAGE,
  COMMS_SIGHT,
  CITY_INCOME,
  HABITAT_TAX,
  L_BATTERY,
  L_LAB,
  L_ORE,
  L_STORE,
  LAB_RESEARCH,
  LINE_TRAIN,
  L_LINE,
  L_POWERED,
  L_QUARTERS,
  L_RADAR,
  Links,
  ORE_BONUS,
  POWERED_RELOAD,
  QUARTERS_TRAIN,
  RADAR_RANGE,
  RADAR_REVEAL,
  REPAIR_RADIUS,
  REPAIR_RATE,
  SILO_CHARGE,
  SILO_DAMAGE,
  SILO_DELAY,
  SILO_RADIUS,
  SITE_AIRFIELD,
  SITE_COMMAND,
  SITE_RADAR,
  SITE_REPAIR,
  STORE_BONUS,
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
import { needsMet, TECH_INFO } from './tech';
import { cellOf, DIR_X, DIR_Z, NavGrid } from './grid';
import { BOSS_GUARD, BOSS_NOVA, BOSS_PHASE, BOSS_PHASES, BOSS_REGEN_DELAY, BOSS_REGEN_RATE, BOSS_THAW, BOSS_WARN, EV_BOSS, ICE_CUT, ICE_TIME, NOVA_DAMAGE, NOVA_EVERY, NOVA_FIRST, NOVA_GROW, NOVA_QUICKER, NOVA_RADIUS, NOVA_REACH, NOVA_WARN, TIDE_CALL, TIDE_CAP, TIDE_FIRST, TIDE_REACH } from './defs';
import { DMG_ENERGY, DMG_EXPLOSIVE, EV_ENCOUNTER, EV_HERO, EV_WARBAND, HERO_DOWN, HERO_REMOTE, HERO_UP, EV_REALM, EV_SKILL, EV_SMELT, EV_STAGE, EV_STORE, EV_STRIKE, EV_WEATHER } from './defs';
import { BARRAGE_SPREAD, BEAST_HIT, BEAST_SKILLS, BEAST_WARN, BURROW_SPEED, BURROW_TIME, CHARGE_TIME, CHARGE_WIDTH, DRAIN_HEAL, EV_BEAST, NEST_NEW_BIRTH, SKILL_BARRAGE, SKILL_BURROW, SKILL_BURST, SKILL_CHARGE, SKILL_DIVE, SKILL_DRAIN, SKILL_NONE, SKILL_STOMP, SKILL_WARD, UNIT_BURROWER, UNIT_WARDEN, WARD_CUT, type BeastSkill } from './defs';
import {
  addEp,
  armorOf,
  breakThrough,
  canCast,
  dmgMul,
  hpMul,
  huskEp,
  learnSkill,
  newHero,
  REGEN_DELAY,
  REGEN_RATE,
  FOOT_REGEN,
  FOOT_RUN,
  FOOT_RUN_MIN,
  FOOT_STAMINA,
  JUMP_COST,
  JUMP_OVER,
  CORE_SENSE,
  GLIDE_COST,
  GLIDE_FALL,
  GLIDE_SPEED,
  REALM_GLIDE,
  REALM_SOAR,
  REALM_STAR,
  SOAR_CLIMB,
  SOAR_MAX,
  SOAR_SAFE,
  SOAR_SINK,
  JUMP_TIME,
  RESPAWN_TIME,
  SHIELD_CUT,
  SHIELD_RETURN,
  sightOf,
  skillValue,
  smeltRadius,
  smeltTime,
  speedMul,
  REALM_ORBIT,
  SKILL_COUNT,
  SKILL_MAX_LEVEL,
  SKILLS,
  type HeroState,
} from './hero';
import { BEAST_GUARD, BEAST_HERD, BEAST_LURK, BEAST_ROOT, BEAST_WANDER, Beasts, NEST_GUARD, tideSize, tideSky } from './beasts';
import {
  AMBUSH_EVERY,
  AMBUSH_MAX,
  AMBUSH_START,
  LURK_GROUP,
  LURK_SENSE,
  LURK_SPRING,
  NEST_RAID,
  NEST_WARBAND,
  RAID_DELAY,
  RAID_FLANK,
  RAID_FLANK_ANGLE,
  RAID_FROM,
  RAID_GATHER,
  RAID_IDLE,
  RAID_MAIN_ANGLE,
  RAID_PRONGS_APART,
  RAID_ON,
  RAID_SIGHT,
  RAID_TOWER_WEIGHT,
  RAID_UNIT_WEIGHT,
  AMBUSH_CLEAR,
  AMBUSH_APART,
  AMBUSH_SIZE,
  WB_EV_AMBUSH,
  WB_EV_RAID,
  WB_EV_REPELLED,
  WB_EV_RETARGET,
  WB_EV_WITHDRAW,
  Warbands,
  counterTier,
  emptyProfile,
  favouredTier,
  mainDamage,
  raidSize,
  raidTop,
  type ArmyProfile,
} from './warband';
import { Husks } from './husks';
import {
  ENC_ACTIVE,
  ENC_CLEAR,
  ENC_EV_ANNOUNCE,
  ENC_EV_ARRIVE,
  ENC_EV_DONE,
  ENC_EV_FAILED,
  ENC_EV_STIR,
  ENC_FAR,
  ENC_FIRST,
  ENC_GAP,
  ENC_IDLE,
  ENC_METEOR,
  ENC_NEAR,
  ENC_RETRY,
  ENC_RUIN,
  ENC_STAMPEDE,
  ENC_WARN,
  ENC_SIGHT,
  ENC_WELL_CLEAR,
  ENC_WRECK,
  Encounters,
  METEOR_CACHE,
  METEOR_DAMAGE,
  METEOR_MINERALS,
  METEOR_RADIUS,
  METEOR_RARE,
  METEOR_REACH,
  METEOR_WARN,
  NEST_STAMPEDE,
  RUIN_CLEAR,
  RUIN_FAR,
  RUIN_REACH,
  RUIN_READ,
  RUIN_RELIC_TIER,
  RUIN_TIME,
  STAMPEDE_EXIT,
  STAMPEDE_TIME,
  STAMPEDE_WARN,
  WRECK_CREW,
  WRECK_DAMAGE,
  WRECK_MINERALS,
  WRECK_RADIUS,
  WRECK_RARE,
  WRECK_REACH,
  WRECK_STIR,
  WRECK_STIR_FROM,
  WRECK_TIME,
  WRECK_WARN,
  WRECK_WORK,
  HERD_SIGHT,
  herdSize,
  herdTier,
} from './encounters';
import { scatterRocks } from './rocks';
import { AURORA_ARTS, AURORA_BIRTH, AURORA_CHASE, STORM_SPEED, WEATHER_AURORA, WEATHER_CLEAR, WEATHER_STORM, WeatherPlan, dayPhase, nightAt, sightUnder } from './weather';
import { BIOME_CRYSTAL, BIOME_LAKE, BIOME_RIFT, BIOME_RUINS, CRYSTAL_RARE_BONUS, LAKE_SPEED_BONUS, PROP_RING, RIFT_POWER_BONUS, RUINS_RESEARCH_BONUS, biomeBonus, biomesFor, propCells, type Biomes } from './biome';

/** The cosine of half the angle of the cone art: sixty degrees in all. */
const CONE_COS = 0.866;
/** How far from the hero the strike art can be aimed, in metres. */
const STRIKE_REACH = 60;

/* Who a technology reaches (sim/links.ts TECHFX_*). */
const INFANTRY = new Set([UNIT_SOLDIER, UNIT_HEAVY, UNIT_SNIPER]);
const VEHICLES = new Set([UNIT_SCOUT, UNIT_TANK, UNIT_ENGINEER, UNIT_LAUNCHER, UNIT_ARTILLERY, UNIT_AATRACK]);
const MECHS = new Set([UNIT_HERO, UNIT_MECH, UNIT_LIGHTMECH, UNIT_DROPMECH]);
/** What a works mends: everything that rolls or walks on metal legs. */
const GROUND_MACHINES = new Set([...VEHICLES, ...MECHS]);
/** What an airfield mends. */
const AIR_MACHINES = new Set([UNIT_HOVER, UNIT_LANDER, UNIT_DRONE, UNIT_FIGHTER]);

/** How fast a machine the hero flies climbs or sinks at the player's hand, in metres a second. */
const HERO_CLIMB = 24;
/** The lowest and the highest a machine the hero flies may go, in metres above the ground. */
const HERO_ALT_MIN = 8;
const HERO_ALT_MAX = 160;
/** The share of health the pilot has left when a machine throws them out. */
const EJECT_HP = 0.6;

/** Hash cell size for neighbour queries, in metres. */
const HASH = 64;
const HASH_N = Math.ceil(MAP_SIZE / HASH);

/** What the simulation tells the presentation layer. Plain numbers, no objects: nothing is allocated per event. */
export class EventBuffer {
  static readonly CAP = 2048;
  readonly type = new Uint8Array(EventBuffer.CAP);
  readonly a = new Float32Array(EventBuffer.CAP);
  readonly b = new Float32Array(EventBuffer.CAP);
  readonly c = new Float32Array(EventBuffer.CAP);
  readonly d = new Float32Array(EventBuffer.CAP);
  readonly e = new Float32Array(EventBuffer.CAP);
  /** The unit that fired a shot, or -1 (a building's shot, or an event that is not a shot). */
  readonly f = new Int32Array(EventBuffer.CAP);
  count = 0;

  emit(type: number, a = 0, b = 0, c = 0, d = 0, e = 0, f = -1): void {
    if (this.count >= EventBuffer.CAP) return;
    const i = this.count++;
    this.type[i] = type;
    this.a[i] = a;
    this.b[i] = b;
    this.c[i] = c;
    this.d[i] = d;
    this.e[i] = e;
    this.f[i] = f;
  }

  clear(): void {
    this.count = 0;
  }
}

export interface TeamState {
  minerals: number;
  /** Rare elements: what advanced units, buildings and the last era of technology cost. */
  rare: number;
  /** How much of everything the base can hold. */
  mineralCap: number;
  /** How much of a power shortfall the storage stations can cover. */
  powerBuffer: number;
  /** Rare elements per second. */
  rareIncome: number;
  /** What the base's computers add to the speed of research; 1 with none. */
  researchSpeed: number;
  /** The technology being researched, or -1; and how far it has got, in seconds of work. */
  researching: number;
  researchProgress: number;
  /** Power produced minus power used; negative means brown-out. */
  power: number;
  income: number;
  /** Index of the team's base core, or -1. */
  hq: number;
  units: number;
  /** How many units the team's people can support. */
  popCap: number;
  /** What the base has grown into: 0 camp … 4 metropolis (sim/city.ts). */
  cityLevel: number;
}

/** Orders from the player or an AI. They are rare, so a plain object each is fine. */
export type Command =
  | { t: 'move'; team: number; ids: number[]; x: number; z: number; attack: boolean }
  | { t: 'stop'; team: number; ids: number[] }
  | { t: 'attack'; team: number; ids: number[]; target: number }
  | { t: 'build'; team: number; kind: number; cx: number; cz: number }
  | { t: 'train'; team: number; building: number; kind: number }
  | { t: 'rally'; team: number; building: number; x: number; z: number }
  /** Air-drop every unit that can be dropped to a place the team has already seen. */
  | { t: 'drop'; team: number; ids: number[]; x: number; z: number }
  /** Fire a charged missile silo at a place the team has seen. */
  | { t: 'silo'; team: number; x: number; z: number };

export interface SimSnapshot {
  /** 9 added the encounters; a version 8 save loads with none under way. 11 gave the hero's body its machine, its fall and its healing. 12 gave the master of the tide its phases and its frost bursts. 13 put the two steps that teach the radar and the far nest into the quest line. 14 gave the beasts their skills. 15 gave the body on foot its breath and its jump. 16 made a training queue keep the kind of each unit in it. 17 records the kind of battlefield. */
  version: 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17;
  /** The kind of battlefield: the surface of the planet, or an orbit arena (docs/02 §10.8). A save before 17 is of the surface. */
  arena?: number;
  seed: number;
  step: number;
  rng: number;
  winner: number;
  hero: number;
  teams: TeamState[];
  units: number[][];
  buildings: number[][];
  unitFree: number[];
  buildingFree: number[];
  /** What each team has seen and sees, run-length encoded (Fog.pack). */
  fog: { visible: number[]; seen: number[] }[];
  /** The technologies each team knows, by id. */
  tech: number[][];
  /** The hero's body: realm, stage, points, husks, arts. */
  body: HeroState;
  /** The strength the hero's unit was last scaled by. */
  heroHpMul: number;
  /** Husks on the ground: alive, x, z, tier, relic. */
  husks: number[][];
  /** Strikes on their way down: x, z, seconds left, radius, damage. */
  strikes: number[][];
  /** How the beasts live, and the state of the tide (Beasts.pack). */
  beasts: number[];
  /** How each pair of strongholds stands toward each other (sim/defs.ts STANCE_*), row by row. */
  stance: number[];
  /** Which of the act's goals have been reached, by id (sim/act.ts). */
  objectives: number[];
  /**
   * The quest line (sim/guide.ts): the step, where the hero stood when it began, whether the base core
   * is online, the seconds of repair done, and what the player's side has smelted, killed, built and trained.
   */
  guide: number[];
  /** The encounters in the wild (Encounters.pack). */
  encounters?: number[];
  /** How the wild fights back (Warbands.pack). */
  warband?: number[];
}

const UNIT_STRIDE = 23;
/** How many numbers the quest line takes in a snapshot. */
const GUIDE_STRIDE = 9;
const BUILDING_STRIDE = 14;
/** How many units one building can have in its training queue; the kind of each takes one more number in a snapshot. */
export const QUEUE_MAX = 5;

/**
 * The whole battle: units, buildings, economy and combat, in typed arrays. It knows nothing about
 * rendering, input or the browser, so the same code runs headless in the tests and in an AI-versus-AI
 * check (docs/03 §2, §3).
 *
 * Everything is deterministic: a fixed step, a seeded generator and commands applied in the order they
 * were issued. The same seed and the same commands give the same battle, which is what makes replays,
 * save games and automated tests possible.
 */
export class Sim {
  step = 0;
  /** -1 while the battle goes on, otherwise the team that won: the player's side by the act's goals, the other by destroying the player's core. */
  winner = -1;
  /**
   * How each pair of strongholds stands toward each other (sim/defs.ts STANCE_*), by team * TEAM_COUNT + team.
   * The game starts at peace (docs/01 §1.3: people do not fight each other); striking another side starts
   * a war, and a core that falls at war is absorbed.
   */
  readonly stance = new Uint8Array(TEAM_COUNT * TEAM_COUNT);
  /**
   * The old rule, kept for the tests and the AI-versus-AI check: the player's side and the warlord's
   * start at war and destroying the other's core wins. The other two strongholds stay neutral under it,
   * as they do in the game.
   */
  private readonly conquest: boolean;
  /** Which of the act's goals have been reached, by id (sim/act.ts). */
  readonly obj = new Uint8Array(OBJ_COUNT);
  /**
   * The quest line of the first act (sim/guide.ts): the step it is on, and where the hero stood when
   * that step began.
   */
  guideStep = GUIDE_FIRST_GOAL;
  private guideX = 0;
  private guideZ = 0;
  /** False while the player's base core is still asleep: nothing is built, trained or researched. */
  coreOnline = true;
  /** Seconds of waking the core that are done; 0 when the hero is not at it. */
  repair = 0;
  /** What the player's side has done, which the quest line counts. */
  smelted = 0;
  kills = 0;
  built = 0;
  trained = 0;
  /** The player's own machine, or -1. */
  heroId = -1;
  /** The player's hand on the throttle of something that flies: -1 sinking, 1 climbing, 0 holding its height. */
  private heroClimb = 0;
  /** What the player's own body is asked for on foot: run while the breath lasts, and jump. */
  private heroSprint = false;
  private heroJump = false;
  private heroGlide = false;
  readonly seed: number;
  /** The kinds of ground and what stands on them (sim/biome.ts). */
  readonly biomes: Biomes;
  /** The weather of the whole battle, drawn from the seed; and the sky at this step (sim/weather.ts). */
  /** The kind of battlefield this is: the surface of the planet, or an orbit arena (docs/02 §10.8). */
  readonly arena: number;
  readonly weatherPlan: WeatherPlan;
  weather = WEATHER_CLEAR;
  readonly rng: Rng;
  readonly grid = new NavGrid();
  readonly ev = new EventBuffer();
  /** The hero's own body: realms, evolution points and arts (sim/hero.ts). */
  readonly hero: HeroState = newHero();
  /** What the beasts have left lying about (sim/husks.ts). */
  readonly husks = new Husks();
  /** How the beasts live: roles, nests and the tide (sim/beasts.ts). */
  readonly beasts = new Beasts();
  /** Strikes on their way down: x, z, seconds left, radius, damage, and the side plus one for a silo's (0 for the hero's). */
  readonly strikes: number[][] = [];
  /** What the finished buildings do for each other (sim/links.ts); worked out again whenever they change. */
  readonly links = new Links();
  /** Scratch for updateFog: how far each side sees, as a share of plain. */
  private readonly look = new Float32Array(TEAM_COUNT);
  /** Encounters in the wild: the one under way, and when the next comes (sim/encounters.ts). Only in a populated wild. */
  readonly encounters: Encounters;
  /** How the wild fights back: the raid of the night, and when the next ambush is laid (sim/warband.ts). */
  readonly warbands = new Warbands();
  /** What the player's side fights with, worked out when the wild needs to answer it. */
  private readonly profile: ArmyProfile = emptyProfile();
  private readonly wild: boolean;
  /** The strength the hero's unit was last scaled by, so wounds keep their share when it changes. */
  private appliedHpMul = 1;
  readonly teams: TeamState[] = [];

  // ---- units ----
  uHigh = 0;
  readonly uAlive = new Uint8Array(MAX_UNITS);
  readonly uKind = new Uint8Array(MAX_UNITS);
  readonly uTeam = new Uint8Array(MAX_UNITS);
  readonly uX = new Float32Array(MAX_UNITS);
  readonly uZ = new Float32Array(MAX_UNITS);
  readonly uHeading = new Float32Array(MAX_UNITS);
  readonly uHp = new Float32Array(MAX_UNITS);
  readonly uCd = new Float32Array(MAX_UNITS);
  readonly uOrder = new Uint8Array(MAX_UNITS);
  readonly uDestX = new Float32Array(MAX_UNITS);
  readonly uDestZ = new Float32Array(MAX_UNITS);
  readonly uDestCell = new Int32Array(MAX_UNITS);
  readonly uTarget = new Int32Array(MAX_UNITS).fill(-1);
  readonly uMoveX = new Float32Array(MAX_UNITS);
  readonly uMoveZ = new Float32Array(MAX_UNITS);
  readonly uAimX = new Float32Array(MAX_UNITS);
  readonly uAimZ = new Float32Array(MAX_UNITS);
  readonly uFire = new Uint8Array(MAX_UNITS);
  /** Metres above the ground: what hovers keeps its height, what climbs to orbit rises to ORBIT_ALT. */
  readonly uAlt = new Float32Array(MAX_UNITS);
  /** Troops aboard a lander. */
  readonly uCarry = new Uint8Array(MAX_UNITS);
  /** Experience earned, and the rank it has bought (0 rookie … RANK_MAX). */
  readonly uXp = new Float32Array(MAX_UNITS);
  readonly uRank = new Uint8Array(MAX_UNITS);
  /** Seconds until a unit that can be air-dropped may be dropped again. */
  readonly uDropCd = new Float32Array(MAX_UNITS);
  private readonly uFree: number[] = [];

  // ---- buildings ----
  bHigh = 0;
  readonly bAlive = new Uint8Array(MAX_BUILDINGS);
  readonly bKind = new Uint8Array(MAX_BUILDINGS);
  readonly bTeam = new Uint8Array(MAX_BUILDINGS);
  readonly bCx = new Int16Array(MAX_BUILDINGS);
  readonly bCz = new Int16Array(MAX_BUILDINGS);
  readonly bHp = new Float32Array(MAX_BUILDINGS);
  readonly bProgress = new Float32Array(MAX_BUILDINGS);
  readonly bQueue = new Uint8Array(MAX_BUILDINGS);
  readonly bQueueKind = new Uint8Array(MAX_BUILDINGS);
  /** The kind of each unit in a building's queue, first one first: QUEUE_MAX slots per building. */
  readonly bQueueKinds = new Uint8Array(MAX_BUILDINGS * QUEUE_MAX);
  readonly bTimer = new Float32Array(MAX_BUILDINGS);
  readonly bRallyX = new Float32Array(MAX_BUILDINGS);
  readonly bRallyZ = new Float32Array(MAX_BUILDINGS);
  readonly bCd = new Float32Array(MAX_BUILDINGS);
  readonly bTarget = new Int32Array(MAX_BUILDINGS).fill(-1);
  private readonly bFree: number[] = [];

  // ---- neighbour search ----
  private readonly hStart = new Int32Array(HASH_N * HASH_N + 1);
  private readonly hCursor = new Int32Array(HASH_N * HASH_N + 1);
  private readonly hItems = new Int32Array(MAX_UNITS);
  private readonly hCell = new Int32Array(MAX_UNITS);

  // ---- fog of war and the commander's aura ----
  /** What each team knows of the battlefield (sim/fog.ts). */
  readonly fog: Fog[] = [];
  /** The technologies each team knows, by id (sim/tech.ts). */
  readonly tech: Uint8Array[] = [];
  /** The shield generators standing at the start of this step. */
  private shieldN = 0;
  private readonly shieldTeam = new Uint8Array(MAX_BUILDINGS);
  private readonly shieldX = new Float32Array(MAX_BUILDINGS);
  private readonly shieldZ = new Float32Array(MAX_BUILDINGS);
  private readonly shieldR = new Float32Array(MAX_BUILDINGS);
  /** The command machine of each team, as of the start of this step; none when it has none. */
  private readonly auraId = new Int32Array(TEAM_COUNT).fill(-1);
  private readonly auraX = new Float32Array(TEAM_COUNT);
  private readonly auraZ = new Float32Array(TEAM_COUNT);

  /** The city each team's base has grown into, and whether it must be laid out again. */
  readonly city: CityPlan[] = [];
  private readonly cityDirty: boolean[] = [];
  private readonly cityList: number[] = [];

  private readonly cmds: Command[] = [];

  /**
   * @param wild whether the wild is populated: the nests, their beasts and the master of the first act.
   *   Tests of one mechanic against another want a world with nobody else in it, and pass false.
   * @param war the old rule: the two human sides start at war and destroying the other's core wins.
   *   The game passes false: the strongholds are at peace until one of them is struck.
   * @param intro the opening of the act (docs/01, 1-1): the base core starts asleep and the quest line
   *   walks the player from the first steps. Tests and a skipped tutorial start at the act's goals.
   * @param arena the kind of battlefield: the surface of the planet, or an orbit arena (docs/02 §10.8).
   */
  constructor(seed: number, wild = true, war = true, intro = false, arena = ARENA_GROUND) {
    this.seed = seed;
    this.arena = arena;
    this.biomes = biomesFor(seed);
    this.weatherPlan = new WeatherPlan(seed);
    this.encounters = new Encounters(seed);
    this.wild = wild;
    this.conquest = war;
    if (war) this.setStance(0, 1, STANCE_WAR);
    this.coreOnline = !intro;
    this.guideStep = intro ? GUIDE_WAKE : GUIDE_FIRST_GOAL;
    this.rng = new Rng(seed);
    for (let t = 0; t < TEAM_COUNT; t++) {
      this.teams.push({
        minerals: 400,
        rare: 0,
        mineralCap: BASE_MINERAL_CAP,
        powerBuffer: 0,
        rareIncome: 0,
        researchSpeed: 1,
        researching: -1,
        researchProgress: 0,
        power: 0,
        income: 0,
        hq: -1,
        units: 0,
        popCap: BASE_POP,
        cityLevel: 0,
      });
      this.city.push(layoutCity(t, [], new Uint8Array(GRID * GRID), 0, 0));
      this.cityDirty.push(false);
    }
    for (let t = 0; t < TEAM_COUNT; t++) {
      this.fog.push(new Fog());
      this.tech.push(new Uint8Array(TECH_COUNT));
    }
    if (arena === ARENA_ORBIT) {
      this.setupOrbit();
    } else {
      this.scatterRocks();
      this.setupBases();
      if (wild) this.setupBeasts();
      if (intro) this.setupOpening();
    }
    const hero = this.heroId;
    if (hero >= 0) {
      this.guideX = this.uX[hero];
      this.guideZ = this.uZ[hero];
    }
    this.updateFog();
    this.economy();
    for (let t = 0; t < TEAM_COUNT; t++) this.relayout(t);
  }

  // ------------------------------------------------------------------ setup

  /** Rocks and wrecks, and what stands on each kind of ground: the same lists the terrain and the renderer use. */
  private scatterRocks(): void {
    for (const { cx, cz, r } of scatterRocks(this.seed)) {
      for (let z = cz - r; z <= cz + r; z++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
          if (Math.hypot(x - cx, z - cz) <= r + 0.3) this.grid.setCell(x, z, true);
        }
      }
    }
    const cells: number[] = [];
    for (const p of this.biomes.props) {
      cells.length = 0;
      propCells(p, cells);
      /* A ring's size is its radius, not its height: it is never jumped. */
      const low = p.kind !== PROP_RING && p.size <= JUMP_OVER;
      for (const c of cells) this.grid.setCell(c % GRID, (c / GRID) | 0, true, low);
    }
  }

  /** The kind of ground a building stands on: the cell under the middle of its footprint (sim/biome.ts). */
  buildingBiome(k: number): number {
    const size = BUILDING_DEFS[this.bKind[k]].size;
    return this.biomes.kind[(this.bCz[k] + (size >> 1)) * GRID + this.bCx[k] + (size >> 1)];
  }

  private setupBases(): void {
    this.addBuilding(BUILDING_HQ, 0, 40, 40, true);
    this.addBuilding(BUILDING_POWER, 0, 46, 40, true);
    this.addBuilding(BUILDING_HQ, 1, GRID - 44, GRID - 44, true);
    this.addBuilding(BUILDING_POWER, 1, GRID - 50, GRID - 44, true);
    for (const [team, cx, cz, ...garrison] of STRONGHOLDS) {
      const cell = this.findSpot(BUILDING_HQ, cz * GRID + cx, 0, 14);
      if (cell < 0) continue;
      const hq = this.addBuilding(BUILDING_HQ, team, cell % GRID, (cell / GRID) | 0, true);
      if (hq < 0) continue;
      const power = this.findSpot(BUILDING_POWER, cell, 4, 14);
      if (power >= 0) this.addBuilding(BUILDING_POWER, team, power % GRID, (power / GRID) | 0, true);
      /* The garrison stands in a ring around the core: the same ring every time, so nothing here draws on the generator. */
      const x = this.buildingX(hq);
      const z = this.buildingZ(hq);
      for (let n = 0; n < garrison.length; n++) {
        const angle = (n / garrison.length) * Math.PI * 2;
        const spot = this.grid.nearestFree(cellOf(x + Math.cos(angle) * 46, z + Math.sin(angle) * 46));
        if (spot < 0) continue;
        this.spawnUnit(garrison[n], team, ((spot % GRID) + 0.5) * CELL, (((spot / GRID) | 0) + 0.5) * CELL);
      }
    }
    const x = (40 + 2) * CELL;
    const z = (40 + 6) * CELL;
    this.setHero(this.spawnUnit(UNIT_HERO, 0, x, z));
    this.hero.mech = this.heroId;
    /* The first thing the hero finds: what a beast left behind in the mine (docs/01, 1-1). */
    this.dropHusk(x + 14, z + 4, 1);
    this.dropHusk(x + 34, z - 20, 2);
  }

  /**
   * The opening of the act (docs/01, 1-1): a small pack of first-tier beasts roams a little way from
   * where the hero crawls out of the mine, so the first hunt is close at hand.
   */
  private setupOpening(): void {
    const i = this.heroId;
    if (i < 0) return;
    const x = this.uX[i] + 90;
    const z = this.uZ[i] + 60;
    for (let n = 0; n < 3; n++) this.spawnBeast(UNIT_SHARDLING, x, z, 20, BEAST_WANDER, -1, x, z);
  }

  /**
   * An orbit arena (docs/02 §10.8): no ground and no strongholds. The hero, in the fourth realm, with a
   * fleet of warships on one side; a pack of sky discs and two cluster titans on the other, on the march
   * for the middle of the field.
   */
  private setupOrbit(): void {
    const c = MAP_SIZE / 2;
    const hero = this.spawnUnit(UNIT_HERO, 0, c - 700, c);
    this.setHero(hero);
    this.hero.mech = this.heroId;
    this.hero.realm = REALM_ORBIT;
    this.rescaleHero();
    const fleet: number[][] = [
      [UNIT_FRIGATE, 6, 0, 140],
      [UNIT_DESTROYER, 3, 60, 220],
      [UNIT_CRUISER, 1, -80, 0],
    ];
    for (const [kind, count, ox, oz] of fleet) {
      for (let n = 0; n < count; n++) {
        const row = n - (count - 1) / 2;
        this.spawnUnit(kind, 0, c - 700 + ox, c + oz + row * 70);
      }
    }
    for (let n = 0; n < 12; n++) this.spawnBeast(UNIT_SKYDISC, c + 900, c, 260, BEAST_HERD, -1, c, c);
    for (let n = 0; n < 2; n++) this.spawnBeast(UNIT_CLUSTERTITAN, c + 1100, c, 160, BEAST_HERD, -1, c, c);
  }

  /** The layer a kind of unit is on here: in an orbit arena everything is in orbit. */
  private layerOf(kind: number): number {
    return this.arena === ARENA_ORBIT ? LAYER_ORBIT : UNIT_DEFS[kind].layer;
  }

  /** What a weapon reaches here: in an orbit arena, every layer. */
  private hitsOf(def: { hits: number }): number {
    return this.arena === ARENA_ORBIT ? HITS_ALL : def.hits;
  }

  /** Is this unit out of reach of a blast on the ground? Only on the surface: up there nothing is shielded. */
  private untouchable(kind: number): boolean {
    return this.arena === ARENA_GROUND && UNIT_DEFS[kind].layer === LAYER_ORBIT;
  }

  // ------------------------------------------------------------------ beasts

  /**
   * The wild at the start of the battle: a nest at every site in NEST_SITES with the beasts that live
   * at it, and the master of the first act asleep on the main well (docs/02 §7, docs/01 §1.2.1).
   */
  private setupBeasts(): void {
    const b = this.beasts;
    for (const site of NEST_SITES) {
      const spot = this.findSpot(BUILDING_NEST, site[1] * GRID + site[0], 0, 14);
      if (spot < 0) continue;
      const k = this.addBuilding(BUILDING_NEST, TEAM_BEAST, spot % GRID, (spot / GRID) | 0, true);
      if (k < 0) continue;
      b.nestTier[k] = site[2];
      b.nestTimer[k] = NEST_EVERY * (0.4 + 0.6 * this.rng.next());
      const x = this.buildingX(k);
      const z = this.buildingZ(k);
      for (const offset of NEST_BROOD[site[2] - 1]) {
        const kind = UNIT_BEAST_FIRST + offset;
        this.spawnBeast(kind, x, z, 50, this.roleOf(kind), k, x, z);
      }
    }
    /* The frostspine stands exactly on the well, rock or no rock: it never moves. */
    const boss = this.spawnUnit(UNIT_FROSTSPINE, TEAM_BEAST, WELL_X, WELL_Z);
    if (boss >= 0) {
      b.role[boss] = BEAST_ROOT;
      b.homeX[boss] = WELL_X;
      b.homeZ[boss] = WELL_Z;
    }
    /* A few ambushes lie on the way out to the nearer nests from the start, so the wild is never quite as empty as it looks. */
    let laid = 0;
    for (let k = 0; k < this.bHigh && laid < AMBUSH_START; k++) {
      if (this.bKind[k] !== BUILDING_NEST || b.nestTier[k] < 2) continue;
      for (let t = 0; t < 6; t++) {
        if (!this.layAmbushToward(this.buildingX(k), this.buildingZ(k), 0.4 + 0.25 * this.rng.next())) continue;
        laid++;
        break;
      }
    }
  }

  /**
   * A beast of a kind, somewhere within `spread` metres of a point, at the nearest free cell to where
   * that lands. `nest` is the nest it belongs to, or -1; `home` is where it comes back to: its nest,
   * the ground its pack roams, or the well it marches on. -1 when the battlefield is full.
   */
  private spawnBeast(kind: number, x: number, z: number, spread: number, role: number, nest: number, homeX: number, homeZ: number): number {
    const angle = this.rng.next() * Math.PI * 2;
    const dist = this.rng.next() * spread;
    const cell = this.grid.nearestFree(cellOf(x + Math.cos(angle) * dist, z + Math.sin(angle) * dist), 12);
    if (cell < 0) return -1;
    const i = this.spawnUnit(kind, TEAM_BEAST, ((cell % GRID) + 0.5) * CELL, (((cell / GRID) | 0) + 0.5) * CELL);
    if (i < 0) return -1;
    const b = this.beasts;
    b.role[i] = role;
    b.nest[i] = nest;
    b.homeX[i] = homeX;
    b.homeZ[i] = homeZ;
    this.ev.emit(EV_UNIT_SPAWNED, this.uX[i], this.uZ[i], kind, TEAM_BEAST);
    return i;
  }

  /** How a beast of a kind lives when nothing has sent it anywhere (docs/02 §7). */
  private roleOf(kind: number): number {
    if (kind === UNIT_SHARDLING || kind === UNIT_BURROWER) return BEAST_WANDER;
    if (kind === UNIT_CLUSTERTITAN || kind === UNIT_STAREATER || kind === UNIT_FROSTSPINE) return BEAST_ROOT;
    return BEAST_GUARD;
  }

  /** Is this the master of the first act, still asleep on a well nobody has lit? */
  private asleep(i: number): boolean {
    return this.uKind[i] === UNIT_FROSTSPINE && !this.beasts.lit;
  }

  /** How far from home a beast of a role may follow what it sees. */
  private leashOf(role: number): number {
    if (role === BEAST_GUARD) return NEST_LEASH;
    if (role === BEAST_WANDER) return this.weather === WEATHER_AURORA ? WANDER_CHASE * AURORA_CHASE : WANDER_CHASE;
    return MAP_SIZE;
  }

  /** A nest gives birth to one more beast, as long as fewer than NEST_CAP of its own are alive. */
  private birthAt(k: number): void {
    const b = this.beasts;
    const tier = b.nestTier[k];
    if (tier <= 0 || this.bAlive[k] === 0) return;
    let living = 0;
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && b.nest[i] === k) living++;
    if (living >= NEST_CAP) return;
    let kind = UNIT_BEAST_FIRST + NEST_BIRTH[Math.min(NEST_BIRTH.length, tier) - 1];
    /* From the second tier on a nest now and then breeds one of the three kinds that have no tier of their own. */
    if (tier >= 2 && this.rng.next() < NEST_NEW_BIRTH) kind = UNIT_BURROWER + ((this.rng.next() * 3) | 0);
    const x = this.buildingX(k);
    const z = this.buildingZ(k);
    this.spawnBeast(kind, x, z, 50, this.roleOf(kind), k, x, z);
  }

  /**
   * Is the blockade of the still well still standing? Its keepers will not let anyone light a well
   * (docs/01 §1.3), and nobody can while their core stands and they have not been talked round.
   */
  blockaded(): boolean {
    const hq = this.teams[TEAM_STILL].hq;
    return hq >= 0 && this.bAlive[hq] === 1 && this.stanceAt(0, TEAM_STILL) !== STANCE_PERSUADED;
  }

  /** Is the hero standing at the core of that stronghold? */
  atCore(team: number): boolean {
    const i = this.heroId;
    const hq = this.teams[team].hq;
    if (i < 0 || this.uAlive[i] !== 1 || hq < 0 || !this.bAlive[hq]) return false;
    return Math.hypot(this.uX[i] - this.buildingX(hq), this.uZ[i] - this.buildingZ(hq)) <= TALK_RANGE;
  }

  /** The stronghold the hero is standing at and can still talk to, or -1. The warlord only respects force. */
  talkTarget(): number {
    for (const team of [TEAM_STILL, TEAM_IRON]) {
      if (this.atCore(team) && this.stanceAt(0, team) === STANCE_PEACE) return team;
    }
    return -1;
  }

  /** May the hero talk the keepers of the still well round? They hear out only one who has broken through. */
  canPersuade(): boolean {
    return this.atCore(TEAM_STILL) && this.stanceAt(0, TEAM_STILL) === STANCE_PEACE && this.hero.realm >= PERSUADE_REALM;
  }

  /** The keepers stand aside: the main well may be lit. */
  persuade(): boolean {
    if (!this.canPersuade()) return false;
    this.setStance(0, TEAM_STILL, STANCE_PERSUADED);
    this.ev.emit(EV_PERSUADE, TEAM_STILL);
    return true;
  }

  /** May the hero buy an alliance with 铁脊? It costs minerals, and it is not for sale twice. */
  canAlly(): boolean {
    return this.atCore(TEAM_IRON) && this.stanceAt(0, TEAM_IRON) === STANCE_PEACE && this.teams[0].minerals >= ALLY_COST;
  }

  /** 铁脊 joins the player's side: its rare elements change hands, and its army will come when the well is lit. */
  ally(): boolean {
    if (!this.canAlly()) return false;
    const st = this.teams[0];
    st.minerals -= ALLY_COST;
    st.rare += ALLY_RARE;
    this.setStance(0, TEAM_IRON, STANCE_ALLY);
    this.ev.emit(EV_ALLY, TEAM_IRON);
    return true;
  }

  /** May the main well be lit? Not before a nest has been cleared, the hero has broken through and the blockade is gone. */
  canLightWell(): boolean {
    return !this.beasts.lit && this.obj[OBJ_NEST] === 1 && this.obj[OBJ_REALM] === 1 && !this.blockaded();
  }

  /**
   * Light the well at a point: the tide begins. Every beast in the wild sets out for the light, and
   * from then on a new wave comes in from the edge of the map every TIDE_EVERY seconds, each wave
   * stronger than the last, until the master of the tide is dead (docs/02 §7). False when there is no
   * tide to call: the well is already lit, or its master is already dead.
   */
  lightWell(x: number, z: number): boolean {
    const b = this.beasts;
    if (!this.canLightWell()) return false;
    let boss = -1;
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && this.uKind[i] === UNIT_FROSTSPINE) boss = i;
    if (boss < 0) return false;
    b.lit = true;
    b.wellX = x;
    b.wellZ = z;
    b.wave = 0;
    b.timer = TIDE_FIRST;
    b.boss = boss;
    b.bossPhase = 0;
    b.bossIce = 0;
    b.novaTimer = NOVA_FIRST;
    b.novaWarn = 0;
    b.bossHurtAt = this.step;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] === 0 || this.uTeam[i] !== TEAM_BEAST) continue;
      /* The master stays where it is; everything else, the titans included, goes out to the light. */
      if (this.uKind[i] === UNIT_FROSTSPINE || this.uKind[i] === UNIT_STAREATER) continue;
      if (Math.hypot(this.uX[i] - x, this.uZ[i] - z) > TIDE_CALL) continue;
      b.role[i] = BEAST_HERD;
      b.homeX[i] = x;
      b.homeZ[i] = z;
    }
    if (this.warbands.phase === RAID_ON) this.endRaid(false);
    else this.warbands.phase = RAID_IDLE;
    /* An ally keeps its word: its whole army marches to the well to hold it against the tide. */
    for (let t = 1; t < TEAM_HUMAN; t++) {
      if (this.stanceAt(0, t) !== STANCE_ALLY) continue;
      const ids: number[] = [];
      for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && this.uTeam[i] === t) ids.push(i);
      if (ids.length > 0) this.issue({ t: 'move', team: t, ids, x, z, attack: true });
    }
    this.ev.emit(EV_WELL_LIT, x, z);
    return true;
  }

  /** One more wave of the tide, from out in the wild, TIDE_REACH from the well or the edge of the map (docs/02 §7). */
  private spawnWave(): void {
    const b = this.beasts;
    b.wave++;
    this.ev.emit(EV_TIDE_WAVE, b.wave);
    /* A point on the edge of the map, in a direction the generator picks from the well. */
    const angle = this.rng.next() * Math.PI * 2;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    let reach = TIDE_REACH;
    if (dx > 1e-6) reach = Math.min(reach, (MAP_SIZE - 8 - b.wellX) / dx);
    if (dx < -1e-6) reach = Math.min(reach, (8 - b.wellX) / dx);
    if (dz > 1e-6) reach = Math.min(reach, (MAP_SIZE - 8 - b.wellZ) / dz);
    if (dz < -1e-6) reach = Math.min(reach, (8 - b.wellZ) / dz);
    const ex = b.wellX + dx * reach;
    const ez = b.wellZ + dz * reach;
    const size = tideSize(b.wave);
    /* The highest tier climbs with the waves; which tiers come is drawn against what the player fights with. */
    const top = Math.min(5, 1 + (b.wave >> 1));
    const p = this.armyProfile(0, this.profile);
    for (let n = 0; n < size; n++) {
      const kind = UNIT_BEAST_FIRST + counterTier(p, top, this.rng.next()) - 1;
      this.spawnBeast(kind, ex, ez, 50, BEAST_HERD, -1, b.wellX, b.wellZ);
    }
    /* From the second wave on, discs come with it: nothing that walks can be sure of the sky. */
    for (let n = 0; n < tideSky(b.wave); n++) this.spawnBeast(UNIT_SKYDISC, ex, ez, 50, BEAST_HERD, -1, b.wellX, b.wellZ);
    /* From the fourth wave on one of the kinds without a tier comes with it: something to read, not only to shoot. */
    if (b.wave >= 4) this.spawnBeast(UNIT_BURROWER + ((this.rng.next() * 3) | 0), ex, ez, 50, BEAST_HERD, -1, b.wellX, b.wellZ);
  }

  /** The master of the tide is dead: no more waves come, and what is left of the tide settles where it stands. */
  private endTide(): void {
    const b = this.beasts;
    b.boss = -1;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] === 0 || this.uTeam[i] !== TEAM_BEAST || b.role[i] !== BEAST_HERD) continue;
      b.role[i] = BEAST_WANDER;
      b.homeX[i] = this.uX[i];
      b.homeZ[i] = this.uZ[i];
    }
    this.ev.emit(EV_TIDE_END, b.wave);
  }

  /** Once a step: nests give birth, and the tide brings in its waves. */
  private updateBeasts(): void {
    const b = this.beasts;
    if (this.step % 6 === 0) this.updateWards();
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] === 0 || this.bKind[k] !== BUILDING_NEST) continue;
      b.nestTimer[k] -= this.weather === WEATHER_AURORA ? DT * AURORA_BIRTH : DT;
      if (b.nestTimer[k] > 0) continue;
      b.nestTimer[k] = NEST_EVERY;
      this.birthAt(k);
    }
    if (!b.lit || b.boss < 0) return;
    if (this.uAlive[b.boss] !== 1 || this.uKind[b.boss] !== UNIT_FROSTSPINE) {
      this.endTide();
      return;
    }
    this.updateBoss();
    b.timer -= DT;
    if (b.timer > 0) return;
    b.timer = TIDE_EVERY;
    /* The ceiling is on the tide's own beasts, not on the wild that the light called in nor on what
     * a stampede or a raid brought: a crowd round the well must not keep the waves from coming. */
    let herd = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] === 1 && this.uTeam[i] === TEAM_BEAST && b.role[i] === BEAST_HERD && b.nest[i] === -1) herd++;
    }
    if (herd < TIDE_CAP) this.spawnWave();
  }

  /** The master of the tide fights back (docs/02 §7.4): its ice, its guard, and its frost bursts. */
  private updateBoss(): void {
    const b = this.beasts;
    const i = b.boss;
    /* Left alone for a while it heals, as the hero does: it has to be worn down in one push. */
    if (this.step - b.bossHurtAt > BOSS_REGEN_DELAY * SIM_HZ) {
      const max = UNIT_DEFS[UNIT_FROSTSPINE].hp;
      if (this.uHp[i] < max) this.uHp[i] = Math.min(max, this.uHp[i] + max * BOSS_REGEN_RATE * DT);
    }
    if (b.bossIce > 0) {
      b.bossIce -= DT;
      if (b.bossIce <= 1e-6) {
        b.bossIce = 0;
        this.ev.emit(EV_BOSS, BOSS_THAW, this.uX[i], this.uZ[i], b.bossPhase);
      }
    }
    if (b.bossPhase < BOSS_PHASES.length && this.uHp[i] <= UNIT_DEFS[UNIT_FROSTSPINE].hp * BOSS_PHASES[b.bossPhase]) {
      b.bossPhase++;
      b.bossIce = ICE_TIME;
      const top = Math.min(5, 1 + b.bossPhase);
      const p = this.armyProfile(0, this.profile);
      for (let n = BOSS_GUARD[b.bossPhase - 1]; n > 0; n--) {
        const kind = UNIT_BEAST_FIRST + counterTier(p, top, this.rng.next()) - 1;
        this.spawnBeast(kind, this.uX[i], this.uZ[i], 45, BEAST_HERD, NEST_GUARD, this.uX[i], this.uZ[i]);
      }
      /* Under its second ice it calls its discs up out of the well as well. */
      for (let n = b.bossPhase >= 2 ? 2 : 0; n > 0; n--) {
        this.spawnBeast(UNIT_SKYDISC, this.uX[i], this.uZ[i], 45, BEAST_HERD, NEST_GUARD, this.uX[i], this.uZ[i]);
      }
      this.ev.emit(EV_BOSS, BOSS_PHASE, this.uX[i], this.uZ[i], b.bossPhase);
    }
    if (b.novaWarn > 0) {
      b.novaWarn -= DT;
      if (b.novaWarn <= 1e-6) {
        b.novaWarn = 0;
        this.frostNova();
      }
      return;
    }
    b.novaTimer -= DT;
    if (b.novaTimer > 0) return;
    const t = this.novaMark(i);
    if (t < 0) {
      b.novaTimer = 1;
      return;
    }
    b.novaX = this.uX[t];
    b.novaZ = this.uZ[t];
    b.novaR = NOVA_RADIUS + NOVA_GROW * b.bossPhase;
    b.novaWarn = NOVA_WARN;
    b.novaTimer = NOVA_EVERY - NOVA_QUICKER * b.bossPhase;
    this.ev.emit(EV_BOSS, BOSS_WARN, b.novaX, b.novaZ, b.novaR, NOVA_WARN);
  }

  /** Where the next frost burst falls: on the hero if it is in reach, else on the nearest of the master's attackers. -1 for nobody. */
  private novaMark(boss: number): number {
    const x = this.uX[boss];
    const z = this.uZ[boss];
    const h = this.heroId;
    if (h >= 0 && this.uAlive[h] === 1 && Math.hypot(this.uX[h] - x, this.uZ[h] - z) <= NOVA_REACH) return h;
    let best = -1;
    let bestD = NOVA_REACH;
    for (let j = 0; j < this.uHigh; j++) {
      if (this.uAlive[j] !== 1 || this.uTeam[j] === TEAM_BEAST || this.untouchable(this.uKind[j])) continue;
      const d = Math.hypot(this.uX[j] - x, this.uZ[j] - z);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    return best;
  }

  /** The frost burst breaks: everything not of the wild within its radius is hurt. */
  private frostNova(): void {
    const b = this.beasts;
    let hits = 0;
    for (let j = 0; j < this.uHigh; j++) {
      if (this.uAlive[j] !== 1 || this.uTeam[j] === TEAM_BEAST || this.untouchable(this.uKind[j])) continue;
      if (Math.hypot(this.uX[j] - b.novaX, this.uZ[j] - b.novaZ) > b.novaR + UNIT_DEFS[this.uKind[j]].radius) continue;
      this.damage(b.boss, j, NOVA_DAMAGE, DMG_ENERGY);
      hits++;
    }
    this.ev.emit(EV_BOSS, BOSS_NOVA, b.novaX, b.novaZ, b.novaR, hits);
  }

  /**
   * One step of a beast's life. Beasts take no orders: what a beast does follows from its role and
   * from what it can see. A role that may move goes after what it can hit, as far from home as the
   * role allows, and otherwise lives its own life: roaming around home, standing by its nest, or
   * marching on the light of the well.
   */
  private updateBeast(i: number, def: UnitDef): void {
    if (this.asleep(i)) return;
    const b = this.beasts;
    if (this.updateSkill(i, def)) return;
    const role = b.role[i];
    if (role === BEAST_LURK) {
      if ((this.step + i) % 6 === 0 && this.acquire(i, def, false, 0, 0, LURK_SPRING) >= 0) this.spring(i);
      return;
    }
    let target = this.uTarget[i];
    if (target >= 0 && (!this.isEnemyTarget(target, TEAM_BEAST) || !this.canHit(def, target))) {
      target = -1;
      this.uTarget[i] = -1;
    }
    if ((this.step + i) % 6 === 0) {
      const reach = role === BEAST_ROOT ? def.range : role === BEAST_GUARD ? NEST_LEASH : role === BEAST_WANDER ? this.leashOf(role) : def.sight;
      target = this.acquire(i, def, false, 0, 0, reach);
      this.uTarget[i] = target;
    }
    if (target >= 0) {
      const tx = this.targetX(target);
      const tz = this.targetZ(target);
      const dx = tx - this.uX[i];
      const dz = tz - this.uZ[i];
      const d = Math.hypot(dx, dz);
      if (d <= this.rangeOf(i, def) + this.targetRadius(target)) {
        this.uHeading[i] = Math.atan2(dx, dz);
        if (this.uCd[i] <= 0 && def.dmg > 0) {
          this.uCd[i] = def.reload;
          const up = target < BUILDING_ID_BASE && this.layerOf(this.uKind[target]) === LAYER_AIR;
          const type = this.layerOf(this.uKind[i]) === LAYER_AIR ? (up ? EV_SHOT_AIR : EV_SHOT_DOWN) : up ? EV_SHOT_UP : EV_SHOT;
          this.ev.emit(type, this.uX[i], this.uZ[i], tx, tz, def.dmgType + SHOT_BEAST, i);
          this.damage(i, target, def.dmg, def.dmgType);
        }
        return;
      }
      if (role !== BEAST_ROOT && Math.hypot(tx - b.homeX[i], tz - b.homeZ[i]) <= this.leashOf(role)) {
        this.chase(i, def, target, dx, dz, d);
        return;
      }
      /* Further from home than the role allows: it lets the thing go. */
      this.uTarget[i] = -1;
    }
    if (role === BEAST_ROOT) return;
    const hx = b.homeX[i];
    const hz = b.homeZ[i];
    const dx = hx - this.uX[i];
    const dz = hz - this.uZ[i];
    const d = Math.hypot(dx, dz);
    if (role === BEAST_HERD && d > TIDE_GATHER) {
      /* On the march: what walks follows the field toward the well, what flies goes straight at it. */
      this.march(i, def, hx, hz, dx / d, dz / d);
      return;
    }
    if (role === BEAST_GUARD) {
      if (d > 24) {
        this.moveBy(i, dx / d, dz / d, def.speed * DT);
        this.uHeading[i] = Math.atan2(dx, dz);
      }
      return;
    }
    /* Nothing in sight: roam around home, picking a new place to go every few seconds. */
    if ((this.step + i * 13) % 180 === 0) {
      const angle = this.rng.next() * Math.PI * 2;
      const dist = this.rng.next() * WANDER_RADIUS;
      this.uDestX[i] = hx + Math.cos(angle) * dist;
      this.uDestZ[i] = hz + Math.sin(angle) * dist;
    }
    const rx = this.uDestX[i] - this.uX[i];
    const rz = this.uDestZ[i] - this.uZ[i];
    const rd = Math.hypot(rx, rz);
    if (rd > 3) {
      this.moveBy(i, rx / rd, rz / rd, def.speed * DT);
      this.uHeading[i] = Math.atan2(rx, rz);
    }
  }

  /**
   * The signature skill of a beast (docs/02 §7.5). True while the beast is busy with it and does nothing
   * else: its warning is on the ground, or it is dashing, or it is under the snow.
   */
  private updateSkill(i: number, def: UnitDef): boolean {
    const b = this.beasts;
    const sk = BEAST_SKILLS[this.uKind[i] - UNIT_BEAST_FIRST];
    if (sk.skill === SKILL_NONE || sk.skill === SKILL_WARD) return false;
    if (b.skillGo[i] > 0) {
      b.skillGo[i] -= DT;
      if (sk.skill === SKILL_CHARGE) {
        this.moveBy(i, b.skillDx[i], b.skillDz[i], (sk.radius / CHARGE_TIME) * DT);
        this.uHeading[i] = Math.atan2(b.skillDx[i], b.skillDz[i]);
        if (b.skillGo[i] <= 1e-6) b.skillGo[i] = 0;
        return true;
      }
      /* A burrower under the snow makes for what it hunts and comes up beside it. */
      const t = this.uTarget[i];
      const alive = t >= 0 && this.isEnemyTarget(t, TEAM_BEAST);
      const tx = alive ? this.targetX(t) : this.uX[i] + b.skillDx[i] * 10;
      const tz = alive ? this.targetZ(t) : this.uZ[i] + b.skillDz[i] * 10;
      const dx = tx - this.uX[i];
      const dz = tz - this.uZ[i];
      const d = Math.hypot(dx, dz);
      if (b.skillGo[i] <= 1e-6 || d <= def.radius + (alive ? this.targetRadius(t) : 0) + 2) {
        b.skillGo[i] = 0;
        b.under[i] = 0;
        b.skillCd[i] = sk.every;
        this.ev.emit(EV_BEAST, BEAST_HIT, sk.skill, this.uX[i], this.uZ[i], sk.radius, i);
        this.skillBlast(i, this.uX[i], this.uZ[i], sk.radius, sk.damage, def.dmgType);
        return true;
      }
      b.skillDx[i] = dx / d;
      b.skillDz[i] = dz / d;
      this.moveBy(i, dx / d, dz / d, def.speed * BURROW_SPEED * DT);
      this.uHeading[i] = Math.atan2(dx, dz);
      return true;
    }
    if (b.skillWind[i] > 0) {
      /* A ring round the beast itself follows it; everything else stays where it was marked. */
      if (sk.skill === SKILL_STOMP || sk.skill === SKILL_BURST) {
        b.skillX[i] = this.uX[i];
        b.skillZ[i] = this.uZ[i];
      } else if (sk.skill === SKILL_DIVE) {
        /* It swoops over the circle while the warning runs. */
        const dx = b.skillX[i] - this.uX[i];
        const dz = b.skillZ[i] - this.uZ[i];
        const d = Math.hypot(dx, dz);
        if (d > 4) {
          this.moveBy(i, dx / d, dz / d, Math.min(d, def.speed * 2.4 * DT));
          this.uHeading[i] = Math.atan2(dx, dz);
        }
      }
      b.skillWind[i] -= DT;
      if (b.skillWind[i] > 1e-6) return true;
      b.skillWind[i] = 0;
      this.resolveSkill(i, def, sk);
      return true;
    }
    if (b.skillCd[i] > 0) {
      b.skillCd[i] -= DT;
      return false;
    }
    return this.beginSkill(i, def, sk);
  }

  /** May this beast start its skill now? Then it does, and its warning goes on the ground. */
  private beginSkill(i: number, def: UnitDef, sk: BeastSkill): boolean {
    const b = this.beasts;
    if (sk.skill === SKILL_DRAIN) {
      /* It feeds on the husks of its own kind: the nearest one within reach. */
      const h = this.husks;
      let best = -1;
      let bestD = sk.reach;
      for (let k = 0; k < h.high; k++) {
        if (h.alive[k] === 0 || h.relic[k] === 1) continue;
        const d = Math.hypot(h.x[k] - this.uX[i], h.z[k] - this.uZ[i]);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      if (best < 0) return false;
      b.skillX[i] = h.x[best];
      b.skillZ[i] = h.z[best];
      b.skillWind[i] = sk.wind;
      this.ev.emit(EV_BEAST, BEAST_WARN, sk.skill, b.skillX[i], b.skillZ[i], sk.radius, i);
      return true;
    }
    const t = this.uTarget[i];
    if (t < 0 || !this.isEnemyTarget(t, TEAM_BEAST) || !this.canHit(def, t)) return false;
    const tx = this.targetX(t);
    const tz = this.targetZ(t);
    const dx = tx - this.uX[i];
    const dz = tz - this.uZ[i];
    const d = Math.hypot(dx, dz);
    if (d > sk.reach || d < 1) return false;
    /* Too close to charge: it fights with its horns instead. */
    if (sk.skill === SKILL_CHARGE && d < 8) return false;
    const self = sk.skill === SKILL_STOMP || sk.skill === SKILL_BURST || sk.skill === SKILL_CHARGE;
    b.skillX[i] = self ? this.uX[i] : tx;
    b.skillZ[i] = self ? this.uZ[i] : tz;
    b.skillDx[i] = dx / d;
    b.skillDz[i] = dz / d;
    if (sk.skill === SKILL_BURROW) {
      b.under[i] = 1;
      b.skillGo[i] = BURROW_TIME;
      return true;
    }
    b.skillWind[i] = sk.wind;
    this.ev.emit(EV_BEAST, BEAST_WARN, sk.skill, b.skillX[i], b.skillZ[i], sk.radius, i);
    return true;
  }

  /** The warning has run out: the skill lands where it was marked. */
  private resolveSkill(i: number, def: UnitDef, sk: BeastSkill): void {
    const b = this.beasts;
    const x = b.skillX[i];
    const z = b.skillZ[i];
    b.skillCd[i] = sk.every;
    let caught = 0;
    switch (sk.skill) {
      case SKILL_CHARGE: {
        /* Everything still standing in the line is run down, and then it dashes down it. */
        const ex = x + b.skillDx[i] * sk.radius;
        const ez = z + b.skillDz[i] * sk.radius;
        for (let j = 0; j < this.uHigh; j++) {
          if (this.uAlive[j] !== 1 || this.uTeam[j] === TEAM_BEAST || this.untouchable(this.uKind[j])) continue;
          if (this.distToLine(j, x, z, ex, ez) > CHARGE_WIDTH + UNIT_DEFS[this.uKind[j]].radius) continue;
          this.damage(i, j, sk.damage, def.dmgType);
          caught++;
        }
        b.skillGo[i] = CHARGE_TIME;
        break;
      }
      case SKILL_BARRAGE: {
        const px = -b.skillDz[i] * BARRAGE_SPREAD;
        const pz = b.skillDx[i] * BARRAGE_SPREAD;
        caught += this.skillBlast(i, x, z, sk.radius, sk.damage, def.dmgType);
        caught += this.skillBlast(i, x + px, z + pz, sk.radius, sk.damage, def.dmgType);
        caught += this.skillBlast(i, x - px, z - pz, sk.radius, sk.damage, def.dmgType);
        break;
      }
      case SKILL_DIVE:
      case SKILL_STOMP:
        caught = this.skillBlast(i, x, z, sk.radius, sk.damage, def.dmgType);
        break;
      case SKILL_DRAIN: {
        const h = this.husks;
        for (let k = 0; k < h.high; k++) {
          if (h.alive[k] === 0 || h.relic[k] === 1) continue;
          if (Math.hypot(h.x[k] - x, h.z[k] - z) > 6) continue;
          h.remove(k);
          const max = def.hp;
          this.uHp[i] = Math.min(max, this.uHp[i] + max * DRAIN_HEAL);
          caught = 1;
          break;
        }
        break;
      }
      case SKILL_BURST:
        caught = this.skillBlast(i, x, z, sk.radius, sk.damage, def.dmgType);
        /* It goes up with its own blast. */
        this.damage(-1, i, this.uHp[i] + 1, DMG_EXPLOSIVE);
        break;
    }
    this.ev.emit(EV_BEAST, BEAST_HIT, sk.skill, x, z, sk.radius, caught);
  }

  /** Everything of the other side within a radius of a point is hurt, units and buildings alike. */
  private skillBlast(i: number, x: number, z: number, radius: number, dmg: number, type: number): number {
    let caught = 0;
    for (let j = 0; j < this.uHigh; j++) {
      if (this.uAlive[j] !== 1 || this.uTeam[j] === TEAM_BEAST || this.untouchable(this.uKind[j])) continue;
      if (Math.hypot(this.uX[j] - x, this.uZ[j] - z) > radius + UNIT_DEFS[this.uKind[j]].radius) continue;
      this.damage(i, j, dmg, type);
      caught++;
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bTeam[k] === TEAM_BEAST) continue;
      const half = (BUILDING_DEFS[this.bKind[k]].size * CELL) / 2;
      if (Math.hypot(this.buildingX(k) - x, this.buildingZ(k) - z) > radius + half) continue;
      this.damage(i, BUILDING_ID_BASE + k, dmg, type);
      caught++;
    }
    return caught;
  }

  /** How far a unit stands from the line from (ax, az) to (bx, bz). */
  private distToLine(j: number, ax: number, az: number, bx: number, bz: number): number {
    const px = this.uX[j] - ax;
    const pz = this.uZ[j] - az;
    const lx = bx - ax;
    const lz = bz - az;
    const len2 = lx * lx + lz * lz;
    const t = len2 > 0 ? Math.min(1, Math.max(0, (px * lx + pz * lz) / len2)) : 0;
    return Math.hypot(px - lx * t, pz - lz * t);
  }

  /** The shield of every warden falls on the beasts beside it (docs/02 §7.5). */
  private updateWards(): void {
    const b = this.beasts;
    b.warded.fill(0);
    const r = BEAST_SKILLS[UNIT_WARDEN - UNIT_BEAST_FIRST].radius;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uKind[i] !== UNIT_WARDEN) continue;
      for (let j = 0; j < this.uHigh; j++) {
        if (j === i || this.uAlive[j] !== 1 || this.uTeam[j] !== TEAM_BEAST) continue;
        if (Math.hypot(this.uX[j] - this.uX[i], this.uZ[j] - this.uZ[i]) <= r) b.warded[j] = 1;
      }
    }
  }

  /** What the beasts have marked on the ground, for the renderer (Beasts.omens). Rows of eight numbers. */
  private collectOmens(): void {
    const b = this.beasts;
    const out = b.omens;
    out.length = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST) continue;
      const sk = BEAST_SKILLS[this.uKind[i] - UNIT_BEAST_FIRST];
      if (b.under[i] === 1) {
        out.push(SKILL_BURROW, this.uX[i], this.uZ[i], sk.radius, 0, 0, 1, i);
        continue;
      }
      if (b.skillWind[i] <= 0) continue;
      const k = 1 - b.skillWind[i] / sk.wind;
      if (sk.skill === SKILL_CHARGE) {
        out.push(SKILL_CHARGE, b.skillX[i], b.skillZ[i], sk.radius, b.skillDx[i], b.skillDz[i], k, i);
      } else if (sk.skill === SKILL_BARRAGE) {
        const px = -b.skillDz[i] * BARRAGE_SPREAD;
        const pz = b.skillDx[i] * BARRAGE_SPREAD;
        out.push(SKILL_BARRAGE, b.skillX[i], b.skillZ[i], sk.radius, 0, 0, k, i);
        out.push(SKILL_BARRAGE, b.skillX[i] + px, b.skillZ[i] + pz, sk.radius, 0, 0, k, i);
        out.push(SKILL_BARRAGE, b.skillX[i] - px, b.skillZ[i] - pz, sk.radius, 0, 0, k, i);
      } else {
        out.push(sk.skill, b.skillX[i], b.skillZ[i], sk.radius, 0, 0, k, i);
      }
    }
  }

  /**
   * A step toward something to shoot at. (dx, dz) is the way to the middle of the target and d its
   * length. A building is aimed at by the nearest point of its footprint, and whatever is in the way is
   * gone round: a unit that is blocked head-on steps sideways, which is enough to get past a rock or
   * the corner of a building.
   */
  private chase(i: number, def: UnitDef, target: number, dx: number, dz: number, d: number): void {
    if (target >= BUILDING_ID_BASE) {
      const half = (BUILDING_DEFS[this.bKind[target - BUILDING_ID_BASE]].size * CELL) / 2;
      const bx = this.targetX(target);
      const bz = this.targetZ(target);
      dx = Math.min(bx + half, Math.max(bx - half, this.uX[i])) - this.uX[i];
      dz = Math.min(bz + half, Math.max(bz - half, this.uZ[i])) - this.uZ[i];
      d = Math.hypot(dx, dz);
      if (d < 0.5) return;
    }
    /*
     * A pack closing on something does not come at it in a line: each beast that fights up close bends
     * its way a little to one side or the other, the more the further it still has to go, so the pack
     * closes round it from several sides.
     */
    if (target < BUILDING_ID_BASE && def.range < 20 && this.uTeam[i] === TEAM_BEAST && d > def.range + 8) {
      const a = ((i % 5) - 2) * 0.2 * Math.min(1, (d - def.range) / 50);
      if (a !== 0) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const rx = dx * c - dz * s;
        dz = dx * s + dz * c;
        dx = rx;
      }
    }
    this.uHeading[i] = Math.atan2(dx, dz);
    const step = def.speed * DT;
    const ox = this.uX[i];
    const oz = this.uZ[i];
    this.moveBy(i, dx / d, dz / d, step);
    /* Blocked, or all but: sliding along a wall is no progress, however little it moves. */
    if (Math.hypot(this.uX[i] - ox, this.uZ[i] - oz) >= step * 0.25) return;
    const side = (i & 1) === 0 ? 1 : -1;
    const px = (-dz / d) * side;
    const pz = (dx / d) * side;
    const sx = this.uX[i];
    const sz = this.uZ[i];
    this.moveBy(i, px, pz, step);
    if (Math.hypot(this.uX[i] - sx, this.uZ[i] - sz) >= step * 0.25) return;
    this.moveBy(i, -px, -pz, step);
  }

  /** A step toward a place that stays put: what walks follows the flow field, what flies goes straight. */
  private march(i: number, def: UnitDef, tx: number, tz: number, mx: number, mz: number): void {
    if (this.layerOf(this.uKind[i]) === LAYER_GROUND) {
      const field = this.grid.field(cellOf(tx, tz));
      if (field) {
        const dir = this.grid.dirAt(field, cellOf(this.uX[i], this.uZ[i]));
        if (dir >= 0) {
          mx = DIR_X[dir];
          mz = DIR_Z[dir];
        }
      }
    }
    this.moveBy(i, mx, mz, def.speed * DT);
    this.uHeading[i] = Math.atan2(mx, mz);
  }

  // ------------------------------------------------------------------ warbands

  /**
   * Once a step: an ambush is laid now and then, and on each aurora night a raid gathers, sets out for
   * the weakest place of the player's base, and is beaten off or slinks back at dawn (sim/warband.ts).
   */
  private updateWarbands(): void {
    const w = this.warbands;
    const tide = this.beasts.lit && this.beasts.boss >= 0;
    if (this.step >= w.nextAmbush) {
      w.nextAmbush = this.step + AMBUSH_EVERY * SIM_HZ;
      if (this.winner < 0 && !tide && this.lurkers() < AMBUSH_MAX) this.plantAmbush();
    }
    if (w.phase === RAID_IDLE) {
      if (this.weather !== WEATHER_AURORA) return;
      const night = this.weatherPlan.starts[this.weatherPlan.indexAt(this.step)];
      if (night === w.night) return;
      w.night = night;
      w.phase = RAID_GATHER;
      w.timer = RAID_DELAY;
      return;
    }
    if (w.phase === RAID_GATHER) {
      if (this.weather !== WEATHER_AURORA) {
        w.phase = RAID_IDLE;
        return;
      }
      w.timer -= DT;
      if (w.timer > 0) return;
      if (!this.beginRaid()) w.phase = RAID_IDLE;
      return;
    }
    if (this.step % 10 !== 0) return;
    let alive = 0;
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && this.uTeam[i] === TEAM_BEAST && this.beasts.nest[i] === NEST_RAID) alive++;
    if (alive === 0) {
      w.phase = RAID_IDLE;
      this.ev.emit(EV_WARBAND, WB_EV_REPELLED, w.tx, w.tz, w.size);
      return;
    }
    if (this.weather !== WEATHER_AURORA || this.winner >= 0) {
      this.endRaid(true);
      return;
    }
    if (w.target < 0 || this.bAlive[w.target] !== 1 || this.bTeam[w.target] !== 0) {
      const k = this.raidTarget();
      if (k < 0) {
        this.endRaid(true);
        return;
      }
      w.target = k;
      w.tx = this.buildingX(k);
      w.tz = this.buildingZ(k);
      const b = this.beasts;
      for (let i = 0; i < this.uHigh; i++) {
        if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST || b.nest[i] !== NEST_RAID) continue;
        b.homeX[i] = w.tx;
        b.homeZ[i] = w.tz;
      }
      this.ev.emit(EV_WARBAND, WB_EV_RETARGET, w.tx, w.tz, alive);
    }
  }

  /**
   * The raid sets out: two prongs gather out in the wild beyond what it is after, one nearly straight
   * out from the player's core and one well round to the side, and both make for it at once. What comes
   * is drawn against what the player fights with. False when there is nothing to raid.
   */
  private beginRaid(): boolean {
    const w = this.warbands;
    const hq = this.teams[0].hq;
    if (!this.coreOnline || this.winner >= 0 || hq < 0 || this.bAlive[hq] !== 1 || (this.beasts.lit && this.beasts.boss >= 0)) return false;
    const k = this.raidTarget();
    if (k < 0) return false;
    const tx = this.buildingX(k);
    const tz = this.buildingZ(k);
    let ox = tx - this.buildingX(hq);
    let oz = tz - this.buildingZ(hq);
    if (Math.hypot(ox, oz) < 1) {
      ox = MAP_SIZE / 2 - tx;
      oz = MAP_SIZE / 2 - tz;
    }
    const out = Math.atan2(oz, ox);
    const side = this.rng.next() < 0.5 ? 1 : -1;
    const main = this.raidOrigin(tx, tz, out + RAID_MAIN_ANGLE * side, side);
    const flank = this.raidOrigin(tx, tz, out + RAID_FLANK_ANGLE * side, -side, main);
    w.ax = tx + Math.cos(main) * RAID_FROM;
    w.az = tz + Math.sin(main) * RAID_FROM;
    w.bx = tx + Math.cos(flank) * RAID_FROM;
    w.bz = tz + Math.sin(flank) * RAID_FROM;
    const p = this.armyProfile(0, this.profile);
    const size = raidSize(w.raids, p.units);
    const top = raidTop(w.raids);
    const round = Math.round(size * RAID_FLANK);
    let n = 0;
    for (let m = 0; m < size; m++) {
      const kind = UNIT_BEAST_FIRST + counterTier(p, top, this.rng.next()) - 1;
      const x = m < round ? w.bx : w.ax;
      const z = m < round ? w.bz : w.az;
      if (this.spawnBeast(kind, x, z, 30, BEAST_HERD, NEST_RAID, tx, tz) >= 0) n++;
    }
    if (n === 0) return false;
    w.phase = RAID_ON;
    w.raids++;
    w.target = k;
    w.tx = tx;
    w.tz = tz;
    w.size = n;
    const md = mainDamage(p);
    this.ev.emit(EV_WARBAND, WB_EV_RAID, tx, tz, n, (md < 0 ? 3 : md) + (p.air > 0.25 ? 4 : 0), favouredTier(p, top));
    return true;
  }

  /**
   * The direction a prong of a raid gathers in, from what it is after: the one asked for if the spot
   * RAID_FROM out that way is on the map, otherwise the nearest one that is, turning `turn` first.
   * The second prong keeps well round from the first (`away`), so a raid on a building near the edge
   * of the map still comes from two sides.
   */
  private raidOrigin(tx: number, tz: number, angle: number, turn: number, away = Number.NaN): number {
    const margin = 60;
    for (let s = 0; s < 26; s++) {
      const a = angle + turn * (s % 2 === 0 ? 1 : -1) * Math.ceil(s / 2) * 0.25;
      if (!Number.isNaN(away) && Math.abs(Math.atan2(Math.sin(a - away), Math.cos(a - away))) < RAID_PRONGS_APART) continue;
      const x = tx + Math.cos(a) * RAID_FROM;
      const z = tz + Math.sin(a) * RAID_FROM;
      if (x >= margin && z >= margin && x <= MAP_SIZE - margin && z <= MAP_SIZE - margin) return a;
    }
    return angle;
  }

  /**
   * What a raid goes for: the player's building that lies furthest out from the core, less what guards
   * it (defensive buildings and fighting units near it). -1 when the player has no building.
   */
  private raidTarget(): number {
    const hq = this.teams[0].hq;
    if (hq < 0 || this.bAlive[hq] !== 1) return -1;
    const hx = this.buildingX(hq);
    const hz = this.buildingZ(hq);
    let best = -1;
    let bestScore = -Infinity;
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bTeam[k] !== 0 || this.bProgress[k] < 1) continue;
      const x = this.buildingX(k);
      const z = this.buildingZ(k);
      let score = Math.hypot(x - hx, z - hz);
      for (let j = 0; j < this.bHigh; j++) {
        if (this.bAlive[j] !== 1 || this.bTeam[j] !== 0 || this.bProgress[j] < 1 || BUILDING_DEFS[this.bKind[j]].dmg <= 0) continue;
        if (Math.hypot(this.buildingX(j) - x, this.buildingZ(j) - z) <= 220) score -= RAID_TOWER_WEIGHT;
      }
      for (let i = 0; i < this.uHigh; i++) {
        if (this.uAlive[i] !== 1 || this.uTeam[i] !== 0) continue;
        const def = UNIT_DEFS[this.uKind[i]];
        if (def.dmg <= 0 || this.layerOf(this.uKind[i]) === LAYER_ORBIT) continue;
        if (Math.hypot(this.uX[i] - x, this.uZ[i] - z) <= 200) score -= RAID_UNIT_WEIGHT;
      }
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    }
    return best;
  }

  /**
   * The raid is over before it was beaten: its beasts are no longer raiders. With `back` they slink back
   * to where they gathered and stay there as a roaming pack; without it something else (the tide) has
   * already sent them elsewhere.
   */
  private endRaid(back: boolean): void {
    const w = this.warbands;
    const b = this.beasts;
    let n = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST || b.nest[i] !== NEST_RAID) continue;
      b.nest[i] = NEST_WARBAND;
      n++;
      if (!back) continue;
      const toA = Math.hypot(this.uX[i] - w.ax, this.uZ[i] - w.az);
      const toB = Math.hypot(this.uX[i] - w.bx, this.uZ[i] - w.bz);
      b.role[i] = BEAST_WANDER;
      b.homeX[i] = toA <= toB ? w.ax : w.bx;
      b.homeZ[i] = toA <= toB ? w.az : w.bz;
      this.uDestX[i] = b.homeX[i];
      this.uDestZ[i] = b.homeZ[i];
      this.uTarget[i] = -1;
    }
    w.phase = RAID_IDLE;
    if (back) this.ev.emit(EV_WARBAND, WB_EV_WITHDRAW, w.tx, w.tz, n);
  }

  /** What a side fights with (sim/warband.ts ArmyProfile), into `out`. */
  armyProfile(team: number, out: ArmyProfile): ArmyProfile {
    out.dmg[0] = 0;
    out.dmg[1] = 0;
    out.dmg[2] = 0;
    out.units = 0;
    let hp = 0;
    let air = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== team) continue;
      const def = UNIT_DEFS[this.uKind[i]];
      if (def.dmg <= 0) continue;
      out.dmg[def.dmgType] += (def.dmg / def.reload) * (i === this.heroId ? dmgMul(this.hero) : 1);
      hp += this.uHp[i];
      if (this.layerOf(this.uKind[i]) === LAYER_AIR) air += this.uHp[i];
      if (i !== this.heroId && this.uKind[i] !== UNIT_FOOT) out.units++;
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bTeam[k] !== team || this.bProgress[k] < 1) continue;
      const def = BUILDING_DEFS[this.bKind[k]];
      if (def.dmg > 0) out.dmg[def.dmgType] += def.dmg / def.reload;
    }
    out.air = hp > 0 ? air / hp : 0;
    out.dps = out.dmg[0] + out.dmg[1] + out.dmg[2];
    return out;
  }

  /** How many beasts lie in wait in the wild. */
  private lurkers(): number {
    let n = 0;
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && this.uTeam[i] === TEAM_BEAST && this.beasts.role[i] === BEAST_LURK) n++;
    return n;
  }

  /**
   * A new ambush: round the encounter under way, where the player is likely to come, half the time
   * there is one; otherwise on the way from a nest to the player's core.
   */
  private plantAmbush(): void {
    const n = this.encounters;
    if (n.phase === ENC_ACTIVE && n.kind !== ENC_STAMPEDE && this.rng.next() < 0.5) {
      for (let t = 0; t < 6; t++) {
        const a = this.rng.next() * Math.PI * 2;
        const r = 110 + this.rng.next() * 60;
        if (this.layAmbush(n.x + Math.cos(a) * r, n.z + Math.sin(a) * r)) return;
      }
    }
    let nests = 0;
    for (let k = 0; k < this.bHigh; k++) if (this.bAlive[k] === 1 && this.bKind[k] === BUILDING_NEST && this.beasts.nestTier[k] >= 2) nests++;
    if (nests === 0) return;
    let pick = Math.floor(this.rng.next() * nests);
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bKind[k] !== BUILDING_NEST || this.beasts.nestTier[k] < 2) continue;
      if (pick-- > 0) continue;
      for (let t = 0; t < 6; t++) if (this.layAmbushToward(this.buildingX(k), this.buildingZ(k), 0.3 + 0.4 * this.rng.next())) return;
      return;
    }
  }

  /** An ambush a share of the way from the player's core out to a point, give or take a little. */
  private layAmbushToward(x: number, z: number, share: number): boolean {
    const hq = this.teams[0].hq;
    if (hq < 0 || this.bAlive[hq] !== 1) return false;
    const hx = this.buildingX(hq);
    const hz = this.buildingZ(hq);
    const a = this.rng.next() * Math.PI * 2;
    const r = this.rng.next() * 50;
    return this.layAmbush(hx + (x - hx) * share + Math.cos(a) * r, hz + (z - hz) * share + Math.sin(a) * r);
  }

  /**
   * Beasts lie down under the snow at a point, if it is a fair place for it: on the map, out of the
   * player's sight, clear of the people's buildings and of the nests, the main well and every other ambush.
   */
  private layAmbush(x: number, z: number): boolean {
    if (x < 80 || z < 80 || x > MAP_SIZE - 80 || z > MAP_SIZE - 80) return false;
    if (this.fog[0].isVisible(x, z) || Math.hypot(x - WELL_X, z - WELL_Z) < 300) return false;
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] === 0) continue;
      const half = (BUILDING_DEFS[this.bKind[k]].size * CELL) / 2;
      const clear = this.bTeam[k] === TEAM_BEAST ? 120 : AMBUSH_CLEAR;
      if (Math.hypot(this.buildingX(k) - x, this.buildingZ(k) - z) - half < clear) return false;
    }
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST || this.beasts.role[i] !== BEAST_LURK) continue;
      if (Math.hypot(this.uX[i] - x, this.uZ[i] - z) < AMBUSH_APART) return false;
    }
    const late = this.step > 12 * 60 * SIM_HZ;
    const count = AMBUSH_SIZE + (late ? 1 : 0);
    const p = this.armyProfile(0, this.profile);
    let n = 0;
    for (let m = 0; m < count; m++) {
      const kind = UNIT_BEAST_FIRST + counterTier(p, late ? 3 : 2, this.rng.next()) - 1;
      if (this.spawnBeast(kind, x, z, 16, BEAST_LURK, NEST_WARBAND, x, z) >= 0) n++;
    }
    return n > 0;
  }

  /** Something came too close to an ambusher, or hit it: it and every ambusher near it burst out of the snow. */
  private spring(i: number): void {
    const b = this.beasts;
    const x = this.uX[i];
    const z = this.uZ[i];
    let n = 0;
    for (let j = 0; j < this.uHigh; j++) {
      if (this.uAlive[j] !== 1 || this.uTeam[j] !== TEAM_BEAST || b.role[j] !== BEAST_LURK) continue;
      if (Math.hypot(this.uX[j] - x, this.uZ[j] - z) > LURK_GROUP) continue;
      b.role[j] = BEAST_WANDER;
      b.homeX[j] = this.uX[j];
      b.homeZ[j] = this.uZ[j];
      this.uDestX[j] = this.uX[j];
      this.uDestZ[j] = this.uZ[j];
      this.uTarget[j] = -1;
      n++;
    }
    this.ev.emit(EV_WARBAND, WB_EV_AMBUSH, x, z, n);
  }

  /** Does the hero sense this ambusher under the snow? Only from the second realm on, and closer than sight. */
  sensed(i: number): boolean {
    const h = this.heroId;
    if (h < 0 || this.uAlive[h] !== 1) return false;
    const r = LURK_SENSE[Math.min(LURK_SENSE.length - 1, this.hero.realm)];
    return r > 0 && Math.hypot(this.uX[h] - this.uX[i], this.uZ[h] - this.uZ[i]) <= r;
  }

  /**
   * Is this unit hidden from a side even where that side can see? An ambusher is, until it springs,
   * except from the player's side when the hero senses it.
   */
  hiddenFrom(i: number, team: number): boolean {
    if (team === TEAM_BEAST || this.uTeam[i] !== TEAM_BEAST || this.beasts.role[i] !== BEAST_LURK) return false;
    if (team < TEAM_HUMAN && this.links.near(SITE_RADAR, team, this.uX[i], this.uZ[i], RADAR_REVEAL)) return false;
    return !(team === 0 && this.sensed(i));
  }

  /**
   * Is this unit an ambusher still lying in wait? Nothing picks one out by itself, sensed or not: it is
   * shot at only when it is ordered to be, and otherwise found by walking into it.
   */
  lurking(i: number): boolean {
    return this.uTeam[i] === TEAM_BEAST && this.beasts.role[i] === BEAST_LURK;
  }

  // ------------------------------------------------------------------ encounters

  /**
   * Once a step: the encounter under way runs its course, and when nothing is under way the next one
   * is announced on time (sim/encounters.ts). Nothing new begins while the tide is on.
   */
  private updateEncounters(): void {
    const n = this.encounters;
    if (this.winner >= 0) return;
    if (n.phase === ENC_IDLE) {
      if (this.step < n.next) return;
      if (this.beasts.lit && this.beasts.boss >= 0) {
        n.next = this.step + ENC_RETRY * SIM_HZ;
        return;
      }
      const kind = n.draw();
      if (!this.beginEncounter(kind)) {
        /* Nowhere to put it: it goes back in the bag and is tried again a little later. */
        n.bag &= ~(1 << kind);
        n.next = this.step + ENC_RETRY * SIM_HZ;
      }
      return;
    }
    n.timer -= DT;
    switch (n.kind) {
      case ENC_METEOR:
        this.updateMeteor();
        break;
      case ENC_STAMPEDE:
        this.updateStampede();
        break;
      case ENC_RUIN:
        this.updateRuin();
        break;
      case ENC_WRECK:
        this.updateWreck();
        break;
    }
  }

  /** Put an encounter of a kind somewhere and tell the battle. False when there is nowhere for it. */
  private beginEncounter(kind: number): boolean {
    const n = this.encounters;
    const site = kind === ENC_RUIN ? this.ruinSite() : this.openSite();
    if (site < 0) return false;
    n.kind = kind;
    n.count++;
    n.x = ((site % GRID) + 0.5) * CELL;
    n.z = (((site / GRID) | 0) + 0.5) * CELL;
    n.progress = 0;
    n.stirred = 0;
    n.size = 0;
    n.escaped = 0;
    switch (kind) {
      case ENC_METEOR:
        n.phase = ENC_WARN;
        n.timer = METEOR_WARN;
        break;
      case ENC_STAMPEDE: {
        /* A straight line across the map through the site, from one edge to the other. */
        const angle = n.rng.next() * Math.PI * 2;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const back = edgeReach(n.x, n.z, -dx, -dz);
        const on = edgeReach(n.x, n.z, dx, dz);
        n.ax = n.x - dx * back;
        n.az = n.z - dz * back;
        n.bx = n.x + dx * on;
        n.bz = n.z + dz * on;
        n.phase = ENC_WARN;
        n.timer = STAMPEDE_WARN;
        break;
      }
      case ENC_RUIN: {
        n.phase = ENC_ACTIVE;
        n.timer = RUIN_TIME;
        /* Something else has heard the signal too. */
        const guards = n.count > 4 ? [2, 2, 1, 1] : [1, 1, 2];
        for (const offset of guards) this.spawnBeast(UNIT_BEAST_FIRST + offset, n.x, n.z, 30, BEAST_GUARD, -1, n.x, n.z);
        break;
      }
      case ENC_WRECK:
        n.phase = ENC_WARN;
        n.timer = WRECK_WARN;
        break;
    }
    this.ev.emit(EV_ENCOUNTER, kind, ENC_EV_ANNOUNCE, n.x, n.z, n.timer);
    return true;
  }

  /**
   * A cell out on the ice within reach of the player's base, clear of every building and of the main
   * well, on walkable ground; -1 when the encounter's generator finds none.
   */
  private openSite(): number {
    const n = this.encounters;
    const hq = this.teams[0].hq;
    const ox = hq >= 0 && this.bAlive[hq] === 1 ? this.buildingX(hq) : MAP_SIZE / 2;
    const oz = hq >= 0 && this.bAlive[hq] === 1 ? this.buildingZ(hq) : MAP_SIZE / 2;
    for (let t = 0; t < 48; t++) {
      const angle = n.rng.next() * Math.PI * 2;
      const d = ENC_NEAR + (ENC_FAR - ENC_NEAR) * n.rng.next();
      const x = ox + Math.cos(angle) * d;
      const z = oz + Math.sin(angle) * d;
      if (x < 200 || z < 200 || x > MAP_SIZE - 200 || z > MAP_SIZE - 200) continue;
      if (this.grid.isBlockedAt(x, z)) continue;
      if (Math.hypot(x - WELL_X, z - WELL_Z) < ENC_WELL_CLEAR) continue;
      if (this.nearBuilding(x, z, ENC_CLEAR)) continue;
      return cellOf(x, z);
    }
    return -1;
  }

  /** A walkable cell of the old ruins within a long walk of the player's base, well clear of any building; -1 when none is found. */
  private ruinSite(): number {
    const n = this.encounters;
    const hq = this.teams[0].hq;
    const ox = hq >= 0 && this.bAlive[hq] === 1 ? this.buildingX(hq) : MAP_SIZE / 2;
    const oz = hq >= 0 && this.bAlive[hq] === 1 ? this.buildingZ(hq) : MAP_SIZE / 2;
    for (let t = 0; t < 2000; t++) {
      const c = Math.floor(n.rng.next() * GRID * GRID);
      if (this.biomes.kind[c] !== BIOME_RUINS || this.grid.blocked[c] !== 0) continue;
      const x = ((c % GRID) + 0.5) * CELL;
      const z = (((c / GRID) | 0) + 0.5) * CELL;
      if (Math.hypot(x - ox, z - oz) > RUIN_FAR) continue;
      if (this.nearBuilding(x, z, RUIN_CLEAR)) continue;
      return c;
    }
    return -1;
  }

  /** Is any building, of any side, within `r` metres of a point, edge to point? */
  private nearBuilding(x: number, z: number, r: number): boolean {
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] === 0) continue;
      const half = (BUILDING_DEFS[this.bKind[k]].size * CELL) / 2;
      if (Math.hypot(this.buildingX(k) - x, this.buildingZ(k) - z) - half < r) return true;
    }
    return false;
  }

  /** Something comes down out of the sky: everything on the ground or in the air near it is hurt, the more the nearer. */
  private impact(x: number, z: number, radius: number, dmg: number): void {
    for (let j = 0; j < this.uHigh; j++) {
      if (this.uAlive[j] !== 1 || this.untouchable(this.uKind[j])) continue;
      const d = Math.max(0, Math.hypot(this.uX[j] - x, this.uZ[j] - z) - UNIT_DEFS[this.uKind[j]].radius);
      if (d > radius) continue;
      this.damage(-1, j, dmg * (1 - (0.6 * d) / radius), DMG_EXPLOSIVE);
    }
  }

  /** The first of the player's units, on the ground or in the air, within `r` metres of a point; -1 for none. */
  private playerUnitNear(x: number, z: number, r: number): number {
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== 0 || this.layerOf(this.uKind[i]) === LAYER_ORBIT) continue;
      if (Math.hypot(this.uX[i] - x, this.uZ[i] - z) <= r) return i;
    }
    return -1;
  }

  /** What an encounter pays the player's side. Minerals stop at what the base can hold. */
  private reward(minerals: number, rare: number): void {
    const st = this.teams[0];
    st.minerals = Math.max(st.minerals, Math.min(st.mineralCap, st.minerals + minerals));
    st.rare += rare;
  }

  /** The meteor: a warning, the fall, and then a crystal lying in the crater for whoever gets to it first. */
  private updateMeteor(): void {
    const n = this.encounters;
    if (n.phase === ENC_WARN) {
      if (n.timer > 0) return;
      this.impact(n.x, n.z, METEOR_RADIUS, METEOR_DAMAGE);
      n.phase = ENC_ACTIVE;
      n.timer = METEOR_CACHE;
      this.ev.emit(EV_ENCOUNTER, ENC_METEOR, ENC_EV_ARRIVE, n.x, n.z, METEOR_RADIUS);
      return;
    }
    if (this.playerUnitNear(n.x, n.z, METEOR_REACH) >= 0) {
      this.reward(METEOR_MINERALS, METEOR_RARE);
      this.ev.emit(EV_ENCOUNTER, ENC_METEOR, ENC_EV_DONE, n.x, n.z, METEOR_RARE);
      n.end(this.step);
      return;
    }
    if (n.timer <= 0) {
      this.ev.emit(EV_ENCOUNTER, ENC_METEOR, ENC_EV_FAILED, n.x, n.z, 0);
      n.end(this.step);
    }
  }

  /** The herd: a warning, then the beasts come over one edge and make for the other, fighting whatever they meet. */
  private updateStampede(): void {
    const n = this.encounters;
    const b = this.beasts;
    if (n.phase === ENC_WARN) {
      if (n.timer > 0) return;
      const size = herdSize(n.count);
      for (let k = 0; k < size; k++) {
        const kind = UNIT_BEAST_FIRST + herdTier(n.count, k) - 1;
        if (this.spawnBeast(kind, n.ax, n.az, 40, BEAST_HERD, NEST_STAMPEDE, n.bx, n.bz) >= 0) n.size++;
      }
      n.phase = ENC_ACTIVE;
      n.timer = STAMPEDE_TIME;
      this.ev.emit(EV_ENCOUNTER, ENC_STAMPEDE, ENC_EV_ARRIVE, n.ax, n.az, n.size);
      return;
    }
    if (this.step % 15 !== 0 && n.timer > 0) return;
    let left = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST || b.nest[i] !== NEST_STAMPEDE) continue;
      if (Math.hypot(this.uX[i] - n.bx, this.uZ[i] - n.bz) <= STAMPEDE_EXIT) {
        /* Over the far edge and gone. */
        b.nest[i] = -1;
        this.despawnUnit(i);
        n.escaped++;
        continue;
      }
      if (n.timer <= 0) {
        /* Too long on the way: what is left settles where it stands. */
        b.nest[i] = -1;
        b.role[i] = BEAST_WANDER;
        b.homeX[i] = this.uX[i];
        b.homeZ[i] = this.uZ[i];
        n.escaped++;
        continue;
      }
      left++;
    }
    if (left > 0) return;
    this.ev.emit(EV_ENCOUNTER, ENC_STAMPEDE, ENC_EV_DONE, n.x, n.z, n.size - n.escaped, n.escaped);
    n.end(this.step);
  }

  /** The signal: the hero reads it by standing at it, a few seconds in all, before it fades. */
  private updateRuin(): void {
    const n = this.encounters;
    const h = this.heroId;
    if (h >= 0 && this.uAlive[h] === 1 && Math.hypot(this.uX[h] - n.x, this.uZ[h] - n.z) <= RUIN_REACH) {
      n.progress = Math.min(1, n.progress + DT / RUIN_READ);
      if (n.progress >= 1) {
        this.dropHusk(n.x, n.z, RUIN_RELIC_TIER, 1);
        this.ev.emit(EV_ENCOUNTER, ENC_RUIN, ENC_EV_DONE, n.x, n.z, 1);
        n.end(this.step);
        return;
      }
    }
    if (n.timer <= 0) {
      this.ev.emit(EV_ENCOUNTER, ENC_RUIN, ENC_EV_FAILED, n.x, n.z, 0);
      n.end(this.step);
    }
  }

  /** The wreck: it comes down, then the player's units take it apart, and halfway through the beasts hear it. */
  private updateWreck(): void {
    const n = this.encounters;
    if (n.phase === ENC_WARN) {
      if (n.timer > 0) return;
      this.impact(n.x, n.z, WRECK_RADIUS, WRECK_DAMAGE);
      n.phase = ENC_ACTIVE;
      n.timer = WRECK_TIME;
      this.ev.emit(EV_ENCOUNTER, ENC_WRECK, ENC_EV_ARRIVE, n.x, n.z, WRECK_RADIUS);
      return;
    }
    let crew = 0;
    for (let i = 0; i < this.uHigh && crew < WRECK_CREW; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== 0 || this.layerOf(this.uKind[i]) !== LAYER_GROUND) continue;
      if (Math.hypot(this.uX[i] - n.x, this.uZ[i] - n.z) <= WRECK_REACH) crew++;
    }
    n.progress = Math.min(1, n.progress + (DT * crew) / WRECK_WORK);
    if (n.stirred === 0 && n.progress >= WRECK_STIR) {
      n.stirred = 1;
      const angle = n.rng.next() * Math.PI * 2;
      const sx = Math.min(MAP_SIZE - 40, Math.max(40, n.x + Math.cos(angle) * WRECK_STIR_FROM));
      const sz = Math.min(MAP_SIZE - 40, Math.max(40, n.z + Math.sin(angle) * WRECK_STIR_FROM));
      const pack = n.count > 4 ? [1, 1, 2, 2, 0] : [0, 0, 1, 1];
      for (const offset of pack) this.spawnBeast(UNIT_BEAST_FIRST + offset, sx, sz, 30, BEAST_HERD, -1, n.x, n.z);
      this.ev.emit(EV_ENCOUNTER, ENC_WRECK, ENC_EV_STIR, sx, sz, pack.length);
    }
    if (n.progress >= 1) {
      this.reward(WRECK_MINERALS, WRECK_RARE);
      this.ev.emit(EV_ENCOUNTER, ENC_WRECK, ENC_EV_DONE, n.x, n.z, WRECK_MINERALS);
      n.end(this.step);
      return;
    }
    if (n.timer <= 0) {
      this.ev.emit(EV_ENCOUNTER, ENC_WRECK, ENC_EV_FAILED, n.x, n.z, 0);
      n.end(this.step);
    }
  }

  /**
   * Where the encounter under way wants the player to look, for the marker: false when nothing is
   * under way. For a herd it is the herd itself, once it is on the map.
   */
  encounterTarget(out: { x: number; z: number }): boolean {
    const n = this.encounters;
    if (n.phase === ENC_IDLE) return false;
    out.x = n.x;
    out.z = n.z;
    if (n.kind !== ENC_STAMPEDE) return true;
    if (n.phase === ENC_WARN) {
      out.x = n.ax;
      out.z = n.az;
      return true;
    }
    let sx = 0;
    let sz = 0;
    let count = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST || this.beasts.nest[i] !== NEST_STAMPEDE) continue;
      sx += this.uX[i];
      sz += this.uZ[i];
      count++;
    }
    if (count === 0) return false;
    out.x = sx / count;
    out.z = sz / count;
    return true;
  }
  // ------------------------------------------------------------------ the quest line

  /** May the hero wake the base core from where it stands? Only while the core is asleep and the hero is beside it. */
  canRepairCore(): boolean {
    const i = this.heroId;
    if (this.coreOnline || i < 0 || this.uAlive[i] !== 1) return false;
    const hq = this.teams[0].hq;
    if (hq < 0) return false;
    return Math.hypot(this.uX[i] - this.buildingX(hq), this.uZ[i] - this.buildingZ(hq)) <= CORE_REACH;
  }

  /** Begin waking the base core. Like smelting, it takes a few seconds of standing still. */
  startRepair(): boolean {
    if (!this.canRepairCore()) return false;
    const h = this.hero;
    h.smelt = 0;
    h.smeltTier = 0;
    h.channel = 0;
    this.repair = DT;
    return true;
  }

  /** Once a step: the line moves on as soon as what it asks for has happened. */
  private updateGuide(): void {
    const i = this.heroId;
    while (this.guideStep < GUIDE_COUNT && this.guideReached(this.guideStep)) {
      this.guideStep++;
      if (i >= 0 && this.uAlive[i] === 1) {
        this.guideX = this.uX[i];
        this.guideZ = this.uZ[i];
      }
      this.ev.emit(EV_GUIDE, this.guideStep);
    }
  }

  private guideReached(step: number): boolean {
    switch (step) {
      case GUIDE_WAKE: {
        const i = this.heroId;
        return i >= 0 && this.uAlive[i] === 1 && Math.hypot(this.uX[i] - this.guideX, this.uZ[i] - this.guideZ) >= WAKE_STEPS;
      }
      case GUIDE_SMELT:
        return this.smelted > 0;
      case GUIDE_HUNT:
        return this.kills > 0;
      case GUIDE_CORE:
        return this.coreOnline;
      case GUIDE_BUILD:
        return this.built >= BUILD_GOAL;
      case GUIDE_CREW:
        return this.trained >= CREW_GOAL;
      case GUIDE_NEST:
        return this.obj[OBJ_NEST] === 1;
      case GUIDE_REALM:
        return this.obj[OBJ_REALM] === 1;
      case GUIDE_RADAR:
        return this.hasBuilding(0, BUILDING_RADAR) >= 0;
      case GUIDE_FAR_NEST:
        return this.farNest() < 0;
      case GUIDE_BLOCKADE:
        return this.obj[OBJ_BLOCKADE] === 1;
      case GUIDE_WELL:
        return this.obj[OBJ_WELL] === 1;
      default:
        return this.obj[OBJ_BOSS] === 1;
    }
  }

  /**
   * Where the quest line points right now, in simulation coordinates; false when it points nowhere.
   * The interface asks a few times a second, so it writes into `out` and allocates nothing.
   */
  guideTarget(out: { x: number; z: number; label: string }): boolean {
    const i = this.heroId;
    const hx = i >= 0 ? this.uX[i] : MAP_SIZE / 2;
    const hz = i >= 0 ? this.uZ[i] : MAP_SIZE / 2;
    let best = Infinity;
    out.label = '';
    switch (this.guideStep) {
      case GUIDE_SMELT:
      case GUIDE_REALM:
        for (let k = 0; k < this.husks.high; k++) {
          if (this.husks.alive[k] === 0) continue;
          const d = Math.hypot(this.husks.x[k] - hx, this.husks.z[k] - hz);
          if (d >= best) continue;
          best = d;
          out.x = this.husks.x[k];
          out.z = this.husks.z[k];
        }
        out.label = '星骸';
        return best < Infinity;
      case GUIDE_HUNT:
        for (let j = 0; j < this.uHigh; j++) {
          if (this.uAlive[j] !== 1 || this.uTeam[j] !== TEAM_BEAST || this.asleep(j)) continue;
          /* The first hunt is a first-tier beast; after that the nearest of any kind will do. */
          const d = Math.hypot(this.uX[j] - hx, this.uZ[j] - hz) + (this.uKind[j] === UNIT_SHARDLING ? 0 : 1000);
          if (d >= best) continue;
          best = d;
          out.x = this.uX[j];
          out.z = this.uZ[j];
        }
        out.label = '星兽';
        return best < Infinity;
      case GUIDE_CORE:
      case GUIDE_BUILD:
      case GUIDE_CREW: {
        const hq = this.teams[0].hq;
        if (hq < 0) return false;
        out.x = this.buildingX(hq);
        out.z = this.buildingZ(hq);
        out.label = this.guideStep === GUIDE_CORE ? '据点核心' : '据点';
        return true;
      }
      case GUIDE_NEST:
        for (let k = 0; k < this.bHigh; k++) {
          if (this.bAlive[k] !== 1 || this.bKind[k] !== BUILDING_NEST) continue;
          const d = Math.hypot(this.buildingX(k) - hx, this.buildingZ(k) - hz);
          if (d >= best) continue;
          best = d;
          out.x = this.buildingX(k);
          out.z = this.buildingZ(k);
        }
        out.label = '晶巢';
        return best < Infinity;
      case GUIDE_RADAR: {
        const hq = this.teams[0].hq;
        if (hq < 0) return false;
        out.x = this.buildingX(hq);
        out.z = this.buildingZ(hq);
        out.label = '据点';
        return true;
      }
      case GUIDE_FAR_NEST: {
        const k = this.farNest();
        if (k < 0) return false;
        out.x = this.buildingX(k);
        out.z = this.buildingZ(k);
        out.label = '冰湖对岸的晶巢';
        return true;
      }
      case GUIDE_WELL:
        out.x = WELL_X;
        out.z = WELL_Z;
        out.label = '地脉井';
        return true;
      case GUIDE_BLOCKADE: {
        const hq = this.teams[TEAM_STILL].hq;
        if (hq < 0 || this.bAlive[hq] !== 1) return false;
        out.x = this.buildingX(hq);
        out.z = this.buildingZ(hq);
        out.label = '静井';
        return true;
      }
      case GUIDE_BOSS:
        for (let j = 0; j < this.uHigh; j++) {
          if (this.uAlive[j] !== 1 || this.uKind[j] !== UNIT_FROSTSPINE) continue;
          out.x = this.uX[j];
          out.z = this.uZ[j];
          out.label = '霜脊';
          return true;
        }
        return false;
      default:
        return false;
    }
  }

  private packGuide(): number[] {
    return [this.guideStep, this.guideX, this.guideZ, this.coreOnline ? 1 : 0, this.repair, this.smelted, this.kills, this.built, this.trained];
  }

  // ------------------------------------------------------------------ public API

  issue(cmd: Command): void {
    this.cmds.push(cmd);
  }

  /** The player's own hands on the machine: movement, aim and fire, written straight into the unit. */
  heroControl(moveX: number, moveZ: number, aimX: number, aimZ: number, fire: boolean, climb = 0, sprint = false, jump = false, glide = false): void {
    const i = this.heroId;
    if (i < 0 || !this.uAlive[i]) return;
    this.uOrder[i] = ORDER_HERO;
    this.uMoveX[i] = moveX;
    this.uMoveZ[i] = moveZ;
    const len = Math.hypot(aimX, aimZ);
    if (len > 1e-6) {
      this.uAimX[i] = aimX / len;
      this.uAimZ[i] = aimZ / len;
    }
    this.uFire[i] = fire ? 1 : 0;
    this.heroClimb = climb;
    this.heroSprint = sprint;
    this.heroJump = jump;
    this.heroGlide = glide;
  }

  /** From the third realm the hero's core senses every nest and stronghold within CORE_SENSE metres, seen or not. */
  coreSenses(x: number, z: number): boolean {
    const i = this.heroId;
    if (this.hero.realm < REALM_GLIDE || i < 0) return false;
    return Math.hypot(x - this.uX[i], z - this.uZ[i]) <= CORE_SENSE;
  }

  /** How dark it is now: as the day stands, or as the hero's star commands it. */
  nightNow(): number {
    return this.hero.star === 1 ? 0 : this.hero.star === 2 ? 1 : nightAt(this.step);
  }

  /** Where the day stands now: 0 at dawn, a quarter at noon, a half at dusk, three quarters at midnight. */
  phaseNow(): number {
    return this.hero.star === 1 ? 0.25 : this.hero.star === 2 ? 0.75 : dayPhase(this.step);
  }

  /** The hour of the day now, from 0 to 24. */
  hourNow(): number {
    return (6 + 24 * this.phaseNow()) % 24;
  }

  /** The hero kindles or quenches the star: from the seventh realm, at a key. */
  commandStar(): boolean {
    if (this.arena === ARENA_ORBIT) return false;
    if (this.hero.realm < REALM_STAR) return false;
    this.hero.star = this.nightNow() > 0.5 ? 1 : 2;
    return true;
  }

  /**
   * May the hero take this unit over? Its own machines and aircraft, never infantry and never a ship in
   * orbit (docs/02 §3).
   */
  canBoard(i: number): boolean {
    if (i < 0 || this.uAlive[i] === 0 || this.uTeam[i] !== 0) return false;
    const kind = this.uKind[i];
    return GROUND_MACHINES.has(kind) || AIR_MACHINES.has(kind);
  }

  /** The most health a unit can have; the hero's own body is stronger than the machine it drives. */
  heroMaxHp(i: number): number {
    return UNIT_DEFS[this.uKind[i]].hp * (i === this.heroId ? hpMul(this.hero) : 1);
  }

  /**
   * Give the hero a unit to drive, or take the hero out of one. Wounds keep their share: what the hero
   * leaves goes back to the machine's own strength, what it takes over is scaled up.
   */
  setHero(id: number): void {
    const from = this.heroId;
    if (from === id) return;
    if (from >= 0 && this.uAlive[from] === 1) {
      const max = UNIT_DEFS[this.uKind[from]].hp;
      this.uHp[from] = Math.min(max, this.uHp[from] / this.appliedHpMul);
    }
    this.heroId = id;
    this.appliedHpMul = hpMul(this.hero);
    if (id >= 0 && this.uAlive[id] === 1) this.uHp[id] = Math.min(this.heroMaxHp(id), this.uHp[id] * this.appliedHpMul);
  }

  /**
   * The hero falls and gets up again (docs/02 §9.3). A pilot who falls while the command machine still
   * stands carries on in it, by remote. With no machine left the hero gets up at the base core after
   * RESPAWN_TIME, in a new one, and the husks it carried lie where it fell. Out of a fight for a while,
   * the body heals.
   */
  private updateHeroLife(): void {
    const h = this.hero;
    if (h.respawn > 0) {
      h.respawn -= DT;
      if (h.respawn <= 1e-6) {
        h.respawn = 0;
        this.reviveHero();
      }
      return;
    }
    const i = this.heroId;
    if (i < 0) return;
    if (this.uAlive[i] === 1) {
      if (this.step - h.hurtAt < REGEN_DELAY * SIM_HZ) return;
      const max = this.heroMaxHp(i);
      if (this.uHp[i] < max) this.uHp[i] = Math.min(max, this.uHp[i] + max * REGEN_RATE * DT);
      return;
    }
    if (h.mech >= 0 && h.mech !== i && this.uAlive[h.mech] === 1) {
      this.setHero(h.mech);
      h.hurtAt = this.step;
      this.ev.emit(EV_HERO, HERO_REMOTE, this.uX[h.mech], this.uZ[h.mech], 0);
      return;
    }
    h.mech = -1;
    const x = this.uX[i];
    const z = this.uZ[i];
    let dropped = 0;
    for (let t = 0; t < h.husks.length; t++) {
      for (let n = 0; n < h.husks[t]; n++) {
        /* A small heap, each one a little way round from the last, so they can be told apart and picked up again. */
        const a = dropped * 2.39996;
        const r = 3 + 1.2 * Math.sqrt(dropped);
        this.dropHusk(x + Math.cos(a) * r, z + Math.sin(a) * r, t + 1);
        dropped++;
      }
      h.husks[t] = 0;
    }
    h.smelt = 0;
    h.smeltTier = 0;
    h.channel = 0;
    h.shield = 0;
    this.heroId = -1;
    h.respawn = RESPAWN_TIME;
    h.falls++;
    this.ev.emit(EV_HERO, HERO_DOWN, x, z, dropped);
  }

  /** The hero gets up at the base core in a new command machine, whole. With no core there is nowhere to get up. */
  private reviveHero(): void {
    const h = this.hero;
    if (this.arena === ARENA_ORBIT) {
      const id = this.spawnUnit(UNIT_HERO, 0, MAP_SIZE / 2, MAP_SIZE / 2);
      if (id < 0) {
        h.respawn = 1;
        return;
      }
      this.setHero(id);
      this.uHp[id] = this.heroMaxHp(id);
      h.mech = id;
      h.hurtAt = this.step;
      this.ev.emit(EV_HERO, HERO_UP, this.uX[id], this.uZ[id], 0);
      return;
    }
    const hq = this.teams[0].hq;
    if (hq < 0 || this.bAlive[hq] !== 1) return;
    const cell = this.spawnCellNear(hq, BUILDING_DEFS[this.bKind[hq]]);
    const id = cell >= 0 ? this.spawnUnit(UNIT_HERO, 0, ((cell % GRID) + 0.5) * CELL, (((cell / GRID) | 0) + 0.5) * CELL) : -1;
    if (id < 0) {
      /* Nowhere free to stand just now: try again in a second. */
      h.respawn = 1;
      return;
    }
    this.setHero(id);
    this.uHp[id] = this.heroMaxHp(id);
    h.mech = id;
    h.hurtAt = this.step;
    this.ev.emit(EV_HERO, HERO_UP, this.uX[id], this.uZ[id], 0);
  }

  /** Leave a husk on the ground: the remains of a beast, or a relic of the old world. */
  dropHusk(x: number, z: number, tier: number, relic = 0): number {
    return this.husks.add(x, z, tier, relic);
  }

  /** The highest tier of husk within smelting reach of the hero, or 0 when there is none. */
  huskTierNear(i: number): number {
    let best = 0;
    for (let k = 0; k < this.husks.high; k++) {
      if (this.husks.alive[k] === 0) continue;
      if (Math.hypot(this.husks.x[k] - this.uX[i], this.husks.z[k] - this.uZ[i]) > smeltRadius(this.husks.tier[k])) continue;
      if (this.husks.tier[k] > best) best = this.husks.tier[k];
    }
    return best;
  }

  /** Begin smelting what lies within reach. It takes time, and moving puts an end to it. */
  startSmelt(): boolean {
    const i = this.heroId;
    if (i < 0 || this.uAlive[i] !== 1) return false;
    const tier = this.huskTierNear(i);
    if (tier === 0) return false;
    this.hero.smeltTier = tier;
    this.hero.smelt = 0;
    this.hero.channel = 0;
    return true;
  }

  /** Learn an art, or raise it by a level, out of the evolution points in the current stage. */
  learnSkill(id: number): boolean {
    return learnSkill(this.hero, id);
  }

  /**
   * Take the husks within reach into the hero's store instead of smelting them: they are the material a
   * breakthrough is paid with (docs/02 §5). Returns how many were taken.
   */
  storeHusks(): number {
    const i = this.heroId;
    if (i < 0 || this.uAlive[i] !== 1) return 0;
    const x = this.uX[i];
    const z = this.uZ[i];
    let n = 0;
    for (let k = 0; k < this.husks.high; k++) {
      if (this.husks.alive[k] === 0) continue;
      const tier = this.husks.tier[k];
      if (Math.hypot(this.husks.x[k] - x, this.husks.z[k] - z) > smeltRadius(tier)) continue;
      this.hero.husks[tier - 1]++;
      if (this.husks.relic[k] === 1) this.absorbRelic();
      this.husks.remove(k);
      n++;
    }
    if (n > 0) this.ev.emit(EV_STORE, x, z, n, 0);
    return n;
  }

  /** Break into the next realm, paying the husks it takes. */
  breakthrough(): boolean {
    if (!breakThrough(this.hero)) return false;
    this.rescaleHero();
    this.ev.emit(EV_REALM, this.hero.realm, 0);
    return true;
  }

  /**
   * Cast an art. For the arts that take a point, (x, z) is where the player is aiming. Damage is the
   * hero's weapon damage times the art's multiple, so the hero's realm counts once, inside damage().
   */
  castSkill(id: number, x: number, z: number): boolean {
    const h = this.hero;
    const i = this.heroId;
    if (id < 0 || id >= SKILL_COUNT || i < 0 || this.uAlive[i] !== 1 || !canCast(h, id)) return false;
    const def = SKILLS[id];
    const level = h.skills[id];
    const grown = 1 + def.grow * (level - 1);
    const kind = this.uKind[i];
    const base = UNIT_DEFS[kind].dmg;
    const team = this.uTeam[i];
    const hx = this.uX[i];
    const hz = this.uZ[i];
    switch (def.kind) {
      case 'cone': {
        const dmg = base * skillValue(def, level);
        const ax = this.uAimX[i];
        const az = this.uAimZ[i];
        for (let j = 0; j < this.uHigh; j++) {
          if (!this.uAlive[j] || this.uTeam[j] === team) continue;
          if (!this.fog[team].isVisible(this.uX[j], this.uZ[j])) continue;
          const ex = this.uX[j] - hx;
          const ez = this.uZ[j] - hz;
          const d = Math.hypot(ex, ez);
          if (d > def.radius + UNIT_DEFS[this.uKind[j]].radius) continue;
          if (d > 1 && (ex * ax + ez * az) / d < CONE_COS) continue;
          this.damage(i, j, dmg, DMG_ENERGY);
        }
        for (let k = 0; k < this.bHigh; k++) {
          if (!this.bAlive[k] || this.bTeam[k] === team) continue;
          const size = BUILDING_DEFS[this.bKind[k]].size;
          const ex = (this.bCx[k] + size / 2) * CELL - hx;
          const ez = (this.bCz[k] + size / 2) * CELL - hz;
          if (Math.max(0, Math.hypot(ex, ez) - (size * CELL) / 2) > def.radius) continue;
          if (!this.fog[team].isSeen(hx + ex, hz + ez)) continue;
          this.damage(i, BUILDING_ID_BASE + k, dmg, DMG_ENERGY);
        }
        break;
      }
      case 'shield':
        h.shield = def.time * grown;
        break;
      case 'strike': {
        const reach = STRIKE_REACH;
        const d = Math.hypot(x - hx, z - hz);
        const k = d > reach ? reach / d : 1;
        this.strikes.push([hx + (x - hx) * k, hz + (z - hz) * k, def.time, def.radius * grown, base * def.mul]);
        break;
      }
      case 'channel':
        h.channel = def.time;
        h.smelt = 0;
        h.smeltTier = 0;
        break;
      case 'blink': {
        const reach = def.radius * grown;
        const d = Math.hypot(x - hx, z - hz);
        const k = d > reach ? reach / d : 1;
        const cell = this.grid.nearestFree(cellOf(hx + (x - hx) * k, hz + (z - hz) * k), 6);
        if (cell < 0) return false;
        this.uX[i] = ((cell % GRID) + 0.5) * CELL;
        this.uZ[i] = (((cell / GRID) | 0) + 0.5) * CELL;
        this.uDestX[i] = this.uX[i];
        this.uDestZ[i] = this.uZ[i];
        this.uDestCell[i] = cell;
        break;
      }
      case 'nova':
        this.blast(hx, hz, def.radius, base * skillValue(def, level));
        break;
    }
    h.skillCd[id] = def.cd;
    this.ev.emit(EV_SKILL, id, x, z, def.radius);
    return true;
  }

  /** Everything of the hero's enemies within a radius of a point takes the damage. */
  private blast(x: number, z: number, radius: number, dmg: number): void {
    const hero = this.heroId;
    if (hero < 0 || this.uAlive[hero] !== 1) return;
    const team = this.uTeam[hero];
    for (let j = 0; j < this.uHigh; j++) {
      if (!this.uAlive[j] || this.uTeam[j] === team) continue;
      if (Math.hypot(this.uX[j] - x, this.uZ[j] - z) > radius + UNIT_DEFS[this.uKind[j]].radius) continue;
      if (!this.fog[team].isVisible(this.uX[j], this.uZ[j])) continue;
      this.damage(hero, j, dmg, DMG_ENERGY);
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || this.bTeam[k] === team) continue;
      const size = BUILDING_DEFS[this.bKind[k]].size;
      const bx = (this.bCx[k] + size / 2) * CELL;
      const bz = (this.bCz[k] + size / 2) * CELL;
      if (Math.max(0, Math.hypot(bx - x, bz - z) - (size * CELL) / 2) > radius) continue;
      if (!this.fog[team].isSeen(bx, bz)) continue;
      this.damage(hero, BUILDING_ID_BASE + k, dmg, DMG_ENERGY);
    }
  }

  /** The hero's body just changed: keep the hero unit's wounds in proportion to its new strength. */
  private rescaleHero(): void {
    const now = hpMul(this.hero);
    const i = this.heroId;
    if (i >= 0 && this.uAlive[i] === 1) {
      this.uHp[i] = Math.min(this.heroMaxHp(i), (this.uHp[i] / this.appliedHpMul) * now);
    }
    this.appliedHpMul = now;
  }

  private grantEp(ep: number): void {
    if (addEp(this.hero, ep) > 0) {
      this.rescaleHero();
      this.ev.emit(EV_STAGE, this.hero.realm, this.hero.stage);
    }
  }

  /**
   * The hero's own business, once a step: arts cool down, smelting and channelling run, strikes fall.
   * Moving puts an end to both smelting and channelling.
   */
  private updateHeroState(): void {
    const h = this.hero;
    /* Under the aurora the star-arts come back sooner. */
    const cool = this.weather === WEATHER_AURORA ? DT * AURORA_ARTS : DT;
    for (let s = 0; s < SKILL_COUNT; s++) if (h.skillCd[s] > 0) h.skillCd[s] = Math.max(0, h.skillCd[s] - cool);
    if (h.shield > 0) h.shield = Math.max(0, h.shield - DT);
    const i = this.heroId;
    const alive = i >= 0 && this.uAlive[i] === 1;
    /* Anything that has somewhere to go is moving: the hero's own hands, or an order from the command layer. */
    const order = alive ? this.uOrder[i] : ORDER_IDLE;
    const moving =
      alive &&
      (order === ORDER_MOVE ||
        order === ORDER_ATTACK_MOVE ||
        order === ORDER_ATTACK_UNIT ||
        (order === ORDER_HERO && Math.hypot(this.uMoveX[i], this.uMoveZ[i]) > 0.01));
    if (!alive || moving) {
      h.smelt = 0;
      h.smeltTier = 0;
      h.channel = 0;
    }
    if (alive && h.channel > 0) {
      h.channel -= DT;
      if (h.channel <= 0) {
        h.channel = 0;
        const def = SKILLS[3];
        const max = this.heroMaxHp(i);
        this.uHp[i] = Math.min(max, this.uHp[i] + max * skillValue(def, Math.max(1, h.skills[3])));
        this.collectHusks(i, def.radius, 0);
      }
    } else if (alive && h.smeltTier > 0) {
      h.smelt += DT;
      if (h.smelt >= smeltTime(h.smeltTier)) this.collectHusks(i, 0, h.smeltTier);
    }
    /* Waking the base core: a few seconds beside it, standing still. */
    if (this.repair > 0) {
      if (!alive || moving || !this.canRepairCore()) this.repair = 0;
      else {
        this.repair += DT;
        if (this.repair >= CORE_REPAIR_TIME) {
          this.repair = 0;
          this.coreOnline = true;
          this.economy();
          this.ev.emit(EV_CORE_ONLINE, this.uX[i], this.uZ[i]);
        }
      }
    }
    for (let s = this.strikes.length - 1; s >= 0; s--) {
      const st = this.strikes[s];
      st[2] -= DT;
      if (st[2] > 0) continue;
      this.strikes.splice(s, 1);
      /* Rows saved before the silo have five numbers; theirs is the hero's. */
      if (st[5] > 0) this.blastFor(st[5] - 1, st[0], st[1], st[3], st[4]);
      else this.blast(st[0], st[1], st[3], st[4]);
      this.ev.emit(EV_STRIKE, st[0], st[1], st[3], 0);
    }
  }

  /**
   * Smelt every husk within reach of a unit. `reach` is the radius of the art that does it at once; when
   * it is 0 each husk is taken only within its own reach. Returns the evolution points gained.
   */
  private collectHusks(i: number, reach: number, tier: number): number {
    const h = this.hero;
    h.smelt = 0;
    h.smeltTier = 0;
    const x = this.uX[i];
    const z = this.uZ[i];
    let ep = 0;
    for (let k = 0; k < this.husks.high; k++) {
      if (this.husks.alive[k] === 0) continue;
      const r = reach > 0 ? reach : smeltRadius(this.husks.tier[k]);
      if (Math.hypot(this.husks.x[k] - x, this.husks.z[k] - z) > r) continue;
      ep += huskEp(this.husks.tier[k]);
      if (this.husks.relic[k] === 1) this.absorbRelic();
      this.husks.remove(k);
    }
    if (ep > 0) {
      this.smelted++;
      this.grantEp(ep);
      this.ev.emit(EV_SMELT, x, z, tier, ep);
    }
    return ep;
  }

  /** A relic of the old world: one level of the first art the hero's realm allows and has not finished. */
  private absorbRelic(): void {
    const h = this.hero;
    for (let s = 0; s < SKILL_COUNT; s++) {
      if (h.realm >= SKILLS[s].realm && h.skills[s] < SKILL_MAX_LEVEL) {
        h.skills[s]++;
        return;
      }
    }
  }

  /** Take a unit out of the battle (a pilot climbing back into a machine, for instance). */
  despawnUnit(i: number): void {
    if (i < 0 || i >= this.uHigh || this.uAlive[i] === 0) return;
    this.uAlive[i] = 0;
    this.uFree.push(i);
    if (this.heroId === i) this.heroId = -1;
    if (this.hero.mech === i) this.hero.mech = -1;
  }

  /** Hand the hero back to the command layer (it keeps standing where it is). */
  releaseHero(): void {
    const i = this.heroId;
    this.heroClimb = 0;
    if (i >= 0 && this.uAlive[i] && this.uOrder[i] === ORDER_HERO) this.uOrder[i] = ORDER_IDLE;
  }

  /** Can this team see the point right now? */
  isVisibleTo(team: number, x: number, z: number): boolean {
    return this.fog[team].isVisible(x, z);
  }

  /** Has this team ever seen the point? */
  isSeenBy(team: number, x: number, z: number): boolean {
    return this.fog[team].isSeen(x, z);
  }

  knowsTech(team: number, id: number): boolean {
    return this.tech[team][id] === 1;
  }

  /** A finished building of a kind the team has, or -1. */
  hasBuilding(team: number, kind: number): number {
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] === 1 && this.bTeam[k] === team && this.bKind[k] === kind && this.bProgress[k] >= 1) return k;
    }
    return -1;
  }

  /** The nest on the far shore of the southern lake, or -1 once it has been destroyed. */
  farNest(): number {
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bKind[k] !== BUILDING_NEST) continue;
      if (Math.hypot(this.bCx[k] - FAR_NEST_SITE[0], this.bCz[k] - FAR_NEST_SITE[1]) <= FAR_NEST_REACH) return k;
    }
    return -1;
  }

  /** May the team build or train this yet? Everything that needs no technology may be built from the start. */
  buildingUnlocked(team: number, kind: number): boolean {
    /* A nest is grown, not built. */
    if (kind === BUILDING_NEST) return false;
    const tech = BUILDING_DEFS[kind].tech;
    return tech < 0 || this.tech[team][tech] === 1;
  }

  unitUnlocked(team: number, kind: number): boolean {
    const tech = UNIT_DEFS[kind].tech;
    return tech < 0 || this.tech[team][tech] === 1;
  }

  /** Everything that must be true before a technology can be started, the cost included. */
  canResearch(team: number, id: number): boolean {
    if (team === 0 && !this.coreOnline) return false;
    if (id < 0 || id >= TECH_COUNT || this.tech[team][id] === 1) return false;
    const st = this.teams[team];
    if (st.researching >= 0 || this.hasBuilding(team, BUILDING_LAB) < 0) return false;
    if (!needsMet(this.tech[team], id)) return false;
    const needs = TECH_INFO[id].needsBuilding;
    if (needs >= 0 && this.hasBuilding(team, needs) < 0) return false;
    return st.minerals >= TECH_COST[id] && st.rare >= TECH_RARE[id];
  }

  /** Start researching a technology. One at a time; the cost is paid now. */
  research(team: number, id: number): boolean {
    if (!this.canResearch(team, id)) return false;
    const st = this.teams[team];
    st.minerals -= TECH_COST[id];
    st.rare -= TECH_RARE[id];
    st.researching = id;
    st.researchProgress = 0;
    return true;
  }

  /** The middle of a building's footprint, in simulation coordinates. */
  buildingX(k: number): number {
    return (this.bCx[k] + BUILDING_DEFS[this.bKind[k]].size / 2) * CELL;
  }

  buildingZ(k: number): number {
    return (this.bCz[k] + BUILDING_DEFS[this.bKind[k]].size / 2) * CELL;
  }

  canPlace(kind: number, cx: number, cz: number): boolean {
    const size = BUILDING_DEFS[kind].size;
    for (let z = cz; z < cz + size; z++) {
      for (let x = cx; x < cx + size; x++) if (this.grid.isBlockedCell(x, z)) return false;
    }
    return true;
  }

  /** A free spot for a building near a cell, with a one-cell gap around it. -1 when there is none. */
  findSpot(kind: number, nearCell: number, minRing: number, maxRing: number): number {
    const cx = nearCell % GRID;
    const cz = (nearCell / GRID) | 0;
    const size = BUILDING_DEFS[kind].size;
    for (let r = minRing; r <= maxRing; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx;
          const z = cz + dz;
          if (x < 1 || z < 1 || x + size >= GRID - 1 || z + size >= GRID - 1) continue;
          let ok = true;
          for (let zz = z - 1; zz <= z + size && ok; zz++) {
            for (let xx = x - 1; xx <= x + size; xx++) {
              if (this.grid.isBlockedCell(xx, zz)) {
                ok = false;
                break;
              }
            }
          }
          if (ok) return z * GRID + x;
        }
      }
    }
    return -1;
  }

  placeBuilding(kind: number, team: number, cx: number, cz: number): number {
    const def = BUILDING_DEFS[kind];
    const st = this.teams[team];
    /* Nothing is built while the base core is asleep. */
    if (team === 0 && !this.coreOnline) return -1;
    /* A core and a nest are put down by the map, never built: a second core would take the first one's place. */
    if (kind === BUILDING_HQ || kind === BUILDING_NEST) return -1;
    if (!this.buildingUnlocked(team, kind) || !this.canPlace(kind, cx, cz)) return -1;
    if (st.minerals < def.cost || st.rare < def.rare) return -1;
    const k = this.addBuilding(kind, team, cx, cz, false);
    /* No room on the battlefield: nothing is paid and nothing is announced. */
    if (k < 0) return -1;
    st.minerals -= def.cost;
    st.rare -= def.rare;
    if (team === 0) this.built++;
    this.ev.emit(EV_BUILDING_PLACED, cx * CELL, cz * CELL, kind, team);
    /* Anything standing where the building went moves to the nearest free cell. */
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      if (this.uX[i] < cx * CELL || this.uX[i] >= (cx + def.size) * CELL) continue;
      if (this.uZ[i] < cz * CELL || this.uZ[i] >= (cz + def.size) * CELL) continue;
      const free = this.grid.nearestFree(cellOf(this.uX[i], this.uZ[i]));
      if (free >= 0) {
        this.uX[i] = ((free % GRID) + 0.5) * CELL;
        this.uZ[i] = (((free / GRID) | 0) + 0.5) * CELL;
      }
    }
    return k;
  }

  train(building: number, kind: number, team: number): boolean {
    if (team === 0 && !this.coreOnline) return false;
    if (building < 0 || building >= this.bHigh || !this.bAlive[building] || this.bTeam[building] !== team) return false;
    if (this.bProgress[building] < 1) return false;
    const def = BUILDING_DEFS[this.bKind[building]];
    if (!def.trains.includes(kind) || !this.unitUnlocked(team, kind)) return false;
    if (this.bQueue[building] >= QUEUE_MAX) return false;
    const unit = UNIT_DEFS[kind];
    const st = this.teams[team];
    if (st.minerals < unit.cost || st.rare < unit.rare) return false;
    /*
     * Counted here and now, and with what is already in the queues: the tally in the team state is only
     * brought up to date twice a second, and a unit in a queue is a mouth to feed as much as one in the field.
     */
    let fielded = 0;
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i] === 1 && this.uTeam[i] === team) fielded++;
    for (let k = 0; k < this.bHigh; k++) if (this.bAlive[k] === 1 && this.bTeam[k] === team) fielded += this.bQueue[k];
    if (fielded >= st.popCap) return false;
    st.minerals -= unit.cost;
    st.rare -= unit.rare;
    this.bQueueKinds[building * QUEUE_MAX + this.bQueue[building]] = kind;
    this.bQueue[building]++;
    this.bQueueKind[building] = this.bQueueKinds[building * QUEUE_MAX];
    if (team === 0) this.trained++;
    return true;
  }

  spawnUnit(kind: number, team: number, x: number, z: number): number {
    let i: number;
    if (this.uFree.length > 0) i = this.uFree.pop()!;
    else if (this.uHigh < MAX_UNITS) i = this.uHigh++;
    else return -1;
    this.uAlive[i] = 1;
    this.uKind[i] = kind;
    this.uTeam[i] = team;
    this.uX[i] = x;
    this.uZ[i] = z;
    this.uHeading[i] = 0;
    this.uHp[i] = UNIT_DEFS[kind].hp;
    this.uCd[i] = 0;
    this.uOrder[i] = ORDER_IDLE;
    this.uDestX[i] = x;
    this.uDestZ[i] = z;
    this.uDestCell[i] = cellOf(x, z);
    this.uTarget[i] = -1;
    this.uMoveX[i] = 0;
    this.uMoveZ[i] = 0;
    this.uAimX[i] = 0;
    this.uAimZ[i] = 1;
    this.uFire[i] = 0;
    this.uAlt[i] = this.arena === ARENA_ORBIT ? ORBIT_ALT : UNIT_DEFS[kind].alt;
    this.uCarry[i] = UNIT_DEFS[kind].carry;
    this.uXp[i] = 0;
    this.uRank[i] = 0;
    this.uDropCd[i] = 0;
    /* The slot may have held a beast: nothing of that life may leak into the unit that takes it. */
    const b = this.beasts;
    b.role[i] = 0;
    b.nest[i] = -1;
    b.homeX[i] = x;
    b.homeZ[i] = z;
    b.skillCd[i] = 0;
    b.skillWind[i] = 0;
    b.skillGo[i] = 0;
    b.skillX[i] = 0;
    b.skillZ[i] = 0;
    b.skillDx[i] = 0;
    b.skillDz[i] = 0;
    b.under[i] = 0;
    b.warded[i] = 0;
    return i;
  }

  /** Advance one fixed step. Events accumulate until whoever reads them calls ev.clear(). */
  stepOnce(): void {
    this.updateWeather();
    this.applyCommands();
    this.rebuildHash();
    this.updateHeroState();
    this.updateHeroLife();
    this.updateResearch();
    if (this.arena === ARENA_GROUND) {
      this.updateBeasts();
      if (this.wild) this.updateEncounters();
      if (this.wild) this.updateWarbands();
      this.updateObjectives();
      this.updateGuide();
    }
    if (this.step % FOG_EVERY === 0) this.updateFog();
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i]) this.updateUnit(i);
    this.collectOmens();
    this.separate();
    this.links.ensure(this);
    for (let k = 0; k < this.bHigh; k++) if (this.bAlive[k]) this.updateBuilding(k);
    if (this.step % 30 === 0) {
      this.economy();
      this.mend(30 * DT);
    }
    for (let t = 0; t < TEAM_COUNT; t++) if (this.cityDirty[t]) this.relayout(t);
    this.step++;
  }

  /** The sky follows the plan; the battle is told when it turns. */
  private updateWeather(): void {
    /* No sky to speak of in orbit. */
    if (this.arena === ARENA_ORBIT) return;
    const kind = this.weatherPlan.kindAt(this.step);
    if (kind === this.weather) return;
    this.weather = kind;
    this.ev.emit(EV_WEATHER, kind);
  }

  /** The act's goals are read off the state of the battle; reaching all of them wins the act. */
  private updateObjectives(): void {
    if (this.winner >= 0) return;
    let all = true;
    for (let id = 0; id < OBJ_COUNT; id++) {
      if (this.obj[id] === 1) continue;
      if (!this.objectiveReached(id)) {
        all = false;
        continue;
      }
      this.obj[id] = 1;
      this.ev.emit(EV_OBJECTIVE, id);
    }
    if (all) this.winner = 0;
  }

  private objectiveReached(id: number): boolean {
    switch (id) {
      case OBJ_NEST:
        return this.beasts.nestsRazed > 0;
      case OBJ_REALM:
        return this.hero.realm >= 2;
      case OBJ_BLOCKADE:
        return !this.blockaded();
      case OBJ_WELL:
        return this.beasts.lit;
      default:
        /* The master can only die once the well is lit, so the tide having no master means it is dead. */
        return this.beasts.lit && this.beasts.boss < 0;
    }
  }

  /**
   * Is this side at war with that one? Beasts are hostile to everyone; two strongholds are hostile to
   * each other only while they are at war.
   */
  hostile(a: number, b: number): boolean {
    if (a === b) return false;
    if (a === TEAM_BEAST || b === TEAM_BEAST) return true;
    return this.stanceAt(a, b) === STANCE_WAR;
  }

  /** How the strongholds a and b stand toward each other (sim/defs.ts STANCE_*). */
  stanceAt(a: number, b: number): number {
    return this.stance[a * TEAM_COUNT + b];
  }

  private setStance(a: number, b: number, stance: number): void {
    this.stance[a * TEAM_COUNT + b] = stance;
    this.stance[b * TEAM_COUNT + a] = stance;
  }

  /**
   * The other stronghold yields: its facilities, its people and its stores join the player's side
   * (docs/01 §1.3: a warlord who only respects force can be absorbed). Nobody wins by it.
   */
  private absorb(team: number): void {
    let joined = 0;
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1 || this.uTeam[i] !== team) continue;
      this.uTeam[i] = 0;
      this.uOrder[i] = ORDER_IDLE;
      this.uTarget[i] = -1;
      joined++;
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bTeam[k] !== team) continue;
      this.bTeam[k] = 0;
      this.bQueue[k] = 0;
      this.bQueueKind[k] = 0;
      for (let j = 0; j < QUEUE_MAX; j++) this.bQueueKinds[k * QUEUE_MAX + j] = 0;
      this.bTarget[k] = -1;
    }
    const from = this.teams[team];
    const to = this.teams[0];
    to.minerals = Math.min(to.mineralCap, to.minerals + from.minerals);
    to.rare += from.rare;
    to.units += joined;
    from.minerals = 0;
    from.rare = 0;
    from.units = 0;
    from.hq = -1;
    this.cityDirty[0] = true;
    this.cityDirty[team] = true;
    this.setStance(0, team, STANCE_ABSORBED);
    this.ev.emit(EV_ABSORB, team, joined);
  }

  // ------------------------------------------------------------------ commands

  private applyCommands(): void {
    if (this.cmds.length === 0) return;
    for (const c of this.cmds) this.apply(c);
    this.cmds.length = 0;
  }

  private apply(c: Command): void {
    /* A stronghold whose core is asleep takes no orders to build, train, rally or drop. */
    if (c.team === 0 && !this.coreOnline && c.t !== 'move' && c.t !== 'stop' && c.t !== 'attack') return;
    switch (c.t) {
      case 'move':
        for (const id of c.ids) {
          if (!this.ownsUnit(id, c.team)) continue;
          let dx = c.x;
          let dz = c.z;
          if (this.arena === ARENA_ORBIT) {
            /* A mark beyond the arena is brought back to its edge. */
            const ox = dx - MAP_SIZE / 2;
            const oz = dz - MAP_SIZE / 2;
            const d = Math.hypot(ox, oz);
            if (d > ARENA_ORBIT_R) {
              dx = MAP_SIZE / 2 + (ox / d) * ARENA_ORBIT_R;
              dz = MAP_SIZE / 2 + (oz / d) * ARENA_ORBIT_R;
            }
          }
          this.uOrder[id] = c.attack ? ORDER_ATTACK_MOVE : ORDER_MOVE;
          this.uDestX[id] = dx;
          this.uDestZ[id] = dz;
          this.uDestCell[id] = cellOf(dx, dz);
          this.uTarget[id] = -1;
        }
        break;
      case 'stop':
        for (const id of c.ids) {
          if (!this.ownsUnit(id, c.team)) continue;
          this.uOrder[id] = ORDER_IDLE;
          this.uTarget[id] = -1;
        }
        break;
      case 'attack':
        for (const id of c.ids) {
          if (!this.ownsUnit(id, c.team) || !this.canHit(UNIT_DEFS[this.uKind[id]], c.target)) continue;
          this.uOrder[id] = ORDER_ATTACK_UNIT;
          this.uTarget[id] = c.target;
        }
        break;
      case 'build':
        this.placeBuilding(c.kind, c.team, c.cx, c.cz);
        break;
      case 'train':
        this.train(c.building, c.kind, c.team);
        break;
      case 'drop':
        for (const id of c.ids) {
          if (!this.ownsUnit(id, c.team)) continue;
          const def = UNIT_DEFS[this.uKind[id]];
          if (def.drop <= 0 || this.uDropCd[id] > 0) continue;
          const cell = this.grid.nearestFree(cellOf(c.x, c.z), 6);
          if (cell < 0) continue;
          const x = ((cell % GRID) + 0.5) * CELL;
          const z = (((cell / GRID) | 0) + 0.5) * CELL;
          /* Only where the team has already been: a drop is not a way to see in the dark. */
          if (!this.fog[c.team].isSeen(x, z)) continue;
          this.uX[id] = x;
          this.uZ[id] = z;
          this.uDestX[id] = x;
          this.uDestZ[id] = z;
          this.uDestCell[id] = cell;
          this.uOrder[id] = ORDER_IDLE;
          this.uTarget[id] = -1;
          this.uDropCd[id] = def.drop;
          this.ev.emit(EV_DROP, x, z, this.uKind[id], c.team);
        }
        break;
      case 'silo':
        this.fireSilo(c.team, c.x, c.z);
        break;
      case 'rally':
        if (c.building >= 0 && c.building < this.bHigh && this.bAlive[c.building] && this.bTeam[c.building] === c.team) {
          this.bRallyX[c.building] = c.x;
          this.bRallyZ[c.building] = c.z;
        }
        break;
    }
  }

  private ownsUnit(id: number, team: number): boolean {
    return id >= 0 && id < this.uHigh && this.uAlive[id] === 1 && this.uTeam[id] === team;
  }

  // ------------------------------------------------------------------ units

  private rebuildHash(): void {
    const cells = HASH_N * HASH_N;
    this.hStart.fill(0);
    this.auraId.fill(-1);
    this.shieldN = 0;
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || this.bProgress[k] < 1) continue;
      const def = BUILDING_DEFS[this.bKind[k]];
      if (def.shield <= 0) continue;
      const n = this.shieldN++;
      this.shieldTeam[n] = this.bTeam[k];
      this.shieldX[n] = (this.bCx[k] + def.size / 2) * CELL;
      this.shieldZ[n] = (this.bCz[k] + def.size / 2) * CELL;
      this.shieldR[n] = def.shield;
    }
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      if (this.uKind[i] === UNIT_HERO) {
        const t = this.uTeam[i];
        this.auraId[t] = i;
        this.auraX[t] = this.uX[i];
        this.auraZ[t] = this.uZ[i];
      }
      const cx = Math.min(HASH_N - 1, Math.max(0, Math.floor(this.uX[i] / HASH)));
      const cz = Math.min(HASH_N - 1, Math.max(0, Math.floor(this.uZ[i] / HASH)));
      const c = cz * HASH_N + cx;
      this.hCell[i] = c;
      this.hStart[c + 1]++;
    }
    for (let c = 0; c < cells; c++) this.hStart[c + 1] += this.hStart[c];
    this.hCursor.set(this.hStart);
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      this.hItems[this.hCursor[this.hCell[i]]++] = i;
    }
  }

  private updateUnit(i: number): void {
    const def = UNIT_DEFS[this.uKind[i]];
    /* A jump carries the pilot over what is low; it is put back on free ground once it lands. */
    const leaping = i === this.heroId && this.uKind[i] === UNIT_FOOT && this.hero.air > 0;
    if (this.layerOf(this.uKind[i]) === LAYER_GROUND && !leaping && this.grid.isBlockedAt(this.uX[i], this.uZ[i])) this.unstick(i, def);
    if (this.uCd[i] > 0) this.uCd[i] -= DT;
    if (this.uDropCd[i] > 0) this.uDropCd[i] -= DT;
    /* A beast takes no orders: it lives by its role (sim/beasts.ts). */
    if (this.uTeam[i] === TEAM_BEAST) {
      this.updateBeast(i, def);
      return;
    }
    /* A warship climbs from its shipyard to orbit before it can do anything. */
    if (this.layerOf(this.uKind[i]) === LAYER_ORBIT && this.uAlt[i] < ORBIT_ALT) {
      this.uAlt[i] = Math.min(ORBIT_ALT, this.uAlt[i] + CLIMB_RATE * DT);
      return;
    }
    const order = this.uOrder[i];
    if (order === ORDER_HERO) {
      this.updateHero(i, def);
      return;
    }

    let target = this.uTarget[i];
    if (target >= 0 && (!this.isEnemyTarget(target, this.uTeam[i]) || !this.canHit(def, target))) {
      target = -1;
      this.uTarget[i] = -1;
    }
    if (order === ORDER_ATTACK_UNIT) {
      if (target < 0) this.uOrder[i] = ORDER_IDLE;
    } else if (order !== ORDER_MOVE && (this.step + i) % 6 === 0) {
      target = this.acquire(i, def, order === ORDER_ATTACK_MOVE, 0, 0);
      this.uTarget[i] = target;
    }

    let moved = false;
    if (target >= 0) {
      const tx = this.targetX(target);
      const tz = this.targetZ(target);
      const dx = tx - this.uX[i];
      const dz = tz - this.uZ[i];
      const d = Math.hypot(dx, dz);
      if (d <= this.rangeOf(i, def) + this.targetRadius(target)) {
        this.uHeading[i] = Math.atan2(dx, dz);
        if (this.uCd[i] <= 0 && def.dmg > 0) {
          this.uCd[i] = def.reload;
          this.emitShot(i, def, target);
          this.damage(i, target, def.dmg, def.dmgType);
        }
      } else if (order === ORDER_ATTACK_MOVE || order === ORDER_ATTACK_UNIT) {
        this.chase(i, def, target, dx, dz, d);
        moved = true;
      }
    }
    if (!moved && (this.uOrder[i] === ORDER_MOVE || this.uOrder[i] === ORDER_ATTACK_MOVE)) this.followField(i, def);
    if (def.carry > 0) this.updateLander(i, def);
  }

  /**
   * A lander puts its troops down where it is sent, one at a time, and fills up again over a shipyard.
   * It only drops once it has arrived (or is about to), so the troops land where they were ordered to go.
   */
  private updateLander(i: number, def: UnitDef): void {
    if ((this.step + i * 7) % 150 !== 0) return;
    const team = this.uTeam[i];
    const x = this.uX[i];
    const z = this.uZ[i];
    if (this.uCarry[i] < def.carry) {
      for (let k = 0; k < this.bHigh; k++) {
        if (!this.bAlive[k] || this.bTeam[k] !== team || this.bKind[k] !== BUILDING_SHIPYARD || this.bProgress[k] < 1) continue;
        const bx = (this.bCx[k] + 2.5) * CELL - x;
        const bz = (this.bCz[k] + 2.5) * CELL - z;
        if (bx * bx + bz * bz < 80 * 80) {
          this.uCarry[i] = def.carry;
          break;
        }
      }
    }
    const order = this.uOrder[i];
    if (this.uCarry[i] === 0 || order === ORDER_MOVE || order === ORDER_HERO) return;
    if (order === ORDER_ATTACK_MOVE && Math.hypot(this.uDestX[i] - x, this.uDestZ[i] - z) > 60) return;
    const cell = this.grid.nearestFree(cellOf(x, z), 2);
    if (cell < 0) return;
    const cx = ((cell % GRID) + 0.5) * CELL;
    const cz = (((cell / GRID) | 0) + 0.5) * CELL;
    if (Math.hypot(cx - x, cz - z) > 18) return;
    const id = this.spawnUnit(UNIT_SOLDIER, team, cx, cz);
    if (id < 0) return;
    this.uCarry[i]--;
    this.ev.emit(EV_UNIT_SPAWNED, cx, cz, UNIT_SOLDIER, team);
  }

  /** The event of a unit's shot at a target: what it looks like depends on where each of them is. */
  private emitShot(i: number, def: UnitDef, target: number): void {
    const tx = this.targetX(target);
    const tz = this.targetZ(target);
    if (this.arena === ARENA_GROUND && def.layer === LAYER_ORBIT) {
      this.ev.emit(EV_ORBIT_SHOT, tx, tz, this.uKind[i], this.uTeam[i]);
      return;
    }
    const up = target < BUILDING_ID_BASE && this.layerOf(this.uKind[target]) === LAYER_AIR;
    const type = this.layerOf(this.uKind[i]) === LAYER_AIR ? (up ? EV_SHOT_AIR : EV_SHOT_DOWN) : up ? EV_SHOT_UP : EV_SHOT;
    this.ev.emit(type, this.uX[i], this.uZ[i], tx, tz, def.dmgType, i);
  }

  private updateHero(i: number, def: UnitDef): void {
    const mx = this.uMoveX[i];
    const mz = this.uMoveZ[i];
    const len = Math.hypot(mx, mz);
    /* The pilot's own body: it runs while it has breath and jumps over what is low. */
    const h = this.hero;
    const foot = this.uKind[i] === UNIT_FOOT;
    const held = this.heroGlide && foot;
    let gliding = false;
    if (!foot) {
      h.air = 0;
      h.soar = 0;
    } else if (h.soar > 0 || (held && h.realm >= REALM_SOAR && h.air > 0)) {
      /* From the fifth realm the body needs no breath to stay up: it climbs while the key is held. */
      h.soar = held ? Math.min(SOAR_MAX, h.soar + SOAR_CLIMB * DT) : Math.max(0, h.soar - SOAR_SINK * DT);
      h.air = h.soar > 0 ? JUMP_TIME / 2 : 0;
    } else if (h.air > 0) {
      /* From the third realm it can glide: it falls slowly, goes faster and spends its breath. */
      gliding = held && h.realm >= REALM_GLIDE && h.stamina > 0;
      h.air = Math.max(0, h.air - DT * (gliding ? GLIDE_FALL : 1));
      if (gliding) h.stamina = Math.max(0, h.stamina - GLIDE_COST * DT);
    }
    const wantJump = this.heroJump;
    this.heroJump = false;
    if (wantJump && foot && h.air === 0 && h.stamina >= JUMP_COST) {
      h.air = JUMP_TIME;
      h.stamina -= JUMP_COST;
    }
    const run = this.heroSprint && foot && len > 0.01 && h.stamina >= FOOT_RUN_MIN;
    if (run) h.stamina = Math.max(0, h.stamina - DT);
    else if (!gliding) h.stamina = Math.min(FOOT_STAMINA, h.stamina + FOOT_REGEN * DT);
    /* A body that glides goes faster than a walk. */
    if (len > 0.01) this.moveBy(i, mx / len, mz / len, def.speed * DT * Math.min(1, len) * (gliding ? GLIDE_SPEED : run ? FOOT_RUN : 1));
    this.uHeading[i] = Math.atan2(this.uAimX[i], this.uAimZ[i]);
    /* What flies answers the player's hand on the throttle; what rolls or walks stays on the ground. */
    if (this.layerOf(this.uKind[i]) === LAYER_AIR) {
      this.uAlt[i] = Math.min(HERO_ALT_MAX, Math.max(HERO_ALT_MIN, this.uAlt[i] + this.heroClimb * HERO_CLIMB * DT));
    }
    if (this.uFire[i] === 0 || this.uCd[i] > 0) return;
    /* Fire at the nearest enemy in range that is roughly where the machine is pointing. */
    const t = this.acquire(i, def, false, this.uAimX[i], this.uAimZ[i]);
    if (t < 0) return;
    this.uCd[i] = def.reload;
    this.emitShot(i, def, t);
    this.damage(i, t, def.dmg, def.dmgType);
  }

  private followField(i: number, def: UnitDef): void {
    const dx = this.uDestX[i] - this.uX[i];
    const dz = this.uDestZ[i] - this.uZ[i];
    const d = Math.hypot(dx, dz);
    if (d < 3) {
      this.uOrder[i] = ORDER_IDLE;
      return;
    }
    if (this.layerOf(this.uKind[i]) !== LAYER_GROUND) {
      /* What flies goes straight to its mark. */
      this.moveBy(i, dx / d, dz / d, def.speed * DT);
      this.uHeading[i] = Math.atan2(dx, dz);
      return;
    }
    const field = this.grid.field(this.uDestCell[i]);
    let mx = dx / d;
    let mz = dz / d;
    let last = false;
    if (field) {
      const here = cellOf(this.uX[i], this.uZ[i]);
      const steps = field[here];
      if (steps !== 0) {
        const dir = steps > 0 ? this.grid.dirAt(field, here) : -1;
        if (dir < 0) {
          /* No way from here: the destination is walled in. */
          this.uOrder[i] = ORDER_IDLE;
          return;
        }
        mx = DIR_X[dir];
        mz = DIR_Z[dir];
      } else {
        /* In the target cell the field has nothing more to say: the last metres go straight to the mark. */
        last = true;
      }
    }
    const wasX = this.uX[i];
    const wasZ = this.uZ[i];
    this.moveBy(i, mx, mz, def.speed * DT);
    this.uHeading[i] = Math.atan2(mx, mz);
    /* A mark that cannot be reached from where it stands is given up, so that the unit is free again. */
    if (last && this.uX[i] === wasX && this.uZ[i] === wasZ) this.uOrder[i] = ORDER_IDLE;
  }

  private moveBy(i: number, dx: number, dz: number, dist: number): void {
    if (i === this.heroId) dist *= speedMul(this.hero);
    if (MECHS.has(this.uKind[i]) && this.uTeam[i] < TEAM_HUMAN && this.tech[this.uTeam[i]][TECH_LIGHTMECH] === 1) dist *= 1 + TECHFX_LIGHTMECH_SPEED;
    const ground = this.layerOf(this.uKind[i]) === LAYER_GROUND;
    /* Bare lake ice: whatever walks or rolls on it covers ground faster. */
    if (ground && this.biomes.kindAt(this.uX[i], this.uZ[i], CELL) === BIOME_LAKE) dist *= 1 + LAKE_SPEED_BONUS;
    /* The blizzard holds back whatever walks or rolls; the beasts were born in it. */
    if (ground && this.weather === WEATHER_STORM && this.uTeam[i] !== TEAM_BEAST) dist *= STORM_SPEED;
    const x = this.uX[i] + dx * dist;
    const z = this.uZ[i] + dz * dist;
    if (!ground) {
      /* Ships fly over everything on the ground and stay over the battlefield. */
      let px = Math.min(MAP_SIZE - 1, Math.max(1, x));
      let pz = Math.min(MAP_SIZE - 1, Math.max(1, z));
      if (this.arena === ARENA_ORBIT) {
        /* An orbit arena is round: what leaves it is turned back at its edge. */
        const ox = px - MAP_SIZE / 2;
        const oz = pz - MAP_SIZE / 2;
        const d = Math.hypot(ox, oz);
        if (d > ARENA_ORBIT_R) {
          px = MAP_SIZE / 2 + (ox / d) * ARENA_ORBIT_R;
          pz = MAP_SIZE / 2 + (oz / d) * ARENA_ORBIT_R;
        }
      }
      this.uX[i] = px;
      this.uZ[i] = pz;
      return;
    }
    /*
     * A step is taken only if it ends on a free cell: the two half-steps along the axes may both be
     * free while the corner between them is rock, and a unit that lands inside a rock has no way out
     * of it ever after (no field is drawn from a blocked cell).
     */
    const over = i === this.heroId && this.uKind[i] === UNIT_FOOT && this.hero.air > 0;
    const blocked = (px: number, pz: number): boolean => this.grid.isBlockedAt(px, pz) && !(over && this.grid.isLowAt(px, pz));
    if (!blocked(x, z)) {
      this.uX[i] = x;
      this.uZ[i] = z;
    } else if (!blocked(x, this.uZ[i])) this.uX[i] = x;
    else if (!blocked(this.uX[i], z)) this.uZ[i] = z;
  }

  /**
   * Something was built on top of a unit, or it was pushed into a rock: it walks out to the nearest
   * free cell. Without this it would stand there for ever, for no field has a way from a blocked cell.
   */
  private unstick(i: number, def: UnitDef): void {
    const here = cellOf(this.uX[i], this.uZ[i]);
    const out = this.grid.nearestFree(here, 16);
    if (out < 0 || out === here) return;
    const tx = ((out % GRID) + 0.5) * CELL;
    const tz = (((out / GRID) | 0) + 0.5) * CELL;
    const dx = tx - this.uX[i];
    const dz = tz - this.uZ[i];
    const d = Math.hypot(dx, dz);
    if (d < 1e-3) return;
    this.moveBy(i, dx / d, dz / d, Math.min(d, def.speed * DT));
    this.uHeading[i] = Math.atan2(dx, dz);
  }

  /** Push overlapping units apart so an army does not collapse into one point. */
  private separate(): void {
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      const c = this.hCell[i];
      const cx = c % HASH_N;
      const cz = (c / HASH_N) | 0;
      const ri = UNIT_DEFS[this.uKind[i]].radius;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= HASH_N || nz >= HASH_N) continue;
          const cc = nz * HASH_N + nx;
          for (let p = this.hStart[cc]; p < this.hStart[cc + 1]; p++) {
            const j = this.hItems[p];
            if (j <= i || !this.uAlive[j]) continue;
            const ex = this.uX[j] - this.uX[i];
            const ez = this.uZ[j] - this.uZ[i];
            const d = Math.hypot(ex, ez);
            const overlap = ri + UNIT_DEFS[this.uKind[j]].radius - d;
            if (overlap <= 0) continue;
            /* Two units on the same spot need a direction to separate along: take it from the index. */
            const ux = d > 1e-4 ? ex / d : Math.cos(i * 2.399);
            const uz = d > 1e-4 ? ez / d : Math.sin(i * 2.399);
            /*
             * What cannot walk is not pushed: the master of the tide stands on its well, and a crowd
             * round it must not walk it off across the map. The one that can walk takes the whole push.
             */
            const mi = UNIT_DEFS[this.uKind[i]].speed > 0;
            const mj = UNIT_DEFS[this.uKind[j]].speed > 0;
            if (!mi && !mj) continue;
            const push = mi && mj ? Math.min(overlap * 0.5, 1.5) : Math.min(overlap, 3);
            if (mi) this.moveBy(i, -ux, -uz, push);
            if (mj) this.moveBy(j, ux, uz, push);
          }
        }
      }
    }
  }

  /** The nearest enemy worth shooting. With an aim direction, only what is in front of it counts. */
  private acquire(i: number, def: UnitDef, chase: boolean, aimX: number, aimZ: number, reach = 0): number {
    const range = reach > 0 ? reach : this.rangeOf(i, def) + (chase ? ACQUIRE_CHASE : 0);
    const x = this.uX[i];
    const z = this.uZ[i];
    const team = this.uTeam[i];
    const aimed = aimX !== 0 || aimZ !== 0;
    let best = -1;
    let bestD = range * range;
    const cx = Math.min(HASH_N - 1, Math.max(0, Math.floor(x / HASH)));
    const cz = Math.min(HASH_N - 1, Math.max(0, Math.floor(z / HASH)));
    const span = Math.ceil(range / HASH);
    for (let hz = cz - span; hz <= cz + span; hz++) {
      for (let hx = cx - span; hx <= cx + span; hx++) {
        if (hx < 0 || hz < 0 || hx >= HASH_N || hz >= HASH_N) continue;
        const cc = hz * HASH_N + hx;
        for (let p = this.hStart[cc]; p < this.hStart[cc + 1]; p++) {
          const j = this.hItems[p];
          if (!this.uAlive[j] || !this.hostile(team, this.uTeam[j]) || this.asleep(j) || this.lurking(j) || this.beasts.under[j] === 1) continue;
          if ((this.hitsOf(def) & (1 << this.layerOf(this.uKind[j]))) === 0) continue;
          if (!this.fog[team].isVisible(this.uX[j], this.uZ[j])) continue;
          const ex = this.uX[j] - x;
          const ez = this.uZ[j] - z;
          const d2 = ex * ex + ez * ez;
          if (d2 >= bestD) continue;
          if (aimed) {
            const d = Math.sqrt(d2);
            if (d > 1 && (ex * aimX + ez * aimZ) / d < 0.5) continue;
          }
          bestD = d2;
          best = j;
        }
      }
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || !this.hostile(team, this.bTeam[k]) || (this.hitsOf(def) & HITS_GROUND) === 0) continue;
      const size = BUILDING_DEFS[this.bKind[k]].size;
      const bx = (this.bCx[k] + size / 2) * CELL;
      const bz = (this.bCz[k] + size / 2) * CELL;
      if (!this.fog[team].isVisible(bx, bz)) continue;
      const ex = bx - x;
      const ez = bz - z;
      const d = Math.max(0, Math.hypot(ex, ez) - (size * CELL) / 2);
      if (d * d >= bestD) continue;
      if (aimed) {
        const len = Math.hypot(ex, ez);
        if (len > 1 && (ex * aimX + ez * aimZ) / len < 0.5) continue;
      }
      bestD = d * d;
      best = BUILDING_ID_BASE + k;
    }
    return best;
  }

  /** Does this unit's weapon reach the layer the target is on? An anti-air truck cannot be ordered onto a tank. */
  private canHit(def: UnitDef, target: number): boolean {
    if (target >= BUILDING_ID_BASE) return (this.hitsOf(def) & HITS_GROUND) !== 0;
    if (target >= this.uHigh || this.uAlive[target] !== 1) return false;
    return (this.hitsOf(def) & (1 << this.layerOf(this.uKind[target]))) !== 0;
  }

  /**
   * Is this something the team may be ordered to attack? A unit has to be in sight; a building only has
   * to have been seen at some time, so an order to shell a base does not lapse when the scouts go home.
   */
  private isEnemyTarget(target: number, team: number): boolean {
    if (target >= BUILDING_ID_BASE) {
      const k = target - BUILDING_ID_BASE;
      if (k >= this.bHigh || this.bAlive[k] !== 1 || this.bTeam[k] === team) return false;
      return this.fog[team].isSeen(this.targetX(target), this.targetZ(target));
    }
    if (target >= this.uHigh || this.uAlive[target] !== 1 || this.uTeam[target] === team) return false;
    if (this.beasts.under[target] === 1) return false;
    /* Nothing may be sent at the master of the first act while it sleeps on an unlit well. */
    if (this.asleep(target) || this.hiddenFrom(target, team)) return false;
    return this.fog[team].isVisible(this.uX[target], this.uZ[target]);
  }

  /** Where a target stands: a unit, or the middle of a building. */
  targetX(target: number): number {
    if (target >= BUILDING_ID_BASE) {
      const k = target - BUILDING_ID_BASE;
      return (this.bCx[k] + BUILDING_DEFS[this.bKind[k]].size / 2) * CELL;
    }
    return this.uX[target];
  }

  targetZ(target: number): number {
    if (target >= BUILDING_ID_BASE) {
      const k = target - BUILDING_ID_BASE;
      return (this.bCz[k] + BUILDING_DEFS[this.bKind[k]].size / 2) * CELL;
    }
    return this.uZ[target];
  }

  private targetRadius(target: number): number {
    if (target >= BUILDING_ID_BASE) return (BUILDING_DEFS[this.bKind[target - BUILDING_ID_BASE]].size * CELL) / 2;
    return UNIT_DEFS[this.uKind[target]].radius;
  }

  /**
   * One hit. `attacker` is the unit that fired, or -1 for a building (buildings earn no experience),
   * whose team is then `side`.
   * What a hit does is the weapon's damage times the attacker's rank and aura, times what the kind of
   * damage does to the kind of armour, times the defender's rank and aura.
   */
  private damage(attacker: number, target: number, base: number, type: number, side = -1): void {
    if (attacker >= 0) {
      const a = this.uTeam[attacker];
      const b = target >= BUILDING_ID_BASE ? this.bTeam[target - BUILDING_ID_BASE] : this.uTeam[target];
      if (a < TEAM_HUMAN && b < TEAM_HUMAN && a !== b && this.stanceAt(a, b) !== STANCE_WAR) {
        this.setStance(a, b, STANCE_WAR);
        this.ev.emit(EV_WAR, a, b);
      }
    }
    let amount = base;
    if (attacker >= 0) {
      if (attacker === this.heroId) amount *= dmgMul(this.hero);
      amount *= RANK_DAMAGE[this.uRank[attacker]];
      if (this.inAura(attacker, this.uX[attacker], this.uZ[attacker])) amount *= 1 + AURA_DAMAGE;
      amount *= this.attackMul(attacker, target);
    }
    if (target >= BUILDING_ID_BASE) {
      const k = target - BUILDING_ID_BASE;
      if (!this.bAlive[k]) return;
      amount *= ARMOR_TABLE[BUILDING_DEFS[this.bKind[k]].armor * 3 + type];
      if (this.bTeam[k] < TEAM_HUMAN && this.tech[this.bTeam[k]][TECH_SHIELD] === 1) amount *= 1 - TECHFX_SHIELD_ARMOR;
      const dealt = Math.min(this.bHp[k], amount);
      this.bHp[k] -= amount;
      if (attacker >= 0 && this.uAlive[attacker] && this.uTeam[attacker] !== TEAM_BEAST) this.addXp(attacker, dealt * XP_PER_DAMAGE);
      if (this.bHp[k] <= 0) this.killBuilding(k);
      return;
    }
    if (!this.uAlive[target]) return;
    /* A body that has risen well clear of the ground is out of reach of what fights there at arm's length. */
    if (target === this.heroId && this.hero.soar > SOAR_SAFE && attacker >= 0 && attacker < BUILDING_ID_BASE && UNIT_DEFS[this.uKind[attacker]].range < SOAR_SAFE) return;
    /* An ambusher that is hit gives up hiding, and so does the rest of its ambush. */
    if (this.uTeam[target] === TEAM_BEAST && this.beasts.role[target] === BEAST_LURK) this.spring(target);
    /* The master of the first act cannot be hurt while it sleeps on an unlit well. */
    if (this.asleep(target)) return;
    if (target === this.beasts.boss) this.beasts.bossHurtAt = this.step;
    const def = UNIT_DEFS[this.uKind[target]];
    amount *= ARMOR_TABLE[def.armor * 3 + type];
    amount *= RANK_ARMOR[this.uRank[target]];
    if (this.inAura(target, this.uX[target], this.uZ[target])) amount *= 1 - AURA_ARMOR;
    amount *= this.guardMul(target);
    if (this.uTeam[target] === TEAM_BEAST && this.beasts.warded[target] === 1) amount *= 1 - WARD_CUT;
    if (this.inShield(this.uTeam[target], this.uX[target], this.uZ[target])) amount *= 1 - SHIELD_STRENGTH;
    if (target === this.beasts.boss && this.beasts.bossIce > 0) amount *= 1 - ICE_CUT;
    if (target === this.heroId) {
      this.hero.hurtAt = this.step;
      amount *= 1 - armorOf(this.hero);
      if (this.hero.shield > 0) {
        const back = amount * SHIELD_RETURN;
        amount *= 1 - SHIELD_CUT;
        if (attacker >= 0 && this.uAlive[attacker] === 1) this.damage(-1, attacker, back, DMG_ENERGY);
      }
    }
    const dealt = Math.min(this.uHp[target], amount);
    this.uHp[target] -= amount;
    if (attacker >= 0 && this.uAlive[attacker] && this.uTeam[attacker] !== TEAM_BEAST) this.addXp(attacker, dealt * XP_PER_DAMAGE);
    if (this.uHp[target] > 0) return;
    this.uAlive[target] = 0;
    this.uFree.push(target);
    /* The slot is handed out again: the hero must not take whatever is spawned into it for its machine. */
    if (target === this.hero.mech && target !== this.heroId) this.hero.mech = -1;
    if (this.uTeam[target] === TEAM_BEAST && (attacker >= 0 ? this.uTeam[attacker] === 0 : side === 0)) this.kills++;
    this.ev.emit(EV_UNIT_DIED, this.uX[target], this.uZ[target], this.uKind[target], this.uTeam[target]);
    if (def.husk > 0) this.dropHusk(this.uX[target], this.uZ[target], def.husk);
    if (attacker >= 0 && this.uAlive[attacker] && this.uTeam[attacker] !== TEAM_BEAST) {
      this.addXp(attacker, XP_KILL_BASE + XP_KILL_COST * def.cost);
    }
    /* Last of all: the pilot may be thrown out into the slot the machine just left. */
    if (target === this.heroId) this.ejectHero(target);
  }

  /**
   * The machine the hero drives is destroyed: the pilot is thrown out beside it and goes on on foot
   * (docs/02 §3). The command machine is the exception: when that one goes the hero falls (docs/02 §9.3).
   * With nowhere free to be thrown out to, the hero falls as well.
   */
  private ejectHero(i: number): void {
    if (i === this.hero.mech) return;
    const kind = this.uKind[i];
    if (!GROUND_MACHINES.has(kind) && !AIR_MACHINES.has(kind)) return;
    const toward = this.uHeading[i];
    for (let k = 0; k < 8; k++) {
      const turn = k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
      const x = this.uX[i] + Math.sin(toward + turn) * 8;
      const z = this.uZ[i] + Math.cos(toward + turn) * 8;
      if (this.grid.isBlockedAt(x, z)) continue;
      const pilot = this.spawnUnit(UNIT_FOOT, 0, x, z);
      if (pilot < 0) continue;
      this.setHero(pilot);
      this.uHp[pilot] = this.heroMaxHp(pilot) * EJECT_HP;
      this.ev.emit(EV_UNIT_SPAWNED, x, z, UNIT_FOOT, 0);
      return;
    }
  }

  /** Experience for a unit, and the ranks it buys. */
  private addXp(i: number, xp: number): void {
    if (this.uRank[i] >= RANK_MAX) return;
    if (this.uTeam[i] < TEAM_HUMAN && this.tech[this.uTeam[i]][TECH_COMMAND] === 1) xp *= 1 + TECHFX_COMMAND_XP;
    const total = this.uXp[i] + xp;
    this.uXp[i] = total;
    let rank = this.uRank[i];
    while (rank < RANK_MAX && total >= RANK_XP[rank + 1]) rank++;
    if (rank === this.uRank[i]) return;
    this.uRank[i] = rank;
    this.ev.emit(EV_RANK_UP, this.uX[i], this.uZ[i], rank, this.uTeam[i]);
  }

  /** Is this unit fighting under its team's command machine? The machine itself is not its own beneficiary. */
  private inAura(i: number, x: number, z: number): boolean {
    const hero = this.auraId[this.uTeam[i]];
    if (hero < 0 || hero === i) return false;
    const dx = this.auraX[this.uTeam[i]] - x;
    const dz = this.auraZ[this.uTeam[i]] - z;
    return dx * dx + dz * dz <= AURA_RADIUS * AURA_RADIUS;
  }

  /** Is this point inside the field of one of its own shield generators? */
  private inShield(team: number, x: number, z: number): boolean {
    for (let s = 0; s < this.shieldN; s++) {
      if (this.shieldTeam[s] !== team) continue;
      const dx = this.shieldX[s] - x;
      const dz = this.shieldZ[s] - z;
      if (dx * dx + dz * dz <= this.shieldR[s] * this.shieldR[s]) return true;
    }
    return false;
  }

  /** Research runs on the base's power: a brown-out slows it down like everything else. */
  private updateResearch(): void {
    for (let t = 0; t < TEAM_COUNT; t++) {
      const st = this.teams[t];
      if (st.researching < 0) continue;
      st.researchProgress += DT * st.researchSpeed * (st.power >= 0 ? 1 : 0.4);
      if (st.researchProgress < TECH_TIME[st.researching]) continue;
      this.tech[t][st.researching] = 1;
      this.ev.emit(EV_TECH, t, st.researching);
      st.researching = -1;
      st.researchProgress = 0;
    }
  }

  /** Bring every team's fog up to date from what its units and finished buildings can see. */
  private updateFog(): void {
    for (let t = 0; t < TEAM_COUNT; t++) this.fog[t].begin();
    /* Snow and the dark cut short what people can see; the beasts see as they always do. */
    const sky = this.arena === ARENA_ORBIT ? 1 : sightUnder(this.weather, this.nightNow());
    const look = this.look;
    for (let t = 0; t < TEAM_COUNT; t++) look[t] = t === TEAM_BEAST ? 1 : sky * this.sightMul(t);
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      /* The hero's own senses reach further than the machine's. */
      const sight = i === this.heroId ? Math.max(UNIT_DEFS[this.uKind[i]].sight, sightOf(this.hero)) : UNIT_DEFS[this.uKind[i]].sight;
      this.fog[this.uTeam[i]].stamp(this.uX[i], this.uZ[i], sight * look[this.uTeam[i]]);
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || this.bProgress[k] < 1) continue;
      const def = BUILDING_DEFS[this.bKind[k]];
      this.fog[this.bTeam[k]].stamp((this.bCx[k] + def.size / 2) * CELL, (this.bCz[k] + def.size / 2) * CELL, def.sight * look[this.bTeam[k]]);
    }
    const n = this.encounters;
    if (n.phase !== ENC_IDLE) {
      if (n.kind !== ENC_STAMPEDE) this.fog[0].stamp(n.x, n.z, ENC_SIGHT);
      else if (n.phase === ENC_WARN) this.fog[0].stamp(n.ax, n.az, ENC_SIGHT);
    }
    const herd = n.phase === ENC_ACTIVE && n.kind === ENC_STAMPEDE;
    const raid = this.warbands.phase === RAID_ON;
    if (herd || raid) {
      /* A herd or a raid shakes the ground: each of its beasts can be made out wherever it runs. */
      for (let i = 0; i < this.uHigh; i++) {
        if (this.uAlive[i] !== 1 || this.uTeam[i] !== TEAM_BEAST) continue;
        const mark = this.beasts.nest[i];
        if (herd && mark === NEST_STAMPEDE) this.fog[0].stamp(this.uX[i], this.uZ[i], HERD_SIGHT);
        else if (raid && mark === NEST_RAID) this.fog[0].stamp(this.uX[i], this.uZ[i], RAID_SIGHT);
      }
    }
    for (let t = 0; t < TEAM_COUNT; t++) this.fog[t].end();
  }

  // ------------------------------------------------------------------ buildings

  private addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number {
    let k: number;
    if (this.bFree.length > 0) k = this.bFree.pop()!;
    else if (this.bHigh < MAX_BUILDINGS) k = this.bHigh++;
    else return -1;
    const def = BUILDING_DEFS[kind];
    this.bAlive[k] = 1;
    this.bKind[k] = kind;
    this.bTeam[k] = team;
    this.bCx[k] = cx;
    this.bCz[k] = cz;
    this.bHp[k] = finished ? def.hp : def.hp * 0.1;
    this.bProgress[k] = finished ? 1 : 0;
    this.bQueue[k] = 0;
    this.bQueueKind[k] = 0;
    for (let j = 0; j < QUEUE_MAX; j++) this.bQueueKinds[k * QUEUE_MAX + j] = 0;
    this.bTimer[k] = 0;
    this.bRallyX[k] = (cx + def.size / 2) * CELL;
    this.bRallyZ[k] = (cz + def.size + 2) * CELL;
    this.bCd[k] = 0;
    this.bTarget[k] = -1;
    this.grid.setRect(cx, cz, def.size, true);
    if (kind === BUILDING_HQ) this.teams[team].hq = k;
    if (finished) this.cityDirty[team] = true;
    return k;
  }

  private killBuilding(k: number): void {
    const def = BUILDING_DEFS[this.bKind[k]];
    const team = this.bTeam[k];
    const wasCore = this.teams[team].hq === k;
    this.bAlive[k] = 0;
    /* The slot is handed out again: nothing may still call this building the core of its side. */
    if (wasCore) this.teams[team].hq = -1;
    this.bFree.push(k);
    this.grid.setRect(this.bCx[k], this.bCz[k], def.size, false);
    this.cityDirty[team] = true;
    this.ev.emit(EV_BUILDING_DIED, this.bCx[k] * CELL, this.bCz[k] * CELL, this.bKind[k], team);
    /* A nest goes quiet and leaves a husk of its own tier; nobody wins by destroying it. */
    if (this.bKind[k] === BUILDING_NEST) {
      this.dropHusk(this.buildingX(k), this.buildingZ(k), Math.max(1, this.beasts.nestTier[k]));
      this.beasts.nestTier[k] = 0;
      this.beasts.nestTimer[k] = 0;
      this.beasts.nestsRazed++;
      return;
    }
    if (team >= TEAM_HUMAN || !wasCore || this.winner >= 0) return;
    /* The player's own core: the act is lost. */
    if (team === 0) {
      this.winner = 1;
      return;
    }
    /* Under the old rule the fall of the warlord's core wins the battle; in the game a core that falls at war is absorbed. */
    if (this.conquest && team === 1) this.winner = 0;
    else if (this.stanceAt(0, team) === STANCE_WAR) this.absorb(team);
  }

  private updateBuilding(k: number): void {
    const def = BUILDING_DEFS[this.bKind[k]];
    const team = this.bTeam[k];
    const rate = this.teams[team].power >= 0 ? 1 : 0.4;
    if (this.bProgress[k] < 1) {
      this.bProgress[k] = Math.min(1, this.bProgress[k] + (DT * rate) / def.time);
      this.bHp[k] = Math.min(def.hp, this.bHp[k] + (def.hp * DT * rate) / def.time);
      if (this.bProgress[k] >= 1) {
        this.ev.emit(EV_BUILDING_DONE, this.bCx[k] * CELL, this.bCz[k] * CELL, this.bKind[k], team);
        this.cityDirty[team] = true;
        if (this.bKind[k] === BUILDING_SILO) this.bCd[k] = SILO_CHARGE;
      }
      return;
    }
    /* A silo charges its missile; short of power it charges slower. */
    if (this.bKind[k] === BUILDING_SILO) {
      if (this.bCd[k] > 0) this.bCd[k] = Math.max(0, this.bCd[k] - DT * rate);
      return;
    }
    if (this.bQueue[k] > 0) {
      this.bTimer[k] += DT * rate * this.trainRateOf(k);
      const kind = this.bQueueKinds[k * QUEUE_MAX];
      if (this.bTimer[k] >= UNIT_DEFS[kind].time) {
        this.bTimer[k] = 0;
        /* The queue moves up: what was second is now first, and the bar shows it. */
        for (let j = 1; j < QUEUE_MAX; j++) this.bQueueKinds[k * QUEUE_MAX + j - 1] = this.bQueueKinds[k * QUEUE_MAX + j];
        this.bQueueKinds[k * QUEUE_MAX + QUEUE_MAX - 1] = 0;
        this.bQueue[k]--;
        if (this.bQueue[k] > 0) this.bQueueKind[k] = this.bQueueKinds[k * QUEUE_MAX];
        /* With air-drop assault known, a ground unit comes down on the rally point itself, if the side has seen it. */
        const rx = this.bRallyX[k];
        const rz = this.bRallyZ[k];
        const drop = this.tech[team][TECH_DROPMECH] === 1 && this.layerOf(kind) === LAYER_GROUND && this.fog[team].isSeen(rx, rz);
        const at = drop ? this.grid.nearestFree(cellOf(rx, rz), 6) : -1;
        const cell = at >= 0 ? at : this.spawnCellNear(k, def);
        if (cell >= 0) {
          const id = this.spawnUnit(kind, team, ((cell % GRID) + 0.5) * CELL, (((cell / GRID) | 0) + 0.5) * CELL);
          if (id >= 0) {
            this.ev.emit(EV_UNIT_SPAWNED, this.uX[id], this.uZ[id], kind, team);
            if (at >= 0) this.ev.emit(EV_DROP, this.uX[id], this.uZ[id], kind, team);
            else this.issue({ t: 'move', team, ids: [id], x: rx, z: rz, attack: false });
          }
        }
      }
    }
    if (def.dmg <= 0) return;
    if (this.bCd[k] > 0) this.bCd[k] -= DT;
    if (this.teams[team].power < 0) return;
    if ((this.step + k) % 6 === 0) this.bTarget[k] = this.acquireForBuilding(k, def);
    let t = this.bTarget[k];
    /* Between two looks the target may have died and its slot been given to a friend: never fire at that. */
    if (t >= 0 && !this.stillAimedAt(team, t)) {
      this.bTarget[k] = -1;
      t = -1;
    }
    if (t >= 0 && this.bCd[k] <= 0) {
      this.bCd[k] = this.buildingReload(k);
      const up = t < BUILDING_ID_BASE && this.layerOf(this.uKind[t]) === LAYER_AIR;
      this.ev.emit(up ? EV_SHOT_UP : EV_SHOT, (this.bCx[k] + def.size / 2) * CELL, (this.bCz[k] + def.size / 2) * CELL, this.targetX(t), this.targetZ(t), def.dmgType);
      this.damage(-1, t, this.buildingDamage(k, t), def.dmgType, this.bTeam[k]);
    }
  }

  /**
   * Is this still something the side may shoot at? A unit must be alive, hostile and not under the snow;
   * a building must stand and be hostile.
   */
  private stillAimedAt(team: number, t: number): boolean {
    if (t >= BUILDING_ID_BASE) {
      const k = t - BUILDING_ID_BASE;
      return this.bAlive[k] === 1 && this.hostile(team, this.bTeam[k]);
    }
    return this.uAlive[t] === 1 && this.hostile(team, this.uTeam[t]) && !this.asleep(t) && !this.lurking(t) && this.beasts.under[t] !== 1;
  }

  private acquireForBuilding(k: number, def: BuildingDef): number {
    const x = (this.bCx[k] + def.size / 2) * CELL;
    const z = (this.bCz[k] + def.size / 2) * CELL;
    const team = this.bTeam[k];
    let best = -1;
    const range = this.buildingRange(k);
    let bestD = range * range;
    for (let j = 0; j < this.uHigh; j++) {
      if (!this.uAlive[j] || !this.hostile(team, this.uTeam[j]) || this.asleep(j) || this.lurking(j) || this.beasts.under[j] === 1) continue;
      const layer = this.layerOf(this.uKind[j]);
      if ((this.hitsOf(def) & (1 << layer)) === 0) continue;
      if (!this.fog[team].isVisible(this.uX[j], this.uZ[j])) continue;
      /* A missile battery reaches a ship in orbit anywhere over the battlefield; everything else keeps its range. */
      if (layer === LAYER_ORBIT) {
        best = j;
        bestD = 0;
        continue;
      }
      const ex = this.uX[j] - x;
      const ez = this.uZ[j] - z;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD) {
        bestD = d2;
        best = j;
      }
    }
    return best;
  }

  /** A free cell just outside a building's footprint. */
  private spawnCellNear(k: number, def: BuildingDef): number {
    const cx = this.bCx[k] + (def.size >> 1);
    const cz = this.bCz[k] + (def.size >> 1);
    const start = cz * GRID + cx;
    if (!this.grid.blocked[start]) return start;
    const ring = (def.size >> 1) + 1;
    for (let dz = -ring; dz <= ring; dz++) {
      for (let dx = -ring; dx <= ring; dx++) {
        const x = cx + dx;
        const z = cz + dz;
        if (this.grid.isBlockedCell(x, z)) continue;
        return z * GRID + x;
      }
    }
    return this.grid.nearestFree(start);
  }

  private economy(): void {
    for (let t = 0; t < TEAM_COUNT; t++) {
      const st = this.teams[t];
      st.power = 0;
      st.income = 0;
      st.rareIncome = 0;
      st.units = 0;
      st.popCap = BASE_POP;
      st.mineralCap = BASE_MINERAL_CAP;
      st.powerBuffer = 0;
      st.researchSpeed = 1;
    }
    this.cityList.length = 0;
    this.links.ensure(this);
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || this.bProgress[k] < 1) continue;
      const def = BUILDING_DEFS[this.bKind[k]];
      const team = this.teams[this.bTeam[k]];
      /* The ground a facility stands on can make it yield more (sim/biome.ts); its neighbours and its side's knowledge too (sim/links.ts). */
      const biome = this.buildingBiome(k);
      const bonus = biomeBonus(this.bKind[k], biome);
      team.power += this.powerOf(k);
      team.income += this.incomeOf(k);
      team.rareIncome += def.rareIncome * (bonus && biome === BIOME_CRYSTAL ? 1 + CRYSTAL_RARE_BONUS : 1);
      team.popCap += def.pop;
      team.mineralCap += def.cap;
      team.powerBuffer += def.buffer;
      team.researchSpeed += this.researchOf(k);
      this.cityList.push(this.bTeam[k] * 2 + (this.bKind[k] === BUILDING_HABITAT ? 1 : 0));
    }
    /* One pass over the buildings, counting them per team. */
    const built = new Array<number>(TEAM_COUNT).fill(0);
    const habitats = new Array<number>(TEAM_COUNT).fill(0);
    for (const v of this.cityList) {
      built[v >> 1]++;
      if ((v & 1) === 1) habitats[v >> 1]++;
    }
    for (let i = 0; i < this.uHigh; i++) if (this.uAlive[i]) this.teams[this.uTeam[i]].units++;
    /* Called every 30 steps, so half a second of income. */
    for (let t = 0; t < TEAM_COUNT; t++) {
      const st = this.teams[t];
      /* A core that is still asleep pays nothing out: its mines and reactors are shut down. */
      if (t === 0 && !this.coreOnline) {
        st.income = 0;
        st.rareIncome = 0;
      }
      /* The storage stations cover a shortfall before anything has to slow down. */
      if (st.power < 0) st.power += Math.min(-st.power, st.powerBuffer);
      if (this.tech[t][TECH_LOGISTICS] === 1) st.mineralCap += TECHFX_LOGISTICS_CAP;
      const level = cityLevel(built[t], habitats[t]);
      if (level !== st.cityLevel) {
        st.cityLevel = level;
        this.cityDirty[t] = true;
      }
      /* A bigger city trades more: each level adds its share to what the base earns. */
      st.income *= 1 + CITY_INCOME * level;
      const yieldRate = st.rareIncome * (this.tech[t][TECH_ALLOY] === 1 ? 1 + RARE_YIELD_BONUS : 1);
      st.minerals = Math.min(st.mineralCap, st.minerals + st.income * 0.5);
      st.rare += yieldRate * 0.5;
    }
  }

  // ------------------------------------------------------------------ what buildings and knowledge do for each other

  /** What a finished building puts into its side's power, with its ground, its neighbours and its side's knowledge. */
  powerOf(k: number): number {
    const kind = this.bKind[k];
    const def = BUILDING_DEFS[kind];
    const t = this.bTeam[k];
    const biome = this.buildingBiome(k);
    let p = def.power * (biomeBonus(kind, biome) && biome === BIOME_RIFT ? 1 + RIFT_POWER_BONUS : 1);
    if (p > 0 && this.tech[t][TECH_GRID] === 1) p *= 1 + TECHFX_GRID_POWER;
    if (kind === BUILDING_SOLAR && (this.links.flags[k] & L_BATTERY) !== 0) p *= 1 + BATTERY_BONUS;
    if (kind === BUILDING_HQ && this.tech[t][TECH_SOLAR] === 1) p += TECHFX_SOLAR_CORE;
    return p;
  }

  /** What a finished building pays in minerals a second, before the city's share. */
  incomeOf(k: number): number {
    const kind = this.bKind[k];
    const t = this.bTeam[k];
    const f = this.links.flags[k];
    let m = BUILDING_DEFS[kind].income;
    if (kind === BUILDING_MINE) {
      if (this.tech[t][TECH_GEOLOGY] === 1) m += TECHFX_GEOLOGY_MINE;
      if ((f & L_ORE) !== 0) m *= 1 + ORE_BONUS;
    }
    if (kind === BUILDING_REFINERY && (f & L_STORE) !== 0) m *= 1 + STORE_BONUS;
    if (kind === BUILDING_HABITAT) m += HABITAT_TAX;
    return m;
  }

  /** What a finished building adds to its side's research speed. */
  researchOf(k: number): number {
    const kind = this.bKind[k];
    const biome = this.buildingBiome(k);
    let r = BUILDING_DEFS[kind].research + (biomeBonus(kind, biome) && biome === BIOME_RUINS ? RUINS_RESEARCH_BONUS : 0);
    if (kind === BUILDING_COMPUTE && (this.links.flags[k] & L_LAB) !== 0) r += LAB_RESEARCH;
    return r;
  }

  /** How much faster than plain a building trains (1 is plain). */
  trainRateOf(k: number): number {
    const f = this.links.flags[k];
    let r = 1;
    if ((f & L_QUARTERS) !== 0) r += QUARTERS_TRAIN;
    if ((f & L_LINE) !== 0) r += LINE_TRAIN;
    if (this.tech[this.bTeam[k]][TECH_LOGISTICS] === 1) r += TECHFX_LOGISTICS_TRAIN;
    return r;
  }

  /** A defence's reach, with a radar to aim it. */
  buildingRange(k: number): number {
    const def = BUILDING_DEFS[this.bKind[k]];
    return def.range * ((this.links.flags[k] & L_RADAR) !== 0 ? 1 + RADAR_RANGE : 1);
  }

  /** A defence's seconds between shots, with a power plant beside it. */
  buildingReload(k: number): number {
    const def = BUILDING_DEFS[this.bKind[k]];
    return def.reload * ((this.links.flags[k] & L_POWERED) !== 0 ? 1 - POWERED_RELOAD : 1);
  }

  /** A defence's damage a shot at this target, with its side's knowledge. */
  buildingDamage(k: number, target = -1): number {
    const def = BUILDING_DEFS[this.bKind[k]];
    const known = this.tech[this.bTeam[k]];
    let m = 1;
    if (known[TECH_MARKSMAN] === 1) m += TECHFX_MARKSMAN_TURRET;
    if (known[TECH_AA] === 1 && target >= 0 && target < BUILDING_ID_BASE && this.layerOf(this.uKind[target]) === LAYER_AIR) m += TECHFX_AA_DAMAGE;
    return def.dmg * m;
  }

  /** What a unit's side adds to the damage of its hits: the command centre's field and its knowledge. */
  attackMul(i: number, target: number): number {
    const team = this.uTeam[i];
    if (team >= TEAM_HUMAN) return 1;
    const known = this.tech[team];
    const kind = this.uKind[i];
    let m = 1;
    if (this.inCommand(i)) m += COMMAND_DAMAGE;
    if (VEHICLES.has(kind) && known[TECH_RAILGUN] === 1) m += TECHFX_RAILGUN_DAMAGE;
    if (this.layerOf(kind) === LAYER_AIR && known[TECH_AIRFIELD] === 1) m += TECHFX_AIR_DAMAGE;
    if (known[TECH_AA] === 1 && target >= 0 && target < BUILDING_ID_BASE && this.layerOf(this.uKind[target]) === LAYER_AIR) m += TECHFX_AA_DAMAGE;
    return m;
  }

  /** What a unit's side takes off the hits it suffers. */
  guardMul(i: number): number {
    const team = this.uTeam[i];
    if (team >= TEAM_HUMAN) return 1;
    let m = 1;
    if (this.inCommand(i)) m -= COMMAND_ARMOR;
    if (INFANTRY.has(this.uKind[i]) && this.tech[team][TECH_HEAVY] === 1) m -= TECHFX_HEAVY_ARMOR;
    return m;
  }

  /** How much further than plain a side sees: a communications array and the knowledge behind it. */
  sightMul(team: number): number {
    if (this.arena === ARENA_ORBIT || team >= TEAM_HUMAN) return 1;
    return 1 + (this.links.comms[team] > 0 ? COMMS_SIGHT : 0) + (this.tech[team][TECH_COMMS] === 1 ? TECHFX_COMMS_SIGHT : 0);
  }

  /** A unit's reach, with its side's knowledge. */
  rangeOf(i: number, def: UnitDef): number {
    const kind = this.uKind[i];
    const known = this.tech[this.uTeam[i]];
    if (INFANTRY.has(kind) && known[TECH_MARKSMAN] === 1) return def.range * (1 + TECHFX_MARKSMAN_RANGE);
    if ((kind === UNIT_ARTILLERY || kind === UNIT_LAUNCHER) && known[TECH_ARTILLERY] === 1) return def.range * (1 + TECHFX_ARTILLERY_RANGE);
    return def.range;
  }

  /** Is this unit inside the field of one of its side's command centres? */
  inCommand(i: number): boolean {
    return this.uTeam[i] < TEAM_HUMAN && this.links.near(SITE_COMMAND, this.uTeam[i], this.uX[i], this.uZ[i], COMMAND_AURA);
  }

  /** A silo of this side that is charged and can fire, or -1. */
  siloReady(team: number): number {
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] === 1 && this.bTeam[k] === team && this.bKind[k] === BUILDING_SILO && this.bProgress[k] >= 1 && this.bCd[k] <= 0) return k;
    }
    return -1;
  }

  /** Seconds until this side's next silo is charged; -1 when it has none. */
  siloLeft(team: number): number {
    let best = -1;
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bTeam[k] !== team || this.bKind[k] !== BUILDING_SILO || this.bProgress[k] < 1) continue;
      const left = Math.max(0, this.bCd[k]);
      if (best < 0 || left < best) best = left;
    }
    return best;
  }

  /** Machines near a works are mended, and with fusion every finished building mends itself; `dt` seconds of it. */
  private mend(dt: number): void {
    for (let i = 0; i < this.uHigh; i++) {
      if (this.uAlive[i] !== 1) continue;
      const team = this.uTeam[i];
      if (team >= TEAM_HUMAN || (team === 0 && !this.coreOnline)) continue;
      const kind = this.uKind[i];
      const site = GROUND_MACHINES.has(kind) ? SITE_REPAIR : AIR_MACHINES.has(kind) ? SITE_AIRFIELD : -1;
      if (site < 0) continue;
      const max = this.heroMaxHp(i);
      if (this.uHp[i] >= max || !this.links.near(site, team, this.uX[i], this.uZ[i], REPAIR_RADIUS)) continue;
      this.uHp[i] = Math.min(max, this.uHp[i] + max * REPAIR_RATE * dt);
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (this.bAlive[k] !== 1 || this.bProgress[k] < 1 || this.bTeam[k] >= TEAM_HUMAN) continue;
      if (this.tech[this.bTeam[k]][TECH_FUSION] !== 1) continue;
      const hp = BUILDING_DEFS[this.bKind[k]].hp;
      this.bHp[k] = Math.min(hp, this.bHp[k] + hp * TECHFX_FUSION_MEND * dt);
    }
  }

  /** Where the silo's missile falls: anywhere the side has seen. */
  private fireSilo(team: number, x: number, z: number): void {
    const k = this.siloReady(team);
    if (k < 0 || !this.fog[team].isSeen(x, z)) return;
    this.bCd[k] = SILO_CHARGE;
    this.strikes.push([x, z, SILO_DELAY, SILO_RADIUS, SILO_DAMAGE, team + 1]);
    this.ev.emit(EV_SILO, x, z, SILO_DELAY, team);
  }

  /** A strike falls for a side, not for the hero: everything hostile to it under the blast is hit. */
  private blastFor(team: number, x: number, z: number, radius: number, dmg: number): void {
    for (let j = 0; j < this.uHigh; j++) {
      if (!this.uAlive[j] || !this.hostile(team, this.uTeam[j])) continue;
      if (this.untouchable(this.uKind[j])) continue;
      const d = Math.hypot(this.uX[j] - x, this.uZ[j] - z);
      if (d > radius + UNIT_DEFS[this.uKind[j]].radius) continue;
      this.damage(-1, j, dmg * (1 - 0.5 * Math.min(1, d / radius)), DMG_EXPLOSIVE, team);
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || !this.hostile(team, this.bTeam[k])) continue;
      const size = BUILDING_DEFS[this.bKind[k]].size;
      const bx = (this.bCx[k] + size / 2) * CELL;
      const bz = (this.bCz[k] + size / 2) * CELL;
      if (Math.max(0, Math.hypot(bx - x, bz - z) - (size * CELL) / 2) > radius) continue;
      this.damage(-1, BUILDING_ID_BASE + k, dmg, DMG_EXPLOSIVE, team);
    }
  }

  /** Lay a team's city out again from the buildings it has standing, and block the cells its towers stand on. */
  private relayout(team: number): void {
    this.cityDirty[team] = false;
    /* Beasts build no cities. */
    if (team >= TEAM_HUMAN) return;
    const list = this.cityList;
    list.length = 0;
    let built = 0;
    let habitats = 0;
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k] || this.bTeam[k] !== team || this.bProgress[k] < 1) continue;
      list.push(this.bCx[k], this.bCz[k], BUILDING_DEFS[this.bKind[k]].size, this.bKind[k]);
      built++;
      if (this.bKind[k] === BUILDING_HABITAT) habitats++;
    }
    const old = this.city[team];
    const plan = layoutCity(team, list, this.grid.base, cityLevel(built, habitats), old.version + 1);
    for (const c of old.cells) this.grid.setDecor(c, false);
    for (const c of plan.cells) this.grid.setDecor(c, true);
    this.city[team] = plan;
    if (plan.cells.length === 0) return;
    /* Anything standing where a tower went up steps out of it. */
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i] || this.layerOf(this.uKind[i]) !== LAYER_GROUND) continue;
      if (this.grid.decor[cellOf(this.uX[i], this.uZ[i])] === 0) continue;
      const free = this.grid.nearestFree(cellOf(this.uX[i], this.uZ[i]));
      if (free < 0) continue;
      this.uX[i] = ((free % GRID) + 0.5) * CELL;
      this.uZ[i] = (((free / GRID) | 0) + 0.5) * CELL;
    }
  }

  // ------------------------------------------------------------------ save, load, hash

  snapshot(): SimSnapshot {
    const units: number[][] = [];
    for (let i = 0; i < this.uHigh; i++) {
      units.push([
        this.uAlive[i], this.uKind[i], this.uTeam[i], this.uX[i], this.uZ[i], this.uHeading[i], this.uHp[i], this.uCd[i],
        this.uOrder[i], this.uDestX[i], this.uDestZ[i], this.uDestCell[i], this.uTarget[i], this.uMoveX[i], this.uMoveZ[i],
        this.uAimX[i], this.uAimZ[i], this.uFire[i], this.uAlt[i], this.uCarry[i], this.uXp[i], this.uRank[i], this.uDropCd[i],
      ]);
    }
    const buildings: number[][] = [];
    for (let k = 0; k < this.bHigh; k++) {
      const row = [
        this.bAlive[k], this.bKind[k], this.bTeam[k], this.bCx[k], this.bCz[k], this.bHp[k], this.bProgress[k], this.bQueue[k],
        this.bQueueKind[k], this.bTimer[k], this.bRallyX[k], this.bRallyZ[k], this.bCd[k], this.bTarget[k],
      ];
      for (let j = 0; j < QUEUE_MAX; j++) row.push(this.bQueueKinds[k * QUEUE_MAX + j]);
      buildings.push(row);
    }
    return {
      version: 17,
      arena: this.arena,
      seed: this.seed,
      step: this.step,
      rng: this.rng.state,
      winner: this.winner,
      hero: this.heroId,
      teams: this.teams.map((t) => ({ ...t })),
      units,
      buildings,
      unitFree: [...this.uFree],
      buildingFree: [...this.bFree],
      fog: this.fog.map((f) => ({ visible: Fog.pack(f.visible), seen: Fog.pack(f.seen) })),
      tech: this.tech.map((known) => Array.from(known)),
      body: { ...this.hero, husks: [...this.hero.husks], skills: [...this.hero.skills], skillCd: [...this.hero.skillCd] },
      heroHpMul: this.appliedHpMul,
      husks: this.husks.pack(),
      strikes: this.strikes.map((s) => [...s]),
      beasts: this.beasts.pack(this.uHigh),
      stance: Array.from(this.stance),
      objectives: Array.from(this.obj),
      guide: this.packGuide(),
      encounters: this.encounters.pack(),
      warband: this.warbands.pack(),
    };
  }

  /** Load a snapshot. Commands issued but not yet applied are dropped; everything else is exact. */
  restore(s: SimSnapshot): void {
    if (s.version < 8 || s.version > 17) throw new Error('unsupported snapshot version ' + s.version);
    /* The map is made from the seed: a save of another map would put its units on this one's rocks. */
    if (s.seed !== this.seed) throw new Error('the snapshot belongs to another map (seed ' + s.seed + ', this one is ' + this.seed + ')');
    const arena = s.arena ?? ARENA_GROUND;
    if (arena !== this.arena) throw new Error('the snapshot belongs to another arena (' + (arena === ARENA_ORBIT ? 'orbit' : 'ground') + ', this one is ' + (this.arena === ARENA_ORBIT ? 'orbit' : 'ground') + ')');
    if (s.guide.length !== GUIDE_STRIDE) throw new Error('quest line of the snapshot has the wrong shape');
    if (s.units.length > MAX_UNITS || s.buildings.length > MAX_BUILDINGS) throw new Error('snapshot does not fit');
    this.step = s.step;
    this.weather = this.weatherPlan.kindAt(s.step);
    this.winner = s.winner;
    this.heroId = s.hero;
    this.rng.state = s.rng;
    this.cmds.length = 0;
    this.ev.clear();
    for (let t = 0; t < TEAM_COUNT; t++) Object.assign(this.teams[t], s.teams[t]);
    this.uHigh = s.units.length;
    this.bHigh = s.buildings.length;
    this.uFree.length = 0;
    this.bFree.length = 0;
    this.uFree.push(...s.unitFree);
    this.bFree.push(...s.buildingFree);
    this.grid.reset();
    if (this.arena === ARENA_GROUND) this.scatterRocks();
    for (let i = 0; i < this.uHigh; i++) {
      const r = s.units[i];
      if (r.length !== UNIT_STRIDE) throw new Error('unit row ' + i + ' has the wrong shape');
      this.uAlive[i] = r[0]; this.uKind[i] = r[1]; this.uTeam[i] = r[2]; this.uX[i] = r[3]; this.uZ[i] = r[4];
      this.uHeading[i] = r[5]; this.uHp[i] = r[6]; this.uCd[i] = r[7]; this.uOrder[i] = r[8]; this.uDestX[i] = r[9];
      this.uDestZ[i] = r[10]; this.uDestCell[i] = r[11]; this.uTarget[i] = r[12]; this.uMoveX[i] = r[13];
      this.uMoveZ[i] = r[14]; this.uAimX[i] = r[15]; this.uAimZ[i] = r[16]; this.uFire[i] = r[17];
      this.uAlt[i] = r[18]; this.uCarry[i] = r[19]; this.uXp[i] = r[20]; this.uRank[i] = r[21]; this.uDropCd[i] = r[22];
    }
    if (s.tech.length !== TEAM_COUNT) throw new Error('snapshot has the wrong number of technology lists');
    for (let t = 0; t < TEAM_COUNT; t++) this.tech[t].set(s.tech[t]);
    Object.assign(this.hero, s.body);
    this.hero.husks = [...s.body.husks];
    this.hero.skills = [...s.body.skills];
    this.hero.skillCd = [...s.body.skillCd];
    /* Saves from before the count was kept. */
    if (typeof s.body.falls !== 'number') this.hero.falls = 0;
    /* Saves from before the body walked: it was never out of breath and never in the air. */
    if (typeof s.body.stamina !== 'number') this.hero.stamina = FOOT_STAMINA;
    if (typeof s.body.air !== 'number') this.hero.air = 0;
    if (typeof s.body.soar !== 'number') this.hero.soar = 0;
    if (typeof s.body.star !== 'number') this.hero.star = 0;
    if (s.version < 11) {
      /* Before 11 the machine was the battle's business (game/battle.ts passes it back in) and nobody got up again. */
      this.hero.mech = s.hero >= 0 && s.units[s.hero]?.[0] === 1 && s.units[s.hero][1] === UNIT_HERO ? s.hero : -1;
      this.hero.respawn = 0;
      this.hero.hurtAt = s.step;
    }
    this.appliedHpMul = s.heroHpMul;
    this.husks.unpack(s.husks);
    this.beasts.unpack(s.beasts);
    this.stance.set(s.stance);
    this.obj.set(s.objectives);
    const g = s.guide;
    this.guideStep = g[0];
    /* Before 13 the line had two fewer steps: the radar and the far nest came in after the breakthrough. */
    if (s.version < 13 && this.guideStep > GUIDE_REALM) this.guideStep += 2;
    this.guideX = g[1];
    this.guideZ = g[2];
    this.coreOnline = g[3] === 1;
    this.repair = g[4];
    this.smelted = g[5];
    this.kills = g[6];
    this.built = g[7];
    this.trained = g[8];
    this.strikes.length = 0;
    for (const st of s.strikes) this.strikes.push([...st]);
    this.links.reset();
    if (s.encounters) this.encounters.unpack(s.encounters);
    else {
      this.encounters.unpack(new Encounters(this.seed).pack());
      this.encounters.next = Math.max(ENC_FIRST * SIM_HZ, s.step + ENC_GAP[0] * SIM_HZ);
    }
    if (s.warband) this.warbands.unpack(s.warband);
    else {
      /* An older save has no raid under way; a night it was made in is not raided after all. */
      this.warbands.unpack(new Warbands().pack());
      this.warbands.night = this.weatherPlan.starts[this.weatherPlan.indexAt(s.step)];
      this.warbands.nextAmbush = Math.max(this.warbands.nextAmbush, s.step + AMBUSH_EVERY * SIM_HZ);
    }
    this.auraId.fill(-1);
    if (s.fog.length !== TEAM_COUNT) throw new Error('snapshot has the wrong number of fog maps');
    for (let t = 0; t < TEAM_COUNT; t++) {
      Fog.unpack(s.fog[t].visible, this.fog[t].visible);
      Fog.unpack(s.fog[t].seen, this.fog[t].seen);
      this.fog[t].version++;
    }
    for (let k = 0; k < this.bHigh; k++) {
      const r = s.buildings[k];
      if (r.length !== BUILDING_STRIDE && r.length !== BUILDING_STRIDE + QUEUE_MAX) throw new Error('building row ' + k + ' has the wrong shape');
      this.bAlive[k] = r[0]; this.bKind[k] = r[1]; this.bTeam[k] = r[2]; this.bCx[k] = r[3]; this.bCz[k] = r[4];
      this.bHp[k] = r[5]; this.bProgress[k] = r[6]; this.bQueue[k] = r[7]; this.bQueueKind[k] = r[8]; this.bTimer[k] = r[9];
      this.bRallyX[k] = r[10]; this.bRallyZ[k] = r[11]; this.bCd[k] = r[12]; this.bTarget[k] = r[13];
      for (let j = 0; j < QUEUE_MAX; j++) this.bQueueKinds[k * QUEUE_MAX + j] = r.length === BUILDING_STRIDE + QUEUE_MAX ? r[BUILDING_STRIDE + j] : 0;
      /* A save from before the queue kept its kinds: every unit in it was of the one kind it names. */
      if (r.length === BUILDING_STRIDE) for (let j = 0; j < r[7]; j++) this.bQueueKinds[k * QUEUE_MAX + j] = r[8];
      if (r[0] === 1) this.grid.setRect(r[3], r[4], BUILDING_DEFS[r[1]].size, true);
    }
    for (let t = 0; t < TEAM_COUNT; t++) this.relayout(t);
  }

  /** A hash of everything that matters, for determinism tests. */
  hash(): number {
    const h = new StateHasher();
    for (let i = 0; i < this.uHigh; i++) {
      if (!this.uAlive[i]) continue;
      h.num(i).num(this.uKind[i]).num(this.uTeam[i]).num(this.uX[i]).num(this.uZ[i]).num(this.uHeading[i]).num(this.uHp[i]).num(this.uCd[i])
        .num(this.uOrder[i]).num(this.uDestX[i]).num(this.uDestZ[i]).num(this.uTarget[i]).num(this.uXp[i]).num(this.uRank[i]);
    }
    for (let k = 0; k < this.bHigh; k++) {
      if (!this.bAlive[k]) continue;
      h.num(k).num(this.bKind[k]).num(this.bTeam[k]).num(this.bHp[k]).num(this.bProgress[k]).num(this.bCd[k]).num(this.bTarget[k])
        .num(this.bQueue[k]).num(this.bTimer[k]);
      for (let j = 0; j < QUEUE_MAX; j++) h.num(this.bQueueKinds[k * QUEUE_MAX + j]);
    }
    for (const t of this.teams) h.num(t.minerals).num(t.rare).num(t.power).num(t.units).num(t.researching).num(t.researchProgress);
    for (const known of this.tech) for (let i = 0; i < known.length; i++) h.num(known[i]);
    h.num(this.step).num(this.winner).num(this.arena);
    h.num(this.hero.realm).num(this.hero.stage).num(this.hero.ep).num(this.hero.smelt).num(this.hero.shield);
    h.num(this.hero.mech).num(this.hero.respawn).num(this.hero.hurtAt).num(this.heroId);
    h.num(this.hero.stamina).num(this.hero.air).num(this.hero.soar).num(this.hero.star);
    for (const n of this.hero.husks) h.num(n);
    for (const n of this.hero.skills) h.num(n);
    for (const n of this.hero.skillCd) h.num(n);
    h.num(this.hero.smeltTier).num(this.hero.channel).num(this.hero.falls);
    for (let k = 0; k < this.husks.high; k++) if (this.husks.alive[k]) h.num(k).num(this.husks.x[k]).num(this.husks.z[k]).num(this.husks.tier[k]);
    for (const n of this.beasts.pack(this.uHigh)) h.num(n);
    for (const s of this.stance) h.num(s);
    for (const done of this.obj) h.num(done);
    for (const n of this.packGuide()) h.num(n);
    for (const n of this.encounters.pack()) h.num(n);
    for (const n of this.warbands.pack()) h.num(n);
    for (const s of this.strikes) for (const n of s) h.num(n);
    h.num(this.rng.state);
    return h.value;
  }
}

/** How far from a point along a direction the edge of the map is, less a margin. */
function edgeReach(x: number, z: number, dx: number, dz: number, margin = 40): number {
  let reach = MAP_SIZE;
  if (dx > 1e-6) reach = Math.min(reach, (MAP_SIZE - margin - x) / dx);
  if (dx < -1e-6) reach = Math.min(reach, (margin - x) / dx);
  if (dz > 1e-6) reach = Math.min(reach, (MAP_SIZE - margin - z) / dz);
  if (dz < -1e-6) reach = Math.min(reach, (margin - z) / dz);
  return Math.max(0, reach);
}
