import { InstancedBufferAttribute, Sprite } from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { float, instancedBufferAttribute, mix, select, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import {
  BUILDING_DEFS,
  CELL,
  LAYER_ORBIT,
  MAP_SIZE,
  MAX_BUILDINGS,
  MAX_UNITS,
  STANCE_WAR,
  TEAM_BEAST,
  UNIT_DEFS,
  UNIT_HERO,
} from '../sim/defs';
import type { Sim } from '../sim/sim';
import type { Terrain } from '../sim/terrain';

/*
 * Health bars over what is hurt or selected (docs/04 §10): a fixed number of pixels wide wherever it
 * stands, coloured by whose side it is on. What was just lost shows white for a moment, then drains away.
 */

const CAP = MAX_UNITS + MAX_BUILDINGS;
/** Bars fade out between these camera distances: from higher up a bar is noise over a dot. */
const FADE_FROM = 1100;
const HIDE_FROM = 1400;
/** How long the white of a fresh wound holds before it drains, and how fast it drains (share a second). */
const HOLD = 0.4;
const DRAIN = 0.7;

/* Linear colours: the picture is graded to sRGB after, which lifts them a long way. */
const OWN = [0.1, 0.62, 0.14];
const HOSTILE = [0.78, 0.08, 0.05];
const BEAST = [0.08, 0.55, 0.78];
const PEACE = [0.82, 0.55, 0.06];

export class Bars {
  readonly sprite: Sprite;
  private readonly a = new Float32Array(CAP * 4);
  private readonly b = new Float32Array(CAP * 4);
  private readonly aAttr: InstancedBufferAttribute;
  private readonly bAttr: InstancedBufferAttribute;
  /** Per unit and then per building: the share of health last drawn, where the white ends, and its hold. */
  private readonly last = new Float32Array(CAP).fill(1);
  private readonly drain = new Float32Array(CAP).fill(1);
  private readonly hold = new Float32Array(CAP);
  private readonly picked = new Uint8Array(MAX_UNITS);

  constructor(private readonly terrain: Terrain) {
    this.aAttr = new InstancedBufferAttribute(this.a, 4);
    this.bAttr = new InstancedBufferAttribute(this.b, 4);
    const A = instancedBufferAttribute<'vec4'>(this.aAttr, 'vec4');
    const B = instancedBufferAttribute<'vec4'>(this.bAttr, 'vec4');
    /* A: where it hangs, how many pixels wide. B: health, where the white ends, packed colour, opacity. */
    const W = A.w;
    const H = float(6);
    const u = uv().x;
    const v = uv().y;
    const bu = float(1).div(W);
    const bv = float(1).div(H);
    const inner = u.sub(bu).div(float(1).sub(bu.mul(2)));
    const inside = u.greaterThan(bu).and(u.lessThan(float(1).sub(bu))).and(v.greaterThan(bv)).and(v.lessThan(float(1).sub(bv)));
    /* The colour comes packed as three bytes in one float: exact up to 2^24. */
    const packed = B.z;
    const r = packed.div(65536).floor();
    const g = packed.sub(r.mul(65536)).div(256).floor();
    const bl = packed.sub(r.mul(65536)).sub(g.mul(256));
    const side = vec3(r, g, bl).div(255);
    const fill = side.mul(mix(float(0.72), float(1.05), smoothstep(0.1, 0.9, v)));
    const bar = select(inner.lessThan(B.x), fill, select(inner.lessThan(B.y), vec3(0.8, 0.78, 0.74), vec3(0.06, 0.07, 0.08)));
    const m = new PointsNodeMaterial();
    m.sizeAttenuation = false;
    m.positionNode = A.xyz;
    m.sizeNode = vec2(W, H);
    m.colorNode = select(inside, bar, vec3(0.01, 0.012, 0.015));
    m.opacityNode = B.w;
    m.transparent = true;
    m.depthTest = false;
    m.depthWrite = false;
    m.fog = false;
    this.sprite = new Sprite(m);
    this.sprite.count = 0;
    this.sprite.frustumCulled = false;
    this.sprite.renderOrder = 9;
  }

  /** Once a frame. `hidden` is the body the camera is inside, which has no bar. */
  update(sim: Sim, viewer: number, selected: readonly number[], hidden: number, dist: number, dt: number): void {
    const show = dist < HIDE_FROM;
    const alpha = 1 - smooth(FADE_FROM, HIDE_FROM, dist);
    const half = MAP_SIZE / 2;
    const fog = sim.fog[viewer];
    const picked = this.picked;
    for (const id of selected) if (id >= 0 && id < MAX_UNITS) picked[id] = 1;
    let n = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i]) {
        this.last[i] = 1;
        this.drain[i] = 1;
        continue;
      }
      const max = sim.heroMaxHp(i);
      const frac = Math.max(0, Math.min(1, sim.uHp[i] / max));
      const drain = this.wound(i, frac, dt);
      if (!show || i === hidden || (frac >= 0.999 && picked[i] === 0)) continue;
      const def = UNIT_DEFS[sim.uKind[i]];
      if (def.layer === LAYER_ORBIT) continue;
      const team = sim.uTeam[i];
      if (team !== viewer && (!fog.isVisible(sim.uX[i], sim.uZ[i]) || sim.hiddenFrom(i, viewer))) continue;
      const y = this.terrain.heightAt(sim.uX[i], sim.uZ[i]) + sim.uAlt[i] + def.height + 1.2 + def.radius * 0.2;
      const w = sim.uKind[i] === UNIT_HERO ? 64 : Math.max(22, Math.min(60, 16 + def.radius * 6));
      this.put(n++, sim.uX[i] - half, y, sim.uZ[i] - half, w, frac, drain, this.colour(sim, viewer, team), alpha);
    }
    for (const id of selected) if (id >= 0 && id < MAX_UNITS) picked[id] = 0;
    for (let k = 0; k < sim.bHigh; k++) {
      const slot = MAX_UNITS + k;
      if (!sim.bAlive[k] || sim.bProgress[k] < 1) {
        this.last[slot] = 1;
        this.drain[slot] = 1;
        continue;
      }
      const def = BUILDING_DEFS[sim.bKind[k]];
      const frac = Math.max(0, Math.min(1, sim.bHp[k] / def.hp));
      const drain = this.wound(slot, frac, dt);
      if (!show || frac >= 0.999) continue;
      const team = sim.bTeam[k];
      const x = (sim.bCx[k] + def.size / 2) * CELL;
      const z = (sim.bCz[k] + def.size / 2) * CELL;
      if (team !== viewer && !fog.isVisible(x, z)) continue;
      const y = this.terrain.heightAt(x, z) + def.height + 3;
      this.put(n++, x - half, y, z - half, Math.min(90, 40 + def.size * 10), frac, drain, this.colour(sim, viewer, team), alpha);
    }
    this.sprite.count = n;
    if (n === 0) return;
    for (const attr of [this.aAttr, this.bAttr]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * 4);
      attr.needsUpdate = true;
    }
  }

  /** Track the white of a fresh wound: it holds, then drains down to the health that is left. */
  private wound(slot: number, frac: number, dt: number): number {
    if (frac < this.last[slot] - 1e-4) this.hold[slot] = HOLD;
    this.last[slot] = frac;
    if (frac >= this.drain[slot]) {
      this.drain[slot] = frac;
    } else if (this.hold[slot] > 0) {
      this.hold[slot] -= dt;
    } else {
      this.drain[slot] = Math.max(frac, this.drain[slot] - DRAIN * dt);
    }
    return this.drain[slot];
  }

  private colour(sim: Sim, viewer: number, team: number): number {
    const c = team === viewer ? OWN : team === TEAM_BEAST ? BEAST : sim.stanceAt(viewer, team) === STANCE_WAR ? HOSTILE : PEACE;
    return Math.round(c[0] * 255) * 65536 + Math.round(c[1] * 255) * 256 + Math.round(c[2] * 255);
  }

  private put(i: number, x: number, y: number, z: number, w: number, frac: number, drain: number, colour: number, alpha: number): void {
    const o = i * 4;
    this.a[o] = x; this.a[o + 1] = y; this.a[o + 2] = z; this.a[o + 3] = w;
    this.b[o] = frac; this.b[o + 1] = drain; this.b[o + 2] = colour; this.b[o + 3] = alpha;
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
