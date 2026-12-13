import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, atan, cameraPosition, dot, float, fract, length, mix, normalWorld, normalize, positionGeometry, positionWorld, pow, select, sin, smoothstep, time, uniform, vec3 } from 'three/tsl';
import { DT } from '../engine/loop';
import { addLight } from './blend';
import type { Effects } from './effects';
import { MAP_SIZE, TEAM_BEAST, UNIT_DEFS } from '../sim/defs';
import {
  ENC_EV_ARRIVE,
  ENC_EV_DONE,
  ENC_EV_FAILED,
  ENC_IDLE,
  ENC_METEOR,
  ENC_RUIN,
  ENC_STAMPEDE,
  ENC_WARN,
  ENC_WRECK,
  METEOR_CACHE,
  METEOR_RADIUS,
  METEOR_REACH,
  METEOR_WARN,
  NEST_STAMPEDE,
  RUIN_REACH,
  STAMPEDE_EXIT,
  WRECK_RADIUS,
  WRECK_REACH,
  WRECK_WARN,
} from '../sim/encounters';
import type { Terrain } from '../sim/terrain';
import type { Sim } from '../sim/sim';

/** The disc laid over the ground round a site: rings out from the middle, and steps round each ring. */
const RINGS = 14;
const STEPS = 72;
/** How far above the ground the disc is laid, in metres. */
const LIFT = 0.9;
/** Past this camera distance the marks on the ground are too small to matter; the beacon stays. */
const DISC_UNTIL = 2e4;
const BEACON_UNTIL = 2e5;
/**
 * How a body comes down: how far off it hangs while the warning runs, how steeply it comes in (radians
 * above the horizon), and its speed as the seconds left run out: `FAST` metres a second at the end, and
 * `SLOW` more for every second still to go.
 */
const METEOR_PATH = 5000;
const METEOR_PITCH = 0.38;
const METEOR_FAST = 900;
const METEOR_SLOW = 60;
const WRECK_PATH = 3500;
const WRECK_PITCH = 0.3;
const WRECK_FAST = 520;
const WRECK_SLOW = 40;
/** Up close the beacon fades back: the player is already looking at what it marks. */
const BEACON_NEAR = 120;
const BEACON_FULL = 600;
/** How often a herd running over the snow throws it up, per beast, in seconds; and how often a wreck smokes and sparks. */
const DUST_EVERY = 0.16;
const PLUME_EVERY = 0.09;
const SPARK_EVERY = 0.14;

const RED = new Color(1.0, 0.3, 0.12);
const GOLD = new Color(1.0, 0.72, 0.3);
const AMBER = new Color(1.0, 0.55, 0.16);
const SIGNAL = new Color(0.55, 0.45, 1.0);
const UP = new Vector3(0, 1, 0);

/** Where the crystals of a fallen meteor stand in its crater: x, z, size, lean, turn. */
const SHARDS = [
  [0, 0, 3.4, 0.05, 0.3],
  [3.2, 1.4, 2.2, 0.5, 1.2],
  [-2.6, 2.4, 1.9, -0.45, 2.1],
  [-1.6, -3.0, 2.4, 0.4, 0.7],
  [2.4, -2.6, 1.6, -0.55, 2.8],
  [5.0, -0.6, 1.2, 0.7, 1.9],
  [-4.6, -0.4, 1.4, -0.65, 0.2],
] as const;

/** A flat disc of unit radius, rings out from a middle vertex; its heights are laid on the ground per site. */
function discGeometry(): BufferGeometry {
  const pos = new Float32Array((1 + RINGS * STEPS) * 3);
  for (let r = 1; r <= RINGS; r++) {
    const rr = r / RINGS;
    for (let s = 0; s < STEPS; s++) {
      const a = (s / STEPS) * Math.PI * 2;
      const o = (1 + (r - 1) * STEPS + s) * 3;
      pos[o] = Math.cos(a) * rr;
      pos[o + 2] = Math.sin(a) * rr;
    }
  }
  const index: number[] = [];
  for (let s = 0; s < STEPS; s++) index.push(0, 1 + s, 1 + ((s + 1) % STEPS));
  for (let r = 1; r < RINGS; r++) {
    const a = 1 + (r - 1) * STEPS;
    const b = a + STEPS;
    for (let s = 0; s < STEPS; s++) {
      const s1 = (s + 1) % STEPS;
      index.push(a + s, b + s, b + s1, a + s, b + s1, a + s1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(index);
  return geo;
}

/** How much of a surface faces the camera: 1 straight on, 0 edge on. */
const facing = () => abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));

/**
 * What an encounter in the wild looks like (sim/encounters.ts, docs/04 §16): a disc of light laid over the
 * ground where it is, a beacon standing over it, and the thing itself — a meteor or a wreck coming down
 * out of the sky, the crystals in the crater, the wreck smoking where it fell, the signal's halos turning
 * over the ruins. Everything here is drawn from the encounter's own state, so a loaded battle shows it as
 * it is; the moments (the impact, the pick-up) come from its events.
 */
export class EncounterView {
  readonly objects: Object3D[];
  private readonly disc: Mesh;
  private readonly discGeo: BufferGeometry;
  private readonly discColor = uniform(new Vector3());
  private readonly discGlow = uniform(0);
  /** How far round the ring the progress band is lit, 0 to 1; whether the band is drawn; the rings that run over the disc and their speed; the wash inside it. */
  private readonly discFill = uniform(0);
  private readonly discBand = uniform(0);
  private readonly discWaves = uniform(0);
  private readonly discSpeed = uniform(0.4);
  private readonly discWash = uniform(0);
  private drapedX = -1;
  private drapedZ = -1;
  private drapedR = -1;
  private readonly beacon: Mesh;
  private readonly beaconColor = uniform(new Vector3());
  private readonly beaconGlow = uniform(0);
  private readonly faller: Group;
  private readonly fallerTail: Mesh;
  private readonly fallerHot = uniform(new Vector3());
  private readonly back = new Vector3();
  /** Which way a body comes in from, fixed when the encounter is first drawn: from beyond what the camera looks at, so that it falls into the frame. */
  private fromYaw = 0;
  private readonly crystals: Group;
  private readonly crystalMat: MeshStandardMaterial;
  private readonly wreck: Group;
  private readonly wreckLamps: MeshStandardMaterial;
  /** Where the wreck smokes from and where it is cut, in world metres, three numbers each. */
  private readonly plumeAt = new Float32Array(6);
  private readonly sparkAt = new Float32Array(15);
  private readonly halos: Mesh[] = [];
  private readonly haloGlow = uniform(0);
  /** The encounter the view was last drawn for: a new one fades in. */
  private count = -1;
  private fade = 0;
  /** The sim's timer moves in steps; between steps the view runs it down by itself. */
  private lastTimer = -1;
  private lag = 0;
  private lastProgress = 0;
  private clock = 0;
  private dustLeft = 0;
  private plumeLeft = 0;
  private sparkLeft = 0;
  private plumeNext = 0;
  private readonly tmp = new Vector3();

  constructor(
    private readonly terrain: Terrain,
    private readonly effects: Effects,
  ) {
    /* The disc: a bright rim, rings running over it, a band round the inside that fills as the work is done. */
    this.discGeo = discGeometry();
    const p = positionGeometry.xz;
    const d = length(p);
    const around = fract(atan(p.x, p.y.negate()).div(Math.PI * 2).add(1));
    const rim = smoothstep(0.92, 0.975, d).mul(smoothstep(1.0, 0.982, d));
    const waves = pow(fract(d.mul(3).sub(time.mul(this.discSpeed))), 6).mul(smoothstep(1, 0.45, d)).mul(this.discWaves);
    const band = smoothstep(0.8, 0.815, d).mul(smoothstep(0.885, 0.87, d));
    const filled = select(around.lessThan(this.discFill), float(1.4), float(0.16)).mul(band).mul(this.discBand);
    /* Tick marks round the rim, so the disc reads as a mark and not as a glow on the snow. */
    const ticks = smoothstep(0.88, 0.9, d).mul(smoothstep(0.93, 0.915, d)).mul(pow(fract(around.mul(36)), 12).mul(2));
    const wash = smoothstep(1.0, 0.9, d).mul(this.discWash).mul(0.09);
    const discMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    discMat.colorNode = this.discColor.mul(rim.mul(1.6).add(waves.mul(0.6)).add(filled).add(ticks).add(wash)).mul(this.discGlow);
    discMat.fog = false;
    discMat.polygonOffset = true;
    discMat.polygonOffsetFactor = -2;
    discMat.polygonOffsetUnits = -2;
    this.disc = new Mesh(this.discGeo, discMat);
    this.disc.frustumCulled = false;
    this.disc.renderOrder = 3;
    this.disc.visible = false;

    /* The beacon: a column of light, brightest where it faces the camera, thinning out as it climbs. */
    const beaconMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    const y = positionGeometry.y;
    beaconMat.colorNode = this.beaconColor
      .mul(pow(facing(), 1.6))
      .mul(pow(float(1).sub(y), 1.4))
      .mul(sin(y.mul(36).sub(time.mul(5))).mul(0.22).add(0.78))
      .mul(this.beaconGlow)
      .mul(2.4);
    beaconMat.fog = false;
    this.beacon = new Mesh(new CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0), beaconMat);
    this.beacon.frustumCulled = false;
    this.beacon.renderOrder = 7;
    this.beacon.visible = false;

    /* A body coming down: a white-hot head in a halo of fire, and a tail of flame streaming back up its path. */
    const headMat = addLight(new MeshBasicNodeMaterial());
    headMat.colorNode = mix(this.fallerHot, vec3(1, 0.95, 0.85), pow(facing(), 2)).mul(4);
    headMat.fog = false;
    const head = new Mesh(new SphereGeometry(1, 16, 12), headMat);
    const haloMat = addLight(new MeshBasicNodeMaterial());
    haloMat.colorNode = this.fallerHot.mul(pow(facing(), 2.5)).mul(1.4);
    haloMat.fog = false;
    const halo = new Mesh(new SphereGeometry(1, 16, 12), haloMat);
    halo.scale.setScalar(2.4);
    const tailMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    tailMat.colorNode = mix(this.fallerHot.mul(3), vec3(1, 0.22, 0.05).mul(0.9), pow(y, 0.6))
      .mul(pow(float(1).sub(y), 1.3))
      .mul(pow(facing(), 1.2));
    tailMat.fog = false;
    /* Wide at the head (y = 0) and drawn to a point at the end of the tail (y = 1). */
    this.fallerTail = new Mesh(new CylinderGeometry(0.02, 1, 1, 14, 1, true).translate(0, 0.5, 0), tailMat);
    this.faller = new Group();
    this.faller.add(this.fallerTail, halo, head);
    for (const o of [head, halo, this.fallerTail]) {
      o.frustumCulled = false;
      o.renderOrder = 7;
    }
    this.faller.visible = false;

    /* The crystals a meteor leaves in its crater: warm where the beasts' husks are cold. */
    this.crystalMat = new MeshStandardMaterial({ color: 0xffc98a, emissive: 0xff7a1e, emissiveIntensity: 1.6, roughness: 0.22, metalness: 0, flatShading: true });
    this.crystals = new Group();
    const shard = new OctahedronGeometry(1, 0).scale(0.55, 1.6, 0.55);
    for (const [x, z, s, lean, turn] of SHARDS) {
      const m = new Mesh(shard, this.crystalMat);
      m.position.set(x * 2.2, s * 2, z * 2.2);
      m.scale.setScalar(s * 2.2);
      m.rotation.set(lean, turn, lean * 0.6);
      m.castShadow = true;
      this.crystals.add(m);
    }
    this.crystals.visible = false;

    /* The wreck: a hull nose-down in the snow, a wing torn half off, the other lying apart, engines still glowing. */
    const hull = new MeshStandardMaterial({ color: 0x5c626b, metalness: 0.75, roughness: 0.42 });
    const burnt = new MeshStandardMaterial({ color: 0x24201e, metalness: 0.2, roughness: 0.9 });
    this.wreckLamps = new MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff6a1a, emissiveIntensity: 2.4, roughness: 0.6 });
    this.wreck = new Group();
    this.wreck.scale.setScalar(1.4);
    const body = new Group();
    body.rotation.z = -0.17;
    body.position.y = 1.2;
    const part = (geo: BufferGeometry, mat: MeshStandardMaterial, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, into: Group = body): Mesh => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      into.add(m);
      return m;
    };
    part(new BoxGeometry(30, 6.5, 8.5), hull, 0, 2.5, 0);
    part(new BoxGeometry(20, 2.2, 6), burnt, -2, 6.4, 0);
    part(new CylinderGeometry(0.6, 4.6, 9, 6).rotateZ(-Math.PI / 2), burnt, 19, 2.2, 0);
    for (const side of [-1, 1]) {
      part(new CylinderGeometry(2.0, 2.4, 7, 10).rotateZ(Math.PI / 2), hull, -17.5, 2.6, side * 2.9);
      part(new CylinderGeometry(1.6, 1.6, 0.4, 10).rotateZ(Math.PI / 2), this.wreckLamps, -21.1, 2.6, side * 2.9);
    }
    part(new BoxGeometry(7, 7, 0.7), hull, -12, 8, 0, 0, 0, 0.45);
    part(new BoxGeometry(11, 0.9, 13), hull, 1, 1.4, 10.5, 0.32, 0.15, -0.08);
    part(new BoxGeometry(16, 0.35, 0.35), this.wreckLamps, 0, 5.85, 4.3);
    part(new BoxGeometry(16, 0.35, 0.35), this.wreckLamps, 0, 5.85, -4.3);
    this.wreck.add(body);
    part(new BoxGeometry(12, 0.9, 10), burnt, -6, -0.1, -17, 0.12, 0.8, 0.05, this.wreck);
    part(new BoxGeometry(3.5, 2.2, 2.6), hull, 9, 0.2, -11, 0.4, 1.1, 0.3, this.wreck);
    part(new BoxGeometry(2.4, 1.4, 4), burnt, -14, 0.1, 12, 0.2, 0.4, -0.3, this.wreck);
    part(new BoxGeometry(5, 0.6, 1.8), hull, 16, 0, 9, 0, 2.2, 0.2, this.wreck);
    this.wreck.visible = false;

    /* The signal: two rings of broken light turning over the ruins, one each way. */
    const haloRingMat = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
    const g = positionGeometry;
    const dash = smoothstep(0.35, 0.45, fract(atan(g.x, g.z).div(Math.PI * 2).mul(18)));
    haloRingMat.colorNode = vec3(SIGNAL.r, SIGNAL.g, SIGNAL.b).mul(dash.mul(0.8).add(0.2)).mul(this.haloGlow).mul(2.2);
    haloRingMat.fog = false;
    for (const [r, tube] of [[11, 0.35], [17, 0.45]] as const) {
      const ring = new Mesh(new TorusGeometry(1, tube / r, 6, 96).rotateX(-Math.PI / 2), haloRingMat);
      ring.scale.setScalar(r);
      ring.frustumCulled = false;
      ring.renderOrder = 7;
      ring.visible = false;
      this.halos.push(ring);
    }

    /*
     * Never culled: the scene's warm-up draws every object once behind the loading card to build its
     * pipelines, and one that is culled there (they sit at the origin until an encounter places them) is
     * built on the frame it first appears instead, a 10 ms hitch at the moment of impact.
     */
    for (const group of [this.crystals, this.wreck]) group.traverse((o) => (o.frustumCulled = false));
    this.objects = [this.disc, this.beacon, this.faller, this.crystals, this.wreck, ...this.halos];
  }

  /** A moment of an encounter (sim EV_ENCOUNTER), at a point in the simulation's metres. */
  event(kind: number, what: number, x: number, z: number): void {
    const half = MAP_SIZE / 2;
    const fx = this.effects;
    const rx = x - half;
    const rz = z - half;
    if (what === ENC_EV_ARRIVE) {
      if (kind === ENC_METEOR) fx.crash(rx, rz, METEOR_RADIUS);
      else if (kind === ENC_WRECK) fx.crash(rx, rz, WRECK_RADIUS * 1.4);
      return;
    }
    if (what === ENC_EV_DONE) {
      if (kind === ENC_METEOR) {
        fx.strike(rx, rz, 10);
        fx.smelt(rx, rz);
      } else if (kind === ENC_RUIN) {
        fx.strike(rx, rz, RUIN_REACH * 0.6);
        fx.smelt(rx, rz);
      } else if (kind === ENC_WRECK) {
        fx.blast(rx, this.terrain.heightAt(x, z) + 3, rz, 5);
      }
      return;
    }
    if (what === ENC_EV_FAILED && kind === ENC_METEOR) fx.smelt(rx, rz);
  }

  /** Per frame, after the units: draw the encounter under way, if there is one. The camera and what it looks at are in render metres. */
  update(sim: Sim, dist: number, dt: number, camX: number, camZ: number, focusX: number, focusZ: number): void {
    const n = sim.encounters;
    const half = MAP_SIZE / 2;
    const terrain = this.terrain;
    this.clock += dt;
    this.disc.visible = false;
    this.beacon.visible = false;
    this.faller.visible = false;
    this.crystals.visible = false;
    this.wreck.visible = false;
    for (const h of this.halos) h.visible = false;
    if (n.phase === ENC_IDLE) {
      this.count = -1;
      return;
    }
    if (n.count !== this.count) {
      this.count = n.count;
      this.fade = 0;
      this.lastProgress = n.progress;
      /* Beyond what the camera looks at and off to one side: it crosses the frame on a diagonal instead of hiding behind its own beacon. */
      this.fromYaw = Math.atan2(focusZ - camZ, focusX - camX) + 0.8;
      if (n.kind === ENC_WRECK) this.placeWreck(n.x, n.z);
    }
    this.fade = Math.min(1, this.fade + dt / 0.8);
    if (n.timer !== this.lastTimer) {
      this.lastTimer = n.timer;
      this.lag = 0;
    } else {
      this.lag = Math.min(DT, this.lag + dt);
    }
    const timer = Math.max(0, n.timer - this.lag);
    const ground = terrain.heightAt(n.x, n.z);
    const fade = this.fade;
    const warn = n.phase === ENC_WARN;
    const discOn = dist < DISC_UNTIL;
    switch (n.kind) {
      case ENC_METEOR:
        if (warn) {
          const p = 1 - timer / METEOR_WARN;
          this.showDisc(n.x, n.z, METEOR_RADIUS, RED, this.blink(timer) * fade, 0, 0, 1, -0.6 - 1.6 * p, 1, discOn);
          this.showBeacon(n.x, n.z, ground, RED, 0.45 * fade, dist);
          this.fall(n.x, n.z, ground, timer, METEOR_PATH, METEOR_PITCH, METEOR_FAST, METEOR_SLOW, 6 + 4 * p, GOLD, false);
        } else {
          /* The crystals in the crater; the ring round them runs down as the time to take them does. */
          this.crystals.visible = dist < BEACON_UNTIL;
          this.crystals.position.set(n.x - half, ground - 0.8, n.z - half);
          this.crystalMat.emissiveIntensity = 1.3 + 0.5 * Math.sin(this.clock * 2.2);
          this.showDisc(n.x, n.z, METEOR_REACH, GOLD, fade, timer / METEOR_CACHE, 1, 0.6, 0.35, 0, discOn);
          this.showBeacon(n.x, n.z, ground, GOLD, 0.8 * fade, dist);
        }
        break;
      case ENC_STAMPEDE:
        if (warn) {
          const gx = n.ax;
          const gz = n.az;
          this.showDisc(gx, gz, STAMPEDE_EXIT, AMBER, this.blink(timer) * fade, 0, 0, 1, -1.2, 0.6, discOn);
          this.showBeacon(gx, gz, terrain.heightAt(gx, gz), AMBER, 0.7 * fade, dist);
        } else {
          this.herdDust(sim, dt);
        }
        break;
      case ENC_RUIN: {
        const reading = n.progress > this.lastProgress;
        /* The last half minute the signal flickers, going out. */
        const going = timer < 30 ? 0.55 + 0.45 * Math.abs(Math.sin(this.clock * 6)) : 1;
        this.showDisc(n.x, n.z, RUIN_REACH, SIGNAL, fade * going, n.progress, 1, 1, reading ? -1.4 : -0.35, 0.5, discOn);
        this.showBeacon(n.x, n.z, ground, SIGNAL, (reading ? 1.3 : 0.9) * fade * going, dist);
        const spin = reading ? 1.6 : 0.35;
        for (let k = 0; k < this.halos.length; k++) {
          const h = this.halos[k];
          h.visible = discOn;
          h.position.set(n.x - half, ground + 7 + k * 7 + Math.sin(this.clock * 0.9 + k) * 0.8, n.z - half);
          h.rotation.set(0.12 + k * 0.1, this.clock * spin * (k === 0 ? 1 : -1), 0.08);
        }
        this.haloGlow.value = fade * going * (0.6 + 0.4 * Math.min(1, n.progress * 3 + (reading ? 0.5 : 0)));
        this.lastProgress = n.progress;
        break;
      }
      case ENC_WRECK:
        if (warn) {
          const p = 1 - timer / WRECK_WARN;
          this.showDisc(n.x, n.z, WRECK_RADIUS, RED, this.blink(timer) * fade, 0, 0, 1, -0.8 - 1.6 * p, 1, discOn);
          this.fall(n.x, n.z, ground, timer, WRECK_PATH, WRECK_PITCH, WRECK_FAST, WRECK_SLOW, 4 + 3 * p, AMBER, true);
        } else {
          this.wreck.visible = dist < BEACON_UNTIL;
          const working = n.progress > this.lastProgress;
          this.lastProgress = n.progress;
          this.wreckLamps.emissiveIntensity = 1.6 + Math.sin(this.clock * 13) * 0.4 + Math.sin(this.clock * 3.1) * 0.6;
          this.showDisc(n.x, n.z, WRECK_REACH, AMBER, fade, n.progress, 1, working ? 0.8 : 0.3, working ? -0.9 : -0.25, 0.3, discOn);
          this.showBeacon(n.x, n.z, ground, AMBER, 0.55 * fade, dist);
          this.wreckFx(working, dt);
        }
        break;
    }
  }

  /** The warning blinks faster as the moment comes, and holds steady before that. */
  private blink(timer: number): number {
    if (timer > 6) return 0.85;
    const rate = 2 + (6 - timer) * 1.4;
    return 0.55 + 0.45 * (Math.sin(this.clock * rate * Math.PI * 2) > 0 ? 1 : 0);
  }

  private showDisc(x: number, z: number, r: number, color: Color, glow: number, fill: number, band: number, waves: number, speed: number, wash: number, on: boolean): void {
    if (!on) return;
    if (x !== this.drapedX || z !== this.drapedZ || r !== this.drapedR) this.drape(x, z, r);
    this.disc.visible = true;
    this.discColor.value.set(color.r, color.g, color.b);
    this.discGlow.value = glow;
    this.discFill.value = fill;
    this.discBand.value = band;
    this.discWaves.value = waves;
    this.discSpeed.value = speed;
    this.discWash.value = wash;
  }

  /** Lay the disc over the ground round a site: once per site, not per frame. */
  private drape(x: number, z: number, r: number): void {
    this.drapedX = x;
    this.drapedZ = z;
    this.drapedR = r;
    const attr = this.discGeo.getAttribute('position') as BufferAttribute;
    const pos = attr.array as Float32Array;
    const terrain = this.terrain;
    for (let i = 0; i < attr.count; i++) {
      const gx = Math.max(0, Math.min(MAP_SIZE, x + pos[i * 3] * r));
      const gz = Math.max(0, Math.min(MAP_SIZE, z + pos[i * 3 + 2] * r));
      pos[i * 3 + 1] = terrain.heightAt(gx, gz) + LIFT;
    }
    attr.needsUpdate = true;
    const half = MAP_SIZE / 2;
    this.disc.position.set(x - half, 0, z - half);
    this.disc.scale.set(r, 1, r);
  }

  /** A column of light over a site, wide and tall enough to find from high above the field. */
  private showBeacon(x: number, z: number, ground: number, color: Color, glow: number, dist: number): void {
    if (dist > BEACON_UNTIL) return;
    const half = MAP_SIZE / 2;
    const r = 1.6 + dist * 0.003;
    const h = Math.min(4000, 260 + dist * 0.35);
    this.beacon.visible = true;
    this.beacon.position.set(x - half, ground, z - half);
    this.beacon.scale.set(r, h, r);
    this.beaconColor.value.set(color.r, color.g, color.b);
    const near = Math.min(1, Math.max(0, (dist - BEACON_NEAR) / (BEACON_FULL - BEACON_NEAR)));
    this.beaconGlow.value = glow * (0.3 + 0.7 * near);
  }

  /**
   * A body coming down on a site, `timer` seconds before it hits: it hangs far off in the sky, a growing
   * light, until the last few seconds, and then comes in faster and faster.
   */
  private fall(x: number, z: number, ground: number, timer: number, path: number, pitch: number, fast: number, slow: number, size: number, hot: Color, sooty: boolean): void {
    const half = MAP_SIZE / 2;
    const c = Math.cos(pitch);
    this.back.set(Math.cos(this.fromYaw) * c, Math.sin(pitch), Math.sin(this.fromYaw) * c);
    const left = Math.min(path, timer * (fast + slow * timer));
    const speed = left < path ? fast + 2 * slow * timer : 0;
    const hx = x - half + this.back.x * left;
    const hy = ground + this.back.y * left + size;
    const hz = z - half + this.back.z * left;
    this.faller.visible = true;
    this.faller.position.set(hx, hy, hz);
    this.faller.scale.setScalar(size);
    this.fallerHot.value.set(hot.r, hot.g, hot.b);
    this.fallerTail.quaternion.setFromUnitVectors(UP, this.back);
    /* The tail is longer the faster it comes. */
    this.fallerTail.scale.set(1.1, Math.max(8, (speed * 0.3) / size), 1.1);
    this.effects.streak(hx, hy, hz, size, sooty);
  }

  /** Snow thrown up behind each beast of the herd that the player can see. */
  private herdDust(sim: Sim, dt: number): void {
    this.dustLeft -= dt;
    if (this.dustLeft > 0) return;
    this.dustLeft = DUST_EVERY;
    const half = MAP_SIZE / 2;
    const fog = sim.fog[0];
    const nest = sim.beasts.nest;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== TEAM_BEAST || nest[i] !== NEST_STAMPEDE) continue;
      if (!fog.isVisible(sim.uX[i], sim.uZ[i])) continue;
      this.effects.dust(sim.uX[i] - half, sim.uZ[i] - half, UNIT_DEFS[sim.uKind[i]].radius);
    }
  }

  /** The wreck burns, and sparks fly where the crew is cutting it up. */
  private wreckFx(working: boolean, dt: number): void {
    this.plumeLeft -= dt;
    if (this.plumeLeft <= 0) {
      this.plumeLeft = PLUME_EVERY;
      const k = this.plumeNext;
      this.plumeNext = 1 - k;
      this.effects.plume(this.plumeAt[k * 3], this.plumeAt[k * 3 + 1], this.plumeAt[k * 3 + 2]);
    }
    if (!working) return;
    this.sparkLeft -= dt;
    if (this.sparkLeft > 0) return;
    this.sparkLeft = SPARK_EVERY;
    const k = Math.floor(Math.random() * 5);
    this.effects.sparks(this.sparkAt[k * 3], this.sparkAt[k * 3 + 1], this.sparkAt[k * 3 + 2]);
  }

  /** Set the wreck down where it fell, turned the way the site says, and note where it smokes and is cut. */
  private placeWreck(x: number, z: number): void {
    const half = MAP_SIZE / 2;
    const w = this.wreck;
    w.position.set(x - half, this.terrain.heightAt(x, z) - 1.4, z - half);
    w.rotation.set(0, (x * 0.0137 + z * 0.0291) % (Math.PI * 2), 0);
    w.updateMatrixWorld(true);
    const body = w.children[0];
    const at = (out: Float32Array, k: number, lx: number, ly: number, lz: number): void => {
      this.tmp.set(lx, ly, lz).applyMatrix4(body.matrixWorld);
      out[k * 3] = this.tmp.x;
      out[k * 3 + 1] = this.tmp.y;
      out[k * 3 + 2] = this.tmp.z;
    };
    at(this.plumeAt, 0, -4, 8, 1);
    at(this.plumeAt, 1, 14, 5, -2);
    for (let k = 0; k < 5; k++) at(this.sparkAt, k, -12 + k * 6, 6.2, (k % 2 === 0 ? 1 : -1) * 4.4);
  }
}
