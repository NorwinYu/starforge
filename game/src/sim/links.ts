import {
  BUILDING_AA,
  BUILDING_AIRFIELD,
  BUILDING_BARRACKS,
  BUILDING_BATTERY,
  BUILDING_COMMAND,
  BUILDING_COMMS,
  BUILDING_COMPUTE,
  BUILDING_DEFS,
  BUILDING_DEPOT,
  BUILDING_FACTORY,
  BUILDING_FUSION,
  BUILDING_HABITAT,
  BUILDING_HQ,
  BUILDING_LAB,
  BUILDING_MINE,
  BUILDING_MISSILE,
  BUILDING_ORBITAL,
  BUILDING_POWER,
  BUILDING_RADAR,
  BUILDING_RAILGUN,
  BUILDING_REFINERY,
  BUILDING_SHIPYARD,
  BUILDING_SILO,
  BUILDING_SOLAR,
  BUILDING_STORAGE,
  BUILDING_TURRET,
  CELL,
  MAX_BUILDINGS,
  TEAM_COUNT,
} from './defs';

/*
 * What buildings do for each other (docs/02 §8.8). Two buildings of one side whose footprints are at
 * most LINK_GAP cells apart are neighbours, and some pairs of neighbours work better together; a few
 * buildings reach further, over a radius. All of it is read off the buildings standing finished, so it
 * is worked out again only when that set changes, and a save needs to keep none of it.
 */

/** How many cells apart two footprints may be and still count as neighbours. */
export const LINK_GAP = 4;

/* What a finished building gains from its neighbours, as bits. */
/** A mine next to a refinery: its ore is refined on the spot. */
export const L_ORE = 1 << 0;
/** A refinery next to a mine (the other half of L_ORE, for the interface). */
export const L_ORE_IN = 1 << 1;
/** A refinery next to storage: nothing waits to be carried off. */
export const L_STORE = 1 << 2;
/** A solar array next to a storage station: what it makes at noon is kept. */
export const L_BATTERY = 1 << 3;
/** A barracks next to a habitat: the recruits live next door. */
export const L_QUARTERS = 1 << 4;
/** A works next to a power plant: a line of its own. */
export const L_LINE = 1 << 5;
/** A compute centre next to a lab, and the lab next to it. */
export const L_LAB = 1 << 6;
/** A defence next to a power plant or a storage station: its capacitors are always full. */
export const L_POWERED = 1 << 7;
/** A defence inside a radar's cover: it is told where to aim. */
export const L_RADAR = 1 << 8;

export const ORE_BONUS = 0.5;
export const STORE_BONUS = 0.5;
export const BATTERY_BONUS = 0.5;
export const QUARTERS_TRAIN = 0.35;
export const LINE_TRAIN = 0.35;
export const LAB_RESEARCH = 0.25;
/** A powered defence fires this much sooner (a share of its reload taken off). */
export const POWERED_RELOAD = 0.25;
export const RADAR_RANGE = 0.25;

/* What reaches over a radius, in metres from the middle of the building. */
export const RADAR_COVER = 260;
/** A radar picks out an ambush under the snow within this distance. */
export const RADAR_REVEAL = 420;
export const COMMAND_AURA = 280;
export const COMMAND_DAMAGE = 0.15;
export const COMMAND_ARMOR = 0.15;
/** Machines within this distance of a works (and of the base core) are mended, by this share of their health a second. */
export const REPAIR_RADIUS = 90;
export const REPAIR_RATE = 0.03;
/** Each habitat pays this into the income; each level of the city adds this share to it. */
export const HABITAT_TAX = 0.5;
export const CITY_INCOME = 0.1;
/** What a communications array adds to how far its side's units and buildings see. */
export const COMMS_SIGHT = 0.2;

/* The missile silo (the super weapon): it charges, then the player picks where it falls. */
export const SILO_CHARGE = 150;
export const SILO_DELAY = 3;
export const SILO_RADIUS = 90;
export const SILO_DAMAGE = 1400;

/* What each technology does on the field besides what it unlocks (docs/02 §8.4). */
export const TECHFX_GRID_POWER = 0.15;
export const TECHFX_SOLAR_CORE = 50;
export const TECHFX_HEAVY_ARMOR = 0.15;
export const TECHFX_MARKSMAN_RANGE = 0.1;
export const TECHFX_MARKSMAN_TURRET = 0.15;
export const TECHFX_LOGISTICS_TRAIN = 0.2;
export const TECHFX_LOGISTICS_CAP = 500;
export const TECHFX_GEOLOGY_MINE = 1;
/** Buildings mend themselves by this share of their health a second. */
export const TECHFX_FUSION_MEND = 0.005;
export const TECHFX_RAILGUN_DAMAGE = 0.15;
export const TECHFX_AA_DAMAGE = 0.2;
export const TECHFX_ARTILLERY_RANGE = 0.2;
export const TECHFX_LIGHTMECH_SPEED = 0.15;
export const TECHFX_COMMS_SIGHT = 0.1;
export const TECHFX_AIR_DAMAGE = 0.15;
/* Air-drop assault also drops what a works trains straight on its rally point (sim.ts updateBuilding). */
export const TECHFX_SHIELD_ARMOR = 0.15;
export const TECHFX_COMMAND_XP = 0.5;

/* The kinds of site that reach over a radius. */
export const SITE_RADAR = 0;
export const SITE_COMMAND = 1;
/** A works that mends ground machines: the base core, the mech works and the vehicle works. */
export const SITE_REPAIR = 2;
/** An airfield mends what flies. */
export const SITE_AIRFIELD = 3;
const MAX_SITES = 256;

const DEFENCES = new Set([BUILDING_TURRET, BUILDING_MISSILE, BUILDING_RAILGUN, BUILDING_AA]);
const POWER_PLANTS = new Set([BUILDING_POWER, BUILDING_FUSION]);
const WORKS = new Set([BUILDING_FACTORY, BUILDING_DEPOT, BUILDING_SHIPYARD, BUILDING_AIRFIELD, BUILDING_ORBITAL]);

/** The parts of the simulation the links are read from. */
export interface LinkSource {
  bHigh: number;
  bAlive: Uint8Array;
  bKind: Uint8Array;
  bTeam: Uint8Array;
  bCx: Int16Array;
  bCz: Int16Array;
  bProgress: Float32Array;
}

export class Links {
  /** Per building: the L_* bits it gains from its neighbours. */
  readonly flags = new Uint16Array(MAX_BUILDINGS);
  /** Per team: how many communications arrays it has standing. */
  readonly comms = new Uint8Array(TEAM_COUNT);
  siteN = 0;
  readonly siteKind = new Uint8Array(MAX_SITES);
  readonly siteTeam = new Uint8Array(MAX_SITES);
  readonly siteX = new Float32Array(MAX_SITES);
  readonly siteZ = new Float32Array(MAX_SITES);
  private sig = -1;

  /** Forget what was worked out, so the next ensure works it out again (after a load). */
  reset(): void {
    this.sig = -1;
  }

  /** Work the links out again if the finished buildings are not those of the last time. */
  ensure(s: LinkSource): void {
    let sig = s.bHigh;
    for (let k = 0; k < s.bHigh; k++) {
      if (s.bAlive[k] !== 1 || s.bProgress[k] < 1) continue;
      sig = Math.imul(sig ^ (k + 1), 0x9e3779b1) ^ Math.imul(s.bKind[k] + 31 * s.bTeam[k] + 1, 0x85ebca6b);
      sig = Math.imul(sig ^ (s.bCx[k] * 512 + s.bCz[k]), 0xc2b2ae35);
    }
    sig >>>= 0;
    if (sig === this.sig) return;
    this.sig = sig;
    this.compute(s);
  }

  private compute(s: LinkSource): void {
    const n = s.bHigh;
    this.flags.fill(0, 0, Math.max(n, 1));
    this.comms.fill(0);
    this.siteN = 0;
    for (let a = 0; a < n; a++) {
      if (s.bAlive[a] !== 1 || s.bProgress[a] < 1) continue;
      const ka = s.bKind[a];
      const sa = BUILDING_DEFS[ka].size;
      const ax = s.bCx[a] + sa / 2;
      const az = s.bCz[a] + sa / 2;
      const team = s.bTeam[a];
      if (ka === BUILDING_COMMS) this.comms[team]++;
      const site =
        ka === BUILDING_RADAR ? SITE_RADAR
        : ka === BUILDING_COMMAND ? SITE_COMMAND
        : ka === BUILDING_HQ || ka === BUILDING_FACTORY || ka === BUILDING_DEPOT ? SITE_REPAIR
        : ka === BUILDING_AIRFIELD ? SITE_AIRFIELD
        : -1;
      if (site >= 0 && this.siteN < MAX_SITES) {
        const i = this.siteN++;
        this.siteKind[i] = site;
        this.siteTeam[i] = team;
        this.siteX[i] = ax * CELL;
        this.siteZ[i] = az * CELL;
      }
      this.flags[a] = this.gains(s, ka, team, ax, az, sa, a);
    }
  }

  /** What a building of kind `ka`, `sa` cells across with its middle at (ax, az) cells, gains from its side's finished buildings. */
  private gains(s: LinkSource, ka: number, team: number, ax: number, az: number, sa: number, self: number): number {
    let f = 0;
    for (let b = 0; b < s.bHigh; b++) {
      if (b === self || s.bAlive[b] !== 1 || s.bProgress[b] < 1 || s.bTeam[b] !== team) continue;
      const kb = s.bKind[b];
      const sb = BUILDING_DEFS[kb].size;
      const dx = Math.abs(s.bCx[b] + sb / 2 - ax);
      const dz = Math.abs(s.bCz[b] + sb / 2 - az);
      if (DEFENCES.has(ka) && kb === BUILDING_RADAR && Math.hypot(dx, dz) * CELL <= RADAR_COVER) f |= L_RADAR;
      const gap = Math.max(dx - (sa + sb) / 2, dz - (sa + sb) / 2, 0);
      if (gap > LINK_GAP) continue;
      if (ka === BUILDING_MINE && kb === BUILDING_REFINERY) f |= L_ORE;
      if (ka === BUILDING_REFINERY && kb === BUILDING_MINE) f |= L_ORE_IN;
      if (ka === BUILDING_REFINERY && kb === BUILDING_STORAGE) f |= L_STORE;
      if (ka === BUILDING_SOLAR && kb === BUILDING_BATTERY) f |= L_BATTERY;
      if (ka === BUILDING_BARRACKS && kb === BUILDING_HABITAT) f |= L_QUARTERS;
      if (WORKS.has(ka) && POWER_PLANTS.has(kb)) f |= L_LINE;
      if ((ka === BUILDING_COMPUTE && kb === BUILDING_LAB) || (ka === BUILDING_LAB && kb === BUILDING_COMPUTE)) f |= L_LAB;
      if (DEFENCES.has(ka) && (POWER_PLANTS.has(kb) || kb === BUILDING_SOLAR || kb === BUILDING_BATTERY)) f |= L_POWERED;
    }
    return f;
  }

  /** What a building of this kind would gain if it stood with its corner at this cell: for the ghost under the pointer. */
  preview(s: LinkSource, kind: number, team: number, cx: number, cz: number): number {
    const size = BUILDING_DEFS[kind].size;
    return this.gains(s, kind, team, cx + size / 2, cz + size / 2, size, -1);
  }

  /** Is the point within `r` metres of a site of this kind of this team? */
  near(kind: number, team: number, x: number, z: number, r: number): boolean {
    const r2 = r * r;
    for (let i = 0; i < this.siteN; i++) {
      if (this.siteKind[i] !== kind || this.siteTeam[i] !== team) continue;
      const dx = this.siteX[i] - x;
      const dz = this.siteZ[i] - z;
      if (dx * dx + dz * dz <= r2) return true;
    }
    return false;
  }
}

/* What the links and the radii are called in the interface (ui/tips.ts), made of the same numbers. */

const pct = (v: number): string => Math.round(v * 100) + '%';

/** Each link, from the side that gains by it: what it must stand by, and what it gains. */
export const LINK_INFO: Record<number, { with: string; what: string }> = {
  [L_ORE]: { with: '精炼厂', what: '收入 +' + pct(ORE_BONUS) },
  [L_ORE_IN]: { with: '矿井', what: '它旁边的矿井收入 +' + pct(ORE_BONUS) },
  [L_STORE]: { with: '仓储', what: '收入 +' + pct(STORE_BONUS) },
  [L_BATTERY]: { with: '储能站', what: '发电 +' + pct(BATTERY_BONUS) },
  [L_QUARTERS]: { with: '居住舱', what: '训练速度 +' + pct(QUARTERS_TRAIN) },
  [L_LINE]: { with: '地热电站或聚变电站', what: '训练速度 +' + pct(LINE_TRAIN) },
  [L_LAB]: { with: '研习所或算力中心', what: '研究 +' + LAB_RESEARCH },
  [L_POWERED]: { with: '电站、太阳能阵列或储能站', what: '装填快 ' + pct(POWERED_RELOAD) },
  [L_RADAR]: { with: '雷达站（' + RADAR_COVER + ' 米内）', what: '射程 +' + pct(RADAR_RANGE) },
};

/** The links each kind of building can have: what to put it next to. */
export const LINK_WANTS: Record<number, number[]> = {
  [BUILDING_MINE]: [L_ORE],
  [BUILDING_REFINERY]: [L_ORE_IN, L_STORE],
  [BUILDING_SOLAR]: [L_BATTERY],
  [BUILDING_BARRACKS]: [L_QUARTERS],
  [BUILDING_FACTORY]: [L_LINE],
  [BUILDING_DEPOT]: [L_LINE],
  [BUILDING_SHIPYARD]: [L_LINE],
  [BUILDING_AIRFIELD]: [L_LINE],
  [BUILDING_ORBITAL]: [L_LINE],
  [BUILDING_COMPUTE]: [L_LAB],
  [BUILDING_LAB]: [L_LAB],
  [BUILDING_TURRET]: [L_POWERED, L_RADAR],
  [BUILDING_MISSILE]: [L_POWERED, L_RADAR],
  [BUILDING_RAILGUN]: [L_POWERED, L_RADAR],
  [BUILDING_AA]: [L_POWERED, L_RADAR],
};

/** What each building that reaches over a radius does around it. */
export const RADIUS_INFO: Record<number, string> = {
  [BUILDING_RADAR]: RADAR_COVER + ' 米内的防御设施射程 +' + pct(RADAR_RANGE) + '；' + RADAR_REVEAL + ' 米内埋伏在雪下的星兽现形',
  [BUILDING_COMMAND]: COMMAND_AURA + ' 米内己方单位伤害 +' + pct(COMMAND_DAMAGE) + '、受伤 −' + pct(COMMAND_ARMOR),
  [BUILDING_HQ]: REPAIR_RADIUS + ' 米内的地面机械每秒回 ' + pct(REPAIR_RATE) + ' 生命',
  [BUILDING_FACTORY]: REPAIR_RADIUS + ' 米内的地面机械每秒回 ' + pct(REPAIR_RATE) + ' 生命',
  [BUILDING_DEPOT]: REPAIR_RADIUS + ' 米内的地面机械每秒回 ' + pct(REPAIR_RATE) + ' 生命',
  [BUILDING_AIRFIELD]: REPAIR_RADIUS + ' 米内的飞行器每秒回 ' + pct(REPAIR_RATE) + ' 生命',
  [BUILDING_COMMS]: '全阵营视野 +' + pct(COMMS_SIGHT),
  [BUILDING_HABITAT]: '每座 +' + HABITAT_TAX + ' 收入；城每升一级总收入 +' + pct(CITY_INCOME),
  [BUILDING_SILO]: '充能 ' + SILO_CHARGE + ' 秒；导弹 ' + SILO_DELAY + ' 秒后落地，半径 ' + SILO_RADIUS + ' 米，伤害 ' + SILO_DAMAGE + '（按 K）',
};
