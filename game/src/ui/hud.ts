import { MODE_LABEL } from '../engine/bindings';
import { ACT_NAME, OBJ_COUNT, OBJECTIVES } from '../sim/act';
import type { Mode } from '../engine/input';
import { CITY_NAMES } from '../sim/city';
import { ARMOR_NAMES, BOSS_PHASES, BUILDING_DEFS, BUILDING_HQ, BUILDING_NEST, DMG_NAMES, LAYER_AIR, LAYER_ORBIT, STRONGHOLD_NAMES, TEAM_HUMAN, TECH_COUNT, TECH_COST, TECH_ERA, TECH_RARE, UNIT_DEFS } from '../sim/defs';
import { GUIDE_COUNT, GUIDE_FIRST_GOAL, GUIDE_STEPS } from '../sim/guide';
import { ERA_NAMES, TECH_INFO } from '../sim/tech';
import { BREAK_COUNT, BREAK_TIER, FOOT_STAMINA, HUSK_TIERS, REALM_NAMES, SKILL_COUNT, SKILLS, STAGE_NAMES } from '../sim/hero';
import { WEATHER_COUNT, WEATHER_NAMES } from '../sim/weather';
import { cssColorOf } from '../data/buildings';
import { RES_CITY, RES_KNOWLEDGE, RES_MINERAL, RES_POP, RES_POWER, RES_RARE, RES_SILO, RES_SKY, buildingIcon, iconSvg, setIcon, type Icon } from './icons';
import type { TipCard, TipSource } from './tips';

const WEATHER_CLASS = ['clear', 'storm', 'aurora'];

/** Minutes and seconds, for the weather forecast. */
function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/** The hour of the day as a clock, to the minute. */
function formatHour(hour: number): string {
  const m = Math.floor(hour * 60) % (24 * 60);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export interface HudState {
  minerals: number;
  mineralCap: number;
  rare: number;
  rareIncome: number;
  income: number;
  power: number;
  /** How much of a power shortfall the storage stations can cover. */
  powerBuffer: number;
  units: number;
  popCap: number;
  cityLevel: number;
  /** Seconds until the player's missile silo is charged (0 when it is ready); -1 when the player has none. */
  silo: number;
  /** How many of the player's units are selected, and the kind of the selected building (-1 for none). */
  selUnits: number;
  selKind: number;
  /**
   * The selected units by kind, most first: `selGroupN` kinds, each with how many, their health and the
   * most health they could have. With one unit selected, its veteran rank.
   */
  selGroupN: number;
  selGroupKind: number[];
  selGroupCount: number[];
  selGroupHp: number[];
  selGroupHpMax: number[];
  selRank: number;
  /** The selected building: its health, how far it is built (1 when done), and what it trains and how far. */
  selBHp: number;
  selBHpMax: number;
  selBBuilt: number;
  selBQueue: number;
  selBQueueKind: number;
  selBQueueDone: number;
  mode: Mode;
  /** True while the camera is in the hero's head instead of behind the hero. */
  firstPerson: boolean;
  dist: number;
  placing: number;
  /** Unit kinds the selected building can train. */
  trains: number[];
  /** Which unit kinds and building kinds the player's technology allows; by kind. */
  trainable: boolean[];
  buildable: boolean[];
  /** Each technology: 0 out of reach, 1 can be researched, 2 being researched, 3 known. */
  techs: number[];
  /** How far the technology being researched has got, 0 to 1. */
  techProgress: number;
  hasLab: boolean;
  /** The unit the hero is in (-1 when there is none), its health and the most health it can have. */
  heroKind: number;
  heroHp: number;
  heroHpMax: number;
  /** Seconds until its weapon is ready again, how long it takes to reload, and how high it flies. */
  heroCd: number;
  heroReload: number;
  heroAlt: number;
  /** Whether the hero is on foot, and how many seconds of breath it has left for running and jumping. */
  heroFoot: boolean;
  heroStamina: number;
  /** Seconds until the fallen hero gets up again at the base core; 0 while it stands. */
  respawn: number;
  /** The hero's body: realm, stage, the points in the stage and what the stage takes. */
  realm: number;
  stage: number;
  ep: number;
  epNeed: number;
  /** May the hero break into the next realm right now? */
  canBreak: boolean;
  /** Husks in store, by tier. */
  husks: number[];
  /** The level of each art, and the seconds until it may be cast again. */
  skills: number[];
  skillCd: number[];
  /** May each art be learned or raised right now? */
  learnable: boolean[];
  /** How far the smelting has got, 0 to 1; 0 when not smelting. */
  smelt: number;
  /** Seconds of the shield art left. */
  shield: number;
  /** How many warships the team has in orbit. */
  fleet: number;
  orbitView: boolean;
  /**
   * The main well: whether it is lit, whether the tide is on and which wave it is in, how far the hero
   * stands from it (-1 when there is no hero), and whether it may be lit right now.
   */
  wellLit: boolean;
  tideOn: boolean;
  tideWave: number;
  /** The master of the tide while it leads the tide: its life 0 to 1, the seconds of ice it has left, and the phase it is in. */
  bossLife: number;
  bossIce: number;
  bossPhase: number;
  wellDist: number;
  canLight: boolean;
  /** Which of the act's goals have been reached, by id (sim/act.ts). */
  objectives: Uint8Array;
  /** How each stronghold stands toward the player, by team (sim/defs.ts STANCE_*); -1 when its core has fallen. */
  stances: number[];
  /** What the hero may say from where it stands, or '' when there is nobody to talk to. */
  talk: string;
  /** The quest line (sim/guide.ts): the step it is on, and whether the base core is online. */
  guide: number;
  coreOnline: boolean;
  /** How far waking the base core has got, 0 to 1; 0 when the hero is not at it. */
  repair: number;
  /** May the hero wake the base core from where it stands? */
  canRepair: boolean;
  /** The building on the field under the pointer (-1 when none): the card under the pointer tells what it is doing. */
  hoverB: number;
  /** The ground under the building being placed and what it does for it; '' when nothing is being placed. */
  placeNote: string;
  /** The weather now, the weather next and the seconds until it turns (sim/weather.ts); -1 seconds when it never does. */
  weather: number;
  weatherNext: number;
  weatherLeft: number;
  /** The hour of the day, from 0 to 24 (sim/weather.ts). */
  hour: number;
}

/** A panel on the screen, in CSS pixels; `fromTop` for one that hangs from the top of the frame. */
export interface Obstacle {
  left: number;
  top: number;
  right: number;
  bottom: number;
  fromTop: boolean;
}

export interface HudActions {
  build(kind: number): void;
  train(kind: number): void;
  /** Start researching a technology. */
  research(id: number): void;
  /** Learn an art, or raise it by a level. */
  learn(id: number): void;
  /** Break into the next realm. */
  breakthrough(): void;
  /** Cast an art at the point the player is aiming at. */
  cast(id: number): void;
  /** Begin smelting the husks within reach of the hero. */
  smelt(): void;
  /** Select every warship in orbit. */
  fleet(): void;
  /** Take the camera up to the fleet, or back down. */
  orbit(): void;
  /** Start over without the opening of the act. */
  skipIntro(): void;
  /** Keep only the selected units of one kind. */
  selectKind(kind: number): void;
  /** Take the camera to what an indicator at the edge of the frame points at. */
  edge(slot: number): void;
}

/** What an indicator at the edge of the frame points at: the player hit somewhere, the hero, a raid. */
export const EDGE_ALERT = 0;
export const EDGE_HERO = 1;
export const EDGE_RAID = 2;
const EDGE_CLASS = ['alert', 'hero', 'raid'];
/** How many indicators can be at the edge at once. */
export const EDGE_COUNT = 6;
/** How many kinds the selection card lists; the rest are counted on the last chip. */
const CHIP_COUNT = 6;

function el(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

function setWidth(e: HTMLElement, k: number): void {
  const w = (Math.max(0, Math.min(1, k)) * 100).toFixed(1) + '%';
  if (e.style.width !== w) e.style.width = w;
}

/** Metres in the largest unit that keeps the number readable. */
export function formatDistance(m: number): string {
  if (m < 1000) return Math.round(m) + ' 米';
  if (m < 1e7) return (m / 1000).toFixed(m < 1e5 ? 1 : 0) + ' 公里';
  return (m / 1e7).toFixed(m < 1e9 ? 1 : 0) + ' 万公里';
}

/** The key that picks each building kind on the build bar: the digits, then the three keys after them. */
const BUILD_KEY = ['', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

type HelpSet = Mode | 'eye';

/** What the keys do, as key and meaning, in each mode and with the camera in the hero's head. */
const HELP: Record<HelpSet, Array<[string, string]>> = {
  command: [
    ['左键', '框选'],
    ['右键', '下令'],
    ['滚轮', '缩放'],
    ['WASD', '平移'],
    ['中键拖动', '拖地图'],
    ['X', '攻击移动'],
    ['1 – =', '建造'],
    ['T', '知识'],
    ['J', '空投'],
    ['K', '战略打击'],
    ['G', '轨道舰队'],
    ['O', '轨道视图'],
    ['Tab', '亲自上阵'],
    ['P', '战术暂停'],
    ['F5', '存档'],
    ['F9', '读档'],
  ],
  foot: [
    ['WASD', '移动'],
    ['鼠标', '转向'],
    ['左键', '攻击'],
    ['1 – 6', '星术'],
    ['F', '熔炼'],
    ['X', '入库'],
    ['E', '上载具'],
    ['Tab', '返回指挥'],
  ],
  vehicle: [
    ['WASD', '移动'],
    ['鼠标', '瞄准'],
    ['左键', '开火'],
    ['空格 / C', '升降（飞行器）'],
    ['1 – 6', '星术'],
    ['F', '熔炼'],
    ['X', '入库'],
    ['E', '下车'],
    ['Tab', '返回指挥'],
  ],
  ship: [
    ['WASD', '移动'],
    ['鼠标', '瞄准'],
    ['左键', '开火'],
    ['1 – 6', '星术'],
    ['F', '熔炼'],
    ['X', '入库'],
    ['Tab', '返回指挥'],
  ],
  eye: [
    ['WASD', '走动'],
    ['Shift', '快步'],
    ['鼠标', '转头'],
    ['左键', '攻击'],
    ['1 – 6', '星术'],
    ['F', '熔炼'],
    ['X', '入库'],
    ['E', '上载具'],
    ['V', '回到身后'],
    ['Tab', '返回指挥'],
  ],
};

/** How long the key help stays up after the mode changes, in milliseconds. */
const HELP_SHOW_MS = 10000;
/** How many notices can be on the screen at once; the oldest makes way for a new one. */
const TOAST_COUNT = 4;
/** A notice that stays this long or longer is an event, and is set larger than a reply to a key. */
const TOAST_BIG = 4;
/** How long the pointer must rest on something before its card comes up, in milliseconds. */
const TIP_DELAY_MS = 200;
/** How often the card under the pointer is written again, in milliseconds, so that it shows what is true now. */
const TIP_REFRESH_MS = 250;
/** How far from the pointer the card sits, in CSS pixels. */
const TIP_OFFSET = 18;

/** How a stronghold stands toward the player, by stance (sim/defs.ts STANCE_*). */
const STANCE_LABEL = ['和平', '开战', '已收编', '已结盟', '已说服'];

/** Write a prompt that begins with "按 X " as a key cap followed by the rest. */
function setPrompt(cap: HTMLElement, rest: HTMLElement, text: string): void {
  const m = /^按 (\S+) (.*)$/.exec(text);
  setText(cap, m ? m[1] : '');
  cap.style.display = m ? '' : 'none';
  setText(rest, m ? m[2] : text);
}

/**
 * The battle interface. Each mode shows only what it needs: the command view has the resources, the
 * build menu and the selection; the hero in the field has its health, its arts and the quest; with the
 * camera in the hero's head nearly everything steps back. It redraws at most ten times a second, and
 * only touches the page when something it shows has changed.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly actions: HudActions;
  /* The resource strip. */
  private readonly min: HTMLElement;
  private readonly inc: HTMLElement;
  private readonly rare: HTMLElement;
  private readonly rareInc: HTMLElement;
  private readonly pow: HTMLElement;
  private readonly buf: HTMLElement;
  private readonly pop: HTMLElement;
  private readonly city: HTMLElement;
  private readonly siloCell: HTMLElement;
  private readonly silo: HTMLElement;
  private readonly skyCell: HTMLElement;
  private readonly sky: HTMLElement;
  private readonly hour: HTMLElement;
  private readonly skyNext: HTMLElement;
  private readonly research: HTMLElement;
  private readonly researchFill: HTMLElement;
  /* Bottom right: the mode, the camera, and the key help. */
  private readonly mode: HTMLElement;
  private readonly zoom: HTMLElement;
  private readonly helpBox: HTMLElement;
  private readonly helpSets = new Map<HelpSet, HTMLElement>();
  private readonly helpKey: HTMLElement;
  private helpShown: HelpSet | '' = '';
  private helpUntil = 0;
  private helpPinned = false;
  /* The name of the ground the hero has walked onto. */
  private readonly regionBox: HTMLElement;
  private readonly regionName: HTMLElement;
  private readonly regionLine: HTMLElement;
  private readonly regionNote: HTMLElement;
  /* Notices, newest first. */
  private readonly toastBox: HTMLElement;
  private readonly toasts: Array<{ node: HTMLElement; until: number }> = [];
  private readonly rect: HTMLElement;
  private readonly cross: HTMLElement;
  /* The command dock: the selection and what it can train, the fleet, and the build menu. */
  private readonly buildButtons: Array<{ kind: number; node: HTMLButtonElement }> = [];
  private readonly buildMore: HTMLElement;
  private readonly sel: HTMLElement;
  private readonly placeNote: HTMLElement;
  private readonly fleetButton: HTMLButtonElement;
  private readonly orbitButton: HTMLButtonElement;
  private readonly trainBar: HTMLElement;
  private trainShown = '';
  /* The selection card: a chip for each kind of unit selected, or the health and work of a building. */
  private readonly card: HTMLElement;
  private readonly chips: Array<{ node: HTMLButtonElement; name: HTMLElement; count: HTMLElement; fill: HTMLElement; kind: number }> = [];
  private readonly cardStats: HTMLElement;
  private readonly cardBuilding: HTMLElement;
  private readonly bHpFill: HTMLElement;
  private readonly bHpText: HTMLElement;
  private readonly bWork: HTMLElement;
  private readonly bWorkFill: HTMLElement;
  private readonly bWorkText: HTMLElement;
  /** Where the map of the field goes: over the hero panel, bottom left. */
  readonly mapSlot: HTMLElement;
  /* The knowledge window. */
  private readonly tech: HTMLElement;
  private readonly techHead: HTMLElement;
  private readonly techButtons: Array<{ id: number; node: HTMLButtonElement; state: HTMLElement }> = [];
  /* The hero panel: what it is in, its health, its realm and points, husks and shield. */
  private readonly heroName: HTMLElement;
  private readonly realm: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly gunText: HTMLElement;
  private readonly breathLine: HTMLElement;
  private readonly breathFill: HTMLElement;
  private readonly epFill: HTMLElement;
  private readonly epText: HTMLElement;
  private readonly breakButton: HTMLButtonElement;
  private readonly huskCells: HTMLElement[] = [];
  private readonly shieldText: HTMLElement;
  /* The arts, with the longest cooldown each has shown, so the sweep can start full. */
  private readonly skillCells: Array<{ cast: HTMLButtonElement; plus: HTMLButtonElement; level: HTMLElement; cd: HTMLElement; sweep: HTMLElement }> = [];
  private readonly cdMax: number[] = new Array<number>(SKILL_COUNT).fill(1);
  private readonly smeltBar: HTMLElement;
  private readonly smeltFill: HTMLElement;
  /* The main well: its line in the tracker, the prompt to light it, and the marker that points at it. */
  private readonly well: HTMLElement;
  private readonly wellPrompt: HTMLElement;
  private readonly marker: HTMLElement;
  private readonly markerText: HTMLElement;
  /** Indicators at the edge of the frame for what is out of it (EDGE_*). */
  private readonly edges: Array<{ node: HTMLElement; text: HTMLElement; kind: number; angle: string }> = [];
  /** The names over buildings (setLabel), under every panel. */
  private readonly labelLayer: HTMLElement;
  private readonly labels: Array<{ node: HTMLElement; glyph: HTMLElement; name: HTMLElement; kind: number }> = [];
  /** The marker over the encounter under way in the wild (sim/encounters.ts). */
  private readonly encMarker: HTMLElement;
  private readonly encMarkerText: HTMLElement;
  /* The tracker on the right: the act's goals and how the other strongholds stand. */
  private readonly track: HTMLElement;
  private readonly goalLines: HTMLElement[] = [];
  private readonly goals: HTMLElement;
  private readonly holdLines: HTMLElement[] = [];
  /* The quest line: its card, and the prompt and bar of waking the base core. */
  private readonly quest: HTMLElement;
  private readonly questPart: HTMLElement;
  private readonly questTitle: HTMLElement;
  private readonly questCount: HTMLElement;
  private readonly questSay: HTMLElement;
  private readonly questGoal: HTMLElement;
  private readonly repairBar: HTMLElement;
  private readonly repairFill: HTMLElement;
  private readonly repairPrompt: HTMLElement;
  private readonly talkPrompt: HTMLElement;
  private readonly talkCap: HTMLElement;
  private readonly talkText: HTMLElement;
  private readonly skipButton: HTMLButtonElement;
  private questShown = -1;
  /* The cutscene of the lighting of the well: a letterbox with one line of text, and a flash of light. */
  private readonly cineBox: HTMLElement;
  private readonly cineLine: HTMLElement;
  /** A colour over the whole frame, for the cuts of a cutscene, and the card that names an act. */
  private readonly veilEl: HTMLElement;
  private veilShown = -1;
  private readonly titleEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  /** Over the frame while the hero is down: a dark red edge and the seconds until it gets up. */
  /** The card under the pointer: what it is about, where the pointer is, and what is written on it now. */
  private readonly tip: HTMLElement;
  private readonly tipBadge: HTMLElement;
  private readonly tipTitle: HTMLElement;
  private readonly tipTag: HTMLElement;
  private readonly tipRows: HTMLElement;
  private readonly tipNotes: HTMLElement;
  private readonly tipLocked: HTMLElement;
  private tipProvider: ((src: TipSource) => TipCard | null) | null = null;
  private tipSrc: TipSource | null = null;
  private tipKey = '';
  private tipSince = 0;
  private tipRefresh = 0;
  private tipSig = '';
  private tipW = 0;
  private tipH = 0;
  private pointerX = 0;
  private pointerY = 0;
  private readonly onPointerMove = (e: PointerEvent): void => {
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
    if (this.tip.classList.contains('on')) this.placeTip();
  };
  /** Over the notices while the master of the tide leads it: its name, its life with the thresholds marked, and its ice. */
  private readonly bossEl: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly bossTrail: HTMLElement;
  private readonly bossState: HTMLElement;
  /** Where the pale trail behind the life bar has got to: it follows the bar down, a little late, so a big hit reads. */
  private bossTrailK = 1;
  private readonly downEl: HTMLElement;
  private readonly pausedEl: HTMLElement;
  private readonly downCount: HTMLElement;
  private readonly downNote: HTMLElement;
  /*
   * The width of the page, kept from the resize events: reading window.innerWidth while the page has
   * changes waiting would force a layout in the middle of the frame.
   */
  private pageWidth = window.innerWidth;
  private pageHeight = window.innerHeight;
  private readonly onResize = (): void => {
    this.pageWidth = window.innerWidth;
    this.pageHeight = window.innerHeight;
    this.measure();
  };
  /**
   * The panels a marker pinned to the edge of the frame keeps off, in CSS pixels: those along the bottom,
   * and the notices at the top. Measured when they change size or the page does, never mid-frame.
   */
  readonly obstacles: Obstacle[] = [];
  private readonly watched: HTMLElement[] = [];
  private readonly panelWatch = new ResizeObserver(() => this.measure());

  constructor(ui: HTMLElement, actions: HudActions) {
    this.actions = actions;
    const hud = el('div', 'hud', ui);
    this.root = hud;
    this.labelLayer = el('div', 'hud-labels', hud);

    /* Top left: the resource strip. */
    const tl = el('div', 'hud-tl panel', hud);
    const res = (cls: string, label: string, icon: Icon): HTMLElement => {
      const r = el('div', 'res ' + cls, tl);
      r.append(iconSvg(icon, 'ico res-ico'));
      el('span', 'k', r).textContent = label;
      return r;
    };
    let r = res('min', '矿物', RES_MINERAL);
    this.min = el('span', 'v', r);
    this.inc = el('span', 'sub', r);
    r = res('rare', '稀有', RES_RARE);
    this.rare = el('span', 'v', r);
    this.rareInc = el('span', 'sub', r);
    r = res('pow', '电力', RES_POWER);
    this.pow = el('span', 'v', r);
    this.buf = el('span', 'sub', r);
    r = res('pop', '人口', RES_POP);
    this.pop = el('span', 'v', r);
    r = res('city', '城市', RES_CITY);
    this.city = el('span', 'v', r);
    r = res('silo', '发射井', RES_SILO);
    this.siloCell = r;
    this.silo = el('span', 'v', r);
    r = res('sky', '天气', RES_SKY);
    this.skyCell = r;
    this.sky = el('span', 'v', r);
    this.skyNext = el('span', 'sub', r);
    this.hour = el('span', 'hour', r);
    const rb = el('button', 'res research', tl) as HTMLButtonElement;
    rb.title = 'T 打开知识';
    rb.addEventListener('click', () => this.toggleTech());
    rb.append(iconSvg(RES_KNOWLEDGE, 'ico res-ico'));
    el('span', 'k', rb).textContent = '知识';
    this.research = el('span', 'v', rb);
    this.researchFill = el('span', 'fill', el('span', 'bar', rb));

    /* Top right: the quest card, then the act's goals and the strongholds. */
    const right = el('div', 'hud-right', hud);
    this.quest = el('div', 'hud-quest panel', right);
    const qHead = el('div', 'head', this.quest);
    this.questPart = el('span', 'part', qHead);
    this.questTitle = el('span', 'title', qHead);
    this.questCount = el('span', 'count', qHead);
    const say = el('div', 'say', this.quest);
    el('span', 'who', say).textContent = '燧';
    this.questSay = el('span', 'text', say);
    const qGoal = el('div', 'goal', this.quest);
    el('span', 'mark', qGoal);
    this.questGoal = el('span', '', qGoal);
    this.repairBar = el('div', 'bar', this.quest);
    this.repairFill = el('div', 'fill', this.repairBar);
    this.skipButton = el('button', 'skip', this.quest) as HTMLButtonElement;
    this.skipButton.textContent = '跳过教学';
    this.skipButton.addEventListener('click', () => this.actions.skipIntro());

    this.track = el('div', 'hud-track panel', right);
    const goals = el('div', 'hud-obj', this.track);
    this.goals = goals;
    el('div', 'act', goals).textContent = ACT_NAME;
    for (let id = 0; id < OBJ_COUNT; id++) {
      const line = el('div', 'goal', goals);
      line.title = OBJECTIVES[id].hint;
      el('span', 'mark', line);
      el('span', '', line).textContent = OBJECTIVES[id].label;
      this.goalLines.push(line);
    }
    const wellLine = el('div', 'line well', this.track);
    el('span', 'k', wellLine).textContent = '地脉井';
    this.well = el('span', 'v', wellLine);
    const holds = el('div', 'holds', this.track);
    for (let t = 1; t < TEAM_HUMAN; t++) {
      const line = el('div', 'hold', holds);
      el('span', 'k', line).textContent = STRONGHOLD_NAMES[t];
      this.holdLines.push(el('span', 'v', line));
    }

    /* The knowledge window: one column per era, one button per technology. Closed until asked for. */
    this.tech = el('div', 'hud-tech panel hidden', hud);
    const techTop = el('div', 'top', this.tech);
    el('span', 'title', techTop).textContent = '知识';
    this.techHead = el('span', 'head', techTop);
    el('span', 'close', techTop).textContent = 'T / Esc 关闭';
    const eras = el('div', 'eras', this.tech);
    for (let era = 1; era <= 3; era++) {
      const col = el('div', 'era', eras);
      el('h4', '', col).textContent = ERA_NAMES[era];
      for (let id = 0; id < TECH_COUNT; id++) {
        if (TECH_ERA[id] !== era) continue;
        const b = el('button', '', col) as HTMLButtonElement;
        el('span', 'name', b).textContent = TECH_INFO[id].label;
        const state = el('span', 'state', b);
        b.addEventListener('click', () => this.actions.research(id));
        this.watchTip(b, { what: 'tech', id });
        this.techButtons.push({ id, node: b, state });
      }
    }

    /* Bottom left: the map of the field over the hero panel. */
    const left = el('div', 'hud-left', hud);
    this.mapSlot = el('div', 'map-slot', left);
    const body = el('div', 'hud-body panel', left);
    const head = el('div', 'head', body);
    this.heroName = el('span', 'name', head);
    this.realm = el('span', 'realm', head);
    const hpLine = el('div', 'meter hp', body);
    this.hpFill = el('div', 'fill', el('div', 'bar', hpLine));
    this.hpText = el('span', 'text', hpLine);
    this.gunText = el('div', 'gun', body);
    this.breathLine = el('div', 'meter breath', body);
    this.breathFill = el('div', 'fill', el('div', 'bar', this.breathLine));
    el('span', 'text', this.breathLine).textContent = '体力';
    const epLine = el('div', 'meter ep', body);
    this.epFill = el('div', 'fill', el('div', 'bar', epLine));
    this.epText = el('span', 'text', epLine);
    this.breakButton = el('button', 'break', body) as HTMLButtonElement;
    this.breakButton.addEventListener('click', () => this.actions.breakthrough());
    const huskRow = el('div', 'husks', body);
    el('span', 'label', huskRow).textContent = '星骸';
    for (let t = 0; t < HUSK_TIERS; t++) {
      const cell = el('span', 'husk', huskRow);
      cell.title = (t + 1) + ' 阶星骸';
      this.huskCells.push(cell);
    }
    this.shieldText = el('div', 'shield', body);

    /* Bottom centre in the field: the smelting bar over the arts; each art casts, the small key raises it. */
    const skillBar = el('div', 'hud-skillbar', hud);
    this.smeltBar = el('div', 'hud-smelt', skillBar);
    this.smeltFill = el('div', 'fill', this.smeltBar);
    const skillRow = el('div', 'skills', skillBar);
    for (let id = 0; id < SKILL_COUNT; id++) {
      const cell = el('div', 'skill', skillRow);
      const cast = el('button', 'cast', cell) as HTMLButtonElement;
      el('span', 'key', cast).textContent = String(id + 1);
      el('span', 'name', cast).textContent = SKILLS[id].name;
      const level = el('span', 'level', cast);
      const sweep = el('span', 'sweep', cast);
      const cd = el('span', 'cd', cast);
      cast.addEventListener('click', () => this.actions.cast(id));
      const plus = el('button', 'plus', cell) as HTMLButtonElement;
      plus.textContent = '+';
      plus.title = '学习或提升';
      plus.addEventListener('click', () => this.actions.learn(id));
      this.skillCells.push({ cast, plus, level, cd, sweep });
    }

    /* Bottom centre in the command view: the selection, the fleet, and the build menu under them. */
    const bc = el('div', 'hud-bc panel', hud);
    const dock = el('div', 'hud-row dock', bc);
    this.sel = el('span', 'sel', dock);
    this.placeNote = el('span', 'place', dock);
    this.trainBar = el('div', 'hud-row train', dock);
    el('span', 'gap', dock);
    this.fleetButton = el('button', 'fleet', dock) as HTMLButtonElement;
    this.fleetButton.addEventListener('click', () => this.actions.fleet());
    this.orbitButton = el('button', 'orbit', dock) as HTMLButtonElement;
    this.orbitButton.textContent = 'O 轨道视图';
    this.orbitButton.addEventListener('click', () => this.actions.orbit());
    this.card = el('div', 'hud-row card', bc);
    for (let k = 0; k < CHIP_COUNT; k++) {
      const node = el('button', 'chip', this.card) as HTMLButtonElement;
      const chip = { node, name: el('span', 'name', node), count: el('span', 'count', node), fill: el('span', 'fill', el('span', 'bar', node)), kind: -1 };
      node.addEventListener('click', () => {
        if (chip.kind >= 0) this.actions.selectKind(chip.kind);
      });
      this.chips.push(chip);
    }
    this.cardStats = el('span', 'stats', this.card);
    this.cardBuilding = el('div', 'bcard', this.card);
    const bHp = el('div', 'meter hp', this.cardBuilding);
    this.bHpFill = el('span', 'fill', el('span', 'bar', bHp));
    this.bHpText = el('span', 'text', bHp);
    this.bWork = el('div', 'meter work', this.cardBuilding);
    this.bWorkFill = el('span', 'fill', el('span', 'bar', this.bWork));
    this.bWorkText = el('span', 'text', this.bWork);
    const build = el('div', 'hud-row wrap', bc);
    for (let kind = 1; kind < BUILDING_DEFS.length; kind++) {
      /* A beast's nest stands in the wild from the start; nobody builds one. */
      if (kind === BUILDING_NEST) continue;
      const def = BUILDING_DEFS[kind];
      const b = el('button', 'tile', build) as HTMLButtonElement;
      b.style.setProperty('--fam', cssColorOf(kind));
      const art = el('span', 'art', b);
      art.append(iconSvg(buildingIcon(kind)));
      const text = el('span', 'text', b);
      el('span', 'name', text).textContent = def.label;
      const cost = el('b', '', text);
      cost.append(iconSvg(RES_MINERAL, 'ico cost'), String(def.cost));
      if (def.rare > 0) cost.append(iconSvg(RES_RARE, 'ico cost rare'), String(def.rare));
      b.addEventListener('click', () => this.actions.build(kind));
      this.watchTip(b, { what: 'building', kind });
      this.buildButtons.push({ kind, node: b });
    }
    this.buildMore = el('div', 'more', bc);

    /* Bottom right: the mode and the camera, and the keys of the mode. */
    const help = el('div', 'hud-help', hud);
    this.helpBox = el('div', 'keys', help);
    for (const set of Object.keys(HELP) as HelpSet[]) {
      const list = el('div', 'set', this.helpBox);
      for (const [key, what] of HELP[set]) {
        const item = el('span', 'item', list);
        el('span', 'cap', item).textContent = key;
        item.append(what);
      }
      this.helpSets.set(set, list);
    }
    const modeLine = el('div', 'mode-line', help);
    this.mode = el('span', 'mode', modeLine);
    this.zoom = el('span', 'zoom', modeLine);
    this.helpKey = el('span', 'f1', modeLine);
    el('span', 'cap', this.helpKey).textContent = 'F1';
    this.helpKey.append('按键');

    /* Top centre: the notices, and under them the card that names a place or an event; one column, so they never cover each other. */
    const top = el('div', 'hud-top', hud);
    this.bossEl = el('div', 'hud-boss', top);
    const bossHead = el('div', 'head', this.bossEl);
    el('span', 'name', bossHead).textContent = '霜脊';
    el('span', 'title', bossHead).textContent = '引潮之主';
    this.bossState = el('span', 'state', bossHead);
    const bossBar = el('div', 'bar', this.bossEl);
    this.bossTrail = el('div', 'trail', bossBar);
    this.bossFill = el('div', 'fill', bossBar);
    for (const k of BOSS_PHASES) el('div', 'notch', bossBar).style.left = (k * 100).toFixed(2) + '%';
    this.toastBox = el('div', 'hud-toasts', top);
    for (let k = 0; k < TOAST_COUNT; k++) this.toasts.push({ node: el('div', 'hud-msg', this.toastBox), until: 0 });
    this.regionBox = el('div', 'hud-region', top);
    this.regionName = el('div', 'name', this.regionBox);
    this.regionLine = el('div', 'line', this.regionBox);
    this.regionNote = el('div', 'note', this.regionBox);
    this.regionBox.addEventListener('animationend', () => this.regionBox.classList.remove('on'));
    this.rect = el('div', 'sel-rect', hud);
    this.cross = el('div', 'cross', hud);
    const prompt = (cls: string): [HTMLElement, HTMLElement, HTMLElement] => {
      const p = el('div', 'hud-prompt' + cls, hud);
      return [p, el('span', 'cap', p), el('span', 'text', p)];
    };
    let cap: HTMLElement;
    let rest: HTMLElement;
    [this.wellPrompt, cap, rest] = prompt('');
    setPrompt(cap, rest, '按 L 点燃地脉井');
    [this.repairPrompt, cap, rest] = prompt('');
    setPrompt(cap, rest, '按 E 唤醒据点核心');
    [this.talkPrompt, this.talkCap, this.talkText] = prompt(' talk');
    this.marker = el('div', 'well-mark', hud);
    this.markerText = el('span', '', this.marker);
    this.encMarker = el('div', 'well-mark enc', hud);
    this.encMarkerText = el('span', '', this.encMarker);
    for (let k = 0; k < EDGE_COUNT; k++) {
      const node = el('div', 'hud-edge', hud);
      el('span', 'arrow', node);
      const edge = { node, text: el('span', 'text', node), kind: -1, angle: '' };
      node.addEventListener('click', () => this.actions.edge(k));
      this.edges.push(edge);
    }

    /* Outside the interface itself, so that the interface can fade out without taking them along. */
    this.veilEl = el('div', 'hud-veil', ui);
    this.titleEl = el('div', 'hud-title', ui);
    el('div', 'act', this.titleEl).textContent = '第二幕';
    el('div', 'name', this.titleEl).textContent = '升空';
    el('div', 'sub', this.titleEl).textContent = '轨道 · 瞳 · 碎脊带 · 旧星门';
    el('div', 'next', this.titleEl).textContent = '待续';
    this.cineBox = el('div', 'hud-cine', ui);
    this.cineLine = el('div', 'line', this.cineBox);
    el('div', 'hint', this.cineBox).textContent = 'Esc 或 空格 跳过';
    this.flashEl = el('div', 'hud-flash', ui);
    this.downEl = el('div', 'hud-down', hud);
    const downBox = el('div', 'box', this.downEl);
    el('div', 'name', downBox).textContent = '阵亡';
    this.downCount = el('div', 'line', downBox);
    this.downNote = el('div', 'note', downBox);
    this.pausedEl = el('div', 'hud-paused', hud);
    el('div', '', this.pausedEl).textContent = '战术暂停';
    el('div', 'sub', this.pausedEl).innerHTML = '<span class="cap">P</span>继续 · <span class="cap">Esc</span>菜单';
    /* The card under the pointer, over everything else; it takes no pointer events of its own. */
    this.tip = el('div', 'hud-tip', hud);
    const tipHead = el('div', 'head', this.tip);
    this.tipBadge = el('span', 'badge', tipHead);
    this.tipTitle = el('span', 'title', tipHead);
    this.tipTag = el('span', 'tag', tipHead);
    this.tipRows = el('div', 'rows', this.tip);
    this.tipNotes = el('div', 'notes', this.tip);
    this.tipLocked = el('div', 'locked', this.tip);
    window.addEventListener('pointermove', this.onPointerMove);
    document.documentElement.addEventListener('pointerleave', () => {
      this.tipSrc = null;
    });
    window.addEventListener('resize', this.onResize);
    for (const [node, fromTop] of [[left, false], [bc, false], [help, false], [this.toastBox, true], [right, true]] as const) {
      this.watched.push(node);
      this.obstacles.push({ left: 0, top: 0, right: 0, bottom: 0, fromTop });
      this.panelWatch.observe(node);
    }
  }

  private measure(): void {
    for (let k = 0; k < this.watched.length; k++) {
      const r = this.watched[k].getBoundingClientRect();
      const o = this.obstacles[k];
      o.left = r.left;
      o.top = r.top;
      o.right = r.right;
      o.bottom = r.bottom;
    }
  }

  update(s: HudState): void {
    const now = performance.now();
    const field = s.mode !== 'command';
    const opening = s.guide < GUIDE_FIRST_GOAL;
    const root = this.root.classList;
    root.toggle('field', field);
    root.toggle('eye', s.firstPerson);
    root.toggle('orbit', s.orbitView);
    root.toggle('opening', opening);

    /* The resource strip. */
    setText(this.min, Math.floor(s.minerals) + ' / ' + s.mineralCap);
    this.min.classList.toggle('bad', s.minerals >= s.mineralCap - 1);
    setText(this.inc, '+' + s.income.toFixed(1) + '/秒');
    setText(this.rare, String(Math.floor(s.rare)));
    setText(this.rareInc, s.rareIncome > 0 ? '+' + s.rareIncome.toFixed(1) : '');
    setText(this.pow, String(s.power));
    this.pow.classList.toggle('bad', s.power < 0);
    setText(this.buf, s.powerBuffer > 0 ? '储能 ' + s.powerBuffer : '');
    setText(this.pop, s.units + ' / ' + s.popCap);
    this.pop.classList.toggle('bad', s.units >= s.popCap);
    setText(this.city, CITY_NAMES[s.cityLevel] ?? '');
    this.siloCell.style.display = s.silo < 0 ? 'none' : '';
    setText(this.silo, s.silo <= 0 ? '就绪' : Math.ceil(s.silo) + ' 秒');
    this.siloCell.classList.toggle('ready', s.silo <= 0);
    setText(this.sky, WEATHER_NAMES[s.weather] ?? '');
    setText(this.skyNext, s.weatherLeft < 0 ? '' : formatClock(s.weatherLeft) + ' 后' + WEATHER_NAMES[s.weatherNext]);
    setText(this.hour, formatHour(s.hour));
    this.skyCell.classList.toggle('night', s.hour >= 18 || s.hour < 6);
    for (let k = 0; k < WEATHER_COUNT; k++) this.skyCell.classList.toggle(WEATHER_CLASS[k], k === s.weather);

    /* The mode, the camera and the key help: up for a while after the mode changes, or while pinned. */
    setText(this.mode, MODE_LABEL[s.mode]);
    setText(this.zoom, s.firstPerson ? '第一人称' : '镜头 ' + formatDistance(s.dist));
    const set: HelpSet = s.firstPerson ? 'eye' : s.mode;
    if (set !== this.helpShown) {
      this.helpShown = set;
      this.helpUntil = now + HELP_SHOW_MS;
      for (const [k, list] of this.helpSets) list.classList.toggle('on', k === set);
    }
    const helpOn = this.helpPinned || now < this.helpUntil;
    this.helpBox.classList.toggle('on', helpOn);
    this.helpKey.classList.toggle('lit', this.helpPinned);

    /* Notices that have run their time fade out. */
    for (const t of this.toasts) if (t.until > 0 && now >= t.until) {
      t.until = 0;
      t.node.classList.remove('on');
    }

    this.cross.classList.toggle('on', s.firstPerson);

    /* The build menu: what the player's knowledge allows; the rest is counted, not shown. */
    let locked = 0;
    for (const b of this.buildButtons) {
      const def = BUILDING_DEFS[b.kind];
      const known = s.buildable[b.kind];
      if (!known) locked++;
      b.node.classList.toggle('locked', !known);
      b.node.classList.toggle('off', known && (!s.coreOnline || s.minerals < def.cost || s.rare < def.rare || s.placing === b.kind));
      b.node.classList.toggle('placing', s.placing === b.kind);
    }
    setText(this.buildMore, locked > 0 ? '另有 ' + locked + ' 种建筑需要知识 · 按 T 研习' : '');

    /* The knowledge window, and its line on the strip. */
    let active = -1;
    for (const b of this.techButtons) {
      const st = s.techs[b.id];
      b.node.classList.toggle('known', st === 3);
      b.node.classList.toggle('active', st === 2);
      b.node.classList.toggle('locked', st === 0);
      b.node.disabled = st !== 1;
      setText(b.state, st === 3 ? '已掌握' : st === 2 ? Math.floor(s.techProgress * 100) + '%' : st === 1 ? TECH_COST[b.id] + (TECH_RARE[b.id] > 0 ? '+' + TECH_RARE[b.id] : '') : '—');
      if (st === 2) active = b.id;
    }
    const pct = Math.floor(s.techProgress * 100) + '%';
    setText(this.techHead, active >= 0 ? '研习中：' + TECH_INFO[active].label + ' ' + pct : s.hasLab ? '选一项开始研习' : '先建科研所');
    setText(this.research, active >= 0 ? TECH_INFO[active].label + ' ' + pct : s.hasLab ? '待选' : '无科研所');
    setWidth(this.researchFill, active >= 0 ? s.techProgress : 0);
    this.research.parentElement!.classList.toggle('busy', active >= 0);

    /* The selection, what it can train, and the fleet. */
    setText(this.sel, s.selKind >= 0 ? BUILDING_DEFS[s.selKind].label : s.selUnits > 0 ? '已选 ' + s.selUnits + ' 个单位' : '未选中');
    this.sel.classList.toggle('none', s.selKind < 0 && s.selUnits === 0);
    setText(this.placeNote, s.placeNote);
    this.placeNote.classList.toggle('on', s.placeNote.length > 0);
    this.placeNote.classList.toggle('good', s.placeNote.includes('+'));
    setText(this.fleetButton, 'G 轨道舰队 ×' + s.fleet);
    this.fleetButton.style.display = s.fleet > 0 ? '' : 'none';
    setText(this.orbitButton, s.orbitView ? 'O 返回地面' : 'O 轨道视图');
    this.orbitButton.classList.toggle('lit', s.orbitView);
    const kinds = s.trains.filter((k) => s.trainable[k]);
    const key = kinds.join(',');
    if (key !== this.trainShown) {
      this.trainShown = key;
      this.tipSrc = null;
      this.trainBar.textContent = '';
      for (const kind of kinds) {
        const def = UNIT_DEFS[kind];
        const b = el('button', '', this.trainBar) as HTMLButtonElement;
        b.textContent = '训练 ' + def.label;
        const cost = el('b', '', b);
        cost.textContent = def.rare > 0 ? def.cost + ' + ' + def.rare : String(def.cost);
        b.addEventListener('click', () => this.actions.train(kind));
        this.watchTip(b, { what: 'unit', kind });
      }
    }
    this.trainBar.style.display = kinds.length > 0 ? '' : 'none';
    this.updateCard(s);

    /* The hero panel. */
    const alive = s.heroKind >= 0 && s.heroHpMax > 0;
    setText(this.heroName, alive ? UNIT_DEFS[s.heroKind].label : s.respawn > 0 ? '重生中 · ' + Math.ceil(s.respawn) + ' 秒' : '主角不在场上');
    this.downEl.classList.toggle('on', s.respawn > 0);
    if (s.respawn > 0) setText(this.downCount, Math.ceil(s.respawn) + ' 秒后在据点核心重生');
    setText(this.realm, REALM_NAMES[s.realm] + ' · ' + STAGE_NAMES[s.stage] + '重');
    const hp = alive ? s.heroHp / s.heroHpMax : 0;
    setWidth(this.hpFill, hp);
    this.hpFill.parentElement!.parentElement!.classList.toggle('low', hp < 0.3);
    setText(this.hpText, alive ? Math.ceil(s.heroHp) + ' / ' + Math.round(s.heroHpMax) : '—');
    const gun = !alive || s.heroReload <= 0
      ? ''
      : (s.heroCd > 0 ? '主武器 装填 ' + s.heroCd.toFixed(1) + ' 秒' : '主武器 就绪') + (s.heroAlt > 0 ? ' · 高度 ' + Math.round(s.heroAlt) + ' 米' : '');
    setText(this.gunText, gun);
    this.gunText.style.display = gun === '' ? 'none' : '';
    this.breathLine.style.display = alive && s.heroFoot ? '' : 'none';
    if (alive && s.heroFoot) setWidth(this.breathFill, s.heroStamina / FOOT_STAMINA);
    setWidth(this.epFill, s.ep / Math.max(1, s.epNeed));
    setText(this.epText, s.ep + ' / ' + s.epNeed);
    const full = s.stage >= 2 && s.ep >= s.epNeed && s.realm < REALM_NAMES.length - 1;
    this.breakButton.style.display = full ? '' : 'none';
    if (full) {
      const tier = BREAK_TIER[s.realm + 1];
      const have = s.husks[tier - 1] ?? 0;
      setText(this.breakButton, '突破到' + REALM_NAMES[s.realm + 1] + '（' + tier + ' 阶星骸 ' + have + ' / ' + BREAK_COUNT[s.realm + 1] + '）');
      this.breakButton.disabled = !s.canBreak;
    }
    for (let t = 0; t < HUSK_TIERS; t++) {
      const n = s.husks[t] ?? 0;
      setText(this.huskCells[t], String(n));
      this.huskCells[t].classList.toggle('has', n > 0);
    }
    this.shieldText.style.display = s.shield > 0 ? '' : 'none';
    if (s.shield > 0) setText(this.shieldText, '星罡 ' + s.shield.toFixed(1) + ' 秒');

    /* The arts. */
    for (let id = 0; id < SKILL_COUNT; id++) {
      const c = this.skillCells[id];
      const level = s.skills[id] ?? 0;
      const cd = s.skillCd[id] ?? 0;
      if (cd > this.cdMax[id] || cd <= 0) this.cdMax[id] = Math.max(cd, 1e-3);
      setText(c.level, level > 0 ? 'Lv' + level : '未学');
      setText(c.cd, cd > 0 ? cd.toFixed(cd < 10 ? 1 : 0) : '');
      const sweep = cd > 0 ? 'scaleY(' + Math.min(1, cd / this.cdMax[id]).toFixed(3) + ')' : 'scaleY(0)';
      if (c.sweep.style.transform !== sweep) c.sweep.style.transform = sweep;
      c.cast.disabled = level === 0 || cd > 0;
      c.cast.classList.toggle('locked', level === 0);
      c.cast.classList.toggle('cool', cd > 0);
      const tip = SKILLS[id].text;
      if (c.cast.title !== tip) c.cast.title = tip;
      const learn = s.learnable[id] ?? false;
      c.plus.disabled = !learn;
      c.plus.classList.toggle('lit', learn);
    }
    this.smeltBar.classList.toggle('on', s.smelt > 0);
    if (s.smelt > 0) setWidth(this.smeltFill, s.smelt);

    /* The tracker: the well, the act's goals, the strongholds. */
    setText(this.well, s.tideOn ? '引潮 · 第 ' + s.tideWave + ' 波' : s.wellLit ? '潮汐已息' : s.wellDist >= 0 ? '未点燃 · ' + Math.round(s.wellDist) + ' 米' : '未点燃');
    this.well.classList.toggle('hot', s.tideOn);
    this.bossEl.classList.toggle('on', s.tideOn);
    if (s.tideOn) {
      setWidth(this.bossFill, s.bossLife);
      this.bossTrailK = s.bossLife >= this.bossTrailK ? s.bossLife : Math.max(s.bossLife, this.bossTrailK - 0.012);
      setWidth(this.bossTrail, this.bossTrailK);
      this.bossEl.classList.toggle('ice', s.bossIce > 0);
      setText(this.bossState, s.bossIce > 0 ? '冰甲 · ' + Math.ceil(s.bossIce) + ' 秒' : s.tideWave > 0 ? '引潮 · 第 ' + s.tideWave + ' 波' : '引潮 · 兽群集结');
    } else {
      this.bossTrailK = 1;
    }
    this.wellPrompt.classList.toggle('on', s.canLight);
    for (let id = 0; id < OBJ_COUNT; id++) this.goalLines[id].classList.toggle('done', s.objectives[id] === 1);
    for (let t = 1; t < TEAM_HUMAN; t++) {
      const st = s.stances[t] ?? -1;
      const line = this.holdLines[t - 1];
      setText(line, st < 0 ? '已覆灭' : STANCE_LABEL[st]);
      const cls = 'v s' + st;
      if (line.className !== cls) line.className = cls;
    }
    this.talkPrompt.classList.toggle('on', s.talk.length > 0);
    if (s.talk.length > 0) setPrompt(this.talkCap, this.talkText, s.talk);

    /* The quest line. */
    const step = s.guide;
    this.quest.style.display = step < GUIDE_COUNT ? '' : 'none';
    if (step < GUIDE_COUNT) {
      const g = GUIDE_STEPS[step];
      setText(this.questPart, g.part);
      setText(this.questTitle, g.title);
      setText(this.questCount, step + 1 + ' / ' + GUIDE_COUNT);
      setText(this.questSay, g.say);
      setText(this.questGoal, g.goal);
      if (step !== this.questShown) {
        this.questShown = step;
        /* Restart the highlight, so a new step is noticed even when the card was already there. */
        this.quest.classList.remove('fresh');
        void this.quest.offsetWidth;
        this.quest.classList.add('fresh');
      }
    }
    this.skipButton.style.display = opening ? '' : 'none';
    this.goals.style.display = opening ? 'none' : '';
    this.repairBar.classList.toggle('on', s.repair > 0);
    if (s.repair > 0) setWidth(this.repairFill, s.repair);
    this.repairPrompt.classList.toggle('on', !s.coreOnline && s.canRepair && s.repair <= 0);

    this.updateTip(s, now);
  }

  /** Who writes the cards under the pointer: the battle, which knows the simulation. */
  setTips(provider: (src: TipSource) => TipCard | null): void {
    this.tipProvider = provider;
  }

  /** Show the card of this thing while the pointer is on its button. */
  private watchTip(node: HTMLElement, src: TipSource): void {
    node.addEventListener('pointerenter', () => {
      this.tipSrc = src;
    });
    node.addEventListener('pointerleave', () => {
      if (this.tipSrc === src) this.tipSrc = null;
    });
  }

  /**
   * The card under the pointer: that of the button it is on, else that of the building on the field it
   * is over. A new thing waits a moment before its card comes up, and the figures are written again a
   * few times a second so that they are what is true now.
   */
  private updateTip(s: HudState, now: number): void {
    const provider = this.tipProvider;
    if (provider === null) return;
    const src: TipSource | null = this.tipSrc ?? (s.hoverB >= 0 ? { what: 'field', k: s.hoverB } : null);
    const key = src === null ? '' : src.what === 'field' ? 'f' + src.k : src.what === 'building' ? 'b' + src.kind : src.what === 'tech' ? 't' + src.id : 'u' + src.kind;
    if (key !== this.tipKey) {
      this.tipKey = key;
      this.tipSince = now;
      this.tip.classList.remove('on');
    }
    if (src === null || now - this.tipSince < TIP_DELAY_MS || now < this.tipRefresh) return;
    if (document.querySelector('.menu.on') !== null) {
      this.tip.classList.remove('on');
      return;
    }
    this.tipRefresh = now + TIP_REFRESH_MS;
    const card = provider(src);
    if (card === null) {
      this.tip.classList.remove('on');
      return;
    }
    if (src.what === 'building') {
      const def = BUILDING_DEFS[src.kind];
      const key = BUILD_KEY[src.kind];
      if (key) card.rows.push(['按键', key]);
      if (!s.coreOnline) card.notes.push('据点核心待机中：先把它唤醒');
      else if (s.buildable[src.kind] && s.minerals < def.cost) card.locked = '矿物不足：' + Math.ceil(def.cost - s.minerals) + ' 矿物';
      else if (s.buildable[src.kind] && s.rare < def.rare) card.locked = '稀有元素不足：' + Math.ceil(def.rare - s.rare) + ' 稀有';
    }
    this.showCard(card);
  }

  private showCard(card: TipCard): void {
    const sig = card.title + '|' + card.tag + '|' + card.rows.map((r) => r[0] + ':' + r[1]).join(';') + '|' + card.notes.join(';') + '|' + card.locked;
    if (sig !== this.tipSig) {
      this.tipSig = sig;
      setIcon(this.tipBadge, card.icon);
      this.tipBadge.style.setProperty('--fam', card.color);
      setText(this.tipTitle, card.title);
      setText(this.tipTag, card.tag);
      this.tipRows.textContent = '';
      for (const [k, v] of card.rows) {
        const row = el('div', 'row', this.tipRows);
        el('span', 'k', row).textContent = k;
        el('span', 'v', row).textContent = v;
      }
      this.tipNotes.textContent = '';
      for (const note of card.notes) el('div', 'note', this.tipNotes).textContent = note;
      setText(this.tipLocked, card.locked);
      this.tipLocked.style.display = card.locked ? '' : 'none';
      this.tipW = this.tip.offsetWidth;
      this.tipH = this.tip.offsetHeight;
    }
    this.tip.classList.add('on');
    this.placeTip();
  }

  /** Beside the pointer, turned round to stay on the page. */
  private placeTip(): void {
    let x = this.pointerX + TIP_OFFSET;
    let y = this.pointerY + TIP_OFFSET;
    if (x + this.tipW > this.pageWidth - 8) x = this.pointerX - this.tipW - TIP_OFFSET;
    if (y + this.tipH > this.pageHeight - 8) y = this.pointerY - this.tipH - TIP_OFFSET;
    const t = 'translate(' + Math.max(8, Math.round(x)) + 'px,' + Math.max(8, Math.round(y)) + 'px)';
    if (this.tip.style.transform !== t) this.tip.style.transform = t;
  }

  /** The selection card: what is selected, how hurt it is, and for a building what it is busy with. */
  private updateCard(s: HudState): void {
    const building = s.selKind >= 0 && s.selGroupN === 0;
    this.card.style.display = s.selGroupN > 0 || building ? '' : 'none';
    let rest = 0;
    let restHp = 0;
    let restMax = 0;
    for (let k = CHIP_COUNT - 1; k < s.selGroupN; k++) {
      rest += s.selGroupCount[k];
      restHp += s.selGroupHp[k];
      restMax += s.selGroupHpMax[k];
    }
    const folded = s.selGroupN > CHIP_COUNT;
    for (let k = 0; k < CHIP_COUNT; k++) {
      const c = this.chips[k];
      const on = k < s.selGroupN;
      c.node.style.display = on ? '' : 'none';
      if (!on) {
        c.kind = -1;
        continue;
      }
      const last = folded && k === CHIP_COUNT - 1;
      const kind = last ? -1 : s.selGroupKind[k];
      c.kind = s.selGroupN > 1 ? kind : -1;
      setText(c.name, last ? '其他' : UNIT_DEFS[kind].label);
      setText(c.count, '×' + (last ? rest : s.selGroupCount[k]));
      const hp = last ? restHp / Math.max(1, restMax) : s.selGroupHp[k] / Math.max(1, s.selGroupHpMax[k]);
      setWidth(c.fill, hp);
      c.node.classList.toggle('low', hp < 0.3);
      c.node.classList.toggle('one', s.selGroupN === 1);
      const tip = c.kind >= 0 ? '只留' + UNIT_DEFS[kind].label : '';
      if (c.node.title !== tip) c.node.title = tip;
    }
    /* One unit: what it is, as a player picks what to send against what. */
    const one = s.selGroupN === 1 && s.selGroupCount[0] === 1;
    this.cardStats.style.display = one ? '' : 'none';
    if (one) {
      const def = UNIT_DEFS[s.selGroupKind[0]];
      const parts = [Math.ceil(s.selGroupHp[0]) + ' / ' + Math.round(s.selGroupHpMax[0])];
      parts.push(def.dmg > 0 ? DMG_NAMES[def.dmgType] + '伤害 · 射程 ' + Math.round(def.range) + ' 米' : '不能攻击');
      parts.push(ARMOR_NAMES[def.armor] + (def.layer === LAYER_AIR ? ' · 空中' : def.layer === LAYER_ORBIT ? ' · 轨道' : ''));
      if (s.selRank > 0) parts.push('★'.repeat(s.selRank));
      setText(this.cardStats, parts.join(' · '));
    }
    this.cardBuilding.style.display = building ? '' : 'none';
    if (!building) return;
    const hp = s.selBHp / Math.max(1, s.selBHpMax);
    setWidth(this.bHpFill, hp);
    this.cardBuilding.classList.toggle('low', hp < 0.3);
    setText(this.bHpText, Math.ceil(s.selBHp) + ' / ' + Math.round(s.selBHpMax));
    const building0 = s.selBBuilt < 1;
    const working = building0 || s.selBQueue > 0;
    this.bWork.style.display = working ? '' : 'none';
    if (!working) return;
    setWidth(this.bWorkFill, building0 ? s.selBBuilt : s.selBQueueDone);
    setText(this.bWorkText, building0 ? '建造中 ' + Math.floor(s.selBBuilt * 100) + '%' : '训练 ' + UNIT_DEFS[s.selBQueueKind].label + (s.selBQueue > 1 ? ' · 队列 ' + s.selBQueue : ''));
  }

  /**
   * An indicator at the edge of the frame, in CSS pixels: an arrow pointing out of the frame from the
   * middle, and a line of text on the inside of it.
   */
/**
   * A name over a building, in CSS pixels at the top of the building: slot by slot each frame, then
   * endLabels with how many were put up. `focus` marks the one under the pointer.
   */
  setLabel(slot: number, x: number, y: number, text: string, kind: number, focus: boolean): void {
    while (this.labels.length <= slot) {
      const node = el('div', 'hud-blabel', this.labelLayer);
      const glyph = el('span', 'art', node);
      const name = el('span', 'name', node);
      this.labels.push({ node, glyph, name, kind: -1 });
    }
    const l = this.labels[slot];
    if (l.kind !== kind) {
      l.kind = kind;
      l.node.dataset.kind = String(kind);
      l.node.style.setProperty('--fam', cssColorOf(kind));
      setIcon(l.glyph, buildingIcon(kind));
    }
    setText(l.name, text);
    /* Centred, and above the badge, which hangs 22 px over the top of the building and is 28 px across. */
    const at = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, calc(-100% - 40px))`;
    if (l.node.style.transform !== at) l.node.style.transform = at;
    l.node.classList.toggle('focus', focus);
    l.node.classList.add('on');
  }

  endLabels(n: number): void {
    for (let k = n; k < this.labels.length; k++) this.labels[k].node.classList.remove('on');
  }

  /**
   * An indicator at the edge of the frame, in CSS pixels: an arrow pointing out of the frame from the
   * middle, and a line of text on the inside of it.
   */
  setEdge(slot: number, show: boolean, x: number, y: number, kind: number, text: string): void {
    const e = this.edges[slot];
    e.node.classList.toggle('on', show);
    if (!show) return;
    const at = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (e.node.style.transform !== at) e.node.style.transform = at;
    const angle = Math.atan2(y - this.pageHeight / 2, x - this.pageWidth / 2).toFixed(2) + 'rad';
    if (angle !== e.angle) {
      e.angle = angle;
      e.node.style.setProperty('--a', angle);
    }
    if (kind !== e.kind) {
      if (e.kind >= 0) e.node.classList.remove(EDGE_CLASS[e.kind]);
      e.kind = kind;
      e.node.classList.add(EDGE_CLASS[kind]);
    }
    e.node.classList.toggle('flip', x > this.pageWidth - 180);
    e.node.classList.toggle('below', y < 150);
    setText(e.text, text);
  }

  /**
   * Put a notice on the screen for a number of seconds, on top of the ones already there. The same
   * notice twice in a row is the old one held longer.
   */
  notify(text: string, seconds: number): void {
    const now = performance.now();
    const box = this.toastBox;
    const first = box.firstElementChild as HTMLElement;
    let t = this.toasts.find((x) => x.node === first)!;
    if (!(t.until > 0 && first.textContent === text)) {
      const last = box.lastElementChild as HTMLElement;
      t = this.toasts.find((x) => x.node === last)!;
      t.node.textContent = text;
      box.prepend(t.node);
    }
    t.until = now + Math.min(seconds, 1e6) * 1000;
    t.node.className = 'hud-msg' + (seconds >= TOAST_BIG ? ' big' : '');
    void t.node.offsetWidth;
    t.node.classList.add('on');
  }

  /** Name the ground the hero has walked onto: a title that fades in high on the screen and out again. */
  region(name: string, line: string, note: string): void {
    setText(this.regionName, name);
    setText(this.regionLine, line);
    setText(this.regionNote, note);
    this.regionNote.style.display = note ? '' : 'none';
    this.regionBox.classList.remove('on');
    void this.regionBox.offsetWidth;
    this.regionBox.classList.add('on');
  }

  /** Take every notice off the screen. */
  clearNotices(): void {
    for (const t of this.toasts) {
      t.until = 0;
      t.node.classList.remove('on');
    }
  }

  /** Pin the key help on the screen, or let it go again. */
  toggleHelp(): void {
    this.helpPinned = !this.helpPinned;
    this.helpUntil = 0;
  }

  /**
   * Put the marker that points at the main well on the screen, in CSS pixels; `edge` when it is pinned to
   * the frame because the well itself is out of sight. With `encounter` it is the marker of the encounter
   * under way instead, and `lit` says it is about to happen.
   */
  setMarker(show: boolean, x: number, y: number, edge: boolean, lit: boolean, text: string, encounter = false): void {
    const m = encounter ? this.encMarker : this.marker;
    m.classList.toggle('on', show);
    if (!show) return;
    const at = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (m.style.transform !== at) m.style.transform = at;
    m.classList.toggle('edge', edge);
    m.classList.toggle('flip', x > this.pageWidth - 180);
    m.classList.toggle('lit', lit);
    setText(encounter ? this.encMarkerText : this.markerText, text);
  }

  /** Open or close the knowledge window. */
  toggleTech(): void {
    this.tech.classList.toggle('hidden');
  }

  /** Close the knowledge window; false when it was not open. */
  closeTech(): boolean {
    if (this.tech.classList.contains('hidden')) return false;
    this.tech.classList.add('hidden');
    return true;
  }

  /** The selection rectangle, in CSS pixels. */
  showRect(x0: number, y0: number, x1: number, y1: number): void {
    const left = Math.min(x0, x1);
    const top = Math.min(y0, y1);
    this.rect.style.left = left + 'px';
    this.rect.style.top = top + 'px';
    this.rect.style.width = Math.abs(x1 - x0) + 'px';
    this.rect.style.height = Math.abs(y1 - y0) + 'px';
    this.rect.classList.add('on');
  }

  hideRect(): void {
    this.rect.classList.remove('on');
  }

  /**
   * The interface steps back for a cutscene: everything on it fades out, and a letterbox with one line
   * of text takes its place. An empty line hides the text.
   */
  setCine(on: boolean, line: string): void {
    this.root.classList.toggle('cine', on);
    this.cineBox.classList.toggle('on', on);
    setText(this.cineLine, line);
    this.cineLine.classList.toggle('on', on && line.length > 0);
  }

  /** Black or white over the whole frame, 0 to 1. Written only when it changes, in steps of a hundredth. */
  setVeil(amount: number, white: boolean): void {
    const a = Math.round(Math.min(1, Math.max(0, amount)) * 100);
    const key = a + (white ? 1000 : 0);
    if (key === this.veilShown) return;
    this.veilShown = key;
    this.veilEl.style.opacity = String(a / 100);
    this.veilEl.classList.toggle('white', white);
  }

  /** The interface steps back while a menu is up: the same fade as for a cutscene, without the letterbox. */
  setAway(on: boolean): void {
    this.root.classList.toggle('away', on);
  }

  /** The banner of the tactical pause. */
  setPaused(on: boolean): void {
    this.pausedEl.classList.toggle('on', on);
  }

  /** The card that names the second act. */
  showTitle(on: boolean): void {
    this.titleEl.classList.toggle('on', on);
  }

  /** What the hero left where it fell, under the count of the seconds until it gets up. */
  setDownNote(text: string): void {
    setText(this.downNote, text);
  }

  /** A flash of light over the whole frame. */
  flash(): void {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
  }

  /** Take the interface off the page (leaving the scene). */
  /** An orbit arena has no ground: what belongs to it (the quest, the strongholds, the weather, building) is put away. */
  setOrbitArena(on: boolean): void {
    this.root.classList.toggle('arena-orbit', on);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.panelWatch.disconnect();
    this.root.remove();
    this.cineBox.remove();
    this.veilEl.remove();
    this.titleEl.remove();
    this.flashEl.remove();
  }
}

/** Building kinds the build bar offers (everything but the base core and the beasts' nest). */
export const BUILDABLE: number[] = BUILDING_DEFS.map((_, i) => i).filter((i) => i !== BUILDING_HQ && i !== BUILDING_NEST);
