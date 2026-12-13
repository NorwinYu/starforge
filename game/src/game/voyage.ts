import { Vector3 } from 'three';
import { ORBIT_ALT } from '../sim/defs';

/**
 * The end of the first act (docs/02 §10.7): the hero's ship lifts off from the base, climbs through the
 * cloud deck and out of the air, passes the old station in orbit, crosses the 碎脊带 and comes to the old
 * star gate, and the second act is named. This file is the timeline alone: for any moment of it, where the
 * camera and the ship are and what the picture is doing. render/voyage.ts draws it; game/battle.ts plays it.
 */

export const SHOT_PAD = 0;
export const SHOT_LIFT = 1;
export const SHOT_UPPER = 2;
export const SHOT_STATION = 3;
export const SHOT_WARP = 4;
export const SHOT_BELT = 5;
export const SHOT_GATE = 6;
export const SHOT_TITLE = 7;
/** When each shot starts, in seconds from the start of the cutscene. */
export const SHOT_AT = [0, 4.5, 12.5, 18.5, 25, 26.4, 32.6, 40];
export const VOYAGE_TOTAL = 46;
/** When the name of the second act comes up. */
export const TITLE_AT = 40.6;

/** What is said, from when to when (seconds), and the line. */
export const VOYAGE_LINES: ReadonlyArray<readonly [number, number, string]> = [
  [0.4, 2.6, '燧：霜脊倒了。主井的光，一路照进了轨道'],
  [2.6, 6.8, '燧：轨道上有东西在回应它。上去看看，别问我那是什么'],
  [13.4, 17.6, '三百年来，第一次有人从凛原升空'],
  [19.4, 24.6, '燧：旧空间站。殖民舰队留下的，现在归它们了'],
  [27.2, 32.0, '碎脊带：金属小行星，和更多的浮晶兽'],
  [33.6, 36.6, '旧星门。三百年前，舰队从这里离开'],
  [36.8, 39.8, '燧：……它还在等人回来'],
];

/** How high the middle of the parked ship stands above the pad, in metres. */
export const SHIP_REST = 4.2;
/** The radius of the lane through the 碎脊带 that no rock stands in, in metres. */
export const BELT_LANE = 80;
/** The 碎脊带 runs this far either way along its lane, in metres. */
export const BELT_LENGTH = 2800;

const UP = new Vector3(0, 1, 0);
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0 to 1 over [a, b], without a kink at either end. */
const ease = (x: number, a: number, b: number): number => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** The lane through the 碎脊带 in its own frame (x across, y up, z along), at `s` metres along it. */
export function beltLane(s: number, out: Vector3): Vector3 {
  return out.set(Math.sin(s / 520) * 70, Math.sin(s / 830) * 40, s);
}

export interface VoyagePose {
  shot: number;
  cam: Vector3;
  look: Vector3;
  /** Vertical field of view, in degrees. */
  fov: number;
  /** The farthest the camera draws, in metres; 0 leaves it to the distance. */
  far: number;
  ship: Vector3;
  /** Which way the nose points. */
  fwd: Vector3;
  /** The main engines: 0 cold, 1 full burn, past 1 the burst that leaves orbit. */
  throttle: number;
  /** The lift jets under the belly, 0 to 1. */
  hover: number;
  /** The landing legs: 1 down, 0 folded away. */
  gear: number;
  /** Seconds since the lift jets first blew the snow off the pad; negative before. */
  dust: number;
  /** Out where there is no planet below: the planet and the battlefield are not drawn. */
  deep: boolean;
  /** A colour over the whole frame, 0 to 1, white or black. */
  veil: number;
  white: boolean;
  /** How far round the gate the light has run, 0 to 1; negative before it starts. */
  pulse: number;
  /** How bright the surface inside the gate flickers, 0 to 1. */
  sheet: number;
  /** How hard the camera shakes, in metres. */
  shake: number;
}

export function voyagePose(): VoyagePose {
  return {
    shot: 0,
    cam: new Vector3(),
    look: new Vector3(),
    fov: 55,
    far: 0,
    ship: new Vector3(),
    fwd: new Vector3(0, 0, 1),
    throttle: 0,
    hover: 0,
    gear: 1,
    dust: -1,
    deep: false,
    veil: 0,
    white: false,
    pulse: -1,
    sheet: 0,
    shake: 0,
  };
}

export function shotAt(t: number): number {
  let s = 0;
  for (let i = 1; i < SHOT_AT.length; i++) if (t >= SHOT_AT[i]) s = i;
  return s;
}

/** The line on the screen at `t`, as an index into VOYAGE_LINES, or -1. */
export function lineAt(t: number): number {
  for (let i = 0; i < VOYAGE_LINES.length; i++) if (t >= VOYAGE_LINES[i][0] && t < VOYAGE_LINES[i][1]) return i;
  return -1;
}

/**
 * Where everything is, for one launch. The ship flies out along `heading` (a direction over the ground);
 * the station, the 碎脊带 and the gate are laid out from the pad, well off the battlefield so that nothing
 * on the ground can be seen behind them. All coordinates are those of the near layer (render/world.ts).
 */
export class VoyagePlan {
  readonly pad = new Vector3();
  /** Along the heading, across it to the right, over the ground. */
  readonly f = new Vector3();
  readonly r = new Vector3();
  /** The other way across: with up and the heading it makes a right-handed frame for the sets to be built in. */
  readonly left = new Vector3();
  readonly station = new Vector3();
  readonly belt = new Vector3();
  readonly gate = new Vector3();
  /** Which way the gate faces: from the camera toward the gas giant, so the giant hangs behind it. */
  readonly gateAxis = new Vector3();
  private readonly groundAt: (x: number, z: number) => number;
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();

  constructor(pad: Vector3, heading: number, giant: Vector3, groundAt: (x: number, z: number) => number) {
    this.groundAt = groundAt;
    this.pad.copy(pad);
    this.f.set(Math.sin(heading), 0, Math.cos(heading));
    this.r.crossVectors(this.f, UP).normalize();
    this.left.copy(this.r).negate();
    this.station.copy(pad).addScaledVector(this.f, 9e4).addScaledVector(this.r, 1.5e4);
    this.station.y = ORBIT_ALT + 2000;
    this.belt.copy(pad).addScaledVector(this.f, -2.4e5).addScaledVector(this.r, 1.2e5);
    this.belt.y = ORBIT_ALT;
    this.gateAxis.copy(giant).normalize();
    this.gate.copy(this.belt).addScaledVector(this.gateAxis, 9000);
  }

  /** A point of the lane through the 碎脊带, in the near layer's coordinates. */
  lane(s: number, out: Vector3): Vector3 {
    const l = beltLane(s, this.c);
    return out.copy(this.belt).addScaledVector(this.left, l.x).addScaledVector(UP, l.y).addScaledVector(this.f, l.z);
  }

  /** Keep a point on the ground at least `clear` metres above it. */
  private above(p: Vector3, clear: number): void {
    const g = this.groundAt(p.x, p.z) + clear;
    if (p.y < g) p.y = g;
  }

  /** The direction the side of the gate faces, across the line from the camera to the gate. */
  private gateSide(out: Vector3): Vector3 {
    return out.crossVectors(this.gateAxis, UP).normalize();
  }

  /** The camera and the ship of the gate shot at `u` seconds into it (it carries on under the title). */
  private gateShot(u: number, o: VoyagePose): void {
    const side = this.gateSide(this.a);
    o.cam.copy(this.gate).addScaledVector(this.gateAxis, -(3900 - 150 * u)).addScaledVector(side, -260 + 30 * u).addScaledVector(UP, -140 + 10 * u);
    o.look.copy(this.gate).addScaledVector(UP, 60);
    o.ship.copy(o.cam).addScaledVector(this.gateAxis, 260 + 330 * u).addScaledVector(UP, -30).addScaledVector(side, 40);
    o.fwd.copy(this.gateAxis);
  }

  pose(t: number, o: VoyagePose): VoyagePose {
    const f = this.f;
    const r = this.r;
    const shot = shotAt(t);
    const u = t - SHOT_AT[shot];
    const rest = this.d.copy(this.pad).addScaledVector(UP, SHIP_REST);
    o.shot = shot;
    o.far = 0;
    o.deep = false;
    o.veil = 0;
    o.white = false;
    o.pulse = -1;
    o.sheet = 0;
    o.shake = 0;
    o.dust = t - 2.5;
    o.hover = 0;
    o.gear = 0;
    o.throttle = 0;
    switch (shot) {
      case SHOT_PAD: {
        /* On the pad, low beside the ship; the lift jets spool up and start to blow the snow away. */
        o.ship.copy(rest);
        o.fwd.copy(f);
        o.throttle = 0.25 * ease(u, 1.2, 3.7);
        o.hover = ease(u, 2, 4);
        o.gear = 1;
        o.cam.copy(this.pad).addScaledVector(f, 48 - 4 * u).addScaledVector(r, -62 + 2 * u).addScaledVector(UP, 5.5);
        this.above(o.cam, 2.5);
        o.look.copy(rest).addScaledVector(UP, 3).addScaledVector(f, 4);
        o.fov = 50;
        break;
      }
      case SHOT_LIFT: {
        /* Straight up on the lift jets, then the nose comes up and the main engines take it through the clouds. */
        const h = 2.4 * u * u + 0.55 * u ** 4;
        const d = 0.12 * u ** 4;
        o.ship.copy(rest).addScaledVector(UP, h).addScaledVector(f, d);
        const v = this.a.copy(f).multiplyScalar(0.48 * u ** 3).addScaledVector(UP, 4.8 * u + 2.2 * u ** 3);
        if (v.lengthSq() < 1e-6) v.copy(UP);
        v.normalize();
        o.fwd.copy(f).lerp(v, ease(u, 1.2, 4)).normalize();
        o.throttle = 0.25 + 0.75 * ease(u, 0, 1.2);
        o.hover = 1 - ease(u, 1.5, 3);
        o.gear = 1 - ease(u, 0.8, 1.8);
        const ground = this.b.copy(this.pad).addScaledVector(f, 30).addScaledVector(r, -53).addScaledVector(UP, 5.5);
        this.above(ground, 2.5);
        const chase = this.c.copy(o.ship).addScaledVector(o.fwd, -70).addScaledVector(r, -45);
        const k = ease(u, 3.2, 5.6);
        o.cam.copy(ground).lerp(chase, k);
        o.look.copy(o.ship).addScaledVector(UP, 2).lerp(this.a.copy(o.ship).addScaledVector(o.fwd, 60), k);
        o.fov = 50 + 8 * k;
        o.shake = 0.5 * (1 - k) * ease(u, 0, 0.6);
        /* Into the cloud: the frame goes white. */
        o.veil = ease(u, 6.6, 8);
        o.white = true;
        break;
      }
      case SHOT_UPPER: {
        /* Out of the white, already high; the air thins to black and the curve of the planet comes up. */
        const alt = 9000 * Math.exp(0.48 * u);
        o.ship.copy(this.pad).addScaledVector(f, 3000 + 0.4 * alt);
        o.ship.y = this.pad.y + alt;
        o.fwd.copy(f).multiplyScalar(0.4).add(UP).normalize();
        o.throttle = 1;
        /* From behind and beside, swinging round to the side: the camera looks out level, at the horizon. */
        const k = ease(u, 0, 6);
        o.cam.copy(o.ship).addScaledVector(f, -70 + 80 * k).addScaledVector(r, -110 - 40 * k).addScaledVector(UP, -25);
        o.look.copy(o.ship).addScaledVector(f, 25 - 20 * k);
        o.fov = 60;
        if (u < 1.2) {
          o.veil = 1 - ease(u, 0, 1.2);
          o.white = true;
        } else {
          o.veil = ease(u, 5.4, 6);
        }
        break;
      }
      case SHOT_STATION:
      case SHOT_WARP: {
        /* The old station turns slowly over the planet; the ship comes in toward it, and then burns away. */
        const s = this.station;
        const p0 = this.a.copy(s).addScaledVector(f, -1100).addScaledVector(r, -700).addScaledVector(UP, 160);
        const p1 = this.b.copy(s).addScaledVector(f, -420).addScaledVector(r, -300).addScaledVector(UP, 60);
        const span = SHOT_AT[SHOT_WARP] - SHOT_AT[SHOT_STATION];
        /* The warp holds the station's last framing. */
        const at = shot === SHOT_STATION ? Math.min(u, span) : span;
        o.ship.copy(p0).lerp(p1, 1 - (1 - at / span) ** 2);
        o.fwd.copy(f);
        o.throttle = 0.35;
        const a = -2.35 + 0.12 * at;
        const dist = 1350 - 40 * at;
        o.cam.copy(s).addScaledVector(f, Math.cos(a) * dist).addScaledVector(r, Math.sin(a) * dist).addScaledVector(UP, 220 - 10 * at);
        o.look.copy(s).lerp(o.ship, 0.3);
        o.fov = 45;
        if (shot === SHOT_STATION) {
          o.veil = 1 - ease(u, 0, 0.8);
        } else {
          o.ship.addScaledVector(f, 60 * u + 700 * u ** 3);
          o.throttle = 1 + 2 * ease(u, 0, 0.6);
          o.shake = 1.5 * ease(u, 0.2, 0.6);
          o.veil = ease(u, 0.7, 1.4);
          o.white = true;
        }
        break;
      }
      case SHOT_BELT: {
        /* Down the lane through the rocks, behind the ship as it pulls ahead. */
        o.deep = true;
        o.far = 2.5e4;
        const sc = -1800 + 260 * u;
        const ss = sc + 90 + 25 * u;
        this.lane(sc, o.cam).addScaledVector(r, -18).addScaledVector(UP, 9);
        this.lane(ss, o.ship);
        const ahead = this.lane(ss + 20, this.a);
        o.fwd.copy(ahead).sub(o.ship).normalize();
        o.look.copy(o.ship).addScaledVector(o.fwd, 140);
        o.throttle = 0.6;
        o.fov = 62;
        if (u < 0.9) {
          o.veil = 1 - ease(u, 0, 0.9);
          o.white = true;
        } else {
          o.veil = ease(u, 5.4, 6.2);
        }
        break;
      }
      case SHOT_GATE: {
        /* The gate against the gas giant, the ship small on its way to it; light runs once round the ring. */
        o.deep = true;
        o.far = 3e4;
        this.gateShot(u, o);
        o.throttle = 0.6;
        o.fov = 42;
        o.veil = 1 - ease(u, 0, 1);
        o.pulse = u < 3.4 ? -1 : Math.min(1, (u - 3.4) / 2);
        o.sheet = ease(u, 5.0, 5.6) * (1 - ease(u, 5.6, 6.6));
        break;
      }
      default: {
        /* The title: the picture holds on the gate, drifting on, under a dark veil. */
        o.deep = true;
        o.far = 3e4;
        this.gateShot(SHOT_AT[SHOT_TITLE] - SHOT_AT[SHOT_GATE] + u * 0.4, o);
        o.throttle = 0.6;
        o.fov = 42;
        o.pulse = 1;
        o.veil = 0.72 * ease(u, 0, 1.5);
        break;
      }
    }
    return o;
  }
}
