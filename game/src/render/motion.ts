import {
  LAYER_AIR,
  LAYER_ORBIT,
  MAX_UNITS,
  UNIT_ARTILLERY,
  UNIT_BEAST_COUNT,
  UNIT_BEAST_FIRST,
  UNIT_DEFS,
  UNIT_DRONE,
  UNIT_DROPMECH,
  UNIT_FOOT,
  UNIT_FROSTSPINE,
  UNIT_HEAVY,
  UNIT_HERO,
  UNIT_LAUNCHER,
  UNIT_LIGHTMECH,
  UNIT_MECH,
  UNIT_SNIPER,
  UNIT_SOLDIER,
  UNIT_STAREATER,
} from '../sim/defs';
import type { Sim } from '../sim/sim';
import type { Terrain } from '../sim/terrain';

/*
 * Whole-body motion for every unit (docs/04 §11): what a model does with its body as a whole, written
 * into its instance matrix. It reads the simulation and never writes it.
 */

const VEHICLE = 0;
const INFANTRY = 1;
const WALKER = 2;
const AIR = 3;
const ORBIT = 4;
const BEAST = 5;
const BEAST_AIR = 6;

interface Style {
  /** How much of the slope under it the body takes, 0 (stays upright) to 1. */
  follow: number;
  /** How fast the body swings round to where the simulation points it, per second. */
  turn: number;
  /** Nose up per m/s² of acceleration: a vehicle squats back as it pulls away, an aircraft dips. */
  pitch: number;
  /** Roll per (rad/s × m/s) of turning: a vehicle leans out of the turn, an aircraft banks into it. */
  lean: number;
  /** Metres per step, as a share of the unit's height, and how high a step lifts the body. */
  stride: number;
  bob: number;
  /** Side-to-side roll at each step, in radians. */
  sway: number;
  /** How far a shot throws the body back, as a share of its radius, and how far it lifts the nose. */
  kick: number;
  kickPitch: number;
}

const STYLES: Style[] = [
  { follow: 1, turn: 5, pitch: 0.004, lean: -0.0035, stride: 0, bob: 0, sway: 0, kick: 0.08, kickPitch: 0.035 },
  { follow: 0.2, turn: 14, pitch: 0, lean: 0, stride: 0.6, bob: 0.035, sway: 0.03, kick: 0.05, kickPitch: 0.03 },
  { follow: 0.45, turn: 6, pitch: 0, lean: 0, stride: 0.45, bob: 0.028, sway: 0.035, kick: 0.05, kickPitch: 0.025 },
  { follow: 0, turn: 3, pitch: -0.006, lean: 0.006, stride: 0, bob: 0, sway: 0, kick: 0.03, kickPitch: 0.02 },
  { follow: 0, turn: 2, pitch: 0, lean: 0, stride: 0, bob: 0, sway: 0, kick: 0, kickPitch: 0 },
  { follow: 0.8, turn: 9, pitch: 0, lean: 0, stride: 0.9, bob: 0.05, sway: 0.04, kick: 0.06, kickPitch: 0.03 },
  { follow: 0, turn: 4, pitch: -0.005, lean: 0.005, stride: 0, bob: 0, sway: 0, kick: 0.03, kickPitch: 0.02 },
];

function styleOf(kind: number): number {
  const def = UNIT_DEFS[kind];
  const beast = kind >= UNIT_BEAST_FIRST && kind < UNIT_BEAST_FIRST + UNIT_BEAST_COUNT;
  if (def.layer === LAYER_ORBIT) return ORBIT;
  if (def.layer === LAYER_AIR) return beast ? BEAST_AIR : AIR;
  if (beast) return BEAST;
  if (kind === UNIT_SOLDIER || kind === UNIT_FOOT || kind === UNIT_HEAVY || kind === UNIT_SNIPER) return INFANTRY;
  if (kind === UNIT_MECH || kind === UNIT_LIGHTMECH || kind === UNIT_DROPMECH || kind === UNIT_HERO) return WALKER;
  return VEHICLE;
}

const STYLE = new Uint8Array(UNIT_DEFS.length);
/** How hard a shot kicks, per kind: the guns that throw the most get the most. */
const KICK = new Float32Array(UNIT_DEFS.length);
for (let k = 0; k < UNIT_DEFS.length; k++) {
  STYLE[k] = styleOf(k);
  const def = UNIT_DEFS[k];
  KICK[k] = k === UNIT_ARTILLERY ? 2.4 : k === UNIT_LAUNCHER ? 1.4 : k === UNIT_SNIPER ? 1.6 : 1;
  /* A beast that fights up close throws itself forward instead. */
  if (STYLE[k] === BEAST && def.range < 12) KICK[k] = -2.5;
}

/** How fast a turret swings round, in radians a second. */
const TURRET_RATE = 2.2;

const wrap = (a: number): number => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class Motion {
  private readonly terrain: Terrain;
  /** The kind each slot held when it was last drawn, or -1: a change means a new unit. */
  private readonly kind = new Int16Array(MAX_UNITS).fill(-1);
  private readonly seenAt = new Float32Array(MAX_UNITS);
  private readonly px = new Float32Array(MAX_UNITS);
  private readonly pz = new Float32Array(MAX_UNITS);
  private readonly yaw = new Float32Array(MAX_UNITS);
  /** The ground's tilt under the unit, smoothed: x and z of its up vector. */
  private readonly nx = new Float32Array(MAX_UNITS);
  private readonly nz = new Float32Array(MAX_UNITS);
  private readonly speed = new Float32Array(MAX_UNITS);
  private readonly accel = new Float32Array(MAX_UNITS);
  private readonly turnRate = new Float32Array(MAX_UNITS);
  private readonly phase = new Float32Array(MAX_UNITS);
  /** The turret's turn against the hull, for a model with a turret. */
  private readonly turret = new Float32Array(MAX_UNITS);
  /** Metres a foot travels per radian of gait, per kind with legs (models.ts ModelGeometry.reach); 0 without. */
  private readonly reach = new Float32Array(UNIT_DEFS.length);
  /** 1 the moment a shot is fired, easing back to 0. */
  private readonly recoil = new Float32Array(MAX_UNITS);
  /** 1 the moment a heavy blow lands, easing back to 0. */
  private readonly jolt = new Float32Array(MAX_UNITS);
  private readonly hp = new Float32Array(MAX_UNITS);
  private clock = 0;
  private dt = 0;
  private frame = 0;
  /** Whether the camera is close enough for the small motions (steps, sway, breathing, shakes) to show. */
  private near = true;
  /* This frame's easing factors, worked out once and not per unit. */
  private kRecoil = 1;
  private kJolt = 1;
  private kSpeed = 0;
  private kAccel = 0;
  private kTurn = 0;
  private kGround = 0;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
  }

  /** A kind whose model walks on legs: the steps follow the legs, so the feet stay where they are put down. */
  setReach(kind: number, reach: number): void {
    this.reach[kind] = reach;
  }

  /** The unit fired this step. */
  fired(i: number): void {
    if (i >= 0 && i < MAX_UNITS) this.recoil[i] = 1;
  }

  /** Once a frame, before place(). `near` says the camera is close enough for the small motions to show. */
  begin(clock: number, dt: number, near = true): void {
    this.clock = clock;
    this.dt = dt;
    this.near = near;
    this.frame++;
    this.kRecoil = Math.exp(-dt * 7);
    this.kJolt = Math.exp(-dt * 9);
    this.kSpeed = Math.min(1, dt * 6);
    this.kAccel = Math.min(1, dt * 4);
    this.kTurn = Math.min(1, dt * 5);
    /* The slope is sampled every other frame, so its easing step is doubled. */
    this.kGround = Math.min(1, dt * 16);
  }

  /**
   * Bring unit `i` up to date and write its matrix into `m` at `o`. `lift` raises the body along its own
   * up axis (a box stands on its middle); `w` and `h` scale it across and up.
   */
  place(sim: Sim, i: number, ground: number, m: Float32Array, o: number, x: number, z: number, lift = 0, w = 1, h = 1): void {
    const kind = sim.uKind[i];
    const def = UNIT_DEFS[kind];
    const st = STYLES[STYLE[kind]];
    const style = STYLE[kind];
    const sx = sim.uX[i];
    const sz = sim.uZ[i];
    const heading = sim.uHeading[i];
    const dt = this.dt;
    const t = this.clock;

    /* A unit not drawn last frame, a new unit in an old slot, or one that jumped: start it as it stands. */
    const gap = t - this.seenAt[i];
    const mx = sx - this.px[i];
    const mz = sz - this.pz[i];
    const jump = Math.sqrt(mx * mx + mz * mz);
    const fresh = this.kind[i] !== kind || gap > Math.max(0.25, dt * 3) || jump > def.speed * Math.max(dt, 1 / 60) * 6 + 4;
    if (fresh) {
      this.kind[i] = kind;
      this.yaw[i] = heading;
      this.speed[i] = 0;
      this.accel[i] = 0;
      this.turnRate[i] = 0;
      this.recoil[i] = 0;
      this.jolt[i] = 0;
      this.hp[i] = sim.uHp[i];
      this.nx[i] = 0;
      this.nz[i] = 0;
      this.phase[i] = i * 0.7;
      this.turret[i] = 0;
      this.px[i] = sx;
      this.pz[i] = sz;
    }
    this.seenAt[i] = t;

    if (dt > 0) {
      const raw = fresh ? 0 : jump / dt;
      const before = this.speed[i];
      /* Steps come in whole ticks, so a frame sees none or two of them: the speed is read through a filter. */
      const speed = before + (Math.min(raw, def.speed * 1.5 + 1) - before) * this.kSpeed;
      this.speed[i] = speed;
      this.accel[i] += ((speed - before) / dt - this.accel[i]) * this.kAccel;
      const turn = wrap(heading - this.yaw[i]);
      const step = turn * Math.min(1, dt * st.turn);
      this.yaw[i] = wrap(this.yaw[i] + step);
      this.turnRate[i] += (step / dt - this.turnRate[i]) * this.kTurn;
      this.recoil[i] *= this.kRecoil;
      this.jolt[i] *= this.kJolt;
      const hp = sim.uHp[i];
      if (hp < this.hp[i]) {
        const blow = Math.min(1, 0.35 + (6 * (this.hp[i] - hp)) / Math.max(1, def.hp));
        if (blow > this.jolt[i]) this.jolt[i] = blow;
      }
      this.hp[i] = hp;
    }
    this.px[i] = sx;
    this.pz[i] = sz;

    /* The slope under the body, from the ground either side of it; every other frame is enough. */
    if (st.follow > 0 && (fresh || ((this.frame + i) & 1) === 0)) {
      const terrain = this.terrain;
      const r = Math.max(1.5, def.radius * 0.8);
      const gx = (terrain.heightAt(sx + r, sz) - terrain.heightAt(sx - r, sz)) / (2 * r);
      const gz = (terrain.heightAt(sx, sz + r) - terrain.heightAt(sx, sz - r)) / (2 * r);
      const len = Math.sqrt(gx * gx + 1 + gz * gz);
      const ux = (-gx / len) * st.follow;
      const uz = (-gz / len) * st.follow;
      const k = fresh ? 1 : this.kGround;
      this.nx[i] += (ux - this.nx[i]) * k;
      this.nz[i] += (uz - this.nz[i]) * k;
    }

    const speed = this.speed[i];
    const pace = Math.min(1.5, speed / Math.max(1, def.speed));
    let pitch = clamp(this.accel[i] * st.pitch, -0.08, 0.08);
    let roll = clamp(this.turnRate[i] * speed * st.lean, -0.45, 0.45);
    let y = ground + sim.uAlt[i];
    let along = 0;
    let sy = 1;
    let sxz = 1;

    const near = this.near;
    const reach = this.reach[kind];
    if (st.stride > 0 || reach > 0) {
      /*
       * Steps: up and down twice a stride, swaying onto each foot in turn. A big body takes slower steps.
       * A model with legs steps with them: a foot on the ground moves back against the body as fast as the
       * body goes forward, and the body rides highest as the legs pass each other.
       */
      const stride = Math.max(0.6, def.height * st.stride);
      this.phase[i] += reach > 0 ? (dt * speed) / reach : ((dt * speed) / stride) * Math.PI;
      const ph = this.phase[i];
      if (near && st.stride > 0) {
        const gait = Math.min(1, pace * 1.5);
        const sp = reach > 0 ? Math.cos(ph) : Math.sin(ph);
        y += Math.abs(sp) * def.height * st.bob * gait;
        roll += sp * st.sway * gait;
      }
    }
    if (!near) {
      /* From far off only the hover is worth its sines: a ship that sits dead still in the air looks parked. */
      if (style === AIR || style === BEAST_AIR) y += Math.sin(t * 1.3 + i * 1.7) * 0.7;
    } else if (style === AIR || style === BEAST_AIR) {
      /* What hovers floats up and down, and drifts a little round its axis. */
      y += Math.sin(t * 1.3 + i * 1.7) * 0.7;
      roll += Math.sin(t * 0.9 + i * 2.3) * 0.03;
      pitch += Math.sin(t * 0.7 + i * 1.1) * 0.02;
      if (kind === UNIT_DRONE) {
        y += Math.sin(t * 7.3 + i * 3.1) * 0.25;
        roll += Math.sin(t * 5.9 + i) * 0.05;
      }
    } else if (style === ORBIT) {
      roll += Math.sin(t * 0.25 + i) * 0.04;
      pitch += Math.sin(t * 0.19 + i * 1.3) * 0.02;
    }
    if (near && (style === BEAST || style === BEAST_AIR)) {
      /* Crystal life breathes: it swells and settles, the great ones slowly. */
      const big = kind === UNIT_STAREATER || kind === UNIT_FROSTSPINE || def.radius > 10;
      const breath = Math.sin(t * (big ? 0.9 : 1.7) + i * 0.9) * (big ? 0.025 : 0.035);
      sy += breath;
      sxz -= breath * 0.5;
    }

    /* A shot throws the body back and lifts its nose; a beast's blow throws it forward. */
    const kick = this.recoil[i] * KICK[kind];
    along -= kick * st.kick * def.radius;
    pitch += kick * st.kickPitch;
    /* A heavy blow shakes it; the great ones barely feel it. */
    const jolt = this.jolt[i] * (def.radius > 10 ? 0.3 : 1);
    if (near && jolt > 0.01) {
      pitch += Math.sin(t * 37 + i) * jolt * 0.06;
      roll += Math.cos(t * 31 + i * 1.7) * jolt * 0.05;
    }

    /* The basis: up from the ground and the tilts, forward along the heading, left from the two. */
    const yaw = this.yaw[i];
    const fx0 = Math.sin(yaw);
    const fz0 = Math.cos(yaw);
    const lx0 = fz0;
    const lz0 = -fx0;
    let upx = this.nx[i] - fx0 * pitch + lx0 * roll;
    let upy = Math.sqrt(Math.max(0.01, 1 - this.nx[i] * this.nx[i] - this.nz[i] * this.nz[i]));
    let upz = this.nz[i] - fz0 * pitch + lz0 * roll;
    let len = Math.sqrt(upx * upx + upy * upy + upz * upz);
    upx /= len;
    upy /= len;
    upz /= len;
    const dot = fx0 * upx + fz0 * upz;
    let fx = fx0 - upx * dot;
    let fy = -upy * dot;
    let fz = fz0 - upz * dot;
    len = Math.sqrt(fx * fx + fy * fy + fz * fz);
    fx /= len;
    fy /= len;
    fz /= len;
    const lx = upy * fz - upz * fy;
    const ly = upz * fx - upx * fz;
    const lz = upx * fy - upy * fx;

    const sw = w * sxz;
    const sh = h * sy;
    m[o] = lx * sw; m[o + 1] = ly * sw; m[o + 2] = lz * sw; m[o + 3] = 0;
    m[o + 4] = upx * sh; m[o + 5] = upy * sh; m[o + 6] = upz * sh; m[o + 7] = 0;
    m[o + 8] = fx * sw; m[o + 9] = fy * sw; m[o + 10] = fz * sw; m[o + 11] = 0;
    m[o + 12] = x + upx * lift * sy + fx * along;
    m[o + 13] = y + upy * lift * sy + fy * along;
    m[o + 14] = z + upz * lift * sy + fz * along;
    m[o + 15] = 1;
  }

  /**
   * The pose of a model with moving parts (docs/04 §11), after place() for the same unit: the turret's
   * turn against the hull, the recoil, the gait phase and how much of a gait the legs make.
   */
  pose(sim: Sim, i: number, out: Float32Array, o: number): void {
    const def = UNIT_DEFS[sim.uKind[i]];
    const speed = this.speed[i];
    const target = sim.uTarget[i];
    let want = 0;
    if (target >= 0) {
      want = wrap(Math.atan2(sim.targetX(target) - sim.uX[i], sim.targetZ(target) - sim.uZ[i]) - this.yaw[i]);
    } else if (this.near && speed < 0.5) {
      /* A crew that has nothing to shoot at looks about. */
      want = Math.sin(this.clock * 0.35 + i * 1.3) * 0.5;
    }
    const step = TURRET_RATE * this.dt;
    this.turret[i] = wrap(this.turret[i] + clamp(wrap(want - this.turret[i]), -step, step));
    out[o] = this.turret[i];
    out[o + 1] = this.recoil[i];
    out[o + 2] = this.phase[i];
    out[o + 3] = Math.min(1, speed / Math.max(0.5, def.speed * 0.35));
  }
}
