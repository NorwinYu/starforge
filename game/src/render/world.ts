import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RedFormat,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  UnsignedByteType,
  Vector3,
} from 'three';
import { MeshBasicNodeMaterial, PMREMGenerator, RenderPipeline, type WebGPURenderer } from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  densityFogFactor,
  dot,
  float,
  fog,
  getViewPosition,
  hash,
  instanceIndex,
  length,
  max,
  min,
  mix,
  normalWorld,
  normalize,
  pass,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  screenUV,
  select,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { film } from 'three/addons/tsl/display/FilmNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ZoomRig } from './camera';
import { FAR_SCALE, PLANET_RADIUS, Sky } from './sky';
import { NIGHT, SUN, SUN_DIR, sunDir } from './sun';
import { VoyageView, plumeGeometry, plumeMaterial } from './voyage';
import { FLAME_CAP, NOZZLES, PLUME_LENGTH } from './nozzles';
import { addLight, overlay } from './blend';
import { CityView, cityMaterials } from './cityView';
import { buildLandmarks } from './landmarks';
import { TerrainView } from './terrainView';
import { BiomeView, biomeTexture } from './biomeView';
import { biomesFor } from '../sim/biome';
import { createGroundTextures } from './textures';
import type { ModelLibrary } from './library';
import { type SurfaceMaterials, surfaceMaterials } from './materials';
import { type AssemblyModel, ModelPool } from './models';
import { Weather } from './weather';
import { Aurora } from './aurora';
import { EncounterView } from './encounters';
import type { WeatherMix } from '../sim/weather';
import { nightAt } from '../sim/weather';
import { Bars } from './bars';
import { Badges } from './badges';
import { FAMILIES, familyOf } from '../data/buildings';
import { Effects } from './effects';
import { HeroGait } from './gait';
import { Motion } from './motion';
import type { Terrain } from '../sim/terrain';
import {
  BUILDING_DEFS,
  BUILDING_NEST,
  CELL,
  BOSS_NOVA,
  BOSS_PHASE,
  BOSS_THAW,
  CHARGE_WIDTH,
  EV_BOSS,
  EV_BUILDING_DIED,
  EV_BUILDING_PLACED,
  EV_DROP,
  EV_ENCOUNTER,
  EV_ORBIT_SHOT,
  EV_SMELT,
  EV_STRIKE,
  EV_SHOT,
  EV_SHOT_AIR,
  EV_SHOT_DOWN,
  EV_SHOT_UP,
  EV_UNIT_DIED,
  EV_WARBAND,
  LAYER_ORBIT,
  MAP_SIZE,
  MAX_BUILDINGS,
  MAX_UNITS,
  NEST_SITES,
  NOVA_WARN,
  ORBIT_ALT,
  SHOT_BEAST,
  SKILL_BURROW,
  SKILL_CHARGE,
  SKILL_DRAIN,
  TEAM_BEAST,
  TEAM_HUMAN,
  UNIT_BEAST_COUNT,
  UNIT_BEAST_FIRST,
  UNIT_DEFS,
  UNIT_FOOT,
  UNIT_FROSTSPINE,
  UNIT_HERO,
  WELL_X,
  WELL_Z,
} from '../sim/defs';
import { FOG_N } from '../sim/fog';
import { MAX_HUSKS } from '../sim/husks';
import { SILO_DELAY } from '../sim/links';
import { jumpArc, jumpHeight, smeltRadius, smeltTime } from '../sim/hero';
import type { Sim } from '../sim/sim';
import { BEAST_LURK } from '../sim/beasts';
import { LURK_SINK, WB_EV_AMBUSH } from '../sim/warband';

/** Past this distance the ground mesh is dropped and the planet is all there is to see. */
const GROUND_UNTIL = 5e5;
/** Units are boxes up to here, and dots from DOT_FROM on. */
const DOT_FROM = 1500;
const BOX_UNTIL = 8000;
/** The exo-suit's stride against the command machine's: its legs are a sixth as long, but it covers its own ground in steps of its own size. */
const EXO_STRIDE = 0.34;
/** How far the sidearm kicks back, in metres. */
const EXO_KICK = 0.1;
/** How far the exo-suit draws its feet up at the top of a jump, in metres. */
const EXO_TUCK = 0.3;
/** Past this distance the small motions of a body (steps, sway, breathing, shakes) are too small to see. */
const MOTION_UNTIL = 600;
/** How thick the haze is at ground level: the far side of the battlefield is half lost in it. */
const FOG_DENSITY = 0.00022;

/** The four human strongholds (docs/01 §1.3), and the cold cyan of crystal life. */
const TEAM_COLOR = [
  new Color(0xd6a53a),
  new Color(0x7a2f2a),
  new Color(0x2fa58a),
  new Color(0x5a63c8),
  new Color(0x4fd6f0),
];
/** At most this many sensed ambushers are ringed at once. */
const SENSE_RINGS = 32;
/**
 * One hue for each of the nests (sim/defs NEST_SITES), so that a pack is told from its neighbour at a
 * glance (docs/02 §7.5). Beasts that belong to no nest keep the cold cyan of crystal life.
 */
const NEST_PAINT = NEST_SITES.map((_, k) => new Color().setHSL((k * 0.618034) % 1, 0.62, 0.56));
const WILD_PAINT = TEAM_COLOR[TEAM_BEAST];
/** How deep a burrower sits while it runs under the snow, as a share of its height. */
const BURROW_SINK = 0.78;
/** What the beasts have marked on the ground (docs/02 §7.5): how many marks are drawn at once. */
const MAX_OMENS = 48;
/** How wide the mark over the husk a stareater is about to swallow is drawn: the skill has no radius of its own. */
const DRAIN_MARK = 6;
/** How many instances of one kind are drawn; past this the kind falls back to a box. */
const POOL_CAP = 512;
/** The band across a building is painted in the colour of its family, so that one kind reads apart from the next (data/buildings.ts). */
const FAMILY_PAINT = BUILDING_DEFS.map((_, k) => new Color(FAMILIES[familyOf(k)].color));
const HERO_COLOR = new Color(0xffd27a);
const PILOT_COLOR = new Color(0xf2f4f7);
/** How high the airborne end of a shot is drawn, in metres above the ground. */
const AIR_SHOT = 30;
const MAX_BEAMS = 24;
/** Columns of light where a strike falls or a husk is smelted. */
const MAX_STRIKES = 16;
/** Warnings on the ground where the missile of a silo is going to fall. */
const MAX_SILO_MARKS = 4;
const STRIKE_LIFE = 0.6;
const BEAM_LIFE = 0.5;
/** Past this distance the city is too small to make out. */
const CITY_UNTIL = 4e4;
/** How bright the ground is drawn where it has never been seen, and where it was seen but is out of sight now. */
const FOG_UNSEEN = 26;
const FOG_SEEN = 120;

/** The middle of the planet, in the coordinates of the near layer. */
const PLANET_MIDDLE = -(PLANET_RADIUS + 2);
/** How many wells the planet has besides the main one. */
export const PILLAR_COUNT = 11;
/** Seconds after the main well is lit before the first of the others answers, and between the rest. */
export const PILLAR_AT0 = 4.2;
export const PILLAR_EVERY = 0.2;
/** How long a pillar takes to climb to its full height, in seconds. */
const PILLAR_GROW = 0.7;
const PILLAR_MAIN_GROW = 1.4;
/** How tall a pillar stands once the whole planet is in view, in metres. */
const PILLAR_HEIGHT = 7.0e5;
/** A pillar thinner on screen than this is not drawn: a line under a pixel wide flickers. */
const MIN_PILLAR_ANGLE = 1.6e-3;
/** The shockwave that runs out over the ground when the well is lit: metres a second, seconds, and the size of the sheet it is drawn on. */
const WAVE_SPEED = 600;
const WAVE_LIFE = 3.2;
const WAVE_SIZE = 9000;
const WAVE_WIDTH = 150;
/** How long the ground keeps shaking, in seconds. */
const SHAKE_LIFE = 4.5;
/** How bright the well's own light on the ground is, and how high above the mouth it hangs. */
const WELL_LIGHT = 1.2;
const WELL_LIGHT_ALT = 600;
/** How far the well's light reaches over the ground, in metres. */
const WELL_LIGHT_REACH = 2600;
/** The fog of war does not darken the ground so much once the well is lit, and it lifts altogether from this height. */
const LIT_FLOOR = 0.16;
const REVEAL_FROM = 3e3;
const REVEAL_UNTIL = 3e4;
/* What the lights of the scene are before the well is lit, and what they warm toward after. */
const FILL_COLD = new Color(0x8fb2e0);
const FILL_WARM = new Color(0xe0a878);
const HEMI_COLD = new Color(0x9db8dc);
const HEMI_WARM = new Color(0xd8b89a);
const HAZE_LIT = new Color(0.66, 0.58, 0.6);
/* The sky's weather (sim/weather.ts): what the star, the haze and the sky light turn to in a blizzard and at night. */
const SUN_DAY = new Color(0xffd9b0);
const SUN_DUSK = new Color(0xff9a5c);
const SUN_NIGHT = new Color(0x8fa8ff);
/** How high the star climbs at noon, in radians: low over the ice, so the shadows stay long. */
const SUN_HIGH = 0.45;
/** Where it stands at noon: the direction the world was built around. */
const SUN_AZIMUTH = Math.atan2(SUN_DIR.x, SUN_DIR.z);
/** Under the horizon the light comes from this far above it, so nothing is lit from below. */
const LIGHT_FLOOR = 0.22;
const HAZE_STORM = new Color(0.7, 0.74, 0.8);
const HAZE_NIGHT = new Color(0.035, 0.06, 0.1);
const HEMI_AURORA = new Color(0x58e0b0);
/** What the sky lights the ground with while the star stands on the horizon. */
const HEMI_DUSK = new Color(0xffa070);

/** Is the planet between the camera at (px, py, pz) and the point at (tx, ty, tz)? */
function behindPlanet(px: number, py: number, pz: number, tx: number, ty: number, tz: number): boolean {
  const dx = tx - px;
  const dy = ty - py;
  const dz = tz - pz;
  const cx = -px;
  const cy = PLANET_MIDDLE - py;
  const cz = -pz;
  const t = (cx * dx + cy * dy + cz * dz) / (dx * dx + dy * dy + dz * dz);
  if (t <= 0 || t >= 1) return false;
  const qx = px + dx * t;
  const qy = py + dy * t - PLANET_MIDDLE;
  const qz = pz + dz * t;
  return qx * qx + qy * qy + qz * qz < PLANET_RADIUS * PLANET_RADIUS;
}

export interface Ghost {
  kind: number;
  cx: number;
  cz: number;
  ok: boolean;
}

/**
 * Everything on screen. Two scenes share one view: the far scene (star, gas giant, planet, air) and the
 * near scene (ground, units, buildings, shots, weather), drawn in that order with the depth cleared in
 * between.
 */
export class WorldView {
  readonly farScene = new Scene();
  readonly nearScene = new Scene();
  readonly nearCam = new PerspectiveCamera(55, 1, 0.1, 1e5);
  readonly farCam = new PerspectiveCamera(55, 1, 0.5, 1e9);
  /** The sets of the end of the first act: the ship, the station, the 碎脊带, the gate (render/voyage.ts). */
  readonly voyage: VoyageView;
  private readonly terrain: Terrain;
  private readonly terrainView: TerrainView;
  private readonly sky: Sky;
  private readonly weather: Weather;
  private readonly aurora: Aurora;
  /** How much of a blizzard and of a night the picture shows this frame. */
  readonly skyMix = { storm: 0, night: 0 } as WeatherMix;
  private readonly nightU = uniform(0);
  /** How much of the far landmarks a blizzard hides from the camera: none once it is above the air. */
  private readonly veilU = uniform(0);
  private frameDt = 0;
  private readonly sun: DirectionalLight;
  private readonly fogColor = uniform(Sky.HAZE.clone());
  private readonly fogDensity = uniform(FOG_DENSITY);
  private readonly units: InstancedMesh;
  private readonly unitDots: InstancedMesh;
  private readonly buildings: InstancedMesh;
  private readonly materials: SurfaceMaterials;
  /** What the warships in orbit are made of: the same surfaces without haze or snow. */
  private readonly orbitMaterials: SurfaceMaterials;
  private readonly city: CityView[] = [];
  private readonly beams: InstancedMesh;
  private readonly beamX = new Float32Array(MAX_BEAMS);
  private readonly beamZ = new Float32Array(MAX_BEAMS);
  private readonly beamAge = new Float32Array(MAX_BEAMS).fill(99);
  private beamNext = 0;
  /** What the beasts leave behind, and the columns of light that fall on a point. */
  private readonly husks: InstancedMesh;
  private readonly huskPool: ModelPool | null;
  private readonly strikes: InstancedMesh;
  private readonly strikeX = new Float32Array(MAX_STRIKES);
  private readonly strikeZ = new Float32Array(MAX_STRIKES);
  private readonly strikeR = new Float32Array(MAX_STRIKES);
  private readonly strikeAge = new Float32Array(MAX_STRIKES).fill(99);
  private strikeNext = 0;
  private clock = 0;
  private readonly unitPools: (ModelPool | null)[] = [];
  private readonly buildingPools: (ModelPool | null)[] = [];
  private readonly heroModel: AssemblyModel | null;
  /** How every body moves as a whole, and how the hero machine walks. */
  private readonly motion: Motion;
  private readonly gait: HeroGait | null;
  /** The pilot on foot: an exo-suit assembly posed joint by joint, like the command machine. */
  private readonly exoModel: AssemblyModel | null;
  private readonly exoGait: HeroGait | null;
  private readonly rings: InstancedMesh;
  /** The same ring round a ship in orbit, where a band a fifth of the radius wide would read as a tyre round the hull. */
  private readonly shipRings: InstancedMesh;
  /** A slow cold ring on the snow over each ambusher the hero senses. */
  private readonly senseRings: InstancedMesh;
  /** The fire of the engines of the warships in orbit. */
  private readonly flames: InstancedMesh;
  /** The dark the hero's star commands, eased, and where the star stands in its round. */
  private starK = 0;
  private starPhase = 0;
  private readonly ghost: Mesh;
  private readonly ghostMat: MeshBasicMaterial;
  private pipeline: RenderPipeline | null = null;
  private envCaptured = false;
  private warmed = false;
  /** Muzzle flashes, rounds in flight, fire, smoke and scorch marks; and the health bars. */
  private readonly effects: Effects;
  private readonly bars: Bars;
  private readonly badges: Badges;
  /** The height of the picture in CSS pixels, from the resize events. */
  private viewHeight = 800;
  /** What the encounter under way in the wild looks like (render/encounters.ts). */
  private readonly encounters: EncounterView;
  /** What the player knows of the ground, as a texture the picture is dimmed by. */
  private readonly fogData = new Uint8Array(FOG_N * FOG_N);
  private readonly fogTex: DataTexture;
  private fogVersion = -1;
  /** The team whose eyes the world is drawn through. */
  private readonly viewer: number;
  /**
   * The near camera's matrices, for the fog in the picture: in the final pass the camera nodes of the
   * shader would be those of the full-screen quad, not of the scene.
   */
  private readonly nearProjInv = uniform(new Matrix4());
  private readonly nearWorld = uniform(new Matrix4());
  /** The mouth of the main well, and the pillar of light over it while the tide is on. */
  private readonly well: Group;
  private readonly wellBeam: Mesh;
  /** 0 while the well is dark, 1 once it is lit; it eases between the two. */
  private readonly wellGlow = uniform(0);
  /** How dark the least known ground is drawn: 0.1 as it is, more once the well lights it. */
  private readonly litFloor = uniform(0.1);
  /** How far the fog of war is lifted from the ground: 0 near the ground, 1 from high above it. */
  private readonly reveal = uniform(0);
  /** The fill light from the side away from the star, and the light of the sky: both warm a little once the well is lit. */
  private readonly fill: DirectionalLight;
  private readonly hemi: HemisphereLight;
  /** Where the light comes from this frame: the star while it is up, and a low stand-in for it at night. */
  private readonly lightDir = new Vector3();
  /** How much of the aurora the weather asks for: the light curtains belong to the spell, not to every night. */
  private auroraK = 0;
  /** The light of the well itself on the ground around it. */
  private readonly wellLight: PointLight;
  /** Whether that light is in the scene: it is only there while the well glows. */
  private wellLightOn = false;
  /** The ring of light that runs out over the ground when the well is lit. */
  private readonly wave: Mesh;
  private readonly waveR = uniform(0);
  private readonly waveFade = uniform(0);
  /** A frost burst gathering: a ring on the ground where it will break, the inside filling as its seconds run out. */
  private readonly nova: Mesh;
  private readonly novaFill = uniform(0);
  private readonly novaPulse = uniform(1);
  /** Where a silo's missile will land: a ring on the ground that fills as its seconds run out. */
  private readonly siloMarks: Mesh[] = [];
  private readonly siloFill: { value: number }[] = [];
  private readonly siloPulse: { value: number }[] = [];
  /** What the beasts have marked on the ground before their skills land (docs/02 §7.5). */
  private readonly omens: InstancedMesh;
  /** Per mark: how far it has run 0..1, whether it is a line rather than a disc, and which colour it is. */
  private readonly omenData = new Float32Array(MAX_OMENS * 3);
  private readonly omenAttr = new InstancedBufferAttribute(this.omenData, 3);
  private readonly omenClock = uniform(0);
  /** How many marks the beasts have on the ground this frame (the checks read it). */
  omenCount = 0;
  /** The hue of each nest, found the first time the nest is drawn. */
  private readonly nestPaint: (Color | null)[] = [];
  /** The master's ice: a pale shell over it while it lasts. */
  private readonly ice: Mesh;
  private readonly iceFade = uniform(0);
  /** The other wells of the planet, in the order they answer. */
  private readonly pillars: Mesh[] = [];
  /** How far the main pillar has climbed, 0 to 1. */
  private grow = 1;
  /** Seconds since the well was lit; 99 while it is dark. */
  private igniteAge = 99;
  private wasTide = false;
  /** How hard the ground is shaking, 0 to 1. */
  private shake = 0;
  /** How many of the other wells are lit and in sight this frame (the checks read it). */
  pillarsLit = 0;

  constructor(terrain: Terrain, library: ModelLibrary | null = null, viewer = 0) {
    this.terrain = terrain;
    this.viewer = viewer;
    this.fogTex = new DataTexture(this.fogData, FOG_N, FOG_N, RedFormat, UnsignedByteType);
    this.fogTex.magFilter = LinearFilter;
    this.fogTex.minFilter = LinearFilter;
    this.fogTex.needsUpdate = true;
    this.materials = library?.materials ?? surfaceMaterials({ wear: 0.85, frost: 0.4 });
    this.heroModel = library?.hero ?? null;
    this.motion = new Motion(terrain);
    this.gait = this.heroModel ? new HeroGait(this.heroModel, terrain) : null;
    this.exoModel = library?.exo ?? null;
    this.exoGait = this.exoModel ? new HeroGait(this.exoModel, terrain) : null;
    /* The same gait poses the exo-suit, at the stride of a body that runs on its own legs. */
    if (this.exoGait) {
      this.exoGait.k = EXO_STRIDE;
      this.exoGait.kick = EXO_KICK;
      this.exoGait.armsSwing = true;
    }
    this.farScene.background = new Color(0x020305);
    this.sky = new Sky(terrain.seed);
    this.farScene.add(this.sky.group);

    const sun = new DirectionalLight(0xffd9b0, 2.9);
    sun.position.copy(SUN_DIR).multiplyScalar(1000);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.6;
    this.sun = sun;
    this.nearScene.add(sun, sun.target);
    /* Most of the ambient light now comes from the sky itself (see environment()), so this is only a floor. */
    const hemi = new HemisphereLight(0x9db8dc, 0x3c4858, 0.3);
    this.hemi = hemi;
    this.nearScene.add(hemi);
    /*
     * Sky fill from the side opposite the star, without shadows: whatever faces away from the sun keeps a
     * cold, readable shape instead of going black (docs/04 §1: a cold world, warm lamps).
     */
    const fill = new DirectionalLight(0x8fb2e0, 1.0);
    fill.position.set(-SUN_DIR.x, 0.5, -SUN_DIR.z).normalize().multiplyScalar(1000);
    this.fill = fill;
    this.nearScene.add(fill);
    this.nearScene.fogNode = fog(this.fogColor, densityFogFactor(this.fogDensity));

    const groundTextures = createGroundTextures(terrain.seed);
    const biomes = biomesFor(terrain.seed);
    this.terrainView = new TerrainView(terrain, groundTextures, biomeTexture(biomes));
    this.nearScene.add(this.terrainView.mesh, this.terrainView.apron);
    /* The ground takes shadows; it does not cast them, which would cost a second pass over half a million triangles. */
    this.terrainView.mesh.receiveShadow = true;
    this.terrainView.apron.receiveShadow = true;
    for (const rock of this.terrainView.rocks) {
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.nearScene.add(rock);
    }

    /* What stands on each kind of ground: crystal, basalt and steam, ruins, ice (sim/biome.ts). */
    this.nearScene.add(...new BiomeView(biomes, terrain, groundTextures).objects);

    /* The vein wells stand on the plain beyond the rim, at the height of the rim itself. */
    this.nearScene.add(buildLandmarks(terrain.heightAt(0, 0), this.wellGlow, this.veilU));

    this.weather = new Weather(terrain.seed);
    this.nearScene.add(this.weather.clouds, this.weather.snow);
    this.aurora = new Aurora();
    this.nearScene.add(this.aurora.mesh);
    this.voyage = new VoyageView(terrain.seed);
    this.nearScene.add(this.voyage.root);

    const box = new BoxGeometry(1, 1, 1);
    const lit = new MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
    const unlit = new MeshBasicMaterial();
    this.units = this.instanced(box, lit, MAX_UNITS);
    this.buildings = this.instanced(box, lit, MAX_BUILDINGS);
    this.unitDots = this.instanced(box, unlit, MAX_UNITS);
    const ringMat = new MeshBasicMaterial({ color: 0xffb000, side: DoubleSide });
    const ring = new RingGeometry(0.8, 1, 24);
    ring.rotateX(-Math.PI / 2);
    this.rings = this.instanced(ring, ringMat, MAX_UNITS);
    const shipRing = new RingGeometry(0.97, 1, 96);
    shipRing.rotateX(-Math.PI / 2);
    this.shipRings = this.instanced(shipRing, ringMat, MAX_UNITS);
    for (const marker of [this.rings, this.shipRings]) {
      marker.castShadow = false;
      marker.receiveShadow = false;
      (marker.instanceColor!.array as Float32Array).fill(1);
    }
    const senseRing = new RingGeometry(0.93, 1, 48);
    senseRing.rotateX(-Math.PI / 2);
    this.senseRings = this.instanced(
      senseRing,
      new MeshBasicMaterial({ color: 0x5fdcff, side: DoubleSide, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending }),
      SENSE_RINGS,
    );
    this.senseRings.castShadow = false;
    this.senseRings.receiveShadow = false;
    (this.senseRings.instanceColor!.array as Float32Array).fill(1);
    this.flames = new InstancedMesh(plumeGeometry(), plumeMaterial(float(1), hash(instanceIndex)), FLAME_CAP);
    this.flames.count = 0;
    this.flames.frustumCulled = false;
    this.flames.castShadow = false;
    this.flames.receiveShadow = false;
    this.nearScene.add(this.flames);

    this.ghostMat = new MeshBasicMaterial({ color: 0x7ddc8a, transparent: true, opacity: 0.55 });
    this.ghost = new Mesh(box, this.ghostMat);
    this.ghost.visible = false;
    this.nearScene.add(this.ghost);

    /* Real models where the asset pipeline has them; boxes where it does not yet. */
    /* A warship in orbit is in space: no haze over it, and no snow on it. */
    this.orbitMaterials = surfaceMaterials({ wear: 0.6, frost: 0, snow: 0 });
    this.orbitMaterials.opaque.fog = false;
    this.orbitMaterials.emissive.fog = false;
    this.orbitMaterials.glass.fog = false;
    /* Crystal life has its own shaders, tinted by the hue of the nest each beast belongs to; a ship in orbit has surfaces without haze or snow. */
    const crystal = library?.crystalTint ?? this.materials;
    for (const [i, model] of (library?.units ?? []).entries()) {
      const orbit = UNIT_DEFS[i].layer === LAYER_ORBIT;
      const beast = i >= UNIT_BEAST_FIRST && i < UNIT_BEAST_FIRST + UNIT_BEAST_COUNT;
      const mats = beast ? crystal : orbit ? this.orbitMaterials : this.materials;
      /* A model with moving parts gets materials of its own that turn them (docs/04 §11). */
      const rigged = library && model?.joints && !orbit ? (beast ? library.rigged.crystalTint : library.rigged.materials) : undefined;
      this.unitPools.push(model ? new ModelPool(model, mats, POOL_CAP, this.nearScene, rigged, library?.storage) : null);
      if (model?.joints && model.reach > 0) this.motion.setReach(i, model.reach);
    }
    for (const [i, model] of (library?.buildings ?? []).entries()) {
      this.buildingPools.push(model ? new ModelPool(model, i === BUILDING_NEST ? crystal : this.materials, POOL_CAP, this.nearScene, undefined, library?.storage) : null);
    }
    if (this.heroModel) {
      this.heroModel.root.visible = false;
      this.nearScene.add(this.heroModel.root);
    }
    if (this.exoModel) {
      this.exoModel.root.visible = false;
      this.nearScene.add(this.exoModel.root);
    }

    this.effects = new Effects(terrain);
    this.nearScene.add(...this.effects.objects);
    this.encounters = new EncounterView(terrain, this.effects);
    this.nearScene.add(...this.encounters.objects);
    this.bars = new Bars(terrain);
    this.nearScene.add(this.bars.sprite);
    this.badges = new Badges(terrain, TEAM_COLOR);
    this.nearScene.add(this.badges.sprite);

    /* The city each team's base grows into. */
    const cityMats = cityMaterials();
    /* Only the human strongholds have a city; the beasts have nests. */
    for (let t = 0; t < TEAM_HUMAN; t++) this.city.push(new CityView(terrain, TEAM_COLOR[t], cityMats, this.nearScene));

    /* The beam a warship fires down at the ground. */
    const beamMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    beamMat.colorNode = vec3(0.5, 0.88, 1.0).mul(1.8);
    beamMat.fog = false;
    this.beams = new InstancedMesh(new CylinderGeometry(1, 1, 1, 6, 1, true), beamMat, MAX_BEAMS);
    this.beams.count = 0;
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 3;
    this.nearScene.add(this.beams);

    /* What a beast leaves behind: a shard of crystal, bigger the higher the tier. */
    const huskMat = new MeshStandardMaterial({ color: 0x8fe6f5, emissive: 0x1b7d96, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0, flatShading: true });
    this.husks = new InstancedMesh(new OctahedronGeometry(1, 0), huskMat, MAX_HUSKS);
    this.husks.count = 0;
    this.husks.frustumCulled = false;
    this.husks.castShadow = true;
    this.nearScene.add(this.husks);
    /* With the model in the library the remains are that model, drawn with the crystal shaders. */
    this.huskPool = library?.husk ? new ModelPool(library.husk, library.crystal, MAX_HUSKS, this.nearScene, undefined, library.storage) : null;

    /* A strike falling on a point, or a husk going into the furnace: a short column of light. */
    const strikeMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    strikeMat.colorNode = vec3(1.0, 0.78, 0.42).mul(1.6);
    strikeMat.fog = false;
    this.strikes = new InstancedMesh(new CylinderGeometry(1, 1, 1, 8, 1, true), strikeMat, MAX_STRIKES);
    this.strikes.count = 0;
    this.strikes.frustumCulled = false;
    this.strikes.renderOrder = 3;
    this.nearScene.add(this.strikes);

    /*
     * The main well of the first act: two rings of light on the ground that the master sleeps inside, and
     * the pillar that stands over it once it is lit. Unlit and without haze, so it reads from any distance.
     */
    const wellMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    wellMat.fog = false;
    wellMat.colorNode = mix(vec3(0.3, 0.78, 0.95).mul(0.6), vec3(1.0, 0.7, 0.28).mul(1.9), this.wellGlow);
    this.well = new Group();
    for (const [radius, tube] of [[30, 1.5], [17, 0.7]] as const) {
      const ring = new Mesh(new TorusGeometry(1, tube / radius, 6, 64).rotateX(-Math.PI / 2), wellMat);
      ring.scale.setScalar(radius);
      this.well.add(ring);
    }
    this.well.position.set(WELL_X - MAP_SIZE / 2, terrain.heightAt(WELL_X, WELL_Z) + 1.2, WELL_Z - MAP_SIZE / 2);
    this.nearScene.add(this.well);

    const pillarMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    pillarMat.fog = false;
    /* Brightest where the cylinder faces the camera, so the pillar has a soft edge; it thins out as it climbs. */
    const facing = abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));
    pillarMat.colorNode = vec3(1.0, 0.72, 0.3).mul(mix(float(3.0), float(1.4), positionLocal.y.add(0.5))).mul(pow(facing, 1.6));
    /* Narrow at the mouth of the well, where the master stands, and widening as it climbs. */
    this.wellBeam = new Mesh(new CylinderGeometry(1.8, 0.4, 1, 12, 1, true), pillarMat);
    this.wellBeam.frustumCulled = false;
    /* Drawn after the clouds, so the light stands in front of the deck when the camera is above it. */
    this.wellBeam.renderOrder = 7;
    this.wellBeam.visible = false;
    this.nearScene.add(this.wellBeam);

    /*
     * The well's own light: a warm wash over the ground around the mouth. It hangs high above the well, and
     * does not fall off with distance (only at the edge of its reach), so the pool is even instead of a hot
     * spot on the well and nothing three kilometres away.
     */
    const wellY = terrain.heightAt(WELL_X, WELL_Z);
    this.wellLight = new PointLight(0xffcf9a, 0, WELL_LIGHT_REACH, 0);
    this.wellLight.position.set(WELL_X - MAP_SIZE / 2, wellY + WELL_LIGHT_ALT, WELL_Z - MAP_SIZE / 2);
    /* It joins the scene only while the well is lit (see update): a light costs every lit pixel, all game long. */
    /* The shockwave: one flat sheet over the ground, lit where the front of the wave is passing. */
    const waveMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    waveMat.fog = false;
    waveMat.depthTest = false;
    const fromWell = length(positionLocal.xz).mul(WAVE_SIZE);
    const front = fromWell.sub(this.waveR);
    const band = smoothstep(-WAVE_WIDTH, 0, front).mul(float(1).sub(smoothstep(0, WAVE_WIDTH * 0.2, front)));
    /* A second, fainter ring follows the first; and the mouth of the well glows under them. */
    const trail = fromWell.sub(this.waveR.sub(WAVE_WIDTH * 2.4));
    const second = smoothstep(-WAVE_WIDTH, 0, trail).mul(float(1).sub(smoothstep(0, WAVE_WIDTH * 0.2, trail))).mul(0.45);
    const mouth = float(1).sub(smoothstep(0, 120, fromWell)).mul(0.3);
    waveMat.colorNode = vec3(1.0, 0.72, 0.3).mul(band.add(second).add(mouth)).mul(this.waveFade).mul(1.8);
    this.wave = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), waveMat);
    this.wave.scale.set(WAVE_SIZE, 1, WAVE_SIZE);
    this.wave.position.set(WELL_X - MAP_SIZE / 2, wellY + 2, WELL_Z - MAP_SIZE / 2);
    this.wave.frustumCulled = false;
    this.wave.renderOrder = 4;
    this.wave.visible = false;
    this.nearScene.add(this.wave);

    /*
     * The frost burst's warning, over everything (it has to be seen through the troops standing in it): a
     * bright cold rim, and a dark red that fills in from the middle as the burst gathers.
     */
    const novaMat = overlay(new MeshBasicNodeMaterial({ side: DoubleSide }));
    novaMat.fog = false;
    novaMat.depthTest = false;
    const fromMark = length(positionLocal.xz).mul(2);
    const inDisc = float(1).sub(smoothstep(0.97, 1.0, fromMark));
    const rim = smoothstep(0.84, 0.95, fromMark).mul(inDisc);
    const filled = float(1).sub(smoothstep(this.novaFill.sub(0.04), this.novaFill, fromMark)).mul(inDisc);
    novaMat.colorNode = mix(vec3(0.62, 0.08, 0.06), vec3(0.8, 0.96, 1.0), rim);
    novaMat.opacityNode = clamp(rim.mul(this.novaPulse).add(filled.mul(0.45)).add(inDisc.mul(0.14)), 0, 1);
    this.nova = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), novaMat);
    this.nova.frustumCulled = false;
    this.nova.renderOrder = 5;
    this.nova.visible = false;
    this.nearScene.add(this.nova);

    /*
     * The warning of a missile: a red ring over the ground it will fall on, the inside filling as its seconds
     * run out. Drawn over everything, like the frost burst's warning, so that troops standing there do not hide it.
     */
    for (let s = 0; s < MAX_SILO_MARKS; s++) {
      const fill = uniform(0);
      const pulse = uniform(1);
      const mat = overlay(new MeshBasicNodeMaterial({ side: DoubleSide }));
      mat.fog = false;
      mat.depthTest = false;
      const out = length(positionLocal.xz).mul(2);
      const disc = float(1).sub(smoothstep(0.97, 1.0, out));
      const edge = smoothstep(0.86, 0.95, out).mul(disc);
      const inside = float(1).sub(smoothstep(fill.sub(0.04), fill, out)).mul(disc);
      mat.colorNode = mix(vec3(0.75, 0.1, 0.04), vec3(1.0, 0.22, 0.12), edge);
      mat.opacityNode = clamp(edge.mul(pulse).add(inside.mul(0.5)).add(disc.mul(0.12)), 0, 1);
      const mark = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
      mark.frustumCulled = false;
      mark.renderOrder = 5;
      mark.visible = false;
      this.nearScene.add(mark);
      this.siloMarks.push(mark);
      this.siloFill.push(fill);
      this.siloPulse.push(pulse);
    }

    /*
     * What a beast has marked on the ground before its skill lands (docs/02 §7.5), drawn over everything
     * like the frost burst's warning, so that troops standing in it do not hide it: a bright line for a
     * charge, small red circles for a barrage, a ring that fills for a stomp. One instanced quad, three
     * numbers per mark — how far it has run, whether it is a line rather than a disc, and which colour.
     */
    const omenMat = overlay(new MeshBasicNodeMaterial({ side: DoubleSide }));
    omenMat.fog = false;
    omenMat.depthTest = false;
    {
      /*
       * positionGeometry, not positionLocal: three rewrites the latter to where the instance matrix puts
       * the vertex, which would leave this shape drawn in the model's metres rather than on the unit quad.
       */
      const mark3 = attribute('omen', 'vec3');
      const along = positionGeometry.x.add(0.5);
      const across = abs(positionGeometry.z).mul(2);
      const discR = length(positionGeometry.xz).mul(2);
      const line = mark3.y;
      /* How near the edge of the shape a point is: a disc from its middle, a line from its sides and ends. */
      const edgeAt = mix(discR, max(across, abs(along.mul(2).sub(1))), line);
      const inShape = float(1).sub(smoothstep(0.97, 1.0, edgeAt));
      const edge = smoothstep(0.86, 0.95, edgeAt).mul(inShape);
      /* How far it has run: a disc fills from the middle outward, a line from the beast that draws it. */
      const run = mix(discR, along, line);
      const filled = float(1).sub(smoothstep(mark3.x.sub(0.04), mark3.x, run)).mul(inShape);
      const pulse = float(0.7).add(float(0.3).mul(sin(this.omenClock.mul(float(9).add(mark3.x.mul(18))))));
      /* Red for what hurts, a cold bright line for a charge, violet for the husk that is about to be eaten. */
      const base = select(mark3.z.lessThan(0.5), vec3(0.75, 0.1, 0.04), select(mark3.z.lessThan(1.5), vec3(0.16, 0.55, 0.8), vec3(0.5, 0.28, 0.85)));
      const hot = select(mark3.z.lessThan(0.5), vec3(1.0, 0.22, 0.12), select(mark3.z.lessThan(1.5), vec3(0.8, 0.97, 1.0), vec3(0.88, 0.72, 1.0)));
      omenMat.colorNode = mix(base, hot, edge);
      omenMat.opacityNode = clamp(edge.mul(pulse).add(filled.mul(0.45)).add(inShape.mul(0.14)), 0, 1);
    }
    const omenGeometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    omenGeometry.setAttribute('omen', this.omenAttr);
    this.omens = new InstancedMesh(omenGeometry, omenMat, MAX_OMENS);
    this.omens.count = 0;
    this.omens.frustumCulled = false;
    this.omens.renderOrder = 5;
    this.nearScene.add(this.omens);

    const iceMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    iceMat.fog = false;
    const iceFacing = abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));
    iceMat.colorNode = vec3(0.45, 0.8, 1.0).mul(pow(float(1).sub(iceFacing), 2.2).mul(1.7).add(0.07)).mul(this.iceFade);
    this.ice = new Mesh(new SphereGeometry(1, 28, 18), iceMat);
    this.ice.frustumCulled = false;
    this.ice.renderOrder = 4;
    this.ice.visible = false;
    this.nearScene.add(this.ice);

    /*
     * The other eleven wells of the planet, drawn at the planet's own scale in the near layer so that they
     * glow like the main one. A spiral down the globe from the main well, so that they answer in order of
     * distance from it. Each is hidden while the planet stands between its top and the camera.
     */
    const farMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    farMat.fog = false;
    const farFacing = abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));
    farMat.colorNode = vec3(1.0, 0.72, 0.3).mul(mix(float(3.0), float(1.4), positionLocal.y)).mul(pow(farFacing, 1.6));
    const farGeometry = new CylinderGeometry(1.8, 0.4, 1, 10, 1, true).translate(0, 0.5, 0);
    const up = new Vector3(0, 1, 0);
    for (let k = 0; k < PILLAR_COUNT; k++) {
      const theta = 0.42 + k * 0.22;
      const phi = k * 2.39996 + 0.7;
      const dir = new Vector3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
      const mesh = new Mesh(farGeometry, farMat);
      mesh.position.set(dir.x * PLANET_RADIUS, PLANET_MIDDLE + dir.y * PLANET_RADIUS, dir.z * PLANET_RADIUS);
      mesh.quaternion.setFromUnitVectors(up, dir);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.visible = false;
      mesh.userData.top = new Vector3(dir.x * (PLANET_RADIUS + PILLAR_HEIGHT), PLANET_MIDDLE + dir.y * (PLANET_RADIUS + PILLAR_HEIGHT), dir.z * (PLANET_RADIUS + PILLAR_HEIGHT));
      this.nearScene.add(mesh);
      this.pillars.push(mesh);
    }
  }

  /**
   * The hue of the nest that stands in building slot k: that of the site it was raised on, so that every
   * nest has one of its own and its pack is drawn in it (docs/02 §7.5). Found once and kept.
   */
  private paintOfNest(sim: Sim, k: number): Color {
    const had = this.nestPaint[k];
    if (had) return had;
    let best = 0;
    let bestD = Infinity;
    for (const [s, site] of NEST_SITES.entries()) {
      const d = Math.hypot(sim.bCx[k] - site[0], sim.bCz[k] - site[1]);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    const paint = NEST_PAINT[best % NEST_PAINT.length];
    this.nestPaint[k] = paint;
    return paint;
  }

  private instanced(geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, cap: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, cap);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.nearScene.add(mesh);
    return mesh;
  }

  resize(w: number, h: number): void {
    this.viewHeight = h;
    this.nearCam.aspect = w / h;
    this.nearCam.updateProjectionMatrix();
    this.farCam.aspect = w / h;
    this.farCam.updateProjectionMatrix();
  }

  /**
   * A battle that has been loaded is already as it is: the lighting of the well does not play out again.
   * `tide` says whether the tide is on in the battle that was loaded.
   */
  settle(tide: boolean): void {
    this.wasTide = tide;
    this.igniteAge = 99;
    this.grow = 1;
  }

  /** Out in deep space: the planet is not drawn (the 碎脊带 and the gate are far from it). */
  setDeep(on: boolean): void {
    this.sky.deep = on;
  }

  /** The vertical field of view of both cameras, in degrees: wider in a walker's head than above the field. */
  setFov(fov: number): void {
    if (this.nearCam.fov === fov) return;
    this.nearCam.fov = fov;
    this.farCam.fov = fov;
    this.nearCam.updateProjectionMatrix();
    this.farCam.updateProjectionMatrix();
  }

  /** Turn this step's events into shots on screen and into changes of the ground. */
  consume(sim: Sim): void {
    const half = MAP_SIZE / 2;
    const fx = this.effects;
    const fog = sim.fog[this.viewer];
    const terrain = this.terrain;
    for (let e = 0; e < sim.ev.count; e++) {
      const type = sim.ev.type[e];
      const a = sim.ev.a[e];
      const b = sim.ev.b[e];
      if (type === EV_BUILDING_PLACED || type === EV_BUILDING_DIED) {
        const kind = sim.ev.c[e];
        const def = BUILDING_DEFS[kind];
        terrain.setFootprint(Math.round(a / CELL), Math.round(b / CELL), def.size, type === EV_BUILDING_PLACED);
        const r = (def.size * CELL) / 2;
        if (type === EV_BUILDING_DIED && fog.isSeen(a + r, b + r)) fx.ruin(a + r - half, b + r - half, r, def.height, kind === BUILDING_NEST);
        continue;
      }
      if (type === EV_UNIT_DIED) {
        const kind = sim.ev.c[e];
        const team = sim.ev.d[e];
        if (team !== this.viewer && !fog.isVisible(a, b)) continue;
        const def = UNIT_DEFS[kind];
        fx.death(a - half, b - half, def.layer === LAYER_ORBIT ? ORBIT_ALT : def.alt, def.radius, def.height, team === TEAM_BEAST);
        continue;
      }
      if (type === EV_ORBIT_SHOT) {
        const i = this.beamNext;
        this.beamNext = (i + 1) % MAX_BEAMS;
        this.beamX[i] = a - half;
        this.beamZ[i] = b - half;
        this.beamAge[i] = 0;
        if (fog.isVisible(a, b)) fx.blast(a - half, terrain.heightAt(a, b) + 1, b - half, 3.5);
        continue;
      }
      if (type === EV_STRIKE || type === EV_SMELT) {
        const s = this.strikeNext;
        this.strikeNext = (s + 1) % MAX_STRIKES;
        this.strikeX[s] = a - half;
        this.strikeZ[s] = b - half;
        this.strikeR[s] = type === EV_STRIKE ? sim.ev.c[e] : 3;
        this.strikeAge[s] = 0;
        if (type === EV_STRIKE) fx.strike(a - half, b - half, sim.ev.c[e]);
        else fx.smelt(a - half, b - half);
        continue;
      }
      if (type === EV_DROP) {
        if (fog.isVisible(a, b)) fx.landing(a - half, b - half);
        continue;
      }
      if (type === EV_BOSS) {
        const x = b;
        const z = sim.ev.c[e];
        if (a === BOSS_NOVA) {
          fx.erupt(x - half, z - half, sim.ev.d[e]);
          fx.shatter(x - half, terrain.heightAt(x, z) + 2, z - half, 4);
        } else if (a === BOSS_PHASE) {
          fx.erupt(x - half, z - half, 45);
        } else if (a === BOSS_THAW) {
          fx.shatter(x - half, terrain.heightAt(x, z) + 10, z - half, 6);
        }
        continue;
      }
      if (type === EV_ENCOUNTER) {
        this.encounters.event(a, b, sim.ev.c[e], sim.ev.d[e]);
        continue;
      }
      if (type === EV_WARBAND) {
        const c = sim.ev.c[e];
        if (a === WB_EV_AMBUSH && fog.isVisible(b, c)) fx.erupt(b - half, c - half, 10 + sim.ev.d[e] * 3);
        continue;
      }
      if (type !== EV_SHOT && type !== EV_SHOT_UP && type !== EV_SHOT_DOWN && type !== EV_SHOT_AIR) continue;
      const c = sim.ev.c[e];
      const d = sim.ev.d[e];
      /* A fight out of sight is not shown: its shots would give away where the enemy is. */
      if (!fog.isVisible(a, b) && !fog.isVisible(c, d)) continue;
      const fromAir = type === EV_SHOT_DOWN || type === EV_SHOT_AIR;
      const toAir = type === EV_SHOT_UP || type === EV_SHOT_AIR;
      const weapon = sim.ev.e[e];
      const beast = weapon >= SHOT_BEAST;
      const shooter = sim.ev.f[e];
      if (shooter >= 0) {
        this.motion.fired(shooter);
        if (shooter === sim.heroId) (sim.uKind[shooter] === UNIT_FOOT ? this.exoGait : this.gait)?.fired();
      }
      fx.shot(
        a - half, terrain.heightAt(a, b) + (fromAir ? AIR_SHOT : beast ? 1.5 : 3), b - half,
        c - half, terrain.heightAt(c, d) + (toAir ? AIR_SHOT : 1.5), d - half,
        weapon,
      );
    }
  }
  /**
   * Bring the picture up to date with the simulation. `hidden` is a unit that is not drawn at all: the
   * body whose eyes the camera is behind.
   */
  update(sim: Sim, rig: ZoomRig, selected: readonly number[], ghost: Ghost | null, dt: number, hidden = -1): void {
    const half = MAP_SIZE / 2;
    const dist = rig.viewDist;
    const terrain = this.terrain;
    this.clock += dt;
    this.frameDt = dt;
    /* The sky of the battle; the sets of the end of the act are flown under a clear one. */
    const wx = this.skyMix;
    if (this.voyage.root.visible) {
      wx.storm = 0;
      wx.night = 0;
      this.auroraK = 0;
      sunDir.copy(SUN_DIR);
    } else {
      sim.weatherPlan.mix(sim.step, wx);
      /* The weather's own night, which only an aurora night has: the aurora goes with the dark that is left. */
      const weatherNight = wx.night;
      if (sim.hero.star === 0) {
        /* The dark of the hour, as it always was. */
        wx.night = Math.max(wx.night, nightAt(sim.step));
        this.starK = 0;
        this.starPhase = sim.phaseNow();
      } else {
        /* The star the hero commands takes the place of the hour, and turns the sky in a couple of seconds, not in a frame. */
        this.starK += (sim.nightNow() - this.starK) * Math.min(1, dt * 2);
        wx.night = this.starK;
        let d = sim.phaseNow() - this.starPhase;
        d -= Math.round(d);
        this.starPhase = (this.starPhase + d * Math.min(1, dt * 2) + 1) % 1;
      }
      /* An aurora night keeps its curtains unless the hero's star has put the night out. */
      this.auroraK = sim.hero.star === 0 ? weatherNight : weatherNight * wx.night;
      /* The star goes round the sky once a day and is at its highest at noon. */
      const p = this.starPhase;
      const el = SUN_HIGH * Math.sin(p * Math.PI * 2);
      const az = SUN_AZIMUTH + (p - 0.25) * Math.PI * 2;
      sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    }
    SUN.value.copy(sunDir);
    this.weather.storm.value = wx.storm;
    this.weather.night.value = wx.night;
    this.weather.aurora.value = this.auroraK;
    this.sky.storm.value = wx.storm;
    this.sky.night.value = wx.night;
    this.nightU.value = wx.night;
    NIGHT.value = wx.night * this.sky.airDensity.value;
    const viewer = this.viewer;
    const fog = sim.fog[viewer];
    const cam0 = this.nearCam.position;
    this.effects.setView(this.clock, rig.viewFocus.x, rig.viewFocus.z, cam0.x, cam0.y, cam0.z, dist, this.nearCam.fov, dt);
    if (fog.version !== this.fogVersion) {
      this.fogVersion = fog.version;
      const d = this.fogData;
      for (let i = 0; i < d.length; i++) d[i] = fog.visible[i] === 1 ? 255 : fog.seen[i] === 1 ? FOG_SEEN : FOG_UNSEEN;
      this.fogTex.needsUpdate = true;
    }
    /* A city nobody of ours has ever seen is not drawn at all. */
    for (let t = 0; t < this.city.length; t++) {
      const hq = sim.teams[t].hq;
      const known = t === viewer || (hq >= 0 && fog.isSeen(sim.buildingX(hq), sim.buildingZ(hq)));
      this.city[t].update(sim.city[t], dist < CITY_UNTIL && known);
    }
    const groundOn = dist < GROUND_UNTIL;
    this.terrainView.mesh.visible = groundOn;
    this.terrainView.apron.visible = groundOn;
    for (const rock of this.terrainView.rocks) rock.visible = dist < 4e4;
    this.terrainView.sync();

    /* Units: boxes up close, dots from far away, both for a while in between. */
    const dots = dist > DOT_FROM;
    const boxes = dist < BOX_UNTIL;
    const dotSize = dist * 0.006;
    const um = this.units.instanceMatrix.array as Float32Array;
    const uc = this.units.instanceColor!.array as Float32Array;
    const dm = this.unitDots.instanceMatrix.array as Float32Array;
    const dc = this.unitDots.instanceColor!.array as Float32Array;
    let n = 0;
    let nb = 0;
    const hero = this.heroModel;
    let heroShown = false;
    let exoShown = false;
    const motion = this.motion;
    motion.begin(this.clock, dt, dist < MOTION_UNTIL);
    const sm = this.senseRings.instanceMatrix.array as Float32Array;
    let ns = 0;
    const fm = this.flames.instanceMatrix.array as Float32Array;
    let nf = 0;
    for (const pool of this.unitPools) pool?.begin();
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i] || i === hidden) continue;
      /* An enemy unit out of sight is not there, and nor is one lying in wait under the snow. */
      if (sim.uTeam[i] !== viewer && (!fog.isVisible(sim.uX[i], sim.uZ[i]) || sim.hiddenFrom(i, viewer))) continue;
      const def = UNIT_DEFS[sim.uKind[i]];
      const x = sim.uX[i] - half;
      const z = sim.uZ[i] - half;
      const beast = sim.uTeam[i] === TEAM_BEAST;
      /* One the hero senses all the same shows only its back above the snow, and dim; so does a burrower on its way under it. */
      const lurk = beast && sim.beasts.role[i] === BEAST_LURK;
      const under = beast && sim.beasts.under[i] === 1;
      const ground = terrain.heightAt(sim.uX[i], sim.uZ[i]) - (under ? def.height * BURROW_SINK : lurk ? def.height * LURK_SINK : 0);
      if (lurk && ns < SENSE_RINGS && dist < MOTION_UNTIL * 2) {
        const r = 3.2 + def.radius * 1.5 + Math.sin(this.clock * 1.8 + i) * 0.8;
        const o = ns * 16;
        sm[o] = r; sm[o + 1] = 0; sm[o + 2] = 0; sm[o + 3] = 0;
        sm[o + 4] = 0; sm[o + 5] = 1; sm[o + 6] = 0; sm[o + 7] = 0;
        sm[o + 8] = 0; sm[o + 9] = 0; sm[o + 10] = r; sm[o + 11] = 0;
        sm[o + 12] = x; sm[o + 13] = ground + def.height * LURK_SINK + 0.9; sm[o + 14] = z; sm[o + 15] = 1;
        ns++;
      }
      const kind = sim.uKind[i];
      const layer = def.layer;
      /* What is in orbit is wherever it climbed to. */
      const y = ground + sim.uAlt[i];
      const team = TEAM_COLOR[sim.uTeam[i]];
      /* A beast is drawn in the hue of the nest it belongs to (docs/02 §7.5); one of the tide keeps the cold cyan. */
      const nest = beast ? sim.beasts.nest[i] : -1;
      const paint = !beast ? team : nest >= 0 && nest < sim.bHigh && sim.bKind[nest] === BUILDING_NEST ? this.paintOfNest(sim, nest) : WILD_PAINT;
      const c = kind === UNIT_HERO ? HERO_COLOR : kind === UNIT_FOOT ? PILOT_COLOR : paint;
      if (boxes) {
        const pool = this.unitPools[kind];
        if (kind === UNIT_FOOT && i === sim.heroId && this.exoGait) {
          /* The pilot on foot is one assembly posed joint by joint, lifted off the ground and tucked up while it jumps. */
          const gait = this.exoGait;
          gait.lift = jumpHeight(sim.hero.air) + sim.hero.soar;
          gait.tuck = jumpArc(sim.hero.air) * EXO_TUCK;
          gait.update(sim, i, x, z, ground, this.clock, dt);
          exoShown = true;
        } else if (kind === UNIT_HERO && hero && this.gait) {
          /* The command machine is one assembly posed joint by joint, not an instance. */
          const gait = this.gait;
          gait.update(sim, i, x, z, ground, this.clock, dt);
          for (let f = 0; f < gait.fallCount; f++) this.effects.footfall(gait.falls[f * 2], gait.falls[f * 2 + 1]);
          heroShown = true;
        } else if (pool) {
          motion.place(sim, i, ground, pool.matrix, pool.count * 16, x, z);
          if (pool.pose) motion.pose(sim, i, pool.pose, pool.count * 4);
          const k = pool.count * 3;
          /* Dim under the snow; and pale inside the shield of a warden, so that a warded pack reads at a glance. */
          const dim = lurk || under ? 0.7 : 1;
          const warded = beast && sim.beasts.warded[i] === 1;
          pool.color[k] = warded ? paint.r * dim * 0.6 + 0.32 : paint.r * dim;
          pool.color[k + 1] = warded ? paint.g * dim * 0.6 + 0.36 : paint.g * dim;
          pool.color[k + 2] = warded ? paint.b * dim * 0.6 + 0.4 : paint.b * dim;
          /* A warship's engines burn in orbit: one plume at the mouth of each nozzle, along the hull's own axes. */
          const nozzles = NOZZLES[kind];
          if (nozzles) {
            const o = pool.count * 16;
            const m = pool.matrix;
            for (const [nx, ny, nz, r] of nozzles) {
              if (nf >= FLAME_CAP) break;
              const f = nf * 16;
              const len = r * PLUME_LENGTH;
              fm[f] = m[o] * r; fm[f + 1] = m[o + 1] * r; fm[f + 2] = m[o + 2] * r; fm[f + 3] = 0;
              fm[f + 4] = m[o + 4] * r; fm[f + 5] = m[o + 5] * r; fm[f + 6] = m[o + 6] * r; fm[f + 7] = 0;
              fm[f + 8] = m[o + 8] * len; fm[f + 9] = m[o + 9] * len; fm[f + 10] = m[o + 10] * len; fm[f + 11] = 0;
              fm[f + 12] = m[o + 12] + m[o] * nx + m[o + 4] * ny + m[o + 8] * nz;
              fm[f + 13] = m[o + 13] + m[o + 1] * nx + m[o + 5] * ny + m[o + 9] * nz;
              fm[f + 14] = m[o + 14] + m[o + 2] * nx + m[o + 6] * ny + m[o + 10] * nz;
              fm[f + 15] = 1;
              nf++;
            }
          }
          pool.add();
        } else {
          motion.place(sim, i, ground, um, nb * 16, x, z, def.height / 2, def.radius * 1.5, def.height);
          uc[nb * 3] = c.r; uc[nb * 3 + 1] = c.g; uc[nb * 3 + 2] = c.b;
          nb++;
        }
      }
      if (dots) {
        /* A ship in orbit stays a mark on the screen however far the camera goes; while its hull is still bigger than the mark, the mark stays out of the way. */
        const size = layer === LAYER_ORBIT ? (dist < def.radius * 250 ? 0 : Math.max(dotSize, 30 + dist * 0.004)) : dotSize;
        const o = n * 16;
        dm[o] = size; dm[o + 1] = 0; dm[o + 2] = 0; dm[o + 3] = 0;
        dm[o + 4] = 0; dm[o + 5] = size; dm[o + 6] = 0; dm[o + 7] = 0;
        dm[o + 8] = 0; dm[o + 9] = 0; dm[o + 10] = size; dm[o + 11] = 0;
        dm[o + 12] = x; dm[o + 13] = y + size / 2; dm[o + 14] = z; dm[o + 15] = 1;
        dc[n * 3] = c.r; dc[n * 3 + 1] = c.g; dc[n * 3 + 2] = c.b;
      }
      n++;
    }
    this.units.count = nb;
    this.senseRings.count = ns;
    this.senseRings.instanceMatrix.needsUpdate = true;
    this.flames.count = nf;
    this.flames.instanceMatrix.needsUpdate = true;
    for (const pool of this.unitPools) pool?.commit();
    if (hero) hero.root.visible = heroShown;
    if (this.exoModel) this.exoModel.root.visible = exoShown;
    this.unitDots.count = dots && dist < GROUND_UNTIL ? n : 0;
    this.units.instanceMatrix.needsUpdate = true;
    this.units.instanceColor!.needsUpdate = true;
    this.unitDots.instanceMatrix.needsUpdate = true;
    this.unitDots.instanceColor!.needsUpdate = true;

    const bm = this.buildings.instanceMatrix.array as Float32Array;
    const bc = this.buildings.instanceColor!.array as Float32Array;
    nb = 0;
    for (const pool of this.buildingPools) pool?.begin();
    for (let k = 0; k < sim.bHigh; k++) {
      if (!sim.bAlive[k]) continue;
      const def = BUILDING_DEFS[sim.bKind[k]];
      const rise = 0.25 + 0.75 * sim.bProgress[k];
      const cx = (sim.bCx[k] + def.size / 2) * CELL - half;
      const cz = (sim.bCz[k] + def.size / 2) * CELL - half;
      /* An enemy building shows once it has been seen, and stays on the map after that. */
      if (sim.bTeam[k] !== viewer && !fog.isSeen(cx + half, cz + half)) continue;
      const ground = terrain.heightAt(cx + half, cz + half);
      const c = TEAM_COLOR[sim.bTeam[k]];
      const pool = this.buildingPools[sim.bKind[k]];
      const paint = sim.bKind[k] === BUILDING_NEST ? this.paintOfNest(sim, k) : FAMILY_PAINT[sim.bKind[k]];
      if (pool) {
        /* Under construction the model rises out of its foundation. */
        const o = pool.count * 16;
        const m = pool.matrix;
        m[o] = 1; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
        m[o + 4] = 0; m[o + 5] = rise; m[o + 6] = 0; m[o + 7] = 0;
        m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0;
        m[o + 12] = cx; m[o + 13] = ground; m[o + 14] = cz; m[o + 15] = 1;
        const q = pool.count * 3;
        pool.color[q] = paint.r; pool.color[q + 1] = paint.g; pool.color[q + 2] = paint.b;
        pool.add();
        continue;
      }
      const size = def.size * 8 * 0.92;
      const h = def.height * rise;
      const o = nb * 16;
      bm[o] = size; bm[o + 1] = 0; bm[o + 2] = 0; bm[o + 3] = 0;
      bm[o + 4] = 0; bm[o + 5] = h; bm[o + 6] = 0; bm[o + 7] = 0;
      bm[o + 8] = 0; bm[o + 9] = 0; bm[o + 10] = size; bm[o + 11] = 0;
      bm[o + 12] = cx;
      bm[o + 13] = ground + h / 2 - 0.6;
      bm[o + 14] = cz;
      bm[o + 15] = 1;
      const dim = sim.bProgress[k] < 1 ? 0.55 : 1;
      bc[nb * 3] = c.r * dim; bc[nb * 3 + 1] = c.g * dim; bc[nb * 3 + 2] = c.b * dim;
      nb++;
    }
    this.buildings.count = nb;
    for (const pool of this.buildingPools) pool?.commit();
    this.buildings.instanceMatrix.needsUpdate = true;
    this.buildings.instanceColor!.needsUpdate = true;

    const rm = this.rings.instanceMatrix.array as Float32Array;
    const srm = this.shipRings.instanceMatrix.array as Float32Array;
    let nr = 0;
    let nsr = 0;
    for (const id of selected) {
      if (id < 0 || id >= sim.uHigh || !sim.uAlive[id] || id === hidden) continue;
      const def = UNIT_DEFS[sim.uKind[id]];
      const r = def.radius * 1.9;
      const ship = def.layer === LAYER_ORBIT;
      const m = ship ? srm : rm;
      const o = (ship ? nsr++ : nr++) * 16;
      m[o] = r; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = r; m[o + 11] = 0;
      m[o + 12] = sim.uX[id] - half; m[o + 13] = terrain.heightAt(sim.uX[id], sim.uZ[id]) + sim.uAlt[id] + 0.4; m[o + 14] = sim.uZ[id] - half; m[o + 15] = 1;
    }
    this.rings.count = nr;
    this.rings.instanceMatrix.needsUpdate = true;
    this.shipRings.count = nsr;
    this.shipRings.instanceMatrix.needsUpdate = true;

    if (ghost) {
      const def = BUILDING_DEFS[ghost.kind];
      const size = def.size * 8;
      const gx = (ghost.cx + def.size / 2) * CELL;
      const gz = (ghost.cz + def.size / 2) * CELL;
      const ground = terrain.heightAt(gx, gz);
      this.ghost.visible = true;
      this.ghost.scale.set(size, def.height, size);
      this.ghost.position.set(gx - half, ground + def.height / 2 - 0.6, gz - half);
      this.ghostMat.color.set(ghost.ok ? 0x7ddc8a : 0xe06a5a);
    } else {
      this.ghost.visible = false;
    }

    /* The main well: the rings warm from cold to amber as it is lit, and the pillar stands while the tide is on. */
    const beasts = sim.beasts;
    const tide = beasts.lit && beasts.boss >= 0;
    if (tide !== this.wasTide) {
      this.wasTide = tide;
      /* The moment of ignition starts the clock that everything here is timed by. */
      this.igniteAge = tide ? 0 : 99;
      this.grow = tide ? 0 : 1;
    }
    if (tide) this.igniteAge += dt;
    const age = this.igniteAge;
    this.grow = Math.min(1, this.grow + dt / PILLAR_MAIN_GROW);
    this.wellGlow.value += ((tide ? 1 : 0) - this.wellGlow.value) * Math.min(1, dt * (tide ? 5 : 1.5));
    const glow = this.wellGlow.value;
    /* The pillar climbs out of the well, and it never gets thinner than the eye can follow as the camera draws away. */
    const climb = 1 - (1 - this.grow) ** 3;
    this.wellBeam.visible = glow > 0.01;
    if (this.wellBeam.visible) {
      const h = Math.max(1, (1400 + dist * 0.1) * climb);
      const r = (4 + dist * 0.004 + Math.sin(this.clock * 1.7) * 0.4) * (0.35 + 0.65 * climb);
      this.wellBeam.position.set(WELL_X - half, terrain.heightAt(WELL_X, WELL_Z) + h / 2, WELL_Z - half);
      this.wellBeam.scale.set(r, h, r);
    }
    /* The well lights the ground around it, the cold fill of the sky warms a little, and the ground shakes. */
    this.wellLight.intensity = WELL_LIGHT * glow;
    if (glow > 0.01 !== this.wellLightOn) {
      this.wellLightOn = glow > 0.01;
      if (this.wellLightOn) this.nearScene.add(this.wellLight);
      else this.nearScene.remove(this.wellLight);
    }
    this.litFloor.value = 0.1 + LIT_FLOOR * glow;
    const lift = Math.min(1, Math.max(0, (Math.log(Math.max(1, dist)) - Math.log(REVEAL_FROM)) / (Math.log(REVEAL_UNTIL) - Math.log(REVEAL_FROM))));
    this.reveal.value = lift * lift * (3 - 2 * lift);
    this.fill.color.copy(FILL_COLD).lerp(FILL_WARM, glow * 0.5);
    /* Out of the air the sky no longer lights what faces away from the star: the cold fill fades with it. */
    const air = this.sky.airDensity.value;
    /*
     * A blizzard takes the star's direct light and spreads it out as a flat grey glow; at night the star is
     * down, a cold light is left in its place, and the aurora tints whatever faces the sky.
     */
    const storm = this.skyMix.storm;
    const night = this.skyMix.night;
    const dark = 1 - night * air;
    this.veilU.value = 0.94 * storm * air;
    this.sun.intensity = 2.9 * (1 - 0.82 * storm * air) * (1 - 0.8 * night * air);
    /* Low over the horizon the star's light goes orange, as it does through the long air of a polar evening. */
    const low = Math.max(0, 1 - Math.max(0, sunDir.y) / 0.3) * air * (1 - night);
    this.sun.color.copy(SUN_DAY).lerp(SUN_DUSK, low).lerp(SUN_NIGHT, night * air);
    this.fill.intensity = (1 + 0.3 * glow) * (0.35 + 0.65 * air) * (1 - 0.25 * storm) * (1 - 0.55 * night * air);
    const shimmer = 0.75 + 0.25 * Math.sin(this.clock * 0.35) * Math.sin(this.clock * 0.13 + 1.1);
    this.hemi.intensity = 0.3 * (0.3 + 0.7 * air) * (1 + 1.4 * storm + 0.7 * night * air * shimmer + 0.9 * low);
    this.nearScene.environmentIntensity = 0.85 * (0.4 + 0.6 * air) * (1 - 0.2 * storm) * (1 - 0.72 * night * air);
    this.hemi.color.copy(HEMI_COLD).lerp(HEMI_WARM, glow * 0.4).lerp(HEMI_AURORA, night * air * 0.45).lerp(HEMI_DUSK, low * 0.5);
    this.fogColor.value.copy(Sky.HAZE).lerp(HAZE_LIT, glow * 0.3 * dark).lerp(HAZE_STORM, storm).lerp(HAZE_NIGHT, night * air).lerp(Sky.HAZE_DUSK, low * 0.55);
    this.shake = tide ? Math.max(0, 1 - age / SHAKE_LIFE) ** 1.5 : 0;
    /* The shockwave runs out over the ground and is gone. */
    const waveFade = tide ? Math.max(0, 1 - age / WAVE_LIFE) : 0;
    this.wave.visible = waveFade > 0;
    this.waveR.value = age * WAVE_SPEED;
    this.waveFade.value = waveFade * waveFade;
    /* The master's fight: the ring of a frost burst that is gathering, and the shell of its ice. */
    const novaOn = tide && beasts.novaWarn > 0;
    this.nova.visible = novaOn;
    if (novaOn) {
      const k = 1 - beasts.novaWarn / NOVA_WARN;
      this.novaFill.value = k;
      this.novaPulse.value = 0.7 + 0.3 * Math.sin(this.clock * (9 + 18 * k));
      this.nova.scale.set(beasts.novaR * 2, 1, beasts.novaR * 2);
      this.nova.position.set(beasts.novaX - half, terrain.heightAt(beasts.novaX, beasts.novaZ) + 1.5, beasts.novaZ - half);
    }
    /*
     * What the beasts have marked on the ground before their skills land (docs/02 §7.5): a bright line
     * from a prismhorn, small red circles where a spinecaster's shards come down, a ring that fills round
     * a clustertitan. Only where the player can see the ground.
     */
    const marked = beasts.omens;
    const om = this.omens.instanceMatrix.array as Float32Array;
    const od = this.omenData;
    let shown = 0;
    for (let at = 0; at + 7 < marked.length && shown < MAX_OMENS; at += 8) {
      const skill = marked[at];
      const mx = marked[at + 1];
      const mz = marked[at + 2];
      if (!fog.isVisible(mx, mz)) continue;
      const isLine = skill === SKILL_CHARGE;
      const radius = skill === SKILL_DRAIN ? DRAIN_MARK : marked[at + 3];
      /* A disc lies square to the world; a line runs the way the charge will. */
      const ux = isLine ? marked[at + 4] : 1;
      const uz = isLine ? marked[at + 5] : 0;
      const len = isLine ? radius : radius * 2;
      const wid = isLine ? CHARGE_WIDTH * 2 : radius * 2;
      const o = shown * 16;
      om[o] = ux * len; om[o + 1] = 0; om[o + 2] = uz * len; om[o + 3] = 0;
      om[o + 4] = 0; om[o + 5] = 1; om[o + 6] = 0; om[o + 7] = 0;
      om[o + 8] = -uz * wid; om[o + 9] = 0; om[o + 10] = ux * wid; om[o + 11] = 0;
      om[o + 12] = mx + (ux * len) / 2 - half;
      om[o + 13] = terrain.heightAt(mx, mz) + 1.5;
      om[o + 14] = mz + (uz * len) / 2 - half;
      om[o + 15] = 1;
      od[shown * 3] = marked[at + 6];
      od[shown * 3 + 1] = isLine ? 1 : 0;
      od[shown * 3 + 2] = isLine || skill === SKILL_BURROW ? 1 : skill === SKILL_DRAIN ? 2 : 0;
      shown++;
    }
    this.omens.count = shown;
    this.omenCount = shown;
    this.omens.instanceMatrix.needsUpdate = true;
    this.omenAttr.needsUpdate = true;
    this.omenClock.value = this.clock;
    /* A missile on its way: the ring where it will fall fills as its seconds run out. */
    let marks = 0;
    for (const st of sim.strikes) {
      if (st[5] <= 0 || marks >= MAX_SILO_MARKS) continue;
      const k = 1 - Math.max(0, st[2]) / SILO_DELAY;
      this.siloFill[marks].value = k;
      this.siloPulse[marks].value = 0.7 + 0.3 * Math.sin(this.clock * (9 + 18 * k));
      const mark = this.siloMarks[marks];
      mark.scale.set(st[3] * 2, 1, st[3] * 2);
      mark.position.set(st[0] - half, terrain.heightAt(st[0], st[1]) + 1.5, st[1] - half);
      mark.visible = true;
      marks++;
    }
    for (let s = marks; s < MAX_SILO_MARKS; s++) this.siloMarks[s].visible = false;
    const iced = tide && beasts.bossIce > 0 && sim.uAlive[beasts.boss] === 1;
    this.iceFade.value = iced ? Math.min(1, this.iceFade.value + dt * 4) : 0;
    this.ice.visible = iced;
    if (iced) {
      const def = UNIT_DEFS[UNIT_FROSTSPINE];
      const bx = sim.uX[beasts.boss];
      const bz = sim.uZ[beasts.boss];
      const swell = 1 + 0.03 * Math.sin(this.clock * 2.3);
      this.ice.scale.set(def.radius * 1.4 * swell, def.height * 0.75 * swell, def.radius * 1.4 * swell);
      this.ice.position.set(bx - half, terrain.heightAt(bx, bz) + def.height * 0.35, bz - half);
    }
    /* The other wells answer, one after another, nearest first. */
    const cam = this.nearCam.position;
    const farR = 4 + dist * 0.004;
    let lit = 0;
    for (let k = 0; k < this.pillars.length; k++) {
      const mesh = this.pillars[k];
      /* Their clock only runs once the main well is lit: until then the planet has no light on it. */
      const since = beasts.lit ? age - (PILLAR_AT0 + k * PILLAR_EVERY) : 0;
      if (since <= 0) {
        mesh.visible = false;
        continue;
      }
      const top = mesh.userData.top as Vector3;
      const reach = Math.hypot(top.x - cam.x, top.y - cam.y, top.z - cam.z);
      mesh.visible = (2 * farR) / reach > MIN_PILLAR_ANGLE && !behindPlanet(cam.x, cam.y, cam.z, top.x, top.y, top.z);
      if (!mesh.visible) continue;
      const up = Math.min(1, since / PILLAR_GROW);
      mesh.scale.set(farR, Math.max(1, PILLAR_HEIGHT * (1 - (1 - up) ** 3)), farR);
      lit++;
    }
    this.pillarsLit = lit;

    /* Beams from orbit: a column of light from the height of the fleet down to the ground, fading out. */
    const beamM = this.beams.instanceMatrix.array as Float32Array;
    let beams = 0;
    for (let b = 0; b < MAX_BEAMS; b++) {
      if (this.beamAge[b] > BEAM_LIFE) continue;
      this.beamAge[b] += dt;
      const k = Math.max(0, 1 - this.beamAge[b] / BEAM_LIFE);
      /* Wide enough to see from the ground and from the fleet alike. */
      const r = (2.5 + dist * 0.004) * (0.4 + 0.6 * k);
      const o = beams * 16;
      beamM.fill(0, o, o + 16);
      beamM[o] = r;
      beamM[o + 5] = ORBIT_ALT;
      beamM[o + 10] = r;
      beamM[o + 12] = this.beamX[b];
      beamM[o + 13] = terrain.heightAt(this.beamX[b] + half, this.beamZ[b] + half) + ORBIT_ALT / 2;
      beamM[o + 14] = this.beamZ[b];
      beamM[o + 15] = 1;
      beams++;
    }
    this.beams.count = beams;
    this.beams.instanceMatrix.needsUpdate = true;

    /* Husks: what a beast leaves behind, bigger the higher the tier. */
    const huskM = this.husks.instanceMatrix.array as Float32Array;
    const huskPool = this.huskPool;
    huskPool?.begin();
    let husks = 0;
    /* What the hero is smelting shrinks, brightens, and gives its light up to the hero as it goes. */
    const heroAt = sim.heroId;
    const smelting = heroAt >= 0 && sim.uAlive[heroAt] === 1 && sim.hero.smeltTier > 0;
    const melt = smelting ? Math.min(1, sim.hero.smelt / smeltTime(sim.hero.smeltTier)) : 0;
    for (let k = 0; k < sim.husks.high; k++) {
      if (sim.husks.alive[k] === 0) continue;
      const hx = sim.husks.x[k];
      const hz = sim.husks.z[k];
      if (!fog.isSeen(hx, hz)) continue;
      const tier = sim.husks.tier[k];
      const molten = smelting && Math.hypot(hx - sim.uX[heroAt], hz - sim.uZ[heroAt]) <= smeltRadius(tier);
      const shrink = molten ? 1 - 0.35 * melt + 0.05 * Math.sin(this.clock * 30) : 1;
      if (molten) this.effects.smeltFlow(hx - half, hz - half, sim.uX[heroAt] - half, sim.uZ[heroAt] - half, dt);
      /* Each one stands at its own angle, so a field of them does not look stamped. */
      const yaw = k * 2.399 + tier;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const ground = terrain.heightAt(hx, hz);
      if (huskPool) {
        const s = (1.4 + 0.6 * tier) * shrink;
        const o = huskPool.count * 16;
        huskPool.matrix.fill(0, o, o + 16);
        huskPool.matrix[o] = cy * s;
        huskPool.matrix[o + 2] = -sy * s;
        huskPool.matrix[o + 5] = s;
        huskPool.matrix[o + 8] = sy * s;
        huskPool.matrix[o + 10] = cy * s;
        huskPool.matrix[o + 12] = hx - half;
        huskPool.matrix[o + 13] = ground;
        huskPool.matrix[o + 14] = hz - half;
        huskPool.matrix[o + 15] = 1;
        const c = huskPool.count * 3;
        const lit = molten ? 1 + 1.4 * melt : 1;
        huskPool.color[c] = lit;
        huskPool.color[c + 1] = lit;
        huskPool.color[c + 2] = lit;
        huskPool.add();
        continue;
      }
      const r = (0.6 + 0.3 * tier) * shrink;
      const tilt = 0.3;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const ry = r * 1.7;
      const o = husks * 16;
      huskM.fill(0, o, o + 16);
      huskM[o] = cy * r;
      huskM[o + 1] = 0;
      huskM[o + 2] = -sy * r;
      huskM[o + 4] = sy * st * ry;
      huskM[o + 5] = ct * ry;
      huskM[o + 6] = cy * st * ry;
      huskM[o + 8] = sy * ct * r;
      huskM[o + 9] = -st * r;
      huskM[o + 10] = cy * ct * r;
      huskM[o + 12] = hx - half;
      huskM[o + 13] = ground + ry * 0.7;
      huskM[o + 14] = hz - half;
      huskM[o + 15] = 1;
      husks++;
    }
    huskPool?.commit();
    this.husks.count = husks;
    this.husks.instanceMatrix.needsUpdate = true;

    /* Strikes and smelts: a column of light that thins out. */
    const strikeM = this.strikes.instanceMatrix.array as Float32Array;
    let strikes = 0;
    for (let s = 0; s < MAX_STRIKES; s++) {
      if (this.strikeAge[s] > STRIKE_LIFE) continue;
      this.strikeAge[s] += dt;
      const k = Math.max(0, 1 - this.strikeAge[s] / STRIKE_LIFE);
      const h = 40 + this.strikeR[s] * 2;
      const r = this.strikeR[s] * 0.12 * (0.3 + 0.7 * k);
      const o = strikes * 16;
      strikeM.fill(0, o, o + 16);
      strikeM[o] = r;
      strikeM[o + 5] = h;
      strikeM[o + 10] = r;
      strikeM[o + 12] = this.strikeX[s];
      strikeM[o + 13] = terrain.heightAt(this.strikeX[s] + half, this.strikeZ[s] + half) + h / 2;
      strikeM[o + 14] = this.strikeZ[s];
      strikeM[o + 15] = 1;
      strikes++;
    }
    this.strikes.count = strikes;
    this.strikes.instanceMatrix.needsUpdate = true;

    this.encounters.update(sim, dist, dt, cam0.x, cam0.z, rig.viewFocus.x, rig.viewFocus.z);
    this.effects.flush();
    this.bars.update(sim, viewer, selected, hidden, dist, dt);
    const pxK = (2 * Math.tan((this.nearCam.fov * Math.PI) / 360)) / Math.max(1, this.viewHeight);
    this.badges.update(sim, viewer, dist, cam0.x, cam0.y, cam0.z, pxK, hidden >= 0 || this.voyage.root.visible);
  }

  /** The building whose badge is drawn larger: the one under the pointer or selected, by index; -1 for none. */
  setBadgeFocus(k: number): void {
    this.badges.focus = k;
  }

  render(renderer: WebGPURenderer, rig: ZoomRig): void {
    rig.apply(this.nearCam);
    const kick = this.effects.kick;
    if (this.shake > 0.001 || kick > 0.002) {
      /* The ground shakes: the camera is thrown about by as much as a body would be, whatever its distance. */
      const a = this.shake * (0.35 + rig.viewDist * 0.006) + kick * (0.12 + rig.viewDist * 0.0025);
      const t = this.clock;
      this.nearCam.position.x += Math.sin(t * 61.3) * a;
      this.nearCam.position.y += Math.sin(t * 47.9 + 1.3) * a * 0.7;
      this.nearCam.position.z += Math.sin(t * 53.1 + 2.1) * a;
    }
    this.nearCam.updateMatrixWorld();
    this.nearProjInv.value.copy(this.nearCam.projectionMatrixInverse);
    this.nearWorld.value.copy(this.nearCam.matrixWorld);
    this.farCam.quaternion.copy(this.nearCam.quaternion);
    this.farCam.position.copy(this.nearCam.position).multiplyScalar(FAR_SCALE);
    /*
     * How high the camera is above the ground under it. Not above the point it looks at: in the orbit view
     * that point is 180 kilometres up, and the air, the haze and the snow would all think the camera is
     * still near the ground.
     */
    const half = MAP_SIZE / 2;
    const under = this.terrain.heightAt(
      Math.max(-half, Math.min(half, this.nearCam.position.x + half)),
      Math.max(-half, Math.min(half, this.nearCam.position.z + half)),
    );
    const altitude = Math.max(0, this.nearCam.position.y - under);
    this.sky.update(altitude, this.farCam, this.frameDt);
    this.weather.update(rig.viewFocus, rig.viewDist, altitude, this.frameDt);
    this.aurora.update(rig.viewFocus, this.auroraK, altitude);
    /* One shadow map that follows the camera and covers about what the camera sees. */
    const reach = Math.min(1100, Math.max(90, rig.viewDist * 1.2));
    const shadowCam = this.sun.shadow.camera;
    if (shadowCam.right !== reach) {
      shadowCam.left = -reach;
      shadowCam.right = reach;
      shadowCam.top = reach;
      shadowCam.bottom = -reach;
      shadowCam.near = 1;
      shadowCam.far = 6000;
      shadowCam.updateProjectionMatrix();
    }
    this.sun.target.position.copy(rig.viewFocus);
    /* The light never comes from under the horizon: at night it is a low cold light from where the star went down. */
    this.lightDir.set(sunDir.x, Math.max(sunDir.y, LIGHT_FLOOR), sunDir.z).normalize();
    this.sun.position.copy(rig.viewFocus).addScaledVector(this.lightDir, 3000);
    this.fill.position.set(-this.lightDir.x, 0.5, -this.lightDir.z).normalize().multiplyScalar(1000);
    /* The haze thins out with the air. */
    /* In a blizzard the air closes in round a lens that is down in it; from the command camera it stays as it was. */
    const inIt = Math.min(1, Math.max(0, (rig.viewDist - 60) / 240));
    this.fogDensity.value = FOG_DENSITY * this.sky.airDensity.value * (1 + (40 - 32 * inIt) * this.skyMix.storm + 0.5 * this.skyMix.night);
    renderer.shadowMap.enabled = true;
    this.environment(renderer);
    /* The near layer is cleared to nothing, so what it does not draw shows the far layer through it. */
    renderer.setClearColor(0x000000, 0);
    const picture = this.picture(renderer);
    if (this.warmed) picture.render();
    else this.warm(picture);
  }

  /**
   * Draws everything the scene owns once, behind the loading card. The GPU builds a pipeline the first
   * time a material is drawn on a kind of mesh, at 10 to 15 ms each; without this, the first beast of a
   * kind to walk into view, or the first scorch mark, hitches the game.
   */
  private warm(picture: RenderPipeline): void {
    this.warmed = true;
    const hidden: Object3D[] = [];
    const empty: InstancedMesh[] = [];
    const views: InstancedBufferGeometry[] = [];
    for (const scene of [this.nearScene, this.farScene]) {
      scene.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
        if (o instanceof InstancedMesh && o.count === 0) {
          empty.push(o);
          o.count = 1;
        } else if (o instanceof Mesh && o.geometry instanceof InstancedBufferGeometry && o.geometry.instanceCount === 0) {
          views.push(o.geometry);
          o.geometry.instanceCount = 1;
        }
      });
    }
    picture.render();
    for (const o of hidden) o.visible = false;
    for (const mesh of empty) mesh.count = 0;
    for (const view of views) view.instanceCount = 0;
  }

  /**
   * The picture: the far layer, the near layer over it, and the glow of whatever is bright in the near layer.
   * Each layer renders into its own target, so neither can wipe the other, and the near layer is cleared to
   * nothing, so what it does not draw shows the sky behind it.
   */
  /**
   * The sky lights the scene. One prefiltered capture of the far layer, taken from the ground, gives every
   * surface the light of the air around it and gives metal and glass something to reflect; without it a
   * metallic surface has nothing but the lamps and goes black.
   */
  private environment(renderer: WebGPURenderer): void {
    if (this.envCaptured) return;
    this.envCaptured = true;
    const pmrem = new PMREMGenerator(renderer);
    /*
     * The stars stay out of the capture: two and a half thousand points of light in a 128 px cube are noise,
     * and additive noise of that kind is what a surface reads as far more light than the sky really gives.
     */
    const backdrop = this.sky.backdrop.group;
    const backdropShown = backdrop.visible;
    this.sky.stars.visible = false;
    backdrop.visible = false;
    const captured = pmrem.fromScene(this.farScene, 0, 0.1, 1e8, { size: 128 });
    this.sky.stars.visible = true;
    backdrop.visible = backdropShown;
    this.nearScene.environment = captured.texture;
    this.nearScene.environmentIntensity = 0.85;
    pmrem.dispose();
  }

  private picture(renderer: WebGPURenderer): RenderPipeline {
    if (this.pipeline) return this.pipeline;
    const far = pass(this.farScene, this.farCam);
    const near = pass(this.nearScene, this.nearCam, { samples: 4 });
    const sky = far.getTextureNode('output');
    const lit = near.getTextureNode('output');
    /*
     * The fog of war. Every pixel of the near layer is dimmed by what the player knows of the ground it
     * shows: the position of that ground comes back from the pixel's depth.
     */
    const viewPos = getViewPosition(screenUV, near.getTextureNode('depth'), this.nearProjInv);
    const world = this.nearWorld.mul(vec4(viewPos, 1)).xyz;
    const fogUv = world.xz.div(MAP_SIZE).add(0.5);
    const onMap = fogUv.x.greaterThanEqual(0).and(fogUv.x.lessThanEqual(1)).and(fogUv.y.greaterThanEqual(0)).and(fogUv.y.lessThanEqual(1));
    /* Five taps a little under a cell apart round the edge off: a 16 m grid would otherwise show as steps. */
    const tap = vec2(0.75 / FOG_N, 0.75 / FOG_N);
    const fog = texture(this.fogTex, fogUv).r
      .add(texture(this.fogTex, fogUv.add(tap)).r)
      .add(texture(this.fogTex, fogUv.sub(tap)).r)
      .add(texture(this.fogTex, fogUv.add(vec2(tap.x, tap.y.negate()))).r)
      .add(texture(this.fogTex, fogUv.sub(vec2(tap.x, tap.y.negate()))).r)
      .mul(0.2);
    /*
     * Once the well is lit its light reaches ground nobody has walked; and from high above the land the fog
     * lifts altogether. What has not been seen is still not shown: units and buildings are drawn by the
     * simulation's own fog, not by this.
     */
    /* And the dark fades out toward the rim of the battlefield, where the ground rises into the plain around it. */
    const rim = smoothstep(0.36, 0.5, length(fogUv.sub(0.5)));
    const known = select(onMap, mix(max(fog, this.litFloor), float(1), max(this.reveal, rim)), float(1));
    const seen = vec4(lit.rgb.mul(known), lit.a);
    /*
     * Ambient occlusion: what the vertex bake cannot see, the creases where a wall meets the ground and
     * where one block stands against another. Half resolution, because it is a soft term.
     */
    /* Normals come from the depth: asking the pass for a normal attachment breaks every material that has none. */
    const shade = ao(near.getTextureNode('depth'), null as never, this.nearCam);
    shade.radius.value = 7;
    shade.thickness.value = 3;
    shade.scale.value = 1.15;
    shade.samples.value = 12;
    shade.resolutionScale = 0.5;
    const ground = vec4(seen.rgb.mul(shade.getTextureNode().r), seen.a);
    /* Lamps, screens and beacons are the only things bright enough to pass the threshold. */
    const glow = bloom(seen, 0.9, 0.6, 0.8);
    /* Light that only adds never raises the alpha, but a clamp here keeps one stray pixel from inverting the sky. */
    const picture = mix(sky, ground, min(ground.a, 1)).rgb.add(glow.rgb);
    /*
     * The grade: a little contrast, the corners drawn down so the eye stays on the middle of the frame, and
     * grain fine enough to hide banding in the long gradients of snow and sky.
     */
    const bounded = clamp(picture, 0, 1);
    const curved = bounded.mul(bounded).mul(float(3).sub(bounded.mul(2)));
    const corner = smoothstep(0.42, 1, length(screenUV.sub(0.5).mul(vec2(1, 0.82))).mul(1.35));
    /* Night pulls the picture toward blue, the way the eye sees in the dark. */
    const graded = mix(picture, curved, 0.14).mul(float(1).sub(corner.mul(0.26))).mul(mix(vec3(1, 1, 1), vec3(0.84, 0.93, 1.08), this.nightU));
    this.pipeline = new RenderPipeline(renderer, film(vec4(graded, 1), float(0.07)));
    return this.pipeline;
  }
}
