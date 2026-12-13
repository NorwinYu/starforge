import { Vector3 } from 'three';
import type { App } from '../platform/renderer';
import { Devices } from '../platform/devices';
import type { Store } from '../platform/storage';
import { Sfx } from '../platform/sfx';
import { DT, Loop, SIM_HZ } from '../engine/loop';
import { ButtonEdges, type InputFrame, type Mode } from '../engine/input';
import { ACTIONS } from '../engine/bindings';
import { OBJ_COUNT, OBJECTIVES } from '../sim/act';
import { CORE_REPAIR_TIME, GUIDE_CORE, GUIDE_COUNT, GUIDE_FIRST_GOAL, GUIDE_STEPS } from '../sim/guide';
import { Ai } from '../sim/ai';
import { ALLY_COST, ARENA_GROUND, ARENA_ORBIT, BUILDING_DEFS, BUILDING_ID_BASE, BUILDING_LAB, CELL, EV_ABSORB, EV_ALLY, EV_BUILDING_DIED, EV_CORE_ONLINE, EV_ENCOUNTER, EV_GUIDE, EV_OBJECTIVE, EV_ORBIT_SHOT, EV_PERSUADE, EV_SHOT, EV_SHOT_AIR, EV_SHOT_DOWN, EV_SHOT_UP, EV_SILO, EV_STRIKE, EV_TECH, EV_TIDE_END, EV_TIDE_WAVE, EV_UNIT_DIED, EV_WAR, EV_WARBAND, EV_WEATHER, EV_HERO, HERO_DOWN, HERO_REMOTE, EV_BOSS, BOSS_NOVA, BOSS_PHASE, BOSS_THAW, BOSS_WARN, ICE_TIME, TEAM_BEAST, EV_WELL_LIT, LAYER_ORBIT, MAP_SIZE, ORBIT_ALT, STRONGHOLD_NAMES, TEAM_HUMAN, TEAM_IRON, TEAM_STILL, TECH_COUNT, TECH_TIME, UNIT_DEFS, UNIT_FOOT, UNIT_FROSTSPINE, WELL_X, WELL_Z } from '../sim/defs';
import { TECH_INFO } from '../sim/tech';
import { EV_REALM, EV_SMELT, EV_STAGE, EV_STORE } from '../sim/defs';
import { canBreak, canLearn, epNeeded, FOOT_RUN_MIN, FOOT_STAMINA, jumpHeight, REALM_NAMES, RESPAWN_TIME, SKILL_COUNT, smeltTime, STAGE_NAMES } from '../sim/hero';
import { Sim, type SimSnapshot } from '../sim/sim';
import { Terrain } from '../sim/terrain';
import { ZoomRig, ZOOM_MIN } from '../render/camera';
import { GIANT_DIR, PLANET_RADIUS } from '../render/sky';
import { SUN_DIR } from '../render/sun';
import type { ModelLibrary } from '../render/library';
import { PILLAR_AT0, PILLAR_COUNT, PILLAR_EVERY, WorldView, type Ghost } from '../render/world';
import { BUILDABLE, EDGE_ALERT, EDGE_COUNT, EDGE_HERO, EDGE_RAID, Hud, type HudState } from '../ui/hud';
import { tipCard } from '../ui/tips';
import { LINK_INFO, LINK_WANTS } from '../sim/links';
import { Minimap, type MinimapMarks } from '../ui/minimap';
import { Menu, SLOT_COUNT, type SlotInfo } from '../ui/menu';
import { BIOME_LINES, BIOME_NAMES, BIOME_NOTES, biomeBonus } from '../sim/biome';
import {
  ENC_EV_ANNOUNCE,
  ENC_EV_ARRIVE,
  ENC_EV_DONE,
  ENC_EV_FAILED,
  ENC_EV_STIR,
  ENC_IDLE,
  ENC_LABELS,
  ENC_LINES,
  ENC_METEOR,
  ENC_NAMES,
  ENC_NOTES,
  ENC_RUIN,
  ENC_STAMPEDE,
  ENC_WARN,
  ENC_WRECK,
  METEOR_MINERALS,
  METEOR_RARE,
  WRECK_MINERALS,
  WRECK_RARE,
} from '../sim/encounters';
import { BEAST_LURK } from '../sim/beasts';
import { NEST_RAID, RAID_NAME, RAID_ON, WB_EV_AMBUSH, WB_EV_RAID, WB_EV_REPELLED, WB_EV_RETARGET, WB_EV_WITHDRAW, raidLine, raidNote } from '../sim/warband';
import { WEATHER_AURORA, WEATHER_CLEAR, WEATHER_LINES, WEATHER_NAMES, WEATHER_NOTES, WEATHER_STORM } from '../sim/weather';
import { SHOT_LIFT, SHOT_WARP, TITLE_AT, VOYAGE_LINES, VOYAGE_TOTAL, VoyagePlan, lineAt, voyagePose } from './voyage';

const HALF = MAP_SIZE / 2;
/** The quick save, which is also slot 1 of the menu; the automatic save; the player's other slots. */
const SAVE_KEY = 'starforge.save.battle.v3';
const AUTO_KEY = 'starforge.save.auto.v1';
const slotKey = (slot: number): string => (slot === 0 ? AUTO_KEY : slot === 1 ? SAVE_KEY : 'starforge.save.slot' + slot + '.v1');
/** What the menus show of a save is kept beside it, so that listing the slots does not read every battle. */
const META = '.meta';
/** Set for the page that reloads to start the act again, so that it opens on the act and not on the title. */
export const FRESH_KEY = 'starforge.fresh';
/** The automatic save: every five minutes of play, and after each step that matters (docs/03 §6). */
const AUTO_EVERY = 5 * 60 * SIM_HZ;
/** The camera of the title: far out and low, slowly going round the base. */
const TITLE_DIST = 230;
const TITLE_PITCH = 0.3;
const TITLE_TURN = 0.035;
/** Seconds the fall of the core is shown before the screen of the lost act comes up. */
const LOSS_HOLD = 2.5;
/** An Esc this soon after a cutscene ends, in milliseconds, was meant for the cutscene. */
const CINE_ESC_GRACE = 800;

/** Minutes and seconds of play, or hours too when there are any. */
function clockOf(step: number): string {
  const s = Math.floor(step / SIM_HZ);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
}

function dateOf(ms: number): string {
  const d = new Date(ms);
  return d.getMonth() + 1 + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
/** The camera crosses its own view in about a second, whatever the zoom. */
const PAN_RATE = 0.9;
const TURN_RATE = 1.6;
const TILT_RATE = 0.9;
/** How far the map moves for a pixel of middle-button drag, as a share of the camera's distance over the height of the window. */
const DRAG_PAN = 1.1;
/** How often the building under the pointer is looked for, in seconds; and how many names Alt shows at most. */
const HOVER_EVERY = 0.08;
const LABEL_MAX = 64;
/** A drag shorter than this many pixels is a click. */
const CLICK_SLOP = 6;
const PICK_PX = 28;
const GROUP_COUNT = 10;
const HERO_DIST = 46;
const FOOT_DIST = 3.6;
/** How far to the right of the pilot the third-person camera looks past its shoulder, in metres. */
const SHOULDER = 0.8;
/** The pitch the camera takes behind a body on foot: low, so the ground ahead is what is seen. */
const FOOT_PITCH = 0.17;
/** How much of the pilot the camera aims at, as a fraction of its height: the shoulders, not the knees. */
const FOOT_AIM = 0.85;
/** The least room between the lens and the ground behind a walker, in metres. */
const FOOT_CLEAR = 0.7;
/** How close the pilot must be to a machine to climb in, in metres. */
const BOARD_RANGE = 16;
const HUD_EVERY = 0.1;
/** Steps the hero must stay on a new kind of ground before it is named on the screen. */
const REGION_SETTLE = 60;
/** The height of a walker's eyes above the ground, in metres. */
const EYE_HEIGHT = 1.7;
/** How much of the body's full speed a first-person walk and a first-person run use. */
const FP_WALK = 0.5;
const FP_RUN = 1;
/** How quickly the walk picks up speed, and how quickly it lets it go, in e-folds per second. */
const FP_ACCEL = 8;
const FP_BRAKE = 11;
/** The speed a first-person walk is paced against, in metres a second: the body's own at the first realm. */
const FP_PACE_SPEED = 7;
/** How long one step is at a walk and at a full run, in metres. */
const STRIDE_WALK = 0.75;
const STRIDE_RUN = 1.7;
/** How far the head drops and rises with each step, in metres. */
const BOB_WALK = 0.025;
const BOB_RUN = 0.055;
/** How far the head sways from side to side over two steps, in metres. */
const BOB_SIDE = 0.02;
/** The vertical field of view above the field, and in a walker's head, in degrees. */
const FOV_RIG = 55;
const FOV_EYE = 64;
/** How close the hero must stand to the main well to light it, in metres. */
const LIGHT_RANGE = 90;
/** How far in from the frame the marker of the well is pinned when the well is out of sight, in CSS pixels. */
const MARK_MARGIN = 56;
/** Above and below, the pinned marker keeps clear of the resource strip and of the panels along the bottom. */
const MARK_TOP = 96;
const MARK_BOTTOM = 130;
const MARK_BOTTOM_COMMAND = 230;
/** How far the label of a pinned marker runs out from its pin, and how near the right edge it goes over to the left, in CSS pixels. */
const LABEL_W = 170;
const LABEL_FLIP = 180;
/** How often the map in the corner is redrawn, in seconds. */
const MAP_EVERY = 0.2;
/** How often the player's side is looked over for wounds, in seconds; hits this close together are one alert. */
const ALERT_SCAN = 0.5;
const ALERT_JOIN = 260;
/** How long an alert stays after the last hit, how many there can be, and how long between two notices of one. */
const ALERT_HOLD = 8;
const ALERT_MAX = 4;
const ALERT_NOTICE = 20;

/** The lighting of the main well: a cutscene in four parts, each in seconds. */
const CINE_HOLD = 1.2;
const CINE_RISE = 3.2;
const CINE_ORBIT = 3.0;
const CINE_FALL = 2.6;
const CINE_TOTAL = CINE_HOLD + CINE_RISE + CINE_ORBIT + CINE_FALL;
/** Where the camera hangs while the whole planet is in view: how far from the middle of the planet, and how far it looks down. */
const CINE_ORBIT_DIST = 7.2e6;
const CINE_ORBIT_PITCH = 0.6;
/** The low look at the well that the climb starts from. */
const CINE_WELL_DIST = 120;
const CINE_WELL_PITCH = 0.34;
/** How fast the camera turns while it is away, in radians a second. */
const CINE_TURN = 0.05;
/** What is said while the camera is away, and when: seconds, then the line. */
const CINE_LINES: Array<[number, string]> = [
  [0.3, '主井点燃'],
  [2.6, '地热顺着井筒上行，荒野里的每一头星兽都抬起了头'],
  [5.6, '十二座地脉井，三百年来第一次同时亮起'],
];
/** The ship of the end of the act flies out a little off the line of the low sun, so that it is lit from the side. */
const LAUNCH_HEADING = Math.atan2(SUN_DIR.x, SUN_DIR.z) - 1.1;
/** How far from the base core the ship may stand, and how much clear, level ground it needs round it, in metres. */
const PAD_FROM = 70;
const PAD_UNTIL = 260;
const PAD_CLEAR = 26;
/** The middle of the planet, in the coordinates of the scene. */
const PLANET_MIDDLE = new Vector3(0, -(PLANET_RADIUS + 2), 0);
/** 0 to 1 without a kink at either end. */
const smooth = (x: number): number => x * x * (3 - 2 * x);

function bitOf(mode: Mode, id: string): number {
  const a = ACTIONS[mode].find((x) => x.id === id);
  if (!a) throw new Error('action ' + id + ' is missing from mode ' + mode);
  return a.bit;
}
const C_SELECT = bitOf('command', 'select');
const C_ORDER = bitOf('command', 'order');
const C_ATTACK_MOVE = bitOf('command', 'attackMove');
const C_STOP = bitOf('command', 'stop');
const C_HOME = bitOf('command', 'home');
const C_HERO = bitOf('command', 'hero');
const C_SUPER = bitOf('command', 'superWeapon');
const V_FIRE = bitOf('vehicle', 'fire');
const V_EXIT = bitOf('vehicle', 'exit');
const V_ASCEND = bitOf('vehicle', 'ascend');
const V_DESCEND = bitOf('vehicle', 'descend');
const F_FIRE = bitOf('foot', 'fire');
const F_INTERACT = bitOf('foot', 'interact');
const F_SPRINT = bitOf('foot', 'sprint');
const F_JUMP = bitOf('foot', 'jump');
const F_SCAN = bitOf('foot', 'scan');

export interface BattleOptions {
  seed: number;
  /** The kind of battlefield: the surface of the planet, or an orbit arena where everything flies (docs/02 §10.8). */
  arena?: number;
  /** Let an AI run the player's side as well (automatic checks and performance runs). */
  autoAlly: boolean;
  /** Open the act with its quest line: the base core asleep, and the first steps to learn (docs/01, 1-1). */
  intro: boolean;
  /** Play the cutscene when the main well is lit (docs/02 §10.6). */
  cinematic: boolean;
  /** Start with the loop paused: the automatic checks step the simulation themselves, from its first step. */
  hold?: boolean;
  /** The models to draw; without it everything is a greybox box. */
  library?: ModelLibrary | null;
  /** Open on the title screen, the simulation held at its first step until the player starts. */
  title?: boolean;
}

interface CameraState {
  dist: number;
  yaw: number;
  pitch: number;
  focus: Vector3;
}

interface SaveData {
  v: 1;
  snap: SimSnapshot;
  /** The machine the pilot can climb back into, or -1. */
  mech: number;
  cam: { dist: number; yaw: number; pitch: number; fx: number; fz: number };
  /** What each opponent remembers between thinks (Ai.pack); absent in saves written before it was kept. */
  ai?: number[][];
}

/** What the menus show of a save, kept beside it. */
interface SaveMeta {
  /** When it was written (Date.now()). */
  at: number;
  step: number;
  detail: string;
}

/**
 * The battle scene: it owns the simulation, the opponent, the camera, the view and the interface, and
 * turns input into commands. No game rules live here; the rules are in sim/ and run headless
 * (docs/03 §2).
 *
 * The player's side is team 0. On foot, in a vehicle and in a ship the player steers one unit directly
 * (docs/02 §3); in this greybox the hero is a machine, so that mode is 'vehicle'. Walking arrives with
 * the character layer.
 */
export class Battle {
  readonly sim: Sim;
  readonly terrain: Terrain;
  readonly rig = new ZoomRig();
  readonly view: WorldView;
  readonly devices: Devices;
  readonly hud: Hud;
  readonly minimap: Minimap;
  readonly loop: Loop;
  /** The player's own units that are selected, by id. */
  readonly selection: number[] = [];
  mode: Mode = 'command';

  private readonly app: App;
  private readonly store: Store;
  private readonly hasCutscenes: boolean;
  private readonly hold: boolean;
  private readonly menu: Menu;
  private readonly withTitle: boolean;
  /** True from the title screen until the player starts or loads. */
  private titleOn = false;
  /** Why the player stopped the loop: a menu is up, the tactical pause, or neither. */
  private pausedBy: 'none' | 'menu' | 'tactical' = 'none';
  /** The act was won or lost and its end was shown (or is about to be). */
  private ended = false;
  /** Seconds left before the screen of a lost act comes up. */
  private endDelay = 0;
  /** An automatic save is owed: written at the end of the step, when no cutscene has the camera. */
  private autoDue = false;
  /** When the last cutscene ended, in page milliseconds. */
  private cineEndAt = -1e9;
  /** The cutscene of the lighting of the main well: where it is, and the camera it took away. */
  private readonly cine = {
    on: false,
    t: 0,
    line: -1,
    answers: 0,
    rose: false,
    saved: { dist: 300, yaw: 0.6, pitch: 0.9, eye: false, focus: new Vector3() },
    well: new Vector3(),
  };
  /** The end of the act: the ship lifts off and the camera goes with it into space (game/voyage.ts). */
  private readonly voyage = {
    on: false,
    /** It plays once; skipped or seen, the act then ends as it did before. */
    done: false,
    t: 0,
    line: -1,
    shot: -1,
    rang: false,
    title: false,
    plan: null as VoyagePlan | null,
    pose: voyagePose(),
    saved: { dist: 300, yaw: 0.6, pitch: 0.9, focus: new Vector3() },
  };
  private readonly ai: Ai[] = [];
  private readonly edges = new ButtonEdges();
  private readonly groups: number[][] = [];
  private readonly ghost: Ghost = { kind: 0, cx: 0, cz: 0, ok: false };
  private ghostOn = false;
  /** The player's own building that is selected, or -1. */
  private selBuilding = -1;
  /** The building under the pointer, by index, and when to look again (markBuildings). */
  private hoverB = -1;
  private hoverLeft = 0;
  /** The building kind waiting to be placed, or -1. */
  private placing = -1;
  /* The ground the hero stands on: the kind last named on the screen, the kind it is on now and since which step. */
  private regionShown = -1;
  private regionSeen = -1;
  private regionSince = 0;
  /** How many ambushers the hero sensed when last looked (watchLurkers). */
  private sensedLurkers = 0;
  private dragging = false;
  private dragX0 = 0;
  private dragY0 = 0;
  private armedAttackMove = false;
  /** True while the next left click is an air-drop for the selected drop mechs. */
  private armedDrop = false;
  /** True while the next left click is where the missile silo sends its missile. */
  private armedSilo = false;
  /** Seconds the last notice has left; the notice that ends the act stays for good. */
  private messageLeft = 0;
  private hudLeft = 0;
  private width = 1;
  private height = 1;
  /** The command machine, which stays in the battle when the pilot is on foot (the simulation keeps it). */
  private get mechId(): number {
    return this.sim.hero.mech;
  }
  private heroDist = HERO_DIST;
  private heroYaw = 0.6;
  private heroPitch = 0.42;
  /** True while the camera is in the pilot's head instead of behind the pilot. */
  firstPerson = false;
  private fpPitch = 0;
  private fpVelX = 0;
  private fpVelZ = 0;
  private fpLastX = 0;
  private fpLastZ = 0;
  private fpStride = 0;
  private fpStep = 0;
  private readonly sfx = new Sfx();
  private readonly commandCam: CameraState = { dist: 300, yaw: 0.6, pitch: 0.9, focus: new Vector3() };
  /** True while the camera is up with the fleet instead of on the ground. */
  private orbitView = false;
  /** Where the camera was on the ground before it went up. */
  private readonly groundCam: CameraState = { dist: 300, yaw: 0.6, pitch: 0.9, focus: new Vector3() };
  private readonly hudState: HudState = {
    minerals: 0,
    mineralCap: 0,
    rare: 0,
    rareIncome: 0,
    income: 0,
    power: 0,
    powerBuffer: 0,
    units: 0,
    popCap: 0,
    cityLevel: 0,
    silo: -1,
    selUnits: 0,
    selKind: -1,
    mode: 'command',
    firstPerson: false,
    dist: 0,
    placing: -1,
    trains: [],
    trainable: UNIT_DEFS.map(() => false),
    buildable: BUILDING_DEFS.map(() => false),
    techs: new Array<number>(TECH_COUNT).fill(0),
    techProgress: 0,
    hasLab: false,
    heroKind: -1,
    heroHp: 0,
    heroHpMax: 0,
    heroCd: 0,
    heroReload: 0,
    heroAlt: 0,
    heroFoot: false,
    heroStamina: FOOT_STAMINA,
    respawn: 0,
    realm: 1,
    stage: 0,
    ep: 0,
    epNeed: 1,
    canBreak: false,
    husks: [],
    skills: [],
    skillCd: [],
    learnable: new Array<boolean>(SKILL_COUNT).fill(false),
    smelt: 0,
    shield: 0,
    fleet: 0,
    orbitView: false,
    wellLit: false,
    tideOn: false,
    tideWave: 0,
    bossLife: 0,
    bossIce: 0,
    bossPhase: 0,
    wellDist: -1,
    canLight: false,
    objectives: new Uint8Array(OBJ_COUNT),
    stances: [],
    talk: '',
    guide: 0,
    coreOnline: true,
    repair: 0,
    canRepair: false,
    hoverB: -1,
    placeNote: '',
    weather: WEATHER_CLEAR,
    weatherNext: WEATHER_CLEAR,
    weatherLeft: -1,
    hour: 0,
    selGroupN: 0,
    selGroupKind: [],
    selGroupCount: [],
    selGroupHp: [],
    selGroupHpMax: [],
    selRank: 0,
    selBHp: 0,
    selBHpMax: 1,
    selBBuilt: 1,
    selBQueue: 0,
    selBQueueKind: 0,
    selBQueueDone: 0,
  };
  private mapLeft = 0;
  private readonly mapMarks: MinimapMarks = {
    goalX: NaN,
    goalZ: NaN,
    encX: NaN,
    encZ: NaN,
    encWarn: false,
    view: new Float32Array(8),
    viewN: 0,
    alerts: new Float32Array(ALERT_MAX * 2),
    alertN: 0,
  };
  /*
   * Where the player is being hit (scanHits): each alert a place, what was hit there, and until when it
   * stands. The health each unit and building had at the last look, -1 for none, and the kind of unit
   * that had it, so a slot taken over by a new unit is not read as a wound.
   */
  private readonly alerts: Array<{ x: number; z: number; until: number; name: string; building: boolean }> = [];
  private alertLeft = 0;
  /** Whether the player was out in the field when the hero last fell, to be put back there when it gets up. */
  private heroWasOut = false;
  private readonly kindCount = new Uint16Array(UNIT_DEFS.length);
  private readonly kindHp = new Float32Array(UNIT_DEFS.length);
  private readonly kindMax = new Float32Array(UNIT_DEFS.length);
  private alertNoticeAt = -1e9;
  private lastUHp = new Float32Array(0);
  private lastUKind = new Uint8Array(0);
  private lastBHp = new Float32Array(0);
  /** What each indicator at the edge of the frame points at, in simulation metres; NaN when it is off. */
  private readonly edgeAt = new Float32Array(EDGE_COUNT * 2).fill(NaN);
  private readonly taken = new Float32Array((EDGE_COUNT + 2) * 2);
  private takenN = 0;
  /** Where the raid under way is and how many are left of it, looked at with the interface. */
  private raidX = 0;
  private raidZ = 0;
  private raidN = 0;
  /** Where the quest line points, refreshed with the interface a few times a second (sim.guideTarget). */
  private readonly goal = { x: 0, z: 0, label: '', has: false };
  private readonly tmp = new Vector3();
  /** Where the encounter under way wants the player to look (sim.encounterTarget), and where a marker lands on the screen. */
  private readonly encAt = { x: 0, z: 0 };
  private pinX = 0;
  private pinY = 0;
  private readonly focusTmp = new Vector3();
  /** Where the pointer last met the ground, in simulation coordinates. */
  private readonly hit = { x: 0, y: 0, z: 0 };
  private readonly screen = { x: 0, y: 0 };
  private readonly onKey = (e: KeyboardEvent): void => {
    /* F5 and F9 would reload or search the page; here they are save and load. */
    if (e.code === 'F1' || e.code === 'F5' || e.code === 'F9') e.preventDefault();
    this.sfx.unlock();
  };
  private readonly onPointer = (): void => {
    this.sfx.unlock();
  };

  constructor(app: App, store: Store, options: BattleOptions) {
    this.app = app;
    this.store = store;
    this.hasCutscenes = options.cinematic;
    this.hold = options.hold ?? false;
    this.withTitle = options.title ?? false;
    /* The wild is populated, the two human strongholds start at peace (docs/01 §1.3), and the act opens with its quest line. */
    this.sim = new Sim(options.seed, true, false, options.intro, options.arena ?? ARENA_GROUND);
    this.terrain = new Terrain(options.seed);
    this.view = new WorldView(this.terrain, options.library ?? null);
    /* An orbit arena has no strongholds to run: nobody builds there. */
    if (this.sim.arena === ARENA_GROUND) {
      this.ai.push(new Ai(1));
      /* 铁脊 and 静井 keep a garrison and nothing more: they hold their ground and never march. */
      this.ai.push(new Ai(TEAM_IRON, true));
      this.ai.push(new Ai(TEAM_STILL, true));
    }
    if (options.autoAlly) this.ai.push(new Ai(0));

    this.devices = new Devices(app.canvas);
    this.setMode('command');
    this.hud = new Hud(app.ui, {
      build: (kind) => this.chooseBuild(kind),
      research: (id) => this.research(id),
      learn: (id) => this.learn(id),
      breakthrough: () => this.breakthrough(),
      cast: (id) => this.cast(id),
      smelt: () => this.smelt(),
      train: (kind) => this.train(kind),
      fleet: () => this.selectFleet(),
      orbit: () => this.toggleOrbit(),
      skipIntro: () => this.skipIntro(),
      selectKind: (kind) => this.selectKind(kind),
      edge: (slot) => {
        const x = this.edgeAt[slot * 2];
        if (!Number.isNaN(x)) this.jumpTo(x, this.edgeAt[slot * 2 + 1]);
      },
    });
    this.hud.setTips((src) => tipCard(src, this.sim));
    this.hud.setOrbitArena(this.sim.arena === ARENA_ORBIT);
    this.menu = new Menu(app.ui, {
      resume: () => this.resume(),
      play: () => this.play(),
      carryOn: () => void this.carryOn(),
      restart: () => this.restart(),
      toTitle: () => this.toTitle(),
      save: (slot) =>
        void this.saveSlot(slot).then(() => {
          if (this.menu.screen === 'save' || this.menu.screen === 'confirm') this.menu.back();
        }),
      load: (slot) => void this.loadSlot(slot),
      slots: () => this.slotList(),
      explore: () => this.resume(),
      click: () => this.sfx.click(),
    });
    this.minimap = new Minimap(this.hud.mapSlot, this.terrain, this.sim.biomes, {
      jump: (x, z) => this.jumpTo(x, z),
      order: (x, z) => this.orderTo(x, z),
    });

    const hq = this.sim.teams[0].hq;
    const hx = hq >= 0 ? (this.sim.bCx[hq] + 2) * CELL - HALF : -HALF + 42 * CELL;
    const hz = hq >= 0 ? (this.sim.bCz[hq] + 2) * CELL - HALF : -HALF + 42 * CELL;
    /* Close enough that the base fills the middle of the frame when the game opens. */
    this.rig.target(300, 0.6, 0.9, this.focusTmp.set(hx, this.terrain.heightAt(hx + HALF, hz + HALF), hz));
    this.rig.snap();
    this.commandCam.focus.copy(this.rig.focus);
    if (this.sim.arena === ARENA_ORBIT) {
      /* An orbit arena has no ground to stand on: the camera opens on the hero, 180 km up. */
      const h = this.sim.heroId;
      const x = h >= 0 ? this.sim.uX[h] : MAP_SIZE / 2;
      const z = h >= 0 ? this.sim.uZ[h] : MAP_SIZE / 2;
      this.orbitView = true;
      this.rig.target(1800, 0.6, 0.15, this.focusTmp.set(x - HALF, ORBIT_ALT, z - HALF));
      this.rig.snap();
      this.commandCam.focus.copy(this.rig.focus);
    }

    app.onResize((w, h) => {
      this.width = w;
      this.height = h;
      this.view.resize(w, h);
    });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onPointer);
    this.loop = new Loop({
      step: () => this.step(),
      render: (alpha, dt) => this.render(alpha, dt),
    });
  }

  start(): void {
    this.app.setFrame((t) => this.loop.frame(t));
    if (this.hold) this.loop.paused = true;
    if (this.withTitle) this.openTitle();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onPointer);
    this.sfx.dispose();
    this.devices.dispose();
    this.app.setFrame(null);
    this.hud.dispose();
    this.menu.dispose();
    this.minimap.dispose();
  }

  // ------------------------------------------------------------------ one step

  private step(): void {
    /* A step that ends the cutscene belongs to the cutscene: its keys and buttons are not also a command. */
    const away = this.cine.on || this.voyage.on;
    this.hotkeys();
    const f = this.devices.sample(DT);
    this.edges.update(f.buttons);
    if (away) {
      /* The simulation waits while the camera is away. */
    } else {
      if (this.mode === 'command') this.stepCommand(f);
      else this.stepHero(f);
      for (const ai of this.ai) ai.update(this.sim);
      this.sim.stepOnce();
    }
    this.view.consume(this.sim);
    this.watchEvents();
    this.oweAutosave();
    this.watchLurkers();
    this.listen();
    this.sfx.music(this.sim.beasts.lit && this.sim.beasts.boss >= 0 ? 'tide' : 'calm');
    this.sfx.weather(this.view.skyMix.storm, this.view.skyMix.night);
    this.sim.ev.clear();
    if (this.sim.winner >= 0 && !this.ended && !this.voyage.on) {
      if (this.sim.winner === 0 && this.hasCutscenes && !this.voyage.done) this.startVoyage();
      else this.finish();
    }
    if (this.autoDue && !this.away && this.sim.winner < 0) {
      this.autoDue = false;
      void this.saveSlot(0);
    }
  }

  /** Steps that matter owe an automatic save, and so does every fifth minute of play. */
  private oweAutosave(): void {
    const ev = this.sim.ev;
    for (let e = 0; e < ev.count; e++) {
      const t = ev.type[e];
      if (t === EV_OBJECTIVE || t === EV_CORE_ONLINE || t === EV_REALM || t === EV_WELL_LIT) this.autoDue = true;
    }
    if (this.sim.step > 0 && this.sim.step % AUTO_EVERY === 0) this.autoDue = true;
  }

  /** True while a cutscene has the camera. */
  private get away(): boolean {
    return this.cine.on || this.voyage.on;
  }

  private hotkeys(): void {
    const keys = this.devices.pressedKeys;
    if (keys.length === 0) return;
    if (this.cine.on || this.voyage.on) {
      /* Only one key does anything while the camera is away: it ends the cutscene. */
      for (const code of keys) {
        if (code !== 'Escape' && code !== 'Space' && code !== 'Enter') continue;
        if (this.cine.on) this.endCine(true);
        else this.endVoyage();
      }
      return;
    }
    const ctrl = this.devices.isKeyDown('ControlLeft');
    const shift = this.devices.isKeyDown('ShiftLeft');
    for (const code of keys) {
      switch (code) {
        case 'Tab':
          if (this.mode === 'command') this.enterHero();
          else this.exitHero();
          break;
        case 'Escape':
          /* The knowledge window closes first, then what is being placed or selected; with nothing left, the menu opens. */
          if (this.hud.closeTech()) break;
          if (this.placing >= 0 || this.armedAttackMove || this.armedDrop || this.armedSilo || this.dragging || this.selection.length > 0 || this.selBuilding >= 0) this.cancel();
          else if (performance.now() - this.cineEndAt > CINE_ESC_GRACE) this.openPause();
          break;
        case 'F1':
          this.hud.toggleHelp();
          break;
        case 'F5':
          void this.save();
          break;
        case 'F9':
          void this.load();
          break;
        case 'KeyP':
          this.tacticalPause();
          break;
        case 'KeyO':
          this.toggleOrbit();
          break;
        case 'KeyT':
          this.hud.toggleTech();
          break;
        case 'KeyV':
          this.toggleFirstPerson();
          break;
        case 'KeyF':
          if (this.mode !== 'command') this.smelt();
          break;
        case 'KeyX':
          if (this.mode !== 'command') this.stash();
          break;
        case 'KeyJ':
          if (this.mode === 'command') this.armDrop();
          break;
        case 'KeyG':
          this.selectFleet();
          break;
        case 'KeyL':
          this.lightWell();
          break;
        case 'KeyC':
          /* In a machine C is the brake: the talk belongs to the hero on foot and to the command view. */
          if (this.mode !== 'vehicle') this.talk();
          break;
        case 'KeyE':
          /* In the field E is for the machine; from the command view it wakes the base core. */
          if (this.mode === 'command' && !this.sim.coreOnline) this.repair();
          break;
        case 'Minus':
          if (this.mode === 'command') this.digit(11, ctrl, shift);
          break;
        case 'Equal':
          if (this.mode === 'command') this.digit(12, ctrl, shift);
          break;
        default:
          if (code.startsWith('Digit')) {
            /* 0 is the tenth key: the tenth group, and the tenth building on the bar. */
            const n = Number(code.slice(5)) || 10;
            if (this.mode === 'command') this.digit(n, ctrl, shift);
            else if (n >= 1 && n <= SKILL_COUNT) this.cast(n - 1);
          }
      }
    }
  }

  /** Digits: plain builds (1 to 9, 0, -, =), Ctrl assigns a group (1 to 9, 0), Shift recalls it. */
  private digit(n: number, ctrl: boolean, shift: boolean): void {
    if (ctrl || shift) {
      if (n < 1 || n > GROUP_COUNT) return;
      const sim = this.sim;
      if (ctrl) {
        this.groups[n] = [...this.selection];
        this.say('编队 ' + n + '：' + this.selection.length + ' 个单位');
      } else {
        const g = this.groups[n];
        if (!g) return;
        this.selection.length = 0;
        this.selBuilding = -1;
        for (const id of g) if (id < sim.uHigh && sim.uAlive[id] === 1 && sim.uTeam[id] === 0) this.selection.push(id);
      }
      return;
    }
    if (n >= 1 && n <= BUILDABLE.length) this.chooseBuild(BUILDABLE[n - 1]);
  }

  private cancel(): void {
    this.placing = -1;
    this.armedAttackMove = false;
    this.armedDrop = false;
    this.armedSilo = false;
    this.dragging = false;
    this.hud.hideRect();
    this.selection.length = 0;
    this.selBuilding = -1;
  }

  private stepCommand(f: InputFrame): void {
    const rig = this.rig;
    const sim = this.sim;
    /* The pad's sticks; the keys, the edge of the window, the drag and the wheel move the camera once a frame (commandCamera). */
    if (f.moveX !== 0 || f.moveY !== 0) {
      const pan = rig.dist * PAN_RATE * DT;
      rig.pan(f.moveX * pan, f.moveY * pan);
      this.clampFocus();
    }

    if (this.edges.pressed(C_ATTACK_MOVE)) {
      this.armedAttackMove = !this.armedAttackMove;
      if (this.armedAttackMove) this.say('攻击移动：左键指定目标点');
    }
    if (this.edges.pressed(C_STOP)) {
      if (this.selection.length > 0) sim.issue({ t: 'stop', team: 0, ids: [...this.selection] });
      this.armedAttackMove = false;
    }
    if (this.edges.pressed(C_HOME)) {
      const hq = sim.teams[0].hq;
      if (hq >= 0 && sim.bAlive[hq] === 1) {
        rig.target(rig.targetDist, rig.targetYaw, rig.targetPitch, this.focusTmp.set((sim.bCx[hq] + 2) * CELL - HALF, 0, (sim.bCz[hq] + 2) * CELL - HALF));
      }
    }
    if (this.edges.pressed(C_HERO)) this.enterHero();
    if (this.edges.pressed(C_SUPER)) this.armSilo();

    const px = this.devices.pointerX;
    const py = this.devices.pointerY;
    if (this.placing >= 0) {
      if (this.edges.pressed(C_ORDER)) this.placing = -1;
      else if (this.edges.pressed(C_SELECT)) this.tryPlace();
      return;
    }
    if (this.armedDrop) {
      if (this.edges.pressed(C_ORDER)) this.armedDrop = false;
      else if (this.edges.pressed(C_SELECT)) this.dropAt(px, py);
      return;
    }
    if (this.armedSilo) {
      if (this.edges.pressed(C_ORDER)) this.armedSilo = false;
      else if (this.edges.pressed(C_SELECT)) this.siloAt(px, py);
      return;
    }
    if (this.edges.pressed(C_SELECT)) {
      if (this.armedAttackMove) {
        this.armedAttackMove = false;
        this.orderAt(px, py, true);
        return;
      }
      this.dragging = true;
      this.dragX0 = px;
      this.dragY0 = py;
    }
    if (this.dragging && this.edges.released(C_SELECT)) {
      this.dragging = false;
      this.hud.hideRect();
      this.selectAt(px, py, Math.hypot(px - this.dragX0, py - this.dragY0) > CLICK_SLOP);
    }
    if (this.edges.pressed(C_ORDER)) this.orderAt(px, py, false);
  }

  /**
   * The command camera, once a frame so that it moves in a tactical pause as well: WASD or the arrows or
   * the pointer at the edge of the window slide the map, the middle button drags it, the wheel zooms,
   * Q and E turn it and R and F tilt it.
   */
  private commandCamera(dt: number): void {
    const rig = this.rig;
    const d = this.devices;
    const wheel = d.takeWheel();
    const p = d.commandPan();
    if (this.mode !== 'command' || this.away || this.titleOn || this.pausedBy === 'menu') return;
    if (wheel !== 0) rig.zoomBy(wheel);
    if (p.x !== 0 || p.y !== 0) {
      const pan = rig.dist * PAN_RATE * dt;
      rig.pan(p.x * pan, p.y * pan);
    }
    if (p.dragX !== 0 || p.dragY !== 0) {
      /* Near enough the ground under the middle of the frame stays under the pointer. */
      const k = (rig.dist * DRAG_PAN) / Math.max(1, this.height);
      rig.pan(-p.dragX * k, p.dragY * k);
    }
    this.clampFocus();
    if (d.isKeyDown('KeyQ')) rig.turn(-TURN_RATE * dt, 0);
    if (d.isKeyDown('KeyE')) rig.turn(TURN_RATE * dt, 0);
    if (d.isKeyDown('KeyR')) rig.turn(0, TILT_RATE * dt);
    if (d.isKeyDown('KeyF')) rig.turn(0, -TILT_RATE * dt);
  }

  private clampFocus(): void {
    const tf = this.rig.targetFocus;
    tf.x = Math.min(HALF, Math.max(-HALF, tf.x));
    tf.z = Math.min(HALF, Math.max(-HALF, tf.z));
  }

  private stepHero(f: InputFrame): void {
    const sim = this.sim;
    const i = sim.heroId;
    if (i < 0 || sim.uAlive[i] === 0) {
      /*
       * The simulation settles a fallen hero on its next step (sim.ts updateHeroLife): handed to the machine,
       * or down until it gets up at the core. Its event says which; leaving now would forget the player was out.
       */
      if (i >= 0) return;
      this.exitHero();
      return;
    }
    /* A machine that was destroyed has thrown the pilot out: carry on on foot. */
    if (this.mode === 'vehicle' && sim.uKind[i] === UNIT_FOOT) {
      this.mode = 'foot';
      this.setMode('foot');
      this.heroDist = FOOT_DIST;
      this.heroPitch = FOOT_PITCH;
      this.say('载具被毁，驾驶员被弹出', 3);
    }
    this.heroYaw -= f.lookX;
    if (this.firstPerson) {
      this.fpPitch = Math.min(1.45, Math.max(-1.45, this.fpPitch + f.lookY));
    } else {
      this.heroPitch = Math.min(1.4, Math.max(0.08, this.heroPitch + f.lookY));
      if (f.wheel !== 0) this.heroDist = Math.min(400, Math.max(2.6, this.heroDist * Math.exp(f.wheel * 0.16)));
    }
    /* The body walks the way the camera looks; it shoots along the same line. */
    const fx = Math.sin(this.heroYaw);
    const fz = Math.cos(this.heroYaw);
    let mx = fx * f.moveY - fz * f.moveX;
    let mz = fz * f.moveY + fx * f.moveX;
    if (this.firstPerson) {
      /*
       * In the head the walk has weight: speed eases toward what the keys ask for, and stopping takes a
       * step rather than a frame. The eased vector is a share of the body's full speed, which is what
       * the simulation's own movement takes.
       */
      const top = this.edges.held(F_SPRINT) && sim.hero.stamina >= FOOT_RUN_MIN ? FP_RUN : FP_WALK;
      const k = 1 - Math.exp(-DT * (f.moveX !== 0 || f.moveY !== 0 ? FP_ACCEL : FP_BRAKE));
      this.fpVelX += (mx * top - this.fpVelX) * k;
      this.fpVelZ += (mz * top - this.fpVelZ) * k;
      mx = this.fpVelX;
      mz = this.fpVelZ;
    }
    const climb = this.mode === 'vehicle' ? (this.edges.held(V_ASCEND) ? 1 : 0) - (this.edges.held(V_DESCEND) ? 1 : 0) : 0;
    /* On foot the body runs while it has breath and jumps on the key; both are the simulation's business. */
    const onFoot = this.mode === 'foot';
    const moving = f.moveX !== 0 || f.moveY !== 0;
    const sprint = onFoot && moving && this.edges.held(F_SPRINT) && sim.hero.stamina >= FOOT_RUN_MIN;
    sim.heroControl(mx, mz, fx, fz, this.edges.held(onFoot ? F_FIRE : V_FIRE), climb, sprint, onFoot && this.edges.pressed(F_JUMP), onFoot && this.edges.held(F_JUMP));
    /* From the seventh realm the star answers the hero's hand: R kindles it or quenches it. */
    if (onFoot && this.edges.pressed(F_SCAN) && sim.commandStar()) {
      this.say(sim.hero.star === 1 ? '铸星：星已点燃，白昼降临' : '铸星：星已熄灭，长夜降临', 3.5);
    }
    /* When the quest line has come to the base core, E beside it wakes it, in the machine and on foot alike. */
    /* Each key is read by the mode it belongs to: the same bit stands for another thing in the other mode. */
    const exit = this.mode === 'vehicle' && this.edges.pressed(V_EXIT);
    const interact = this.mode === 'foot' && this.edges.pressed(F_INTERACT);
    if (this.mayRepair() && (exit || interact)) this.repair();
    else if (exit) this.dismount();
    else if (interact) this.mount();
  }

  /**
   * Step into the pilot's head, or back out behind the pilot. From the command view, or from the machine,
   * it also gets the pilot out onto the ground first, so one key takes the player from the field into
   * the base on foot.
   */
  private toggleFirstPerson(): void {
    const onFoot = this.mode === 'foot';
    if (this.mode === 'command') this.enterHero();
    if (this.mode === 'vehicle') this.dismount();
    /* Either step can fail (no machine, nowhere to step out): then there is no body to look through. */
    const mode: Mode = this.mode;
    if (mode !== 'foot') return;
    /* Coming from the field, look at the base core: the first thing seen is where the player is going. */
    if (!onFoot) this.faceBase();
    this.setFirstPerson(!this.firstPerson);
  }

  /** Turn the pilot to face the base core. */
  private faceBase(): void {
    const sim = this.sim;
    const i = sim.heroId;
    const hq = sim.teams[0].hq;
    if (i < 0 || hq < 0 || sim.bAlive[hq] === 0) return;
    const size = BUILDING_DEFS[sim.bKind[hq]].size;
    const dx = (sim.bCx[hq] + size / 2) * CELL - sim.uX[i];
    const dz = (sim.bCz[hq] + size / 2) * CELL - sim.uZ[i];
    if (Math.hypot(dx, dz) > 1) this.heroYaw = Math.atan2(dx, dz);
  }

  private setFirstPerson(on: boolean): void {
    this.firstPerson = on;
    this.rig.eye = on;
    this.fpPitch = 0;
    this.fpVelX = 0;
    this.fpVelZ = 0;
    const i = this.sim.heroId;
    if (i >= 0) {
      this.fpLastX = this.sim.uX[i];
      this.fpLastZ = this.sim.uZ[i];
    }
    if (on) {
      this.sfx.unlock();
      this.say('第一人称：Shift 快步 · V 回到身后 · E 上载具 · Tab 返回指挥', 3.5);
    } else {
      this.say('第三人称', 1.5);
    }
  }

  /** The camera leaves the pilot's head without a word: the pilot is going somewhere else. */
  private leaveFirstPerson(): void {
    this.firstPerson = false;
    this.rig.eye = false;
  }

  /** The pilot climbs out; the machine stays where it is, idle, and can be ordered like any unit. */
  private dismount(): void {
    const sim = this.sim;
    const mech = sim.heroId;
    if (mech < 0 || sim.uAlive[mech] === 0) return;
    sim.releaseHero();
    /*
     * Step out on the side that faces the base core, so the base is what the player walks into and not
     * the back of the machine: straight at it first, then a little to either side, and so on round.
     */
    let toward = sim.uHeading[mech];
    const hq = sim.teams[0].hq;
    if (hq >= 0 && sim.bAlive[hq] === 1) {
      const size = BUILDING_DEFS[sim.bKind[hq]].size;
      toward = Math.atan2((sim.bCx[hq] + size / 2) * CELL - sim.uX[mech], (sim.bCz[hq] + size / 2) * CELL - sim.uZ[mech]);
    }
    let pilot = -1;
    for (let k = 0; k < 8 && pilot < 0; k++) {
      const turn = k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
      const x = sim.uX[mech] + Math.sin(toward + turn) * 8;
      const z = sim.uZ[mech] + Math.cos(toward + turn) * 8;
      if (!sim.grid.isBlockedAt(x, z)) pilot = sim.spawnUnit(UNIT_FOOT, 0, x, z);
    }
    if (pilot < 0) {
      this.say('这里没有地方下车');
      return;
    }
    sim.setHero(pilot);
    this.mode = 'foot';
    this.setMode('foot');
    this.heroDist = FOOT_DIST;
    this.heroPitch = FOOT_PITCH;
    this.say('步行：E 坐进附近的载具 · Tab 返回指挥');
  }

  /** How far behind a machine the camera sits: by how big the machine is. */
  private distFor(kind: number): number {
    if (kind === UNIT_FOOT) return FOOT_DIST;
    const def = UNIT_DEFS[kind];
    return Math.max(18, def.radius * 4 + def.height * 2.2);
  }

  /** The pilot climbs into the nearest machine of the team that is within reach. */
  private mount(): void {
    const sim = this.sim;
    const pilot = sim.heroId;
    if (pilot < 0 || sim.uAlive[pilot] === 0) return;
    let best = -1;
    let bestD = BOARD_RANGE;
    for (let i = 0; i < sim.uHigh; i++) {
      if (i === pilot || !sim.canBoard(i)) continue;
      const d = Math.hypot(sim.uX[pilot] - sim.uX[i], sim.uZ[pilot] - sim.uZ[i]);
      if (d > bestD) continue;
      bestD = d;
      best = i;
    }
    if (best < 0) {
      this.say('附近没有可以坐的载具');
      return;
    }
    sim.releaseHero();
    sim.despawnUnit(pilot);
    sim.setHero(best);
    this.leaveFirstPerson();
    this.mode = 'vehicle';
    this.setMode('vehicle');
    this.heroDist = this.distFor(sim.uKind[best]);
    this.heroPitch = 0.42;
    this.say('已坐进「' + UNIT_DEFS[sim.uKind[best]].label + '」');
  }

  private enterHero(): void {
    if (this.orbitView) this.toggleOrbit();
    const sim = this.sim;
    const i = sim.heroId;
    if (i < 0 || sim.uAlive[i] === 0) {
      this.say(sim.hero.respawn > 0 ? '主角将在 ' + Math.ceil(sim.hero.respawn) + ' 秒后于据点核心重生' : '主角不在场上');
      return;
    }
    const rig = this.rig;
    this.commandCam.dist = rig.targetDist;
    this.commandCam.yaw = rig.targetYaw;
    this.commandCam.pitch = rig.targetPitch;
    this.commandCam.focus.copy(rig.targetFocus);
    const onFoot = sim.uKind[i] === UNIT_FOOT;
    this.heroYaw = rig.yaw;
    this.heroPitch = onFoot ? FOOT_PITCH : 0.42;
    this.heroDist = this.distFor(sim.uKind[i]);
    this.placing = -1;
    this.armedAttackMove = false;
    this.armedSilo = false;
    this.dragging = false;
    this.hud.hideRect();
    this.mode = onFoot ? 'foot' : 'vehicle';
    this.setMode(this.mode);
    this.say('点击画面锁定鼠标 · Tab 返回指挥');
  }

  private exitHero(): void {
    this.sim.releaseHero();
    this.leaveFirstPerson();
    this.mode = 'command';
    this.setMode('command');
    this.rig.target(this.commandCam.dist, this.commandCam.yaw, this.commandCam.pitch, this.commandCam.focus);
  }

  /**
   * Change what the keys mean. The action bits are per mode, so a key that is still down from the old mode
   * would read as a fresh press in the new one: E climbs into the machine and climbs straight back out.
   * What is held now counts as held there too.
   */
  private setMode(mode: Mode): void {
    this.devices.setMode(mode);
    this.edges.update(this.devices.heldBits());
  }

  /** The act is over: a won act goes straight to its screen (the ascent was its scene); a lost one shows the fall of the core first. */
  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    if (this.mode !== 'command') this.exitHero();
    if (this.sim.winner === 0) {
      this.showEnd();
      return;
    }
    this.say('据点核心被摧毁', LOSS_HOLD + 1);
    this.sfx.toll();
    this.endDelay = LOSS_HOLD;
  }

  /** Light the main well: the tide begins. The hero has to be standing at the well. */
  private lightWell(): void {
    const sim = this.sim;
    const b = sim.beasts;
    if (b.lit) {
      this.say(b.boss >= 0 ? '地脉井已经点燃：杀掉霜脊，引潮才会停' : '地脉井已经熄灭');
      return;
    }
    const i = sim.heroId;
    if (i < 0 || sim.uAlive[i] === 0) {
      this.say('指挥机甲已损毁，点不燃地脉井');
      return;
    }
    if (Math.hypot(sim.uX[i] - WELL_X, sim.uZ[i] - WELL_Z) > LIGHT_RANGE) {
      this.say('离地脉井太远：走到光圈里再按 L');
      return;
    }
    if (sim.blockaded()) {
      this.say('静井的封锁还在：说服他们，或者拆掉他们的核心');
      return;
    }
    if (!sim.canLightWell()) {
      this.say('还没准备好：先清剿一座晶巢，铸身突破到熔炉境');
      return;
    }
    if (!sim.lightWell(WELL_X, WELL_Z)) this.say('井里的霜脊已经不在了');
  }

  /**
   * Talk to the stronghold the hero is standing at: talk the keepers of the still well round, or buy
   * an alliance with 铁脊. The warlord only respects force, so there is nothing to say to him.
   */
  private talk(): void {
    const sim = this.sim;
    const team = sim.talkTarget();
    if (team === TEAM_STILL) {
      if (!sim.persuade()) this.say('岑寂不见你：先铸身突破到熔炉境');
      return;
    }
    if (team === TEAM_IRON) {
      if (!sim.ally()) this.say('祝寒要价 ' + ALLY_COST + ' 矿物：钱不够');
      return;
    }
    this.say('这里没有人可以谈：走到铁脊或静井的核心旁再按 C');
  }

  /** May the hero wake the base core now? The line has to have come to it, and the hero has to stand beside it. */
  private mayRepair(): boolean {
    return this.sim.guideStep === GUIDE_CORE && this.sim.canRepairCore();
  }

  /** Wake the base core: the hero has to keep standing beside it for a few seconds. */
  private repair(): void {
    if (this.sim.guideStep !== GUIDE_CORE) return;
    if (!this.sim.startRepair()) this.say('离据点核心太远：走到核心旁边再按 E');
  }

  /** True while the cutscene of the well has the camera. */
  get cinematic(): boolean {
    return this.cine.on || this.voyage.on;
  }

  /**
   * The end of the act: the ship lifts off from beside the base core, and the camera goes with it through
   * the cloud, out of the air, past the old station, through the 碎脊带 to the old gate, and the second act
   * is named. The simulation waits; one key ends it. Public so that the checks can play it on its own.
   */
  startVoyage(): void {
    const v = this.voyage;
    if (v.on) return;
    if (this.cine.on) this.endCine(true);
    if (this.mode !== 'command') this.exitHero();
    if (this.orbitView) this.toggleOrbit();
    const rig = this.rig;
    v.on = true;
    v.t = 0;
    v.line = -1;
    v.shot = -1;
    v.rang = false;
    v.title = false;
    v.saved.dist = rig.targetDist;
    v.saved.yaw = rig.targetYaw;
    v.saved.pitch = rig.targetPitch;
    v.saved.focus.copy(rig.targetFocus);
    this.firstPerson = false;
    rig.eye = false;
    this.placing = -1;
    this.armedAttackMove = false;
    this.armedDrop = false;
    this.armedSilo = false;
    this.dragging = false;
    const terrain = this.terrain;
    const ground = (x: number, z: number): number =>
      terrain.heightAt(Math.max(0, Math.min(MAP_SIZE, x + HALF)), Math.max(0, Math.min(MAP_SIZE, z + HALF)));
    v.plan = new VoyagePlan(this.findPad(this.focusTmp), LAUNCH_HEADING, GIANT_DIR, ground);
    this.view.voyage.place(v.plan);
    this.view.voyage.visible = true;
    this.hud.hideRect();
    this.hud.setCine(true, '');
  }

  /** Leave the end of the act, at its end or when the player skips it; then the act ends. */
  private endVoyage(): void {
    const v = this.voyage;
    if (!v.on) return;
    v.on = false;
    v.done = true;
    this.cineEndAt = performance.now();
    const rig = this.rig;
    rig.release();
    rig.set(v.saved.dist, v.saved.yaw, v.saved.pitch, v.saved.focus);
    this.view.voyage.visible = false;
    this.view.setDeep(false);
    this.hud.setVeil(0, false);
    this.hud.showTitle(false);
    this.hud.setCine(false, '');
    if (this.sim.winner >= 0) this.finish();
  }

  private updateVoyage(dt: number): void {
    const v = this.voyage;
    v.t += dt;
    if (v.t >= VOYAGE_TOTAL || !v.plan) {
      this.endVoyage();
      return;
    }
    const pose = v.plan.pose(v.t, v.pose);
    if (pose.shake > 0) {
      const t = v.t;
      pose.cam.x += Math.sin(t * 61.3) * pose.shake;
      pose.cam.y += Math.sin(t * 47.9 + 1.3) * pose.shake * 0.7;
      pose.cam.z += Math.sin(t * 53.1 + 2.1) * pose.shake;
    }
    this.rig.lookFrom(pose.cam, pose.look, pose.far);
    this.view.setDeep(pose.deep);
    this.view.voyage.update(pose, dt);
    this.hud.setVeil(pose.veil, pose.white);
    const line = lineAt(v.t);
    if (line !== v.line) {
      v.line = line;
      this.hud.setCine(true, line >= 0 ? VOYAGE_LINES[line][2] : '');
    }
    if (pose.shot !== v.shot) {
      v.shot = pose.shot;
      if (pose.shot === SHOT_LIFT) this.sfx.liftoff();
      else if (pose.shot === SHOT_WARP) this.sfx.warp();
    }
    if (!v.rang && pose.pulse >= 0) {
      v.rang = true;
      this.sfx.gate();
    }
    if (!v.title && v.t >= TITLE_AT) {
      v.title = true;
      this.hud.showTitle(true);
      this.sfx.title();
    }
  }

  /**
   * Where the ship stands at the end of the act: the nearest clear, level ground near the base core, in the
   * scene's coordinates. Without any, a spot straight out from the core along the launch heading.
   */
  private findPad(out: Vector3): Vector3 {
    const sim = this.sim;
    const terrain = this.terrain;
    const hq = sim.teams[0].hq;
    const hx = hq >= 0 ? sim.buildingX(hq) : HALF;
    const hz = hq >= 0 ? sim.buildingZ(hq) : HALF;
    const clear = (x: number, z: number): boolean => {
      const h0 = terrain.heightAt(x, z);
      for (let k = 0; k <= 16; k++) {
        const r = k === 0 ? 0 : k <= 8 ? PAD_CLEAR * 0.5 : PAD_CLEAR;
        const a = (k * Math.PI) / 4;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (px < CELL || pz < CELL || px > MAP_SIZE - CELL || pz > MAP_SIZE - CELL) return false;
        if (sim.grid.isBlockedAt(px, pz)) return false;
        if (Math.abs(terrain.heightAt(px, pz) - h0) > 3) return false;
      }
      return true;
    };
    for (let r = PAD_FROM; r <= PAD_UNTIL; r += 20) {
      for (let k = 0; k < 24; k++) {
        const a = LAUNCH_HEADING + (k * Math.PI * 2) / 24;
        const x = hx + Math.sin(a) * r;
        const z = hz + Math.cos(a) * r;
        if (clear(x, z)) return out.set(x - HALF, terrain.heightAt(x, z), z - HALF);
      }
    }
    const x = Math.max(CELL, Math.min(MAP_SIZE - CELL, hx + Math.sin(LAUNCH_HEADING) * 120));
    const z = Math.max(CELL, Math.min(MAP_SIZE - CELL, hz + Math.cos(LAUNCH_HEADING) * 120));
    return out.set(x - HALF, terrain.heightAt(x, z), z - HALF);
  }

  /**
   * The main well is lit: the camera comes down to the well, climbs until the whole planet is in view while
   * the other eleven wells answer, and comes back to where it was. The simulation waits meanwhile, and
   * one key ends it at once.
   */
  private startCine(): void {
    const c = this.cine;
    if (c.on) return;
    const rig = this.rig;
    c.on = true;
    c.t = 0;
    c.line = -1;
    c.answers = 0;
    c.rose = false;
    c.saved.dist = rig.targetDist;
    c.saved.yaw = rig.targetYaw;
    c.saved.pitch = rig.targetPitch;
    c.saved.eye = this.firstPerson;
    c.saved.focus.copy(rig.targetFocus);
    c.well.set(WELL_X - HALF, this.terrain.heightAt(WELL_X, WELL_Z), WELL_Z - HALF);
    /* The eyes step back: from here the camera belongs to the scene. */
    this.firstPerson = false;
    rig.eye = false;
    this.placing = -1;
    this.armedAttackMove = false;
    this.armedDrop = false;
    this.armedSilo = false;
    this.dragging = false;
    this.hud.hideRect();
    this.hud.flash();
    this.hud.setCine(true, '');
  }

  /** Leave the cutscene: at its end, or at once when the player skips it. */
  private endCine(skip: boolean): void {
    const c = this.cine;
    if (!c.on) return;
    c.on = false;
    this.cineEndAt = performance.now();
    this.firstPerson = c.saved.eye;
    this.rig.eye = c.saved.eye;
    if (skip) this.rig.set(c.saved.dist, c.saved.yaw, c.saved.pitch, c.saved.focus);
    this.hud.setCine(false, '');
    this.say('地脉井点燃：荒野里的星兽正向光柱集结', 5);
  }

  private updateCine(dt: number): void {
    const c = this.cine;
    c.t += dt;
    const t = c.t;
    if (t >= CINE_TOTAL) {
      this.endCine(false);
      return;
    }
    const s = c.saved;
    const d0 = Math.log(CINE_WELL_DIST);
    const d1 = Math.log(CINE_ORBIT_DIST);
    const ds = Math.log(Math.max(ZOOM_MIN, s.dist));
    const away = CINE_HOLD + CINE_RISE + CINE_ORBIT;
    let dist: number;
    let pitch: number;
    let yaw: number;
    if (t < CINE_HOLD) {
      /* Down to the well, low enough to see the pillar leave the ground. */
      const a = smooth(t / CINE_HOLD);
      dist = Math.exp(ds + (d0 - ds) * a);
      pitch = s.pitch + (CINE_WELL_PITCH - s.pitch) * a;
      yaw = s.yaw + CINE_TURN * t;
      this.focusTmp.copy(s.focus).lerp(c.well, a);
    } else if (t < away) {
      /*
       * Up and out, at a steady pace in every scale. The point the camera looks at sinks toward the middle
       * of the planet as it draws away, which keeps the camera above the ground all the way up.
       */
      const u = smooth(Math.min(1, (t - CINE_HOLD) / CINE_RISE));
      dist = Math.exp(d0 + (d1 - d0) * u);
      pitch = CINE_WELL_PITCH + (CINE_ORBIT_PITCH - CINE_WELL_PITCH) * u;
      yaw = s.yaw + CINE_TURN * t;
      const k = (dist - CINE_WELL_DIST) / (CINE_ORBIT_DIST - CINE_WELL_DIST);
      this.focusTmp.copy(c.well).lerp(PLANET_MIDDLE, k);
    } else {
      /* And back down to where the player was. */
      const w = smooth(Math.min(1, (t - away) / CINE_FALL));
      dist = Math.exp(d1 + (ds - d1) * w);
      pitch = CINE_ORBIT_PITCH + (s.pitch - CINE_ORBIT_PITCH) * w;
      yaw = s.yaw + CINE_TURN * away * (1 - w);
      const k = Math.min(1, Math.max(0, (dist - s.dist) / (CINE_ORBIT_DIST - s.dist)));
      this.focusTmp.copy(s.focus).lerp(PLANET_MIDDLE, k);
    }
    this.rig.set(dist, yaw, pitch, this.focusTmp);

    let line = -1;
    for (let i = 0; i < CINE_LINES.length; i++) if (t >= CINE_LINES[i][0]) line = i;
    /* The last line has gone before the camera is back. */
    if (t >= CINE_TOTAL - 1) line = -1;
    if (line !== c.line) {
      c.line = line;
      this.hud.setCine(true, line >= 0 ? CINE_LINES[line][1] : '');
    }
    if (!c.rose && t >= CINE_HOLD) {
      c.rose = true;
      this.sfx.ascend();
    }
    if (t >= PILLAR_AT0) {
      const answers = Math.min(PILLAR_COUNT, Math.floor((t - PILLAR_AT0) / PILLAR_EVERY) + 1);
      if (answers > c.answers) {
        c.answers = answers;
        this.sfx.answer(answers);
      }
    }
  }

  /** Start over without the opening of the act; the address keeps every other option. */
  private skipIntro(): void {
    const params = new URLSearchParams(location.search);
    params.set('skip', '1');
    location.search = params.toString();
  }

  private say(text: string, seconds = 2.5): void {
    this.messageLeft = seconds;
    this.hud.notify(text, seconds);
  }

  // ------------------------------------------------------------------ selection and orders

  /** Bring the camera's matrices up to date so a screen point can be traced to the world. */
  private syncCamera(): void {
    this.rig.apply(this.view.nearCam);
    this.view.nearCam.updateMatrixWorld();
  }

  /** A world point in CSS pixels. False when it is behind the camera. */
  private toScreen(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
    const cam = this.view.nearCam;
    this.tmp.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (this.tmp.z > -1e-6) return false;
    this.tmp.applyMatrix4(cam.projectionMatrix);
    out.x = (this.tmp.x + 1) * 0.5 * this.width;
    out.y = (1 - this.tmp.y) * 0.5 * this.height;
    return true;
  }

  /** Where the middle of a unit is, in the world's coordinates: the ground it is over, plus how high it flies. */
  private unitY(i: number): number {
    const sim = this.sim;
    return this.terrain.heightAt(sim.uX[i], sim.uZ[i]) + sim.uAlt[i] + UNIT_DEFS[sim.uKind[i]].height * 0.5;
  }

  private pickUnit(px: number, py: number, team: number, maxPx: number): number {
    const sim = this.sim;
    let best = -1;
    let bestD = maxPx * maxPx;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 0) continue;
      /* With team -1, any side the player may send units at: the beasts, and a stronghold at war. */
      if (team < 0 ? !sim.hostile(0, sim.uTeam[i]) : sim.uTeam[i] !== team) continue;
      /* An enemy unit out of sight cannot be picked, and so cannot be singled out. */
      if (team !== 0 && !sim.isVisibleTo(0, sim.uX[i], sim.uZ[i])) continue;
      if (!this.toScreen(sim.uX[i] - HALF, this.unitY(i), sim.uZ[i] - HALF, this.screen)) continue;
      const dx = this.screen.x - px;
      const dy = this.screen.y - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

/**
   * The building under the pointer in the command view gets a larger badge and its name; holding Alt puts
   * the name over every building in sight. The pick is made a few times a second, the names placed every frame.
   */
  private markBuildings(dt: number): void {
    const sim = this.sim;
    const d = this.devices;
    this.hoverLeft -= dt;
    if (this.hoverLeft <= 0) {
      this.hoverLeft = HOVER_EVERY;
      const free = this.mode === 'command' && d.pointerOnCanvas && !this.dragging && this.placing < 0 && !this.orbitView;
      this.hoverB = free ? this.pickAnyBuilding(d.pointerX, d.pointerY, PICK_PX + 12) : -1;
    }
    if (this.hoverB >= 0 && sim.bAlive[this.hoverB] !== 1) this.hoverB = -1;
    this.view.setBadgeFocus(this.hoverB >= 0 ? this.hoverB : this.selBuilding);
    const all = d.isKeyDown('AltLeft') && !this.firstPerson && !this.orbitView;
    let n = 0;
    if (all || this.hoverB >= 0) {
      for (let k = 0; k < sim.bHigh && n < LABEL_MAX; k++) {
        if (!all && k !== this.hoverB) continue;
        if (sim.bAlive[k] !== 1) continue;
        const x = sim.buildingX(k);
        const z = sim.buildingZ(k);
        const team = sim.bTeam[k];
        if (team !== 0 && !sim.isSeenBy(0, x, z)) continue;
        const kind = sim.bKind[k];
        const def = BUILDING_DEFS[kind];
        if (!this.toScreen(x - HALF, this.terrain.heightAt(x, z) + def.height + 3, z - HALF, this.screen)) continue;
        const sx = this.screen.x;
        const sy = this.screen.y;
        if (sx < -40 || sy < -40 || sx > this.width + 40 || sy > this.height + 40) continue;
        let text = def.label;
        if (team === TEAM_BEAST) text = def.label;
        else if (team !== 0) text = STRONGHOLD_NAMES[team] + ' · ' + def.label;
        if (sim.bProgress[k] < 1) text += ' · 建造中 ' + Math.floor(sim.bProgress[k] * 100) + '%';
        this.hud.setLabel(n++, sx, sy, text, kind, k === this.hoverB);
      }
    }
    this.hud.endLabels(n);
  }

  /** The building of any side nearest the pointer on screen, among those the player has seen; its index, or -1. */
  private pickAnyBuilding(px: number, py: number, maxPx: number): number {
    const sim = this.sim;
    let best = -1;
    let bestD = maxPx * maxPx;
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] === 0) continue;
      const x = sim.buildingX(k);
      const z = sim.buildingZ(k);
      if (sim.bTeam[k] !== 0 && !sim.isSeenBy(0, x, z)) continue;
      if (!this.toScreen(x - HALF, this.terrain.heightAt(x, z) + 4, z - HALF, this.screen)) continue;
      const dx = this.screen.x - px;
      const dy = this.screen.y - py;
      const dd = dx * dx + dy * dy;
      if (dd < bestD) {
        bestD = dd;
        best = k;
      }
    }
    return best;
  }
  private pickBuilding(px: number, py: number, team: number, maxPx: number): number {
    const sim = this.sim;
    let best = -1;
    let bestD = maxPx * maxPx;
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] === 0) continue;
      if (team < 0 ? !sim.hostile(0, sim.bTeam[k]) : sim.bTeam[k] !== team) continue;
      if (team !== 0 && !sim.isSeenBy(0, sim.buildingX(k), sim.buildingZ(k))) continue;
      const size = BUILDING_DEFS[sim.bKind[k]].size;
      const x = (sim.bCx[k] + size / 2) * CELL - HALF;
      const z = (sim.bCz[k] + size / 2) * CELL - HALF;
      if (!this.toScreen(x, 4, z, this.screen)) continue;
      const dx = this.screen.x - px;
      const dy = this.screen.y - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = BUILDING_ID_BASE + k;
      }
    }
    return best;
  }

  /** Where a screen point meets the ground; the answer is left in this.hit, in simulation coordinates. */
  private ground(px: number, py: number): boolean {
    this.syncCamera();
    const cam = this.view.nearCam;
    this.tmp.set((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1, 0.5).unproject(cam);
    const o = cam.position;
    if (!this.orbitView) {
      return this.terrain.raycast(o.x + HALF, o.y, o.z + HALF, this.tmp.x - o.x, this.tmp.y - o.y, this.tmp.z - o.z, this.hit);
    }
    /* From orbit the ground is 180 km down: meet the plane it lies in, and only where the battlefield is. */
    const dy = this.tmp.y - o.y;
    if (dy > -1e-9) return false;
    /* In an orbit arena the battle itself lies in the plane of the fleet. */
    const plane = this.sim.arena === ARENA_ORBIT ? ORBIT_ALT : 0;
    const t = (plane - o.y) / dy;
    this.hit.x = o.x + HALF + (this.tmp.x - o.x) * t;
    this.hit.z = o.z + HALF + (this.tmp.z - o.z) * t;
    this.hit.y = plane;
    return this.hit.x >= 0 && this.hit.z >= 0 && this.hit.x < MAP_SIZE && this.hit.z < MAP_SIZE;
  }

  /** Select every warship the player has in orbit. */
  private selectFleet(): void {
    const sim = this.sim;
    this.selection.length = 0;
    this.selBuilding = -1;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === 0 && UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT) this.selection.push(i);
    }
    if (this.selection.length === 0) this.say('轨道上没有战舰：先建轨道船坞');
    else this.say('已选中轨道舰队 ' + this.selection.length + ' 艘：右键地面目标轰炸');
  }

  /** Take the camera up to the fleet, or bring it back down to where it was. */
  private toggleOrbit(): void {
    if (this.mode !== 'command') return;
    if (this.sim.arena === ARENA_ORBIT) {
      this.say('轨道战场：滚轮缩放 · WASD 平移');
      return;
    }
    const sim = this.sim;
    const rig = this.rig;
    this.orbitView = !this.orbitView;
    if (this.orbitView) {
      this.groundCam.dist = rig.targetDist;
      this.groundCam.yaw = rig.targetYaw;
      this.groundCam.pitch = rig.targetPitch;
      this.groundCam.focus.copy(rig.targetFocus);
      let x = (sim.bCx[sim.teams[0].hq] + 2) * CELL;
      let z = (sim.bCz[sim.teams[0].hq] + 2) * CELL;
      const first = this.selection.find((i) => sim.uAlive[i] === 1 && UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT);
      if (first !== undefined) {
        x = sim.uX[first];
        z = sim.uZ[first];
      } else {
        for (let i = 0; i < sim.uHigh; i++) {
          if (sim.uAlive[i] === 1 && sim.uTeam[i] === 0 && UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT) {
            x = sim.uX[i];
            z = sim.uZ[i];
            break;
          }
        }
      }
      /* Low enough to keep the limb of the planet in frame: the fleet reads against the horizon, not a map. */
      rig.target(1800, rig.targetYaw, 0.15, this.focusTmp.set(x - HALF, ORBIT_ALT, z - HALF));
      this.say('轨道视图：滚轮缩放 · WASD 平移 · O 返回地面');
    } else {
      rig.target(this.groundCam.dist, this.groundCam.yaw, this.groundCam.pitch, this.groundCam.focus);
      this.say('返回地面');
    }
  }

  private selectAt(px: number, py: number, box: boolean): void {
    const sim = this.sim;
    this.selection.length = 0;
    this.selBuilding = -1;
    this.syncCamera();
    if (box) {
      const minX = Math.min(px, this.dragX0);
      const maxX = Math.max(px, this.dragX0);
      const minY = Math.min(py, this.dragY0);
      const maxY = Math.max(py, this.dragY0);
      for (let i = 0; i < sim.uHigh; i++) {
        if (sim.uAlive[i] === 0 || sim.uTeam[i] !== 0) continue;
        if (!this.toScreen(sim.uX[i] - HALF, this.unitY(i), sim.uZ[i] - HALF, this.screen)) continue;
        if (this.screen.x < minX || this.screen.x > maxX || this.screen.y < minY || this.screen.y > maxY) continue;
        this.selection.push(i);
      }
      return;
    }
    const u = this.pickUnit(px, py, 0, PICK_PX);
    if (u >= 0) {
      this.selection.push(u);
      return;
    }
    const b = this.pickBuilding(px, py, 0, PICK_PX + 12);
    this.selBuilding = b >= 0 ? b - BUILDING_ID_BASE : -1;
  }

  private orderAt(px: number, py: number, attackMove: boolean): void {
    const sim = this.sim;
    if (this.selection.length === 0) {
      /* With a building selected, an order sets where its new units gather. */
      if (this.selBuilding >= 0 && this.ground(px, py)) {
        sim.issue({ t: 'rally', team: 0, building: this.selBuilding, x: this.hit.x, z: this.hit.z });
      }
      return;
    }
    const ids = [...this.selection];
    if (!attackMove) {
      /* Any side the player may attack, not the warlord's alone: the beasts are the enemy of the act. */
      const target = this.pickUnit(px, py, -1, PICK_PX);
      const building = target >= 0 ? -1 : this.pickBuilding(px, py, -1, PICK_PX + 12);
      if (target >= 0 || building >= 0) {
        sim.issue({ t: 'attack', team: 0, ids, target: target >= 0 ? target : building });
        return;
      }
    }
    if (!this.ground(px, py)) return;
    sim.issue({ t: 'move', team: 0, ids, x: this.hit.x, z: this.hit.z, attack: attackMove });
  }

  private tryPlace(): void {
    if (!this.ghostOn || !this.ghost.ok) {
      this.say('这里不能建造');
      return;
    }
    this.sim.issue({ t: 'build', team: 0, kind: this.ghost.kind, cx: this.ghost.cx, cz: this.ghost.cz });
    /* Shift keeps the tool in hand so a row of buildings can be laid down. */
    if (!this.devices.isKeyDown('ShiftLeft')) this.placing = -1;
  }

  /** Take a building kind in hand, or put it down again; a kind the technology has not unlocked cannot be taken. */
  private chooseBuild(kind: number): void {
    if (!this.sim.coreOnline) {
      this.say('据点核心还在待机：走到核心旁边按 E 唤醒');
      return;
    }
    if (this.placing === kind) {
      this.placing = -1;
      return;
    }
    if (!this.sim.buildingUnlocked(0, kind)) {
      this.say('需要知识：' + TECH_INFO[BUILDING_DEFS[kind].tech].label);
      return;
    }
    this.placing = kind;
  }

  private research(id: number): void {
    const sim = this.sim;
    if (sim.research(0, id)) this.say('开始研究：' + TECH_INFO[id].label);
    else if (sim.teams[0].researching >= 0) this.say('已有一项研究在进行');
    else this.say('无法研习：缺科研所、算力中心、前置知识或资源');
  }

  /** Arm the air-drop: the next left click sends the selected drop mechs to that spot. */
  private armDrop(): void {
    if (this.armedDrop) {
      this.armedDrop = false;
      return;
    }
    const sim = this.sim;
    let n = 0;
    for (const id of this.selection) if (sim.uAlive[id] === 1 && UNIT_DEFS[sim.uKind[id]].drop > 0) n++;
    if (n === 0) {
      this.say('空投需要先选中空降机甲');
      return;
    }
    this.armedDrop = true;
    this.placing = -1;
    this.armedAttackMove = false;
    this.say('空投：左键指定已探索的位置 · 右键取消');
  }

  private dropAt(px: number, py: number): void {
    this.armedDrop = false;
    if (!this.ground(px, py)) return;
    const sim = this.sim;
    const ids: number[] = [];
    let cooling = 0;
    for (const id of this.selection) {
      if (sim.uAlive[id] !== 1 || sim.uTeam[id] !== 0 || UNIT_DEFS[sim.uKind[id]].drop <= 0) continue;
      if (sim.uDropCd[id] > 0) cooling++;
      else ids.push(id);
    }
    if (ids.length === 0) {
      this.say(cooling > 0 ? '空投冷却中' : '选中的单位不能空投');
      return;
    }
    if (!sim.isSeenBy(0, this.hit.x, this.hit.z)) {
      this.say('只能空投到已经探索过的位置');
      return;
    }
    sim.issue({ t: 'drop', team: 0, ids, x: this.hit.x, z: this.hit.z });
    this.say('空投 ' + ids.length + ' 台');
  }

  /** Arm the missile silo: the next left click is where its missile falls. */
  private armSilo(): void {
    if (this.armedSilo) {
      this.armedSilo = false;
      return;
    }
    const sim = this.sim;
    const left = sim.siloLeft(0);
    if (left < 0) {
      this.say('需要导弹发射井');
      return;
    }
    if (sim.siloReady(0) < 0) {
      this.say('发射井充能中：还剩 ' + Math.ceil(left) + ' 秒');
      return;
    }
    this.armedSilo = true;
    this.placing = -1;
    this.armedAttackMove = false;
    this.armedDrop = false;
    this.say('战略打击：左键指定已探索的位置 · 右键取消');
  }

  private siloAt(px: number, py: number): void {
    this.armedSilo = false;
    if (!this.ground(px, py)) return;
    const sim = this.sim;
    if (sim.siloReady(0) < 0) {
      this.say('发射井充能中');
      return;
    }
    if (!sim.isSeenBy(0, this.hit.x, this.hit.z)) {
      this.say('只能打击已探索的位置');
      return;
    }
    sim.issue({ t: 'silo', team: 0, x: this.hit.x, z: this.hit.z });
  }

  /** The master of the tide changes its fight (sim EV_BOSS): say what the player has to do about it. */
  private tellBoss(what: number, x: number, z: number, d: number): void {
    if (what === BOSS_PHASE) {
      this.hud.flash();
      this.say('霜脊披上冰甲，从井里召出护卫 · ' + ICE_TIME + ' 秒内伤害大减，先清护卫', 5);
      return;
    }
    if (what === BOSS_THAW) {
      this.say('冰甲碎裂 · 全力进攻霜脊', 3);
      return;
    }
    if (what !== BOSS_WARN) return;
    /* Only a burst gathering under the hero is worth a line: the ring on the ground says the rest. */
    const sim = this.sim;
    const i = sim.heroId;
    if (i >= 0 && sim.uAlive[i] === 1 && Math.hypot(sim.uX[i] - x, sim.uZ[i] - z) < d + 10) this.say('霜爆！离开冰圈', 2.5);
  }

  /** The hero fell, got up again, or carries on in the machine by remote. */
  private tellHero(what: number, x: number, z: number, dropped: number): void {
    if (what === HERO_REMOTE) {
      if (this.mode === 'foot') {
        this.mode = 'vehicle';
        this.setMode('vehicle');
        this.heroDist = this.distFor(this.sim.uKind[this.sim.heroId]);
        this.heroPitch = 0.42;
        this.leaveFirstPerson();
      }
      this.say('驾驶员阵亡，指挥机甲改为远程操控', 4);
      return;
    }
    if (what === HERO_DOWN) {
      this.heroWasOut = this.mode !== 'command';
      if (this.mode !== 'command') this.exitHero();
      this.jumpTo(x, z);
      this.sfx.toll();
      this.hud.setDownNote(dropped > 0 ? '身上的 ' + dropped + ' 具星骸散落在倒下的地方，回去还能捡回' : '据点核心在，主角就能再站起来');
      this.say('主角阵亡 · ' + RESPAWN_TIME + ' 秒后在据点核心重生' + (dropped > 0 ? ' · 身上的 ' + dropped + ' 具星骸散落在原地' : ''), 6);
      return;
    }
    /* Up again: the camera goes to the core, and a player who was out in the field is put back there. */
    this.jumpTo(x, z);
    this.sfx.chime();
    if (this.heroWasOut && !this.cinematic) this.enterHero();
    this.say('主角在据点核心重生' + (this.heroWasOut ? '' : ' · Tab 亲自上阵'), 4);
  }

  /** Tell the player what the simulation has just announced for their side. */
  private watchEvents(): void {
    const ev = this.sim.ev;
    for (let e = 0; e < ev.count; e++) {
      if (ev.type[e] === EV_GUIDE) {
        const step = ev.a[e];
        if (step < GUIDE_COUNT) this.say('新任务：' + GUIDE_STEPS[step].part + ' · ' + GUIDE_STEPS[step].title, 4);
        continue;
      }
      if (ev.type[e] === EV_CORE_ONLINE) {
        this.say('据点核心已上线：蓝图、建造与训练恢复', 5);
        continue;
      }
      if (ev.type[e] === EV_REALM) {
        this.say('铸身突破：' + REALM_NAMES[ev.a[e]] + '境', 4);
        continue;
      }
      if (ev.type[e] === EV_STAGE) {
        this.say('铸身精进：' + REALM_NAMES[ev.a[e]] + STAGE_NAMES[ev.b[e]] + '重', 2.5);
        continue;
      }
      if (ev.type[e] === EV_SMELT) {
        this.say('熔炼 +' + Math.round(ev.d[e]) + ' 进化点', 2);
        continue;
      }
      if (ev.type[e] === EV_OBJECTIVE) {
        this.say('目标完成：' + OBJECTIVES[ev.a[e]].label, 4);
        continue;
      }
      if (ev.type[e] === EV_WAR) {
        this.say(ev.a[e] === 0 ? '你向' + STRONGHOLD_NAMES[ev.b[e]] + '开战了：它会还手' : STRONGHOLD_NAMES[ev.a[e]] + '向你开战了', 4);
        continue;
      }
      if (ev.type[e] === EV_ABSORB) {
        this.say(STRONGHOLD_NAMES[ev.a[e]] + '已收编：' + ev.b[e] + ' 名部下与全部设施归入灰砧', 6);
        continue;
      }
      if (ev.type[e] === EV_PERSUADE) {
        this.say('岑寂让开了路：静井不再阻拦点燃地脉井', 6);
        continue;
      }
      if (ev.type[e] === EV_ALLY) {
        this.say('祝寒收了矿物：铁脊结盟，点燃主井时援军会赶到', 6);
        continue;
      }
      if (ev.type[e] === EV_WELL_LIT) {
        if (this.hasCutscenes) this.startCine();
        else this.say('地脉井点燃：荒野里的星兽正向光柱集结', 5);
        continue;
      }
      if (ev.type[e] === EV_TIDE_WAVE) {
        this.say('引潮第 ' + ev.a[e] + ' 波从荒野涌来', 3.5);
        continue;
      }
      if (ev.type[e] === EV_BOSS) {
        this.tellBoss(ev.a[e], ev.b[e], ev.c[e], ev.d[e]);
        continue;
      }
      if (ev.type[e] === EV_TIDE_END) {
        this.say('霜脊已死：潮汐退去，共 ' + ev.a[e] + ' 波', 5);
        continue;
      }
      if (ev.type[e] === EV_SILO) {
        this.say((ev.d[e] === 0 ? '导弹发射' : '警报：敌方导弹来袭') + ' · ' + ev.c[e] + ' 秒后落地', 4);
        continue;
      }
      if (ev.type[e] === EV_ENCOUNTER) {
        this.tellEncounter(ev.a[e], ev.b[e], ev.e[e], ev.f[e]);
        continue;
      }
      if (ev.type[e] === EV_WARBAND) {
        this.tellWarband(ev.a[e], ev.b[e], ev.c[e], ev.d[e], ev.e[e], ev.f[e]);
        continue;
      }
      if (ev.type[e] === EV_HERO) {
        this.tellHero(ev.a[e], ev.b[e], ev.c[e], ev.d[e]);
        continue;
      }
      if (ev.type[e] === EV_WEATHER) {
        const kind = ev.a[e];
        if (!this.cinematic) this.hud.region(WEATHER_NAMES[kind], WEATHER_LINES[kind], WEATHER_NOTES[kind]);
        if (kind === WEATHER_STORM) this.sfx.gust();
        else if (kind === WEATHER_AURORA) this.sfx.shimmer();
        continue;
      }
      if (ev.type[e] !== EV_TECH || ev.a[e] !== 0) continue;
      const id = ev.b[e];
      this.say('知识已掌握：' + TECH_INFO[id].label + ' — ' + TECH_INFO[id].unlocks, 4);
    }
  }

  /** Tell the player how the wild fights back (sim EV_WARBAND): a raid on the base, and an ambush the player walked into. */
  private tellWarband(what: number, x: number, z: number, count: number, code: number, tier: number): void {
    const sim = this.sim;
    const target = sim.warbands.target;
    const name = target >= 0 && sim.bAlive[target] === 1 ? BUILDING_DEFS[sim.bKind[target]].label : '基地';
    if (what === WB_EV_RAID) {
      if (!this.cinematic) this.hud.region(RAID_NAME, raidLine(name), raidNote(code, tier));
      this.say('夜袭：' + count + ' 只星兽从两个方向逼近' + name, 5);
    } else if (what === WB_EV_RETARGET) {
      this.say('夜袭的星兽转向下一个目标：' + name, 3.5);
    } else if (what === WB_EV_REPELLED) {
      this.say('夜袭被打退：' + count + ' 只星兽有来无回', 5);
    } else if (what === WB_EV_WITHDRAW) {
      this.say('天快亮了：' + count + ' 只夜袭的星兽退回荒野', 4);
    } else if (what === WB_EV_AMBUSH && sim.fog[0].isVisible(x, z)) {
      this.say('伏击！雪下钻出 ' + count + ' 只星兽', 3.5);
    }
  }

  /**
   * Now and then: has the hero come to sense an ambush under the snow? Said once each time it goes from
   * sensing none to sensing some.
   */
  private watchLurkers(): void {
    const sim = this.sim;
    if (sim.step % 30 !== 0) return;
    let n = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === TEAM_BEAST && sim.beasts.role[i] === BEAST_LURK && !sim.hiddenFrom(i, 0) && sim.fog[0].isVisible(sim.uX[i], sim.uZ[i])) n++;
    }
    if (n > 0 && this.sensedLurkers === 0) this.say('星核感知：前方雪下埋伏着 ' + n + ' 只星兽', 4);
    this.sensedLurkers = n;
  }

  /** Tell the player how an encounter in the wild is going (sim EV_ENCOUNTER); `count` and `extra` are its last two numbers. */
  private tellEncounter(kind: number, what: number, count: number, extra: number): void {
    if (what === ENC_EV_ANNOUNCE) {
      if (!this.cinematic) this.hud.region(ENC_NAMES[kind], ENC_LINES[kind], ENC_NOTES[kind]);
      return;
    }
    if (what === ENC_EV_STIR) {
      this.say('拆解声惊动了星兽：' + count + ' 只正朝残骸赶来', 4);
      return;
    }
    let line = '';
    if (what === ENC_EV_ARRIVE) {
      if (kind === ENC_METEOR) line = '陨石落地：去坑里拾取星陨晶';
      else if (kind === ENC_STAMPEDE) line = '兽群冲进了冰原：' + count + ' 只星兽';
      else if (kind === ENC_WRECK) line = '残骸坠地：派部队过去拆解';
    } else if (what === ENC_EV_DONE) {
      if (kind === ENC_METEOR) line = '拾取星陨晶：稀有元素 +' + METEOR_RARE + '、矿物 +' + METEOR_MINERALS;
      else if (kind === ENC_STAMPEDE) line = '兽群过境：倒下 ' + count + ' 只，' + extra + ' 只离开';
      else if (kind === ENC_RUIN) line = '信号解读完毕：旧时代遗物留在了遗迹里';
      else if (kind === ENC_WRECK) line = '残骸拆解完毕：矿物 +' + WRECK_MINERALS + '、稀有元素 +' + WRECK_RARE;
    } else if (what === ENC_EV_FAILED) {
      if (kind === ENC_METEOR) line = '星陨晶冷却碎散了';
      else if (kind === ENC_RUIN) line = '遗迹信号熄灭了';
      else if (kind === ENC_WRECK) line = '残骸被风雪埋没了';
    }
    if (line) this.say(line, 4);
  }

  /**
   * Turn this step's events into sound. What is far from where the camera looks is not heard, and the
   * effects limit themselves, so a battle of hundreds stays a battle and does not become a wall of noise.
   */
  private listen(): void {
    const ev = this.sim.ev;
    const f = this.rig.viewFocus;
    const reach = this.rig.viewDist * 1.6 + 400;
    const fx = f.x + HALF;
    const fz = f.z + HALF;
    for (let e = 0; e < ev.count; e++) {
      const type = ev.type[e];
      const near = 1 - Math.hypot(ev.a[e] - fx, ev.b[e] - fz) / reach;
      switch (type) {
        case EV_SHOT:
        case EV_SHOT_UP:
        case EV_SHOT_DOWN:
        case EV_SHOT_AIR:
          this.sfx.shot('kinetic', near);
          break;
        case EV_ORBIT_SHOT:
          this.sfx.shot('explosive', near);
          this.sfx.boom(0.6, near);
          break;
        case EV_UNIT_DIED:
          this.sfx.boom(0.2, near);
          break;
        case EV_BUILDING_DIED:
          this.sfx.boom(0.9, near);
          break;
        case EV_STRIKE:
          this.sfx.boom(1, near);
          break;
        case EV_SILO:
          this.sfx.horn();
          break;
        case EV_SMELT:
        case EV_STORE:
          this.sfx.smelt();
          break;
        case EV_STAGE:
        case EV_REALM:
          this.sfx.surge();
          break;
        case EV_OBJECTIVE:
          this.sfx.chime();
          break;
        case EV_TIDE_WAVE:
          this.sfx.horn();
          break;
        case EV_BOSS: {
          const what = ev.a[e];
          const close = 1 - Math.hypot(ev.b[e] - fx, ev.c[e] - fz) / reach;
          if (what === BOSS_PHASE) this.sfx.roar();
          else if (what === BOSS_WARN) this.sfx.frost(close);
          else if (what === BOSS_NOVA) this.sfx.shatter(close);
          else if (what === BOSS_THAW) this.sfx.shatter(close * 0.6);
          break;
        }
        case EV_WELL_LIT:
          this.sfx.ignite();
          break;
        case EV_WAR:
        case EV_ABSORB:
        case EV_ALLY:
          this.sfx.toll();
          break;
        case EV_PERSUADE:
          this.sfx.chime();
          break;
        case EV_WARBAND: {
          const what = ev.a[e];
          if (what === WB_EV_RAID) this.sfx.warcry();
          else if (what === WB_EV_REPELLED) this.sfx.chime();
          else if (what === WB_EV_AMBUSH) this.sfx.snarl(1 - Math.hypot(ev.b[e] - fx, ev.c[e] - fz) / reach);
          break;
        }
        case EV_ENCOUNTER: {
          const what = ev.b[e];
          if (what === ENC_EV_ANNOUNCE) {
            if (ev.a[e] === ENC_RUIN) this.sfx.shimmer();
            else this.sfx.alarm();
          } else if (what === ENC_EV_ARRIVE) {
            if (ev.a[e] === ENC_STAMPEDE) this.sfx.horn();
            else this.sfx.impact(1 - Math.hypot(ev.c[e] - fx, ev.d[e] - fz) / reach);
          } else if (what === ENC_EV_DONE) {
            this.sfx.chime();
          } else if (what === ENC_EV_STIR) {
            this.sfx.horn();
          }
          break;
        }
        default:
          if (type === EV_TECH && ev.a[e] === 0) this.sfx.chime();
      }
    }
  }

  /** Cast an art where the pointer meets the ground. */
  private cast(id: number): void {
    const sim = this.sim;
    let x = 0;
    let z = 0;
    if (this.ground(this.devices.pointerX, this.devices.pointerY)) {
      x = this.hit.x;
      z = this.hit.z;
    } else {
      const i = sim.heroId;
      x = i >= 0 ? sim.uX[i] : 0;
      z = i >= 0 ? sim.uZ[i] : 0;
    }
    if (sim.castSkill(id, x, z)) return;
    const h = sim.hero;
    if (h.skills[id] === 0) this.say('还没学会这项星术');
    else if (h.skillCd[id] > 0) this.say('星术冷却中');
    else this.say('现在放不了');
  }

  private smelt(): void {
    if (this.sim.startSmelt()) this.sfx.smeltStart();
    else this.say('身边没有可以熔炼的星骸');
  }

  /** Take the husks at the hero's feet into its store: they are what a breakthrough is paid with. */
  private stash(): void {
    const n = this.sim.storeHusks();
    this.say(n > 0 ? '入库：' + n + ' 具星骸，突破时要用' : '身边没有可以入库的星骸');
  }

  private learn(id: number): void {
    if (!this.sim.learnSkill(id)) this.say('学不了：境界不够、进化点不足，或已经满级');
  }

  private breakthrough(): void {
    if (!this.sim.breakthrough()) this.say('还不能突破：最后一重没满，或星骸不够');
  }

  private train(kind: number): void {
    if (this.selBuilding < 0) return;
    if (!this.sim.coreOnline) {
      this.say('据点核心还在待机：走到核心旁边按 E 唤醒');
      return;
    }
    if (!this.sim.train(this.selBuilding, kind, 0)) this.say('无法训练：资源不足或队列已满');
  }

  // ------------------------------------------------------------------ for the automated checks

  /** Where a world point lands on screen, in CSS pixels; false when it is behind the camera. */
  worldToScreen(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
    this.syncCamera();
    return this.toScreen(x, y, z, out);
  }

  /** The same for a unit of the simulation, by id. */
  unitToScreen(id: number, out: { x: number; y: number }): boolean {
    if (id < 0 || id >= this.sim.uHigh || this.sim.uAlive[id] === 0) return false;
    this.syncCamera();
    return this.toScreen(this.sim.uX[id] - HALF, this.unitY(id), this.sim.uZ[id] - HALF, out);
  }

  /** The same for a building, by index. */
  buildingToScreen(k: number, out: { x: number; y: number }): boolean {
    if (k < 0 || k >= this.sim.bHigh || this.sim.bAlive[k] === 0) return false;
    this.syncCamera();
    const size = BUILDING_DEFS[this.sim.bKind[k]].size;
    return this.toScreen((this.sim.bCx[k] + size / 2) * CELL - HALF, 4, (this.sim.bCz[k] + size / 2) * CELL - HALF, out);
  }

  // ------------------------------------------------------------------ save and load

  /** Quick save (F5): slot 1. */
  async save(): Promise<void> {
    await this.saveSlot(1);
  }

  /** Quick load (F9): slot 1. */
  async load(): Promise<void> {
    await this.loadSlot(1);
  }

  /** Write the battle to a slot; 0 is the automatic save. False when the store would not take it. */
  async saveSlot(slot: number): Promise<boolean> {
    const rig = this.rig;
    const data: SaveData = {
      v: 1,
      snap: this.sim.snapshot(),
      mech: this.mechId,
      cam: { dist: rig.targetDist, yaw: rig.targetYaw, pitch: rig.targetPitch, fx: rig.targetFocus.x, fz: rig.targetFocus.z },
      ai: this.ai.map((a) => a.pack()),
    };
    const meta: SaveMeta = { at: Date.now(), step: this.sim.step, detail: this.saveDetail() };
    const key = slotKey(slot);
    try {
      await this.store.set(key, JSON.stringify(data));
      await this.store.set(key + META, JSON.stringify(meta));
    } catch (err) {
      this.say('存档失败：' + (err instanceof Error ? err.message : String(err)));
      return false;
    }
    if (slot === 0) this.menu.toast('已自动存档');
    else if (this.menu.open) this.menu.toast('已存档到槽位 ' + slot);
    else this.say(slot === 1 ? '已存档' : '已存档到槽位 ' + slot);
    return true;
  }

  async loadSlot(slot: number): Promise<void> {
    const raw = await this.store.get(slotKey(slot));
    if (!raw) {
      this.say('没有存档');
      return;
    }
    let data: SaveData;
    try {
      data = JSON.parse(raw) as SaveData;
      if (data.v !== 1) throw new Error('存档版本不符');
      if (data.snap.seed !== this.sim.seed) {
        throw new Error('这份存档来自另一张地图（种子 ' + data.snap.seed + '），当前地图的种子是 ' + this.sim.seed);
      }
      this.sim.restore(data.snap);
      if (data.snap.version < 11 && typeof data.mech === 'number') this.sim.hero.mech = data.mech;
      /* The opponents go on from what they remembered when the save was written. */
      for (let i = 0; i < this.ai.length; i++) this.ai[i].unpack(data.ai?.[i] ?? []);
    } catch (err) {
      this.say('读档失败：' + (err instanceof Error ? err.message : String(err)));
      return;
    }
    if (this.cine.on) this.endCine(true);
    if (this.voyage.on) this.endVoyage();
    /* A save from before the end of the act plays the end again when it is won again. */
    this.voyage.done = false;
    this.ended = false;
    this.endDelay = 0;
    this.titleOn = false;
    this.menu.close();
    this.hud.setAway(false);
    this.hud.setPaused(false);
    this.pausedBy = 'none';
    if (this.mode !== 'command') this.exitHero();
    this.cancel();
    this.rig.target(data.cam.dist, data.cam.yaw, data.cam.pitch, this.focusTmp.set(data.cam.fx, 0, data.cam.fz));
    this.rig.snap();
    this.view.settle(this.sim.beasts.lit && this.sim.beasts.boss >= 0);
    this.loop.paused = false;
    this.messageLeft = 0;
    this.hud.clearNotices();
    this.flushInput();
    this.say(slot === 0 ? '已读取自动存档' : '已读档');
  }

  /** What a save says about where it stands: the passage and step of the act, and the hero's realm. */
  private saveDetail(): string {
    const g = this.sim.guideStep;
    const where = g < GUIDE_COUNT ? GUIDE_STEPS[g].part + ' · ' + GUIDE_STEPS[g].title : '第一幕完成';
    return where + ' · ' + REALM_NAMES[this.sim.hero.realm] + '境';
  }

  /** Every slot as the menus list it, the automatic one first. */
  private async slotList(): Promise<SlotInfo[]> {
    const out: SlotInfo[] = [];
    for (let slot = 0; slot <= SLOT_COUNT; slot++) {
      const key = slotKey(slot);
      const meta = await this.readMeta(key);
      if (meta) {
        out.push({ slot, empty: false, when: dateOf(meta.at), detail: meta.detail + ' · ' + clockOf(meta.step) });
        continue;
      }
      /* A quick save from before saves were dated: there, but nothing to say about it without reading all of it. */
      const there = slot === 1 && (await this.store.get(key)) !== null;
      out.push({ slot, empty: !there, when: '', detail: there ? '较早的存档' : '' });
    }
    return out;
  }

  /** The slot written last, or -1 when there is none. */
  private async latestSlot(): Promise<number> {
    let best = -1;
    let bestAt = -1;
    for (let slot = 0; slot <= SLOT_COUNT; slot++) {
      const meta = await this.readMeta(slotKey(slot));
      if (meta && meta.at > bestAt) {
        best = slot;
        bestAt = meta.at;
      }
    }
    if (best < 0 && (await this.store.get(slotKey(1))) !== null) best = 1;
    return best;
  }

  private async readMeta(key: string): Promise<SaveMeta | null> {
    try {
      const raw = await this.store.get(key + META);
      if (!raw) return null;
      const m = JSON.parse(raw) as SaveMeta;
      return typeof m.at === 'number' && typeof m.step === 'number' && typeof m.detail === 'string' ? m : null;
    } catch {
      return null;
    }
  }

  // ------------------------------------------------------------------ the screens around the game

  /** The title: the world drawn behind it, the simulation held at its first step, the camera slowly going round. */
  private openTitle(): void {
    this.titleOn = true;
    this.loop.paused = true;
    this.pausedBy = 'menu';
    this.hud.setAway(true);
    this.rig.target(TITLE_DIST, this.rig.targetYaw - 0.6, TITLE_PITCH, this.focusTmp.copy(this.rig.targetFocus));
    this.rig.snap();
    this.sfx.music('calm');
    this.menu.showTitle(false);
    void this.latestSlot().then((slot) => {
      if (this.titleOn && this.menu.screen === 'title') this.menu.showTitle(slot >= 0);
    });
  }

  /** From the title into the act: the camera glides down to where the act opens. */
  private play(): void {
    this.titleOn = false;
    const c = this.commandCam;
    this.rig.target(c.dist, c.yaw, c.pitch, c.focus);
    this.resume();
  }

  private async carryOn(): Promise<void> {
    const slot = await this.latestSlot();
    if (slot >= 0) await this.loadSlot(slot);
    else this.play();
  }

  /** Back to the game from a menu or from the tactical pause. */
  private resume(): void {
    this.menu.close();
    this.hud.setAway(false);
    this.hud.setPaused(false);
    this.pausedBy = 'none';
    this.loop.paused = this.hold;
    this.flushInput();
  }

  private openPause(): void {
    if (this.cinematic || this.endDelay > 0 || this.titleOn) return;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.pausedBy = 'menu';
    this.loop.paused = true;
    this.hud.setPaused(false);
    this.hud.setAway(true);
    const g = this.sim.guideStep;
    let done = 0;
    for (let o = 0; o < OBJ_COUNT; o++) if (this.sim.obj[o] === 1) done++;
    this.menu.showPause({
      quest: g < GUIDE_COUNT ? GUIDE_STEPS[g].part + ' · ' + GUIDE_STEPS[g].title : '第一幕 · 夺回 · 已完成',
      time: '游戏时间 ' + clockOf(this.sim.step) + ' · 本幕目标 ' + done + ' / ' + OBJ_COUNT,
    });
  }

  private tacticalPause(): void {
    this.pausedBy = 'tactical';
    this.loop.paused = true;
    this.hud.setPaused(true);
  }

  /**
   * While the loop is paused by the player no step runs, so nothing reads the keys: the frame does it
   * here, for the few keys that mean something now. Whatever else was pressed is dropped, not saved up
   * for the first step after.
   */
  private pausedKeys(): void {
    const keys = this.devices.pressedKeys;
    for (let k = 0; k < keys.length; k++) {
      const code = keys[k];
      if (this.pausedBy === 'tactical') {
        if (code === 'KeyP') this.resume();
        else if (code === 'Escape') this.openPause();
      } else if (code === 'Escape') {
        this.menu.back();
      }
      if (this.pausedBy === 'none') return;
    }
    keys.length = 0;
  }

  /** Drop what the devices gathered while the game was not reading them, and take the keys held now as held. */
  private flushInput(): void {
    this.devices.sample(DT);
    this.edges.update(this.devices.heldBits());
  }

  /** The screen at the end of the act, won or lost, over the paused game. */
  private showEnd(): void {
    this.loop.paused = true;
    this.pausedBy = 'menu';
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.hud.setAway(true);
    this.hud.setPaused(false);
    const won = this.sim.winner === 0;
    const rows = this.endRows();
    this.menu.showEnd({ won, rows, canLoad: false });
    if (won) return;
    void this.readMeta(AUTO_KEY).then((m) => {
      if (m && this.menu.screen === 'end') this.menu.showEnd({ won, rows, canLoad: true });
    });
  }

  private endRows(): Array<[string, string]> {
    const sim = this.sim;
    const h = sim.hero;
    let done = 0;
    for (let o = 0; o < OBJ_COUNT; o++) if (sim.obj[o] === 1) done++;
    return [
      ['用时', clockOf(sim.step)],
      ['本幕目标', done + ' / ' + OBJ_COUNT],
      ['击杀星兽', String(sim.kills)],
      ['清剿晶巢', String(sim.beasts.nestsRazed)],
      ['熔炼星骸', String(sim.smelted)],
      ['铸身', REALM_NAMES[h.realm] + '境 · ' + STAGE_NAMES[h.stage] + '重'],
      ['建起设施', String(sim.built)],
      ['训练部下', String(sim.trained)],
      ['引潮增援', sim.beasts.lit ? sim.beasts.wave + ' 波' : '主井未点燃'],
      ['主角倒下', h.falls + ' 次'],
    ];
  }

  private restart(): void {
    try {
      sessionStorage.setItem(FRESH_KEY, '1');
    } catch {
      /* Without the flag the page opens on the title, one click from the same place. */
    }
    location.reload();
  }

  private toTitle(): void {
    location.reload();
  }
  // ------------------------------------------------------------------ one frame

  private render(_alpha: number, dt: number): void {
    const sim = this.sim;
    if (this.pausedBy !== 'none') this.pausedKeys();
    this.commandCamera(dt);
    if (this.titleOn) this.rig.target(this.rig.targetDist, this.rig.targetYaw + dt * TITLE_TURN, this.rig.targetPitch);
    if (this.endDelay > 0) {
      this.endDelay -= dt;
      if (this.endDelay <= 0) this.showEnd();
    }
    if (this.voyage.on) {
      this.updateVoyage(dt);
    } else if (this.cine.on) {
      this.updateCine(dt);
    } else {
      if (this.mode !== 'command') {
        const i = sim.heroId;
        if (i >= 0 && sim.uAlive[i] === 1) {
          const h = UNIT_DEFS[sim.uKind[i]].height;
          const lift = jumpHeight(sim.hero.air) + sim.hero.soar;
          if (sim.uKind[i] === UNIT_FOOT && !this.firstPerson) {
            /* Behind a body on foot the camera looks past its right shoulder, and rises with a jump. */
            const sx = -Math.cos(this.heroYaw) * SHOULDER;
            const sz = Math.sin(this.heroYaw) * SHOULDER;
            const fx = sim.uX[i] - HALF + sx;
            const fz = sim.uZ[i] - HALF + sz;
            const fy = this.terrain.heightAt(sim.uX[i], sim.uZ[i]) + h * FOOT_AIM + lift;
            /* This close the ground behind the walker can rise into the lens: tilt up until it clears. */
            let pitch = this.heroPitch;
            for (let k = 0; k < 3; k++) {
              const cp = Math.cos(pitch);
              const need = this.terrain.heightAt(fx - Math.sin(this.heroYaw) * cp * this.heroDist + HALF, fz - Math.cos(this.heroYaw) * cp * this.heroDist + HALF) + FOOT_CLEAR - fy;
              if (need <= Math.sin(pitch) * this.heroDist) break;
              pitch = Math.min(1.4, Math.asin(Math.min(1, need / this.heroDist)));
            }
            this.rig.target(this.heroDist, this.heroYaw, pitch, this.focusTmp.set(fx, fy, fz));
          } else {
            this.rig.target(this.heroDist, this.heroYaw, this.heroPitch, this.focusTmp.set(sim.uX[i] - HALF, this.terrain.heightAt(sim.uX[i], sim.uZ[i]) + h * 0.6 + sim.uAlt[i] + lift, sim.uZ[i] - HALF));
          }
        }
      }
      if (this.firstPerson) this.updateEye(dt);
      /* The camera looks at the ground it is over, not at sea level; from orbit it looks at the fleet. In the field it looks at the machine. */
      const tf = this.rig.targetFocus;
      if (this.orbitView) tf.y = ORBIT_ALT;
      else if (this.mode === 'command') tf.y = this.terrain.heightAt(tf.x + HALF, tf.z + HALF);
    }
    const ek = this.rig.eyeK;
    this.view.setFov(this.voyage.on ? this.voyage.pose.fov : FOV_RIG + (FOV_EYE - FOV_RIG) * ek * ek * (3 - 2 * ek));
    this.rig.update(dt);
    this.updateGhost();
    if (this.dragging) this.hud.showRect(this.dragX0, this.dragY0, this.devices.pointerX, this.devices.pointerY);
    /* The body whose eyes the camera is behind is not drawn, once the camera is nearly inside it. */
    const hidden = this.firstPerson && this.rig.eyeK > 0.5 ? sim.heroId : -1;
    this.view.update(sim, this.rig, this.selection, this.ghostOn ? this.ghost : null, dt, hidden);
    this.view.render(this.app.renderer, this.rig);
    if (!this.cine.on && !this.voyage.on) {
      this.takenN = 0;
      if (this.sim.arena === ARENA_GROUND) {
        this.markTarget();
        this.markEncounter();
      }
      this.markEdges();
      this.markBuildings(dt);
    } else {
      this.hud.endLabels(0);
      this.view.setBadgeFocus(-1);
      this.hud.setMarker(false, 0, 0, false, false, '', true);
      for (let k = 0; k < EDGE_COUNT; k++) this.hud.setEdge(k, false, 0, 0, 0, '');
    }
    this.drawHud(dt);
  }

  /**
   * The marker of the quest line: over what the line points at when it is in the frame, pinned to the
   * edge of the frame and pointing at it when it is not. With nothing to point at it marks the main
   * well. Every frame, because the camera moves every frame.
   */
  private markTarget(): void {
    const sim = this.sim;
    const b = sim.beasts;
    const goal = this.goal;
    const well = !goal.has;
    const tide = b.lit && b.boss >= 0;
    let x = WELL_X;
    let z = WELL_Z;
    let label = tide ? '引潮' : '地脉井';
    if (goal.has) {
      x = goal.x;
      z = goal.z;
      label = goal.label;
    } else if (b.lit) {
      /* Once the tide is over there is nothing left to walk to. */
      this.hud.setMarker(false, 0, 0, false, false, '');
      return;
    } else if (sim.guideStep < GUIDE_FIRST_GOAL) {
      /* In the opening the well is not part of the story yet. */
      this.hud.setMarker(false, 0, 0, false, false, '');
      return;
    }
    const edge = this.pin(x, this.terrain.heightAt(x, z) + (well ? 40 : 14), z);
    const f = this.rig.viewFocus;
    const far = Math.hypot(f.x + HALF - x, f.z + HALF - z);
    /* Standing at the well the marker would only cover what the player came to see; at a husk or a beast, so would a marker two steps away. */
    const near = well ? 150 : label === '晶巢' ? 90 : label === '据点' || label === '据点核心' ? 60 : 12;
    if (!edge && far < near) {
      this.hud.setMarker(false, 0, 0, false, false, '');
      return;
    }
    this.claim();
    this.hud.setMarker(true, this.pinX, this.pinY, edge, well && tide, label + ' ' + Math.round(far) + ' 米');
  }

  /**
   * The indicators at the edge of the frame, for what the player should know of and cannot see: where
   * the player is being hit, the raid under way, and in the command view the hero. Only what is out of
   * the frame gets one; a click on it takes the camera there.
   */
  private markEdges(): void {
    const sim = this.sim;
    const f = this.rig.viewFocus;
    let slot = 0;
    const show = (kind: number, x: number, z: number, lift: number, text: string): void => {
      if (slot >= EDGE_COUNT) return;
      if (!this.pin(x, this.terrain.heightAt(x, z) + lift, z)) return;
      this.makeRoom();
      this.claim();
      const far = Math.hypot(f.x + HALF - x, f.z + HALF - z);
      this.hud.setEdge(slot, true, this.pinX, this.pinY, kind, text + ' ' + Math.round(far) + ' 米');
      this.edgeAt[slot * 2] = x;
      this.edgeAt[slot * 2 + 1] = z;
      slot++;
    };
    if (sim.warbands.phase === RAID_ON && this.raidN > 0) show(EDGE_RAID, this.raidX, this.raidZ, 10, '夜袭 ×' + this.raidN);
    for (const a of this.alerts) show(EDGE_ALERT, a.x, a.z, 8, '遇袭 · ' + a.name);
    const h = sim.heroId;
    /* A hero under attack already has the red arrow. */
    let hit = false;
    for (const a of this.alerts) if (h >= 0 && Math.hypot(a.x - sim.uX[h], a.z - sim.uZ[h]) < 60) hit = true;
    if (this.mode === 'command' && !this.orbitView && !hit && h >= 0 && sim.uAlive[h] === 1) show(EDGE_HERO, sim.uX[h], sim.uZ[h], 10, UNIT_DEFS[sim.uKind[h]].label);
    for (let k = slot; k < EDGE_COUNT; k++) {
      this.hud.setEdge(k, false, 0, 0, 0, '');
      this.edgeAt[k * 2] = NaN;
    }
  }

  /**
   * Look the player's side over for wounds since the last look. A hit near an alert that stands keeps
   * it up; a hit anywhere else raises a new one, and, now and then, a notice and a sound when the camera
   * is not already looking there.
   */
  private scanHits(now: number): void {
    const sim = this.sim;
    if (this.lastUHp.length !== sim.uHp.length) {
      this.lastUHp = new Float32Array(sim.uHp.length).fill(-1);
      this.lastUKind = new Uint8Array(sim.uHp.length);
      this.lastBHp = new Float32Array(sim.bHp.length).fill(-1);
    }
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1 || sim.bTeam[k] !== 0) {
        this.lastBHp[k] = -1;
        continue;
      }
      const hp = sim.bHp[k];
      if (this.lastBHp[k] >= 0 && hp < this.lastBHp[k] - 0.5) this.hitAt(sim.buildingX(k), sim.buildingZ(k), BUILDING_DEFS[sim.bKind[k]].label, true, now);
      this.lastBHp[k] = hp;
    }
    const hero = sim.heroId;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== 0 || UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT) {
        this.lastUHp[i] = -1;
        continue;
      }
      const hp = sim.uHp[i];
      const same = this.lastUHp[i] >= 0 && this.lastUKind[i] === sim.uKind[i];
      /* Out in the field the player is the hero, and knows when it is being hit. */
      if (same && hp < this.lastUHp[i] - 0.5 && (i !== hero || this.mode === 'command')) {
        this.hitAt(sim.uX[i], sim.uZ[i], i === hero ? UNIT_DEFS[sim.uKind[i]].label : '部队', false, now);
      }
      this.lastUHp[i] = hp;
      this.lastUKind[i] = sim.uKind[i];
    }
    for (let a = this.alerts.length - 1; a >= 0; a--) if (this.alerts[a].until <= now) this.alerts.splice(a, 1);
  }

  private hitAt(x: number, z: number, name: string, building: boolean, now: number): void {
    for (const a of this.alerts) {
      if (Math.hypot(a.x - x, a.z - z) > ALERT_JOIN) continue;
      a.until = now + ALERT_HOLD;
      /* A building hit names the place better than a squad passing through it. */
      if (building && !a.building) {
        a.name = name;
        a.building = true;
        a.x = x;
        a.z = z;
      }
      return;
    }
    if (this.alerts.length >= ALERT_MAX) {
      let oldest = 0;
      for (let a = 1; a < this.alerts.length; a++) if (this.alerts[a].until < this.alerts[oldest].until) oldest = a;
      this.alerts.splice(oldest, 1);
    }
    this.alerts.push({ x, z, until: now + ALERT_HOLD, name, building });
    const f = this.rig.viewFocus;
    const watched = Math.hypot(f.x + HALF - x, f.z + HALF - z) < Math.max(150, this.rig.viewDist * 0.9);
    if (!watched && !this.cinematic && now - this.alertNoticeAt >= ALERT_NOTICE) {
      this.alertNoticeAt = now;
      this.say((building ? '据点遇袭：' : name === '部队' ? '部队遇袭' : name + '遇袭') + (building ? name : '') + ' · 点屏幕边上的红色箭头或小地图过去', 4);
      this.sfx.alert();
    }
  }

  /** Where the raid under way is: the middle of the raiders still alive, and how many they are. */
  private findRaid(): void {
    const sim = this.sim;
    let n = 0;
    let x = 0;
    let z = 0;
    if (sim.warbands.phase === RAID_ON) {
      for (let i = 0; i < sim.uHigh; i++) {
        if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== TEAM_BEAST || sim.beasts.nest[i] !== NEST_RAID) continue;
        x += sim.uX[i];
        z += sim.uZ[i];
        n++;
      }
    }
    this.raidN = n;
    if (n > 0) {
      this.raidX = x / n;
      this.raidZ = z / n;
    }
  }

  /** The ground the camera sees, as the four corners of the frame traced down to the plane of its focus. */
  private viewCorners(out: MinimapMarks): void {
    const cam = this.view.nearCam;
    const o = cam.position;
    const y0 = this.rig.viewFocus.y;
    const reach = this.rig.viewDist * 4;
    const corners = [-1, 1, 1, 1, 1, -1, -1, -1];
    for (let k = 0; k < 4; k++) {
      this.tmp.set(corners[k * 2], corners[k * 2 + 1], 0.5).unproject(cam).sub(o);
      let dx = this.tmp.x;
      let dz = this.tmp.z;
      const dy = this.tmp.y;
      const t = dy < -1e-6 ? (y0 - o.y) / dy : Infinity;
      const flat = Math.hypot(dx, dz) || 1;
      /* Above the horizon the frame never meets the ground: stop it a few views out. */
      const run = Math.min(Number.isFinite(t) && t > 0 ? t * flat : reach, reach);
      dx /= flat;
      dz /= flat;
      out.view[k * 2] = o.x + HALF + dx * run;
      out.view[k * 2 + 1] = o.z + HALF + dz * run;
    }
    out.viewN = 4;
  }

  /** The map in the corner, redrawn a few times a second. */
  private drawMap(dt: number): void {
    this.mapLeft -= dt;
    if (this.mapLeft > 0) return;
    this.mapLeft = MAP_EVERY;
    const m = this.mapMarks;
    const showGoal = this.goal.has && this.sim.guideStep >= GUIDE_FIRST_GOAL;
    m.goalX = showGoal ? this.goal.x : NaN;
    m.goalZ = showGoal ? this.goal.z : NaN;
    const n = this.sim.encounters;
    const enc = n.phase !== ENC_IDLE && this.sim.encounterTarget(this.encAt);
    m.encX = enc ? this.encAt.x : NaN;
    m.encZ = enc ? this.encAt.z : NaN;
    m.encWarn = enc && n.phase === ENC_WARN;
    this.syncCamera();
    this.viewCorners(m);
    m.alertN = this.alerts.length;
    for (let a = 0; a < this.alerts.length; a++) {
      m.alerts[a * 2] = this.alerts[a].x;
      m.alerts[a * 2 + 1] = this.alerts[a].z;
    }
    this.minimap.draw(this.sim, m, performance.now() / 1000);
  }

  /** Take the command camera to a point of the field, keeping its distance and heading. */
  private jumpTo(x: number, z: number): void {
    if (this.mode !== 'command' || this.cinematic) return;
    const rig = this.rig;
    const cx = Math.min(MAP_SIZE, Math.max(0, x));
    const cz = Math.min(MAP_SIZE, Math.max(0, z));
    const y = this.orbitView ? ORBIT_ALT : this.terrain.heightAt(cx, cz);
    rig.target(rig.targetDist, rig.targetYaw, rig.targetPitch, this.focusTmp.set(cx - HALF, y, cz - HALF));
  }

  /** An order given on the map: the selection goes there, or a selected building sends its new units there. */
  private orderTo(x: number, z: number): void {
    if (this.mode !== 'command' || this.cinematic) return;
    const sim = this.sim;
    if (this.selection.length === 0) {
      if (this.selBuilding >= 0) sim.issue({ t: 'rally', team: 0, building: this.selBuilding, x, z });
      return;
    }
    sim.issue({ t: 'move', team: 0, ids: [...this.selection], x, z, attack: this.armedAttackMove });
    this.armedAttackMove = false;
  }

  /** Keep only the selected units of one kind. */
  private selectKind(kind: number): void {
    const sim = this.sim;
    const keep = this.selection.filter((i) => sim.uAlive[i] === 1 && sim.uKind[i] === kind);
    this.selection.length = 0;
    this.selection.push(...keep);
    this.hudLeft = 0;
  }

  /** The marker of the encounter under way in the wild, with what is left of it: the seconds to the moment, or how far the work is along. */
  private markEncounter(): void {
    const sim = this.sim;
    const n = sim.encounters;
    if (n.phase === ENC_IDLE || !sim.encounterTarget(this.encAt)) {
      this.hud.setMarker(false, 0, 0, false, false, '', true);
      return;
    }
    const x = this.encAt.x;
    const z = this.encAt.z;
    const edge = this.pin(x, this.terrain.heightAt(x, z) + 24, z);
    const f = this.rig.viewFocus;
    const far = Math.hypot(f.x + HALF - x, f.z + HALF - z);
    if (!edge && far < 60) {
      this.hud.setMarker(false, 0, 0, false, false, '', true);
      return;
    }
    const warn = n.phase === ENC_WARN;
    const label = n.kind === ENC_METEOR && !warn ? '星陨晶' : ENC_LABELS[n.kind];
    let extra = '';
    if (warn) extra = ' · ' + Math.ceil(n.timer) + ' 秒';
    else if (n.kind === ENC_RUIN) extra = n.progress > 0 ? ' · 解读 ' + Math.floor(n.progress * 100) + '%' : ' · 剩 ' + Math.floor(n.timer / 60) + ':' + String(Math.floor(n.timer % 60)).padStart(2, '0');
    else if (n.kind === ENC_WRECK) extra = ' · 拆解 ' + Math.floor(n.progress * 100) + '%';
    this.claim();
    this.hud.setMarker(true, this.pinX, this.pinY, edge, warn, label + ' ' + Math.round(far) + ' 米' + extra, true);
  }

  /**
   * Where a point of the field (simulation metres across, render metres up) lands on the screen, for a
   * marker: into pinX and pinY, in CSS pixels. True when it is out of the frame and the marker is pinned
   * to the edge, pointing at it.
   */
  private pin(x: number, y: number, z: number): boolean {
    const cam = this.view.nearCam;
    this.tmp.set(x - HALF, y, z - HALF).applyMatrix4(cam.matrixWorldInverse);
    const cx = this.width / 2;
    const cy = this.height / 2;
    let dx: number;
    let dy: number;
    let edge: boolean;
    if (this.tmp.z < -1e-6) {
      this.tmp.applyMatrix4(cam.projectionMatrix);
      dx = this.tmp.x * cx;
      dy = -this.tmp.y * cy;
      edge = Math.abs(dx) > cx - MARK_MARGIN || Math.abs(dy) > this.markRoom(dy, cy);
    } else {
      /* Behind the camera: the direction to turn is the way the point lies in the camera's own frame. */
      dx = this.tmp.x;
      dy = -this.tmp.y;
      edge = true;
    }
    if (edge) {
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = 1;
      const k = Math.min((cx - MARK_MARGIN) / Math.max(1e-6, Math.abs(dx)), this.markRoom(dy, cy) / Math.max(1e-6, Math.abs(dy)));
      dx *= k;
      dy *= k;
    }
    this.pinX = cx + dx;
    this.pinY = cy + dy;
    if (edge) this.keepOff();
    return edge;
  }

  /**
   * A pinned marker moved off the panel its label would land on: up over those along the bottom; under
   * or beside those that hang from the top, whichever is the shorter way.
   */
  private keepOff(): void {
    for (const o of this.hud.obstacles) {
      if (o.right - o.left < 1 || o.bottom - o.top < 1) continue;
      /* The label runs out to the right of the pin, or to its left near the right edge (ui/hud.ts). */
      const flip = this.pinX > this.width - LABEL_FLIP;
      const l = flip ? this.pinX - LABEL_W : this.pinX - 14;
      const r = flip ? this.pinX + 14 : this.pinX + LABEL_W;
      if (r < o.left || l > o.right) continue;
      if (!o.fromTop) {
        if (this.pinY > o.top - 22) this.pinY = o.top - 22;
        continue;
      }
      if (this.pinY >= o.bottom + 18) continue;
      const down = o.bottom + 18 - this.pinY;
      const aside = this.pinX - (o.left - LABEL_W);
      if (aside > 0 && aside < down) this.pinX = o.left - LABEL_W;
      else this.pinY = o.bottom + 18;
    }
  }

  /** Where the markers already put up this frame are, so that the next one does not land on them. */
  private claim(): void {
    if (this.takenN >= this.taken.length / 2) return;
    this.taken[this.takenN * 2] = this.pinX;
    this.taken[this.takenN * 2 + 1] = this.pinY;
    this.takenN++;
  }

  /** Step the pin along until its label clears those of the markers already up. */
  private makeRoom(): void {
    const down = this.pinY < this.height / 2;
    for (let tries = 0; tries < 6; tries++) {
      let clear = true;
      for (let k = 0; k < this.takenN; k++) {
        if (Math.abs(this.taken[k * 2] - this.pinX) < LABEL_W * 2 && Math.abs(this.taken[k * 2 + 1] - this.pinY) < 22) clear = false;
      }
      if (clear) return;
      this.pinY += down ? 24 : -24;
    }
  }

  /** How far up (dy < 0) or down from the centre of the frame the marker may go, in CSS pixels. */
  private markRoom(dy: number, cy: number): number {
    const margin = dy < 0 ? MARK_TOP : this.mode === 'command' ? MARK_BOTTOM_COMMAND : MARK_BOTTOM;
    return Math.max(8, cy - margin);
  }

  /**
   * Where the walker's eyes are this frame: on the body, at head height, with the rise and fall of the
   * stride. The stride is counted in metres actually walked, so a wall stops the bob as well as the body.
   */
  private updateEye(dt: number): void {
    const sim = this.sim;
    const i = sim.heroId;
    if (i < 0 || sim.uAlive[i] === 0) return;
    const x = sim.uX[i] - HALF;
    const z = sim.uZ[i] - HALF;
    const moved = Math.hypot(sim.uX[i] - this.fpLastX, sim.uZ[i] - this.fpLastZ);
    this.fpLastX = sim.uX[i];
    this.fpLastZ = sim.uZ[i];
    /* How hard the walk is going: 0 at a standstill, 1 at a full run. */
    const pace = dt > 0 ? Math.min(1, moved / dt / FP_PACE_SPEED) : 0;
    /* A step is longer the faster the body goes; a foot lands each time the count passes a whole number. */
    if (moved < 5) this.fpStride += moved / (STRIDE_WALK + (STRIDE_RUN - STRIDE_WALK) * pace);
    const step = Math.floor(this.fpStride);
    if (step !== this.fpStep) {
      this.fpStep = step;
      if (pace > 0.05) this.sfx.step(pace);
    }
    /* The bob fades out with the pace, so standing still is still. */
    const sway = Math.min(1, pace * 3);
    const s = Math.sin(this.heroYaw);
    const c = Math.cos(this.heroYaw);
    const side = Math.sin(this.fpStride * Math.PI) * BOB_SIDE * sway;
    const lift = -Math.cos(this.fpStride * Math.PI * 2) * (BOB_WALK + (BOB_RUN - BOB_WALK) * pace) * sway;
    this.rig.eyePos.set(x - c * side, this.terrain.heightAt(sim.uX[i], sim.uZ[i]) + EYE_HEIGHT + lift + jumpHeight(sim.hero.air) + sim.hero.soar, z + s * side);
    this.rig.eyeYaw = this.heroYaw;
    this.rig.eyePitch = this.fpPitch;
  }

  private updateGhost(): void {
    if (this.placing < 0 || this.mode !== 'command') {
      this.ghostOn = false;
      return;
    }
    if (!this.ground(this.devices.pointerX, this.devices.pointerY)) {
      this.ghostOn = false;
      return;
    }
    const kind = this.placing;
    const size = BUILDING_DEFS[kind].size;
    const cx = Math.floor(this.hit.x / CELL - size / 2);
    const cz = Math.floor(this.hit.z / CELL - size / 2);
    this.ghost.kind = kind;
    this.ghost.cx = cx;
    this.ghost.cz = cz;
    const def = BUILDING_DEFS[kind];
    const st = this.sim.teams[0];
    this.ghost.ok = this.sim.buildingUnlocked(0, kind) && this.sim.canPlace(kind, cx, cz) && st.minerals >= def.cost && st.rare >= def.rare;
    this.ghostOn = true;
  }

  private drawHud(dt: number): void {
    if (this.messageLeft > 0) this.messageLeft -= dt;
    this.alertLeft -= dt;
    if (this.alertLeft <= 0) {
      this.alertLeft = ALERT_SCAN;
      this.scanHits(performance.now() / 1000);
      this.findRaid();
    }
    if (!this.cine.on && !this.voyage.on) this.drawMap(dt);
    this.hudLeft -= dt;
    if (this.hudLeft > 0) return;
    this.hudLeft = HUD_EVERY;
    const sim = this.sim;
    const st = sim.teams[0];
    const s = this.hudState;
    s.minerals = st.minerals;
    s.mineralCap = st.mineralCap;
    s.rare = st.rare;
    s.rareIncome = st.rareIncome;
    s.income = st.income;
    s.power = st.power;
    s.powerBuffer = st.powerBuffer;
    s.hasLab = sim.hasBuilding(0, BUILDING_LAB) >= 0;
    for (let i = 0; i < TECH_COUNT; i++) s.techs[i] = sim.knowsTech(0, i) ? 3 : st.researching === i ? 2 : sim.canResearch(0, i) ? 1 : 0;
    s.techProgress = st.researching >= 0 ? Math.min(1, st.researchProgress / TECH_TIME[st.researching]) : 0;
    for (let k = 0; k < s.buildable.length; k++) s.buildable[k] = sim.buildingUnlocked(0, k);
    const h = sim.hero;
    s.realm = h.realm;
    s.stage = h.stage;
    s.ep = h.ep;
    s.epNeed = epNeeded(h);
    s.canBreak = canBreak(h);
    s.husks = h.husks;
    s.skills = h.skills;
    s.skillCd = h.skillCd;
    for (let id = 0; id < SKILL_COUNT; id++) s.learnable[id] = canLearn(h, id);
    s.smelt = h.smeltTier > 0 ? Math.min(1, h.smelt / smeltTime(h.smeltTier)) : 0;
    s.shield = h.shield;
    for (let k = 0; k < s.trainable.length; k++) s.trainable[k] = sim.unitUnlocked(0, k);
    s.units = st.units;
    s.popCap = st.popCap;
    s.cityLevel = st.cityLevel;
    s.silo = sim.siloLeft(0);
    let fleet = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 1 && sim.uTeam[i] === 0 && UNIT_DEFS[sim.uKind[i]].layer === LAYER_ORBIT) fleet++;
    }
    s.fleet = fleet;
    s.orbitView = this.orbitView;
    const bs = sim.beasts;
    s.wellLit = bs.lit;
    s.tideOn = bs.lit && bs.boss >= 0;
    s.tideWave = bs.wave;
    s.bossLife = s.tideOn && sim.uAlive[bs.boss] === 1 ? Math.max(0, sim.uHp[bs.boss]) / UNIT_DEFS[UNIT_FROSTSPINE].hp : 0;
    s.bossIce = s.tideOn ? bs.bossIce : 0;
    s.bossPhase = bs.bossPhase;
    const hero = sim.heroId;
    s.wellDist = hero >= 0 && sim.uAlive[hero] === 1 ? Math.hypot(sim.uX[hero] - WELL_X, sim.uZ[hero] - WELL_Z) : -1;
    let master = false;
    for (let i = 0; i < sim.uHigh && !master; i++) master = sim.uAlive[i] === 1 && sim.uKind[i] === UNIT_FROSTSPINE;
    s.canLight = !bs.lit && master && sim.canLightWell() && s.wellDist >= 0 && s.wellDist <= LIGHT_RANGE;
    s.objectives = sim.obj;
    for (let t = 0; t < TEAM_HUMAN; t++) {
      const hq = sim.teams[t].hq;
      s.stances[t] = hq >= 0 && sim.bAlive[hq] === 1 ? sim.stanceAt(0, t) : -1;
    }
    const at = this.mode === 'vehicle' ? -1 : sim.talkTarget();
    s.talk = at === TEAM_STILL
      ? sim.canPersuade() ? '按 C 说服静井' : '静井：需要熔炉境'
      : at === TEAM_IRON
        ? sim.canAlly() ? '按 C 与铁脊结盟（' + ALLY_COST + ' 矿物）' : '铁脊：要价 ' + ALLY_COST + ' 矿物'
        : '';
    s.guide = sim.guideStep;
    s.coreOnline = sim.coreOnline;
    s.repair = sim.repair > 0 ? Math.min(1, sim.repair / CORE_REPAIR_TIME) : 0;
    s.canRepair = this.mayRepair();
    this.goal.has = sim.guideTarget(this.goal);
    s.selUnits = 0;
    for (const id of this.selection) if (id < sim.uHigh && sim.uAlive[id] === 1) s.selUnits++;
    this.describeSelection(s);
    s.selKind = this.selBuilding >= 0 && sim.bAlive[this.selBuilding] === 1 ? sim.bKind[this.selBuilding] : -1;
    const fielded = hero >= 0 && sim.uAlive[hero] === 1;
    s.heroKind = fielded ? sim.uKind[hero] : -1;
    s.heroHp = fielded ? sim.uHp[hero] : 0;
    s.heroHpMax = fielded ? sim.heroMaxHp(hero) : 0;
    s.heroCd = fielded ? Math.max(0, sim.uCd[hero]) : 0;
    s.heroReload = fielded ? UNIT_DEFS[sim.uKind[hero]].reload : 0;
    s.heroAlt = fielded ? sim.uAlt[hero] : 0;
    s.heroFoot = fielded && sim.uKind[hero] === UNIT_FOOT;
    s.heroStamina = sim.hero.stamina;
    s.respawn = sim.hero.respawn;
    s.mode = this.mode;
    s.firstPerson = this.firstPerson;
    s.dist = this.rig.viewDist;
    s.placing = this.placing;
    const b = this.selBuilding;
    s.trains = b >= 0 && sim.bAlive[b] === 1 && sim.bProgress[b] >= 1 ? BUILDING_DEFS[sim.bKind[b]].trains : [];
    s.hoverB = this.hoverB;
    s.placeNote = this.ghostOn ? this.placeNote() : '';
    s.weather = sim.weather;
    const turn = sim.weatherPlan.endAt(sim.step);
    s.weatherNext = turn >= 0 ? sim.weatherPlan.kindAt(turn) : sim.weather;
    s.weatherLeft = turn >= 0 ? (turn - sim.step) / SIM_HZ : -1;
    s.hour = sim.hourNow();
    this.watchRegion();
    this.hud.update(s);
  }

  /** The selection card's figures: the selected units by kind, most first, or the selected building's state. */
  private describeSelection(s: HudState): void {
    const sim = this.sim;
    const count = this.kindCount;
    const hp = this.kindHp;
    const max = this.kindMax;
    count.fill(0);
    hp.fill(0);
    max.fill(0);
    let n = 0;
    let rank = 0;
    for (const i of this.selection) {
      if (sim.uAlive[i] !== 1) continue;
      const k = sim.uKind[i];
      count[k]++;
      hp[k] += sim.uHp[i];
      max[k] += sim.heroMaxHp(i);
      rank = sim.uRank[i];
      n++;
    }
    s.selGroupN = 0;
    s.selRank = n === 1 ? rank : 0;
    for (let k = 0; k < count.length; k++) {
      if (count[k] === 0) continue;
      let at = s.selGroupN++;
      while (at > 0 && s.selGroupCount[at - 1] < count[k]) {
        s.selGroupKind[at] = s.selGroupKind[at - 1];
        s.selGroupCount[at] = s.selGroupCount[at - 1];
        s.selGroupHp[at] = s.selGroupHp[at - 1];
        s.selGroupHpMax[at] = s.selGroupHpMax[at - 1];
        at--;
      }
      s.selGroupKind[at] = k;
      s.selGroupCount[at] = count[k];
      s.selGroupHp[at] = hp[k];
      s.selGroupHpMax[at] = max[k];
    }
    const b = this.selBuilding;
    if (b < 0 || sim.bAlive[b] !== 1) return;
    s.selBHp = sim.bHp[b];
    s.selBHpMax = BUILDING_DEFS[sim.bKind[b]].hp;
    s.selBBuilt = sim.bProgress[b];
    s.selBQueue = sim.bQueue[b];
    s.selBQueueKind = sim.bQueueKind[b];
    s.selBQueueDone = sim.bQueue[b] > 0 ? Math.min(1, sim.bTimer[b] / UNIT_DEFS[sim.bQueueKind[b]].time) : 0;
  }

  /**
   * What the ground under the building being placed is, what it does for that building (sim/biome.ts),
   * and which of its neighbours it would work with there (sim/links.ts preview).
   */
  private placeNote(): string {
    const g = this.ghost;
    const sim = this.sim;
    const size = BUILDING_DEFS[g.kind].size;
    const biome = sim.biomes.kindAt((g.cx + size / 2) * CELL, (g.cz + size / 2) * CELL, CELL);
    let note = '地表：' + BIOME_NAMES[biome] + (biomeBonus(g.kind, biome) ? ' · ' + BIOME_NOTES[biome] : '');
    const flags = sim.links.preview(sim, g.kind, 0, g.cx, g.cz);
    const gains: string[] = [];
    for (const bit of LINK_WANTS[g.kind] ?? []) {
      if ((flags & bit) !== 0) gains.push(LINK_INFO[bit].with + '（' + LINK_INFO[bit].what + '）');
    }
    if (gains.length > 0) note += ' · 这里会联动：' + gains.join('、');
    return note;
  }

  /**
   * Name the ground the hero has walked onto once it has stayed on it a moment, so that a walk along an
   * edge does not flicker. The ground the battle begins on is not announced.
   */
  private watchRegion(): void {
    const sim = this.sim;
    const hero = sim.heroId;
    if (hero < 0 || sim.uAlive[hero] !== 1) return;
    const kind = sim.biomes.kindAt(sim.uX[hero], sim.uZ[hero], CELL);
    if (this.regionShown < 0) {
      this.regionShown = kind;
      this.regionSeen = kind;
      return;
    }
    if (kind !== this.regionSeen) {
      this.regionSeen = kind;
      this.regionSince = sim.step;
      return;
    }
    if (kind === this.regionShown || sim.step - this.regionSince < REGION_SETTLE) return;
    this.regionShown = kind;
    if (!this.cinematic) this.hud.region(BIOME_NAMES[kind], BIOME_LINES[kind], BIOME_NOTES[kind]);
  }
}
