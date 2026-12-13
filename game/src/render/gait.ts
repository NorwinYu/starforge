import { Matrix4, type Object3D, Vector3 } from 'three';
import { MAP_SIZE, UNIT_DEFS } from '../sim/defs';
import type { Sim } from '../sim/sim';
import type { Terrain } from '../sim/terrain';
import type { AssemblyModel } from './models';

/*
 * The hero machine's walk (docs/04 §11). The feet are planted on the ground and stepped in turn, the legs
 * reach them by two-bone inverse kinematics, the hips ride up and down with the steps; the lower body
 * faces the way the machine walks and the upper body the way it aims.
 *
 * The assembly's parts all rest unrotated with their origin on their joint (tools/blender/lib/kit.py), so
 * every pose here is a rotation from rest; nothing accumulates from frame to frame.
 */

/** How far the upper body may twist from the legs, in radians, before the legs turn to follow. */
const TWIST = 1.1;
/** How far a planted foot may fall behind before it steps, at most; and the least distance worth a step. */
const STEP_MAX = 2.6;
const STEP_MIN = 0.45;
/** How low the hips sink at a run, and how high a stride lifts them. */
const CROUCH = 0.7;
const BOB = 0.18;
/** How far the arms swing forward for every metre the feet are drawn up in a jump, in radians. */
const ARM_TUCK = 1.6;

const wrap = (a: number): number => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const smooth = (t: number): number => t * t * (3 - 2 * t);

interface Leg {
  thigh: Object3D;
  shin: Object3D;
  foot: Object3D;
  /** The joints at rest, in the machine's own frame (x left, y up, z forward). */
  hip: Vector3;
  ankle: Vector3;
  /** The rest angles of the thigh and shin, forward of straight down, and their lengths. */
  thigh0: number;
  shin0: number;
  l1: number;
  l2: number;
  /** Where the foot is planted, in world x and z; and, while it swings, where it left and where it lands. */
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  /** How far through its swing the foot is, 0 to 1, or -1 while it is planted. */
  swing: number;
  span: number;
}

export class HeroGait {
  private readonly root: Object3D;
  private readonly pelvis: Object3D | undefined;
  private readonly waist: Object3D | undefined;
  private readonly chest: Object3D | undefined;
  private readonly head: Object3D | undefined;
  private readonly armL: Object3D | undefined;
  private readonly armR: Object3D | undefined;
  private readonly cannon: Object3D | undefined;
  private readonly rest = new Map<Object3D, Vector3>();
  private readonly legs: Leg[] = [];
  private readonly terrain: Terrain;
  private ready = false;
  private px = 0;
  private pz = 0;
  private vx = 0;
  private vz = 0;
  private legsYaw = 0;
  private recoil = 0;
  private jolt = 0;
  private hp = 0;
  private thump = 0;
  private seenAt = -1;
  /** Where a foot came down this frame, for the snow it throws up: x, z, and how many. */
  readonly falls = new Float32Array(4);
  fallCount = 0;
  /** How far the whole body is off the ground, in metres: a jump. The feet go up with it. */
  lift = 0;
  /** How far the feet are drawn up toward the hips, in metres: the tuck of a jump, which bends the knees. */
  tuck = 0;
  /** How big the body's stride is against the command machine's: every distance below is in the machine's metres times this. */
  k = 1;
  /** How far the gun arm throws back with a shot, in metres. */
  kick = 0.7;
  /** Whether the gun arm swings with the legs as well; a body carrying a sidearm swings both. */
  armsSwing = false;

  constructor(model: AssemblyModel, terrain: Terrain) {
    this.terrain = terrain;
    this.root = model.root;
    const p = model.parts;
    this.pelvis = p.get('pelvis');
    this.waist = p.get('waist');
    this.chest = p.get('chest');
    this.head = p.get('head');
    this.armL = p.get('upperarm.L');
    this.armR = p.get('upperarm.R');
    this.cannon = p.get('forearm.R');
    for (const part of p.values()) this.rest.set(part, part.position.clone());
    this.root.updateMatrixWorld(true);
    const inv = new Matrix4().copy(this.root.matrixWorld).invert();
    const at = (o: Object3D): Vector3 => o.getWorldPosition(new Vector3()).applyMatrix4(inv);
    for (const side of ['L', 'R']) {
      const thigh = p.get(`thigh.${side}`);
      const shin = p.get(`shin.${side}`);
      const foot = p.get(`foot.${side}`);
      if (!thigh || !shin || !foot) continue;
      const hip = at(thigh);
      const knee = at(shin);
      const ankle = at(foot);
      thigh.rotation.order = 'ZYX';
      this.legs.push({
        thigh, shin, foot, hip, ankle,
        thigh0: Math.atan2(knee.z - hip.z, hip.y - knee.y),
        shin0: Math.atan2(ankle.z - knee.z, knee.y - ankle.y),
        l1: Math.hypot(knee.y - hip.y, knee.z - hip.z),
        l2: Math.hypot(ankle.y - knee.y, ankle.z - knee.z),
        x: 0, z: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, swing: -1, span: 0.4,
      });
    }
  }

  fired(): void {
    this.recoil = 1;
  }

  private restOf(o: Object3D): Vector3 {
    return this.rest.get(o)!;
  }

  /** Where a foot rests under the hips with the legs turned to `yaw`, in world x or z. */
  private homeX(leg: Leg, x: number, yaw: number): number {
    return x + leg.ankle.x * Math.cos(yaw) + leg.ankle.z * Math.sin(yaw);
  }

  private homeZ(leg: Leg, z: number, yaw: number): number {
    return z - leg.ankle.x * Math.sin(yaw) + leg.ankle.z * Math.cos(yaw);
  }

  /** Pose the machine for unit `i`, standing at (x, z) in the picture's coordinates on ground `ground`. */
  update(sim: Sim, i: number, x: number, z: number, ground: number, clock: number, dt: number): void {
    const half = MAP_SIZE / 2;
    const terrain = this.terrain;
    const aim = sim.uHeading[i];
    const def = UNIT_DEFS[sim.uKind[i]];
    this.fallCount = 0;
    const jumped = Math.hypot(x - this.px, z - this.pz) > def.speed * Math.max(dt, 1 / 60) * 6 + 4;
    if (!this.ready || jumped || clock - this.seenAt > 0.25) {
      this.ready = true;
      this.vx = 0;
      this.vz = 0;
      this.legsYaw = aim;
      this.recoil = 0;
      this.jolt = 0;
      this.hp = sim.uHp[i];
      for (const leg of this.legs) {
        leg.x = this.homeX(leg, x, aim);
        leg.z = this.homeZ(leg, z, aim);
        leg.swing = -1;
      }
    } else if (dt > 0) {
      const k = Math.min(1, dt * 6);
      this.vx += ((x - this.px) / dt - this.vx) * k;
      this.vz += ((z - this.pz) / dt - this.vz) * k;
    }
    this.seenAt = clock;
    this.px = x;
    this.pz = z;
    const speed = Math.min(def.speed * 1.5, Math.hypot(this.vx, this.vz));
    const pace = Math.min(1, speed / def.speed);

    /* The legs face the way the machine walks, or straight back from it when it backs away from its aim. */
    let want = this.legsYaw;
    if (speed > 1) {
      want = Math.atan2(this.vx, this.vz);
      if (Math.abs(wrap(want - aim)) > Math.PI * 0.6) want = wrap(want + Math.PI);
    } else if (Math.abs(wrap(aim - this.legsYaw)) > 0.7) {
      want = aim;
    }
    this.legsYaw = wrap(this.legsYaw + wrap(want - this.legsYaw) * Math.min(1, dt * 7));
    const twist = wrap(aim - this.legsYaw);
    if (twist > TWIST) this.legsYaw = wrap(aim - TWIST);
    else if (twist < -TWIST) this.legsYaw = wrap(aim + TWIST);
    const yaw = this.legsYaw;
    const turn = wrap(aim - yaw);

    /* Steps. A foot steps once it has fallen far enough behind where it should be, and only while the other is down. */
    const k = this.k;
    const reach = Math.max(STEP_MIN * k, Math.min(STEP_MAX * k, speed * 0.2 * k));
    const span = Math.max(0.2, Math.max(0.28, 0.48 - speed * 0.012) * k);
    const lead = span * 0.55;
    let swinging = false;
    for (const leg of this.legs) if (leg.swing >= 0) swinging = true;
    let worst: Leg | null = null;
    let worstD = 0;
    for (const leg of this.legs) {
      if (leg.swing >= 0) continue;
      const d = Math.hypot(leg.x - this.homeX(leg, x, yaw), leg.z - this.homeZ(leg, z, yaw));
      if (d > reach * 3 + 4 * k) {
        leg.x = this.homeX(leg, x, yaw);
        leg.z = this.homeZ(leg, z, yaw);
        continue;
      }
      if (d > (speed > 1 ? reach : STEP_MIN * k) && d > worstD) {
        worst = leg;
        worstD = d;
      }
    }
    if (worst && !swinging) {
      worst.swing = 0;
      worst.span = span;
      worst.fromX = worst.x;
      worst.fromZ = worst.z;
    }
    let lift = 0;
    let swingL = 0;
    let swingR = 0;
    for (let n = 0; n < this.legs.length; n++) {
      const leg = this.legs[n];
      if (leg.swing < 0) continue;
      /* The foot aims ahead of where it should be by as far as the body will go while it is in the air. */
      leg.toX = this.homeX(leg, x, yaw) + this.vx * lead;
      leg.toZ = this.homeZ(leg, z, yaw) + this.vz * lead;
      leg.swing = Math.min(1, leg.swing + dt / leg.span);
      const e = smooth(leg.swing);
      leg.x = leg.fromX + (leg.toX - leg.fromX) * e;
      leg.z = leg.fromZ + (leg.toZ - leg.fromZ) * e;
      const arc = Math.sin(Math.PI * leg.swing);
      lift = Math.max(lift, arc);
      if (n === 0) swingL = arc;
      else swingR = arc;
      if (leg.swing >= 1) {
        leg.swing = -1;
        this.thump = Math.min(1, 0.4 + pace);
        if (this.fallCount < 2) {
          this.falls[this.fallCount * 2] = leg.x;
          this.falls[this.fallCount * 2 + 1] = leg.z;
          this.fallCount++;
        }
      }
    }

    /* Hits and shots. */
    const hp = sim.uHp[i];
    if (hp < this.hp) this.jolt = Math.max(this.jolt, Math.min(1, 0.3 + (8 * (this.hp - hp)) / def.hp));
    this.hp = hp;
    this.recoil *= Math.exp(-dt * 8);
    this.jolt *= Math.exp(-dt * 8);
    this.thump *= Math.exp(-dt * 14);

    /* The hips sink at a run, rise mid-stride, drop on each footfall, and come down to the lower foot on a slope. */
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    let low = 0;
    for (const leg of this.legs) low = Math.min(low, terrain.heightAt(leg.x + half, leg.z + half) - ground);
    const hips = -CROUCH * k * pace + BOB * k * pace * lift - 0.18 * k * this.thump + Math.max(-1.5 * k, low * 0.8);

    const root = this.root;
    root.position.set(x, ground + this.lift, z);
    root.rotation.set(0, yaw, 0);
    if (this.pelvis) {
      const r = this.restOf(this.pelvis);
      this.pelvis.position.set(r.x, r.y + hips, r.z);
    }

    for (const leg of this.legs) {
      /* The ankle's target in the machine's own frame, from the hip as the hips now ride. */
      const dx = leg.x - x;
      const dz = leg.z - z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const arc = leg.swing >= 0 ? Math.sin(Math.PI * leg.swing) : 0;
      const floor = terrain.heightAt(leg.x + half, leg.z + half) - ground;
      const ly = floor + leg.ankle.y + this.lift + this.tuck + arc * Math.min(1.3 * k, (0.35 + reach * 0.3) * k);
      const side = lx - leg.hip.x - (leg.ankle.x - leg.hip.x);
      const down = Math.hypot(leg.hip.y + hips - ly, side);
      const fwd = lz - leg.hip.z;
      const d = Math.min((leg.l1 + leg.l2) * 0.995, Math.max(Math.abs(leg.l1 - leg.l2) + 0.05, Math.hypot(down, fwd)));
      const phi = Math.atan2(fwd, down);
      const cosA = (leg.l1 * leg.l1 + d * d - leg.l2 * leg.l2) / (2 * leg.l1 * d);
      const a1 = phi + Math.acos(Math.max(-1, Math.min(1, cosA)));
      const ky = leg.l1 * Math.cos(a1);
      const kz = leg.l1 * Math.sin(a1);
      const a2 = Math.atan2(fwd - kz, down - ky);
      const x1 = leg.thigh0 - a1;
      const x2 = leg.shin0 - a2 - x1;
      const splay = Math.atan2(side, leg.hip.y + hips - ly);
      leg.thigh.rotation.set(x1, 0, splay);
      leg.shin.rotation.set(x2, 0, 0);
      /* The foot stays level, toes lifting a little as it leaves the ground. */
      leg.foot.rotation.set(-(x1 + x2) - arc * 0.25, 0, -splay);
    }

    /* The upper body: twisted toward the aim, leaning into a run, swaying onto the planted foot, breathing. */
    const breath = Math.sin(clock * 1.4);
    const shake = this.jolt * Math.sin(clock * 41);
    if (this.waist) this.waist.rotation.set(0.1 * pace + 0.04 * this.thump, turn * 0.6, (swingR - swingL) * 0.04 * pace + shake * 0.04);
    if (this.chest) {
      const r = this.restOf(this.chest);
      this.chest.position.set(r.x, r.y + breath * 0.035, r.z);
      this.chest.rotation.set(-this.recoil * 0.09 + this.jolt * Math.sin(clock * 33) * 0.05, turn * 0.4, 0);
    }
    if (this.head) this.head.rotation.set(breath * 0.02, turn * 0.1, 0);
    /* The claw arm swings against the legs; the cannon arm holds its aim and throws back with every shot. */
    if (this.armL) this.armL.rotation.set((swingL - swingR) * 0.22 * pace + breath * 0.02 - this.tuck * ARM_TUCK, 0, 0);
    if (this.armR) this.armR.rotation.set(-this.recoil * 0.2 + (this.armsSwing ? (swingR - swingL) * 0.22 * pace : 0) - this.tuck * ARM_TUCK, 0, 0);
    if (this.cannon) {
      const r = this.restOf(this.cannon);
      this.cannon.position.set(r.x, r.y, r.z - this.recoil * this.kick);
    }
  }
}
