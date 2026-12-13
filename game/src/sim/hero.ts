/**
 * The hero's own growth: seven realms of three stages each, evolution points, and the six arts (docs/02
 * §4, §6). Nothing here knows about units or the battlefield; sim.ts applies the numbers to whichever
 * unit the hero is currently driving.
 */

/** Realms, from 1 (the body as it was) to REALM_COUNT. */
export const REALM_COUNT = 7;
/** Stages inside a realm: early, middle, late. */
export const STAGES = 3;
export const REALM_NAMES = ['', '淬体', '熔炉', '凝核', '裂空', '星躯', '界铸', '铸星'];
export const STAGE_NAMES = ['初', '中', '后'];
/** Evolution points each stage of a realm takes, by realm. */
export const REALM_EP = [0, 60, 150, 260, 420, 700, 1200, 2000];
/** The husk tier a breakthrough into the next realm needs, and how many of them. */
export const BREAK_TIER = [0, 0, 1, 2, 3, 4, 5, 6];
export const BREAK_COUNT = [0, 0, 3, 3, 3, 3, 3, 1];
/** What a realm does to the hero, before the stage inside it adds its share. */
export const REALM_HP = [0, 1.0, 1.6, 2.6, 4.2, 6.8, 11, 18];
export const REALM_DMG = [0, 1.0, 1.8, 3.2, 5.5, 9, 15, 25];
export const REALM_ARMOR = [0, 0, 0.12, 0.22, 0.32, 0.42, 0.52, 0.62];
export const REALM_SPEED = [0, 7, 8, 10, 14, 22, 30, 40];
export const REALM_SIGHT = [0, 120, 180, 320, 500, 800, 1200, 2000];
/** What each further stage inside a realm adds. */
const STAGE_HP = 0.12;
const STAGE_DMG = 0.12;
const STAGE_ARMOR = 0.02;
const STAGE_MOVE = 0.08;

/** How many tiers of husk there are: the same six as the beasts. */
export const HUSK_TIERS = 6;
/** Evolution points a husk of a tier is worth when it is smelted. */
export function huskEp(tier: number): number {
  return Math.round(20 * Math.pow(tier, 1.6));
}
/** Seconds of standing still a husk of a tier takes to smelt. */
export function smeltTime(tier: number): number {
  return 0.45 + 0.35 * tier;
}
/** How far from the hero a husk of a tier can be smelted. */
export function smeltRadius(tier: number): number {
  return 6 + 2 * tier;
}

export const SKILL_COUNT = 6;
export const SKILL_MAX_LEVEL = 5;
/** What a level of an art costs: this share of what the current stage takes. */
export const SKILL_COST_SHARE = 0.4;

export type SkillKind = 'cone' | 'shield' | 'strike' | 'channel' | 'blink' | 'nova';

export interface SkillDef {
  name: string;
  /** The realm that unlocks it. */
  realm: number;
  kind: SkillKind;
  /** Seconds between two casts. */
  cd: number;
  /** Metres it reaches: the cone, the blast, the smelt, the jump. */
  radius: number;
  /** Damage as a multiple of the hero's attack, or the share of health a channel gives back. */
  mul: number;
  /** Seconds it lasts: a shield, a channel, or the fall of a strike. */
  time: number;
  /** What each further level adds, as a share of the base value. */
  grow: number;
  /** For the interface. */
  text: string;
}

export const SKILLS: SkillDef[] = [
  { name: '裂空斩', realm: 2, kind: 'cone', cd: 6, radius: 12, mul: 2.0, time: 0, grow: 0.25, text: '前方 60 度扇形、12 米内，攻击 ×2' },
  { name: '星罡', realm: 2, kind: 'shield', cd: 20, radius: 0, mul: 0.4, time: 6, grow: 0.083, text: '6 秒内再减伤四成，并反弹三成伤害' },
  { name: '陨星击', realm: 3, kind: 'strike', cd: 18, radius: 14, mul: 4, time: 2, grow: 0.2, text: '60 米内一点，2 秒后砸下，攻击 ×4' },
  { name: '熔流', realm: 3, kind: 'channel', cd: 30, radius: 30, mul: 0.25, time: 3, grow: 0.2, text: '引导 3 秒，回复生命，并直接熔炼 30 米内的星骸' },
  { name: '瞬步', realm: 4, kind: 'blink', cd: 8, radius: 40, mul: 0, time: 0, grow: 0.2, text: '瞬移到视线落点，最远 40 米' },
  { name: '熄星', realm: 6, kind: 'nova', cd: 90, radius: 120, mul: 12, time: 0, grow: 0.15, text: '半径 120 米内，攻击 ×12' },
];

/** What an art does at a level: the base value grown by its level. */
export function skillValue(def: SkillDef, level: number): number {
  return def.mul * (1 + def.grow * (Math.max(1, level) - 1));
}

export interface HeroState {
  /** 1 … REALM_COUNT. */
  realm: number;
  /** 0 … STAGES - 1 inside the realm. */
  stage: number;
  /** Evolution points put into the current stage. */
  ep: number;
  /** Husks in store, by tier: index 0 is a first-tier husk. */
  husks: number[];
  /** The level of each art; 0 when it has not been learned. */
  skills: number[];
  /** Seconds until each art may be cast again. */
  skillCd: number[];
  /** Seconds of the shield art left. */
  shield: number;
  /** Seconds of smelting done, and the tier being smelted; 0 when not smelting. */
  smelt: number;
  smeltTier: number;
  /** Seconds of channelling left; 0 when not channelling. */
  channel: number;
  /** The command machine the hero drives and climbs out of, by unit id; -1 once it is wrecked. */
  mech: number;
  /** Seconds until the hero gets up again at the base core; 0 while it stands. */
  respawn: number;
  /** The step the hero was last hurt on: out of a fight for a while, the body gets its breath back. */
  hurtAt: number;
  /** How many times the hero has fallen this game: a count for the screen at the end of the act, not a rule. */
  falls: number;
  /** Seconds of breath left for running and jumping on foot; FOOT_STAMINA when rested. */
  stamina: number;
  /** Seconds of the jump left; 0 with the feet on the ground. */
  air: number;
  /** Metres the body has risen above its jump: 0 on the ground. */
  soar: number;
  /** The star the hero commands: 0 as it stands, 1 kindled (day), 2 quenched (night). */
  star: number;
}

/** Seconds from the hero's fall to its getting up again at the base core (docs/02 §9.3). */
export const RESPAWN_TIME = 10;
/** Seconds without a wound before the hero's body starts to heal, and the share of its health it heals a second. */
export const REGEN_DELAY = 8;
export const REGEN_RATE = 0.03;

/* What the pilot's own body can do on foot (docs/02 §3). */
/** Seconds of running and jumping in one breath, and how fast the breath comes back when it is not spent. */
export const FOOT_STAMINA = 5;
export const FOOT_REGEN = 0.7;
/** How much faster a run is than a walk. */
export const FOOT_RUN = 1.7;
/** Seconds of breath a run needs to start: out of breath, the body has to get this much back before it runs again. */
export const FOOT_RUN_MIN = 1;
/** How long a jump keeps the feet off the ground, how high it carries and how much breath it costs. */
export const JUMP_TIME = 1.2;
export const JUMP_HEIGHT = 2.8;
export const JUMP_COST = 1.2;
/** What stands no taller than this can be jumped over: a vent, a slab of ice, a low cluster of crystal. */
export const JUMP_OVER = 4;
/** The realm from which the body can glide, and the realm from which it can soar. */
export const REALM_GLIDE = 3;
export const REALM_SOAR = 5;
/** The realm from which the hero commands the star. */
export const REALM_STAR = 7;
/** The realm from which the body can leave the atmosphere and live in orbit (docs/02 §10.1). */
export const REALM_ORBIT = 4;
/** A glide: the body falls at this share of its usual rate, goes this much faster and spends this much breath a second. */
export const GLIDE_FALL = 0.3;
export const GLIDE_SPEED = 1.5;
export const GLIDE_COST = 1;
/** A soar: the body climbs at this many metres a second, up to this height, and comes down at this rate when the key is let go. */
export const SOAR_CLIMB = 10;
export const SOAR_MAX = 40;
export const SOAR_SINK = 8;
/** Higher than this, what fights at arm's length cannot reach the body. */
export const SOAR_SAFE = 12;
/** How far the core senses nests and strongholds. */
export const CORE_SENSE = 3000;

/** How far through the jump `air` seconds of it left is: 0 on the ground, 1 at the top, back to 0 on landing. */
export function jumpArc(air: number): number {
  if (air <= 0) return 0;
  const t = 1 - air / JUMP_TIME;
  return 4 * t * (1 - t);
}

/** How high the feet are above the ground with `air` seconds of the jump left: an arc that starts and ends at nothing. */
export function jumpHeight(air: number): number {
  return JUMP_HEIGHT * jumpArc(air);
}

export function newHero(): HeroState {
  return {
    realm: 1,
    stage: 0,
    ep: 0,
    husks: new Array<number>(HUSK_TIERS).fill(0),
    skills: new Array<number>(SKILL_COUNT).fill(0),
    skillCd: new Array<number>(SKILL_COUNT).fill(0),
    shield: 0,
    smelt: 0,
    smeltTier: 0,
    channel: 0,
    mech: -1,
    respawn: 0,
    hurtAt: 0,
    falls: 0,
    stamina: FOOT_STAMINA,
    air: 0,
    soar: 0,
    star: 0,
  };
}

/** What the current stage takes. */
export function epNeeded(h: HeroState): number {
  return REALM_EP[h.realm];
}

/** The last realm: nothing is beyond it. */
export function isTopRealm(h: HeroState): boolean {
  return h.realm >= REALM_COUNT;
}

/** Has the last stage of the realm been filled? */
export function stageFull(h: HeroState): boolean {
  return h.stage >= STAGES - 1 && h.ep >= epNeeded(h);
}

export function hpMul(h: HeroState): number {
  return REALM_HP[h.realm] * (1 + STAGE_HP * h.stage);
}

export function dmgMul(h: HeroState): number {
  return REALM_DMG[h.realm] * (1 + STAGE_DMG * h.stage);
}

/** The share of a hit the hero's body shrugs off, 0 to 1. */
export function armorOf(h: HeroState): number {
  return Math.min(0.9, REALM_ARMOR[h.realm] + STAGE_ARMOR * h.stage);
}

/** How much faster the hero moves than a body in the first realm. */
export function speedMul(h: HeroState): number {
  return (REALM_SPEED[h.realm] * (1 + STAGE_MOVE * h.stage)) / REALM_SPEED[1];
}

/** How far the hero sees, in metres. */
export function sightOf(h: HeroState): number {
  return REALM_SIGHT[h.realm] * (1 + STAGE_MOVE * h.stage);
}

/**
 * Put evolution points in. Stages fill one after another; the last stage of a realm holds its points
 * until the hero breaks through. Returns how many stages were gained.
 */
export function addEp(h: HeroState, ep: number): number {
  let gained = 0;
  h.ep += ep;
  while (h.stage < STAGES - 1 && h.ep >= epNeeded(h)) {
    h.ep -= epNeeded(h);
    h.stage++;
    gained++;
  }
  if (h.stage >= STAGES - 1 && h.ep > epNeeded(h)) h.ep = epNeeded(h);
  return gained;
}

/** May the hero break through into the next realm? The last stage must be full, and the husks paid. */
export function canBreak(h: HeroState): boolean {
  if (isTopRealm(h) || !stageFull(h)) return false;
  const tier = BREAK_TIER[h.realm + 1];
  return h.husks[tier - 1] >= BREAK_COUNT[h.realm + 1];
}

/** Break through: pay the husks, start the next realm at its first stage. */
export function breakThrough(h: HeroState): boolean {
  if (!canBreak(h)) return false;
  h.husks[BREAK_TIER[h.realm + 1] - 1] -= BREAK_COUNT[h.realm + 1];
  h.realm++;
  h.stage = 0;
  h.ep = 0;
  return true;
}

/** What one more level of an art costs in evolution points. */
export function skillCost(h: HeroState): number {
  return Math.floor(epNeeded(h) * SKILL_COST_SHARE);
}

/** May this art be learned or raised right now? */
export function canLearn(h: HeroState, id: number): boolean {
  const def = SKILLS[id];
  if (h.realm < def.realm || h.skills[id] >= SKILL_MAX_LEVEL) return false;
  return h.ep >= skillCost(h);
}

/** Learn an art, or raise it by a level, out of the points in the current stage. */
export function learnSkill(h: HeroState, id: number): boolean {
  if (!canLearn(h, id)) return false;
  h.ep -= skillCost(h);
  h.skills[id]++;
  return true;
}

/** May this art be cast right now? */
export function canCast(h: HeroState, id: number): boolean {
  return h.skills[id] > 0 && h.skillCd[id] <= 0;
}

/** The share of a hit the shield art keeps off while it lasts. */
export const SHIELD_CUT = 0.4;
/** The share of a hit the shield art throws back at the attacker. */
export const SHIELD_RETURN = 0.3;
