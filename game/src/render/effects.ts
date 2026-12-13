import {
  AddEquation,
  CustomBlending,
  DataTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RGBAFormat,
  SrcColorFactor,
  Sprite,
  UnsignedByteType,
  ZeroFactor,
  type Object3D,
} from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import {
  abs,
  cameraPosition,
  clamp,
  cross,
  exp,
  float,
  instancedBufferAttribute,
  length,
  max,
  min,
  mix,
  normalize,
  positionView,
  pow,
  select,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { addLight } from './blend';
import { DMG_ENERGY, DMG_EXPLOSIVE, MAP_SIZE, SHOT_BEAST } from '../sim/defs';
import { Noise2, type Terrain } from '../sim/terrain';

/*
 * The look of a battle (docs/04 §10): muzzle flashes, sparks, fire, smoke, crystal shards and scorch marks.
 * A particle is written once, when it is born; where it is after that is worked out on the GPU from the
 * time since its birth, so a frame costs nothing per living particle, only per new one.
 */

const GLOW_CAP = 8192;
const SMOKE_CAP = 2048;
const DECAL_CAP = 160;
/** New particles a frame may start: past this a big battle shows a little less, it does not slow down. */
const GLOW_PER_FRAME = 1400;
const SMOKE_PER_FRAME = 320;
const BOLT_CAP = 2048;
const BOLT_PER_FRAME = 480;
/** Blasts still to come, whose knock on the camera waits for them. */
const SHAKE_CAP = 32;
/** How long a scorch mark stays on the ground, in seconds. */
const DECAL_LIFE = 45;
/** Past this camera distance nothing new is drawn: the battle is a field of dots from up there. */
const FX_UNTIL = 6000;
/** A sprite never covers more than this share of the screen height, however near the lens it is. */
const MAX_SCREEN = 0.4;

const clock = () => uniform(0);
type Clock = ReturnType<typeof clock>;

const rnd = Math.random;
const rs = (a: number, b: number): number => a + (b - a) * rnd();

/** A soft, lumpy puff in the red channel, for smoke and dust; and a ragged burn, for the scorch marks. */
function puffTexture(seed: number, burn: boolean): DataTexture {
  const n = new Noise2(seed);
  const size = burn ? 128 : 64;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size - 0.5;
      const v = (j + 0.5) / size - 0.5;
      const r = Math.hypot(u, v) * 2;
      const f = n.at(u * 6 + 9, v * 6 + 9, 64, 64) * 0.6 + n.at(u * 14 + 3, v * 14 + 3, 64, 64) * 0.3;
      let value: number;
      if (burn) {
        /* A dark heart, a ragged rim, and streaks thrown out from the middle. */
        const a = Math.atan2(v, u);
        const streak = Math.max(0, Math.sin(a * 7 + f * 3)) ** 3 * 0.18 + Math.max(0, Math.sin(a * 3 - f * 2)) ** 2 * 0.1;
        const rim = 0.62 + f * 0.22 + streak;
        value = Math.max(0, Math.min(1, (rim - r) / 0.25)) * (0.75 + 0.25 * Math.max(0, 1 - r * 1.4));
      } else {
        const edge = Math.max(0, 1 - r);
        value = edge * edge * (3 - 2 * edge) * (0.65 + 0.35 * (f * 0.5 + 0.5));
      }
      const o = (j * size + i) * 4;
      const b = Math.round(Math.max(0, Math.min(1, value)) * 255);
      data[o] = b;
      data[o + 1] = b;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * One pool of sprites. Each particle is five vec4s:
 *  A: x, y, z, the time it is born
 *  B: velocity, its life in seconds
 *  C: size at birth, size at death (metres), gravity (negative rises), drag
 *  D: colour, strength
 *  E: the floor it cannot fall through, heat (glow: how far it cools to red; smoke: how fire-lit it starts),
 *     spin (glow: its body instead, how much of what is behind it it hides: 0 is pure light, 1 is solid fire), seed
 */
class ParticlePool {
  readonly sprite: Sprite;
  private readonly data: Float32Array[] = [];
  private readonly attrs: InstancedBufferAttribute[] = [];
  private next = 0;
  private lo = -1;
  private hi = -1;
  left = 0;

  constructor(
    private readonly cap: number,
    private readonly perFrame: number,
    now: Clock,
    focal: Clock,
    glow: boolean,
    puff: DataTexture,
  ) {
    for (let k = 0; k < 5; k++) {
      const d = new Float32Array(cap * 4);
      /* Never born: every slot starts long dead. */
      if (k === 0) for (let i = 0; i < cap; i++) d[i * 4 + 3] = -1e6;
      if (k === 1) for (let i = 0; i < cap; i++) d[i * 4 + 3] = 1;
      const attr = new InstancedBufferAttribute(d, 4);
      this.data.push(d);
      this.attrs.push(attr);
    }
    const [A, B, C, D, E] = this.attrs.map((a) => instancedBufferAttribute<'vec4'>(a, 'vec4'));
    const t = now.sub(A.w);
    const tt = max(t, 0);
    const k = t.div(B.w);
    const kc = clamp(k, 0, 1);
    const alive = select(k.greaterThanEqual(0).and(k.lessThan(1)), float(1), float(0));
    const drag = max(C.w, 0.001);
    const travel = float(1).sub(exp(drag.negate().mul(tt))).div(drag);
    const p = A.xyz.add(B.xyz.mul(travel));
    const y = max(p.y.sub(C.z.mul(0.5).mul(tt).mul(tt)), E.x);
    const grow = float(1).sub(pow(float(1).sub(kc), 2));
    const size = mix(C.x, C.y, grow).mul(alive).mul(focal);

    const m = new PointsNodeMaterial();
    m.positionNode = vec3(p.x, y, p.z);
    m.sizeNode = min(size, positionView.z.negate().mul(MAX_SCREEN * 2));
    m.depthWrite = false;
    if (glow) {
      /*
       * Light, with a body: the colour adds, and the alpha takes away that share of what is behind it. Pure
       * additive fire over sunlit snow is white whatever its colour; a fireball has to hide some of the snow.
       * The alpha of the target is left alone, as in addLight.
       */
      m.transparent = true;
      m.blending = CustomBlending;
      m.blendEquation = AddEquation;
      m.blendSrc = OneFactor;
      m.blendDst = OneMinusSrcAlphaFactor;
      m.blendSrcAlpha = ZeroFactor;
      m.blendDstAlpha = OneFactor;
      m.fog = false;
      const r = length(uv().sub(0.5)).mul(2);
      const soft = pow(clamp(float(1).sub(r), 0, 1), 1.8);
      const core = pow(clamp(float(1).sub(r.mul(1.7)), 0, 1), 3).mul(1.3);
      const fade = pow(float(1).sub(kc), 1.4);
      const heat = mix(D.xyz, D.xyz.mul(vec3(1.0, 0.3, 0.09)), kc.mul(E.y));
      m.colorNode = heat.mul(soft.add(core)).mul(fade).mul(D.w);
      m.opacityNode = clamp(soft.mul(E.z).mul(fade), 0, 1);
    } else {
      m.rotationNode = E.w.mul(6.283).add(E.z.mul(tt));
      m.transparent = true;
      const shape = texture(puff, uv()).r;
      const fadeIn = smoothstep(0, 0.08, kc);
      const fadeOut = pow(float(1).sub(kc), 1.2);
      /* Smoke out of a fire starts lit by it, and goes grey as it climbs. */
      m.colorNode = mix(D.xyz.add(vec3(1.0, 0.42, 0.12).mul(E.y)), D.xyz, smoothstep(0, 0.3, kc));
      m.opacityNode = shape.mul(fadeIn).mul(fadeOut).mul(D.w);
    }
    this.sprite = new Sprite(m);
    this.sprite.count = cap;
    this.sprite.frustumCulled = false;
    /* Smoke goes on after the snow; light goes on last, so fire shows in front of its own smoke. */
    this.sprite.renderOrder = glow ? 8 : 6;
  }

  /** Start one particle. False when this frame's budget is spent. */
  add(
    x: number, y: number, z: number, born: number,
    vx: number, vy: number, vz: number, life: number,
    s0: number, s1: number, gravity: number, drag: number,
    r: number, g: number, b: number, a: number,
    floor: number, heat: number, spin: number,
  ): boolean {
    if (this.left <= 0) return false;
    this.left--;
    const i = this.next;
    this.next = (i + 1) % this.cap;
    const o = i * 4;
    const [A, B, C, D, E] = this.data;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = born;
    B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; B[o + 3] = life;
    C[o] = s0; C[o + 1] = s1; C[o + 2] = gravity; C[o + 3] = drag;
    D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = a;
    E[o] = floor; E[o + 1] = heat; E[o + 2] = spin; E[o + 3] = rnd();
    if (this.lo < 0 || i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    return true;
  }

  /** Send this frame's new particles to the GPU, and open the next frame's budget. */
  flush(): void {
    this.left = this.perFrame;
    if (this.hi < 0) return;
    for (const attr of this.attrs) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4);
      attr.needsUpdate = true;
    }
    this.lo = -1;
    this.hi = -1;
  }
}

/**
 * One pool of shots in flight. Each is a ribbon from its tail to its head that turns to face the camera,
 * and, like a particle, it is written once: where its head and tail are at a moment is worked out on the
 * GPU from the time since it was fired.
 *  A: where it starts, the time it is fired
 *  B: where it lands, metres a second (a beam is "fired" at a speed past any range, and only fades)
 *  C: colour, width in metres
 *  D: length of the streak, height of the arc, seconds it is drawn, how much it fades over that time
 */
class BoltPool {
  readonly mesh: InstancedMesh;
  private readonly data: Float32Array[] = [];
  private readonly attrs: InstancedBufferAttribute[] = [];
  private next = 0;
  private lo = -1;
  private hi = -1;
  left = 0;

  constructor(private readonly cap: number, private readonly perFrame: number, now: Clock) {
    const geometry = new PlaneGeometry(1, 1);
    for (let k = 0; k < 4; k++) {
      const d = new Float32Array(cap * 4);
      if (k === 0) for (let i = 0; i < cap; i++) d[i * 4 + 3] = -1e6;
      if (k === 1) for (let i = 0; i < cap; i++) d[i * 4 + 3] = 1;
      if (k === 3) for (let i = 0; i < cap; i++) d[i * 4 + 2] = 1;
      const attr = new InstancedBufferAttribute(d, 4);
      geometry.setAttribute(`bolt${k}`, attr);
      this.data.push(d);
      this.attrs.push(attr);
    }
    const [A, B, C, D] = this.attrs.map((a) => instancedBufferAttribute<'vec4'>(a, 'vec4'));
    const t = now.sub(A.w);
    const span = B.xyz.sub(A.xyz);
    const len = max(length(span), 0.01);
    const travel = t.mul(B.w);
    const headU = clamp(travel.div(len), 0, 1);
    const tailU = clamp(travel.sub(D.x).div(len), 0, 1);
    const alive = select(t.greaterThanEqual(0).and(t.lessThan(D.z)), float(1), float(0));
    const along = uv().x;
    const s = mix(tailU, headU, along);
    const lift = D.y.mul(4);
    const p = A.xyz.add(span.mul(s)).add(vec3(0, lift.mul(s).mul(float(1).sub(s)), 0));
    const tangent = span.add(vec3(0, lift.mul(float(1).sub(s.mul(2))), 0));
    const toCam = cameraPosition.sub(p);
    const side = normalize(cross(tangent, toCam));
    /* Never thinner on screen than about a pixel and a half: a thinner line shimmers as it moves. */
    const width = max(C.w, length(toCam).mul(0.0016)).mul(alive);

    const m = addLight(new MeshBasicNodeMaterial());
    m.fog = false;
    m.side = DoubleSide;
    m.positionNode = p.add(side.mul(width).mul(uv().y.sub(0.5)));
    const across = pow(clamp(float(1).sub(abs(uv().y.sub(0.5)).mul(2)), 0, 1), 1.6);
    const fade = mix(float(1), clamp(float(1).sub(t.div(D.z)), 0, 1), D.w);
    m.colorNode = C.xyz.mul(across).mul(mix(float(0.2), float(1), pow(along, 0.7))).mul(fade);
    this.mesh = new InstancedMesh(geometry, m, cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  add(
    ax: number, ay: number, az: number, born: number,
    bx: number, by: number, bz: number, speed: number,
    r: number, g: number, b: number, width: number,
    streak: number, arc: number, life: number, fade: number,
  ): boolean {
    if (this.left <= 0) return false;
    this.left--;
    const i = this.next;
    this.next = (i + 1) % this.cap;
    const o = i * 4;
    const [A, B, C, D] = this.data;
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = born;
    B[o] = bx; B[o + 1] = by; B[o + 2] = bz; B[o + 3] = speed;
    C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = width;
    D[o] = streak; D[o + 1] = arc; D[o + 2] = life; D[o + 3] = fade;
    if (this.lo < 0 || i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    return true;
  }

  flush(): void {
    this.left = this.perFrame;
    if (this.hi < 0) return;
    for (const attr of this.attrs) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4);
      attr.needsUpdate = true;
    }
    this.lo = -1;
    this.hi = -1;
  }
}

export class Effects {
  /** Everything to add to the near scene. */
  readonly objects: Object3D[];
  /** The clock the particles are timed by, and how many metres a sprite of size one spans on screen. */
  private readonly now = uniform(0);
  private readonly focal = uniform(1.92);
  /** How hard the camera is being knocked about by blasts near it, 0 to about 1. */
  kick = 0;
  private readonly glow: ParticlePool;
  private readonly smoke: ParticlePool;
  private readonly bolts: BoltPool;
  private readonly shakeAt = new Float32Array(SHAKE_CAP).fill(-1);
  private readonly shakeBy = new Float32Array(SHAKE_CAP);
  private shakeNext = 0;
  private readonly decals: InstancedMesh;
  private readonly decalData = new Float32Array(DECAL_CAP * 4);
  private readonly decalAttr: InstancedBufferAttribute;
  private decalNext = 0;
  private decalUsed = 0;
  private decalsDirty = false;
  private time = 0;
  private focusX = 0;
  private focusZ = 0;
  private camX = 0;
  private camY = 0;
  private camZ = 0;
  private dist = 300;
  /** The share of each recipe that is drawn: all of it up close, less from far away. */
  private detail = 1;
  /* A random direction, written by dir(): no object per call. */
  private ux = 0;
  private uy = 0;
  private uz = 0;

  constructor(private readonly terrain: Terrain) {
    const puff = puffTexture(terrain.seed ^ 0x5bd1e995, false);
    this.glow = new ParticlePool(GLOW_CAP, GLOW_PER_FRAME, this.now, this.focal, true, puff);
    this.smoke = new ParticlePool(SMOKE_CAP, SMOKE_PER_FRAME, this.now, this.focal, false, puff);
    this.bolts = new BoltPool(BOLT_CAP, BOLT_PER_FRAME, this.now);

    /*
     * Scorch marks multiply the ground under them: the burn keeps whatever light the ground has there, in
     * the sun or in a shadow, and the alpha the near layer is composited by is left alone.
     */
    const burn = puffTexture(terrain.seed ^ 0x27d4eb2f, true);
    this.decalAttr = new InstancedBufferAttribute(this.decalData, 4);
    for (let i = 0; i < DECAL_CAP; i++) this.decalData[i * 4] = -1e6;
    const D = instancedBufferAttribute<'vec4'>(this.decalAttr, 'vec4');
    const age = this.now.sub(D.x);
    const fade = float(1).sub(smoothstep(D.y.mul(0.55), D.y, age)).mul(select(age.greaterThanEqual(0), float(1), float(0)));
    const mark = texture(burn, uv()).r.mul(D.z).mul(fade);
    const dm = new MeshBasicNodeMaterial();
    dm.colorNode = mix(vec3(1, 1, 1), vec3(0.16, 0.14, 0.13), mark);
    dm.transparent = true;
    dm.depthWrite = false;
    dm.fog = false;
    dm.blending = CustomBlending;
    dm.blendEquation = AddEquation;
    dm.blendSrc = ZeroFactor;
    dm.blendDst = SrcColorFactor;
    dm.blendSrcAlpha = ZeroFactor;
    dm.blendDstAlpha = OneFactor;
    dm.polygonOffset = true;
    dm.polygonOffsetFactor = -4;
    dm.polygonOffsetUnits = -4;
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    plane.setAttribute('decal', this.decalAttr);
    this.decals = new InstancedMesh(plane, dm, DECAL_CAP);
    this.decals.count = 0;
    this.decals.frustumCulled = false;
    this.decals.renderOrder = 2;
    this.objects = [this.decals, this.smoke.sprite, this.bolts.mesh, this.glow.sprite];
  }

  /** Per frame, before anything is spawned: where the camera is, and the clock. */
  setView(time: number, focusX: number, focusZ: number, camX: number, camY: number, camZ: number, dist: number, fov: number, dt: number): void {
    this.time = time;
    this.focusX = focusX;
    this.focusZ = focusZ;
    this.camX = camX;
    this.camY = camY;
    this.camZ = camZ;
    this.dist = dist;
    this.detail = dist < 350 ? 1 : dist < 900 ? 0.6 : dist < 2000 ? 0.35 : 0.15;
    this.focal.value = 1 / Math.tan((fov * Math.PI) / 360);
    this.kick *= Math.exp(-dt * 7);
    for (let i = 0; i < SHAKE_CAP; i++) {
      if (this.shakeAt[i] < 0 || this.shakeAt[i] > time) continue;
      this.shakeAt[i] = -1;
      this.kick = Math.min(1.2, this.kick + this.shakeBy[i]);
    }
  }

  /** After this frame's spawns: the GPU gets the new particles and the clock moves on. */
  flush(): void {
    this.now.value = this.time;
    this.glow.flush();
    this.smoke.flush();
    this.bolts.flush();
    if (this.decalsDirty) {
      this.decalsDirty = false;
      this.decals.count = this.decalUsed;
      this.decals.instanceMatrix.needsUpdate = true;
      this.decalAttr.needsUpdate = true;
    }
  }

  /** Is a point on the near layer close enough to the middle of the view to be worth drawing? */
  private seen(x: number, z: number): boolean {
    if (this.dist > FX_UNTIL) return false;
    return Math.hypot(x - this.focusX, z - this.focusZ) < this.dist * 1.5 + 150;
  }

  private n(base: number): number {
    return Math.max(1, Math.round(base * this.detail));
  }

  private ground(x: number, z: number): number {
    const half = MAP_SIZE / 2;
    return this.terrain.heightAt(Math.max(0, Math.min(MAP_SIZE, x + half)), Math.max(0, Math.min(MAP_SIZE, z + half)));
  }

  private dir(): void {
    for (;;) {
      const x = rnd() * 2 - 1;
      const y = rnd() * 2 - 1;
      const z = rnd() * 2 - 1;
      const l = x * x + y * y + z * z;
      if (l > 0.01 && l <= 1) {
        const s = 1 / Math.sqrt(l);
        this.ux = x * s;
        this.uy = y * s;
        this.uz = z * s;
        return;
      }
    }
  }

  /** A blast this strong knocks the camera about, less the further it is from the lens. */
  private shake(x: number, y: number, z: number, strength: number, delay = 0): void {
    const d = Math.hypot(x - this.camX, y - this.camY, z - this.camZ);
    const reach = 80 + this.dist * 0.7;
    if (d >= reach) return;
    const by = strength * (1 - d / reach) ** 2;
    if (delay <= 0) {
      this.kick = Math.min(1.2, this.kick + by);
      return;
    }
    const i = this.shakeNext;
    this.shakeNext = (i + 1) % SHAKE_CAP;
    this.shakeAt[i] = this.time + delay;
    this.shakeBy[i] = by;
  }

  private scorch(x: number, z: number, size: number, strength: number, delay = 0): void {
    const i = this.decalNext;
    this.decalNext = (i + 1) % DECAL_CAP;
    this.decalUsed = Math.min(DECAL_CAP, this.decalUsed + 1);
    /* Laid on the slope of the ground, so a mark on a hillside does not float off it or sink into it. */
    const e = 2;
    const nx = this.ground(x - e, z) - this.ground(x + e, z);
    const nz = this.ground(x, z - e) - this.ground(x, z + e);
    const ny = 2 * e;
    const nl = Math.hypot(nx, ny, nz);
    const Nx = nx / nl;
    const Ny = ny / nl;
    const Nz = nz / nl;
    const a = rnd() * Math.PI * 2;
    let tx = Math.cos(a);
    let ty = 0;
    let tz = Math.sin(a);
    const dot = tx * Nx + tz * Nz;
    tx -= Nx * dot;
    ty -= Ny * dot;
    tz -= Nz * dot;
    const tl = Math.hypot(tx, ty, tz);
    tx /= tl;
    ty /= tl;
    tz /= tl;
    /* The third axis is the first crossed with the normal. */
    const bx = ty * Nz - tz * Ny;
    const by = tz * Nx - tx * Nz;
    const bz = tx * Ny - ty * Nx;
    const m = this.decals.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m[o] = tx * size; m[o + 1] = ty * size; m[o + 2] = tz * size; m[o + 3] = 0;
    m[o + 4] = Nx; m[o + 5] = Ny; m[o + 6] = Nz; m[o + 7] = 0;
    m[o + 8] = bx * size; m[o + 9] = by * size; m[o + 10] = bz * size; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = this.ground(x, z) + 0.25; m[o + 14] = z; m[o + 15] = 1;
    const d = this.decalData;
    d[i * 4] = this.time + delay;
    d[i * 4 + 1] = DECAL_LIFE * rs(0.8, 1.2);
    d[i * 4 + 2] = strength;
    this.decalsDirty = true;
  }

  /**
   * A round fired from (ax, ay, az) at (bx, by, bz): the flash at the muzzle, the round in flight, and
   * where it lands, when it lands there. The simulation has already dealt the damage; this is only the look.
   */
  shot(ax: number, ay: number, az: number, bx: number, by: number, bz: number, weapon: number): void {
    if (!this.seen(ax, az) && !this.seen(bx, bz)) return;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.max(0.01, Math.hypot(dx, dy, dz));
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;
    /* The round leaves from in front of the shooter, not from inside it. */
    const sx = ax + ux * 1.5;
    const sy = ay + uy * 1.5;
    const sz = az + uz * 1.5;
    /* Hits on one target do not all land on the same point. */
    const hx = bx + rs(-0.8, 0.8);
    const hy = by + rs(-0.4, 0.6);
    const hz = bz + rs(-0.8, 0.8);
    const t = this.time;
    this.muzzle(sx, sy, sz, ux, uy, uz, weapon);
    if (weapon >= SHOT_BEAST) {
      const speed = 300;
      this.bolts.add(sx, sy, sz, t, hx, hy, hz, speed, 0.5, 1.8, 2.4, 0.18, 3, 0, (len + 3) / speed, 0);
      this.impact(hx, hy, hz, weapon, len / speed);
      return;
    }
    const type = weapon & 3;
    if (type === DMG_ENERGY) {
      /* A beam: there at once, end to end, and gone in a blink. */
      this.bolts.add(sx, sy, sz, t, hx, hy, hz, 1e7, 0.9, 2.2, 3.2, 0.32, 1e7, 0, 0.12, 1);
      this.bolts.add(sx, sy, sz, t, hx, hy, hz, 1e7, 0.25, 0.7, 1.2, 1.2, 1e7, 0, 0.09, 1);
      this.impact(hx, hy, hz, weapon, 0);
      return;
    }
    if (type === DMG_EXPLOSIVE) {
      /* A shell climbs and falls, slow enough to follow, and never so slow it lands long after its target died. */
      const speed = Math.max(200, len / 0.6);
      const flight = len / speed;
      const arc = Math.min(len * 0.12, 30);
      this.bolts.add(sx, sy, sz, t, hx, hy, hz, speed, 3.0, 1.6, 0.6, 0.5, 8, arc, flight + 8 / speed, 0);
      if (this.dist < 1500) {
        const puffs = this.n(Math.min(24, len / 7));
        for (let k = 1; k <= puffs; k++) {
          const s = k / (puffs + 1);
          this.trail(sx + dx * s, sy + dy * s + arc * 4 * s * (1 - s), sz + dz * s, flight * s);
        }
      }
      this.impact(hx, hy, hz, weapon, flight);
      return;
    }
    const speed = 650;
    this.bolts.add(sx, sy, sz, t, hx, hy, hz, speed, 3.2, 2.4, 1.3, 0.14, 14, 0, (len + 14) / speed, 0);
    this.impact(hx, hy, hz, weapon, len / speed);
  }

  /** A burst of light at the muzzle: three flashes strung out along the line of fire. */
  muzzle(x: number, y: number, z: number, dx: number, dy: number, dz: number, weapon: number): void {
    if (weapon >= SHOT_BEAST || this.dist > 1500 || !this.seen(x, z)) return;
    const type = weapon & 3;
    const energy = type === DMG_ENERGY;
    const big = type === DMG_EXPLOSIVE;
    const r = energy ? 1.2 : 3.2;
    const g = energy ? 2.6 : 2.1;
    const b = energy ? 3.4 : 0.9;
    const s = big ? 2.4 : 1.4;
    const floor = this.ground(x, z);
    const t = this.time;
    for (let k = 0; k < 3; k++) {
      const off = k * s * 0.5;
      this.glow.add(x + dx * off, y + dy * off, z + dz * off, t, dx * 6, dy * 6, dz * 6, 0.05 + k * 0.012, s * (1 - k * 0.25), s * (1.25 - k * 0.3), 0, 6, r, g, b, 1, floor, 0, 0);
    }
    if (big) this.smoke.add(x + dx, y + dy, z + dz, t, dx * 5, 1.5, dz * 5, rs(1.2, 1.8), 1.2, 4, -1, 2, 0.5, 0.5, 0.52, 0.5, floor, 0.3, rs(-0.5, 0.5));
  }

  /** Where a round lands, `delay` seconds from now. */
  impact(x: number, y: number, z: number, weapon: number, delay = 0): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time + delay;
    const glow = this.glow;
    const smoke = this.smoke;
    if (weapon >= SHOT_BEAST) {
      /* A beast's blow: a spray of crystal chips and a breath of frost. */
      for (let k = this.n(8); k > 0; k--) {
        this.dir();
        const v = rs(5, 12);
        glow.add(x, y, z, t, this.ux * v, Math.abs(this.uy) * v + 3, this.uz * v, rs(0.35, 0.6), 0.45, 0.15, 22, 0.6, 0.6, 2.0, 2.6, 1, floor, 0, 0.2);
      }
      smoke.add(x, y, z, t, rs(-1, 1), 0.6, rs(-1, 1), rs(0.9, 1.3), 1.2, 3.5, -0.3, 2, 0.74, 0.84, 0.94, 0.45, floor, 0, rs(-0.4, 0.4));
      return;
    }
    const type = weapon & 3;
    if (type === DMG_ENERGY) {
      glow.add(x, y, z, t, 0, 0, 0, 0.12, 2.4, 3.4, 0, 0, 1.0, 2.4, 3.2, 1, floor, 0, 0);
      for (let k = this.n(6); k > 0; k--) {
        this.dir();
        const v = rs(3, 9);
        glow.add(x, y, z, t, this.ux * v, this.uy * v + 1, this.uz * v, rs(0.25, 0.4), 0.3, 0.1, 2, 2.5, 0.8, 2.2, 3.0, 1, floor, 0, 0);
      }
      smoke.add(x, y, z, t, 0, 1.2, 0, rs(0.8, 1.2), 0.8, 2.6, -0.6, 2, 0.82, 0.88, 0.95, 0.3, floor, 0, rs(-0.4, 0.4));
      return;
    }
    if (type === DMG_EXPLOSIVE) {
      this.blast(x, y, z, 1.8, delay);
      return;
    }
    /* A kinetic round: a pinprick of light, sparks thrown back off the target, and a puff of snow. */
    glow.add(x, y, z, t, 0, 0, 0, 0.06, 1.4, 2.0, 0, 0, 3.0, 2.4, 1.5, 1, floor, 0, 0);
    for (let k = this.n(7); k > 0; k--) {
      this.dir();
      const v = rs(7, 17);
      glow.add(x, y, z, t, this.ux * v, Math.abs(this.uy) * v * 0.8 + 2, this.uz * v, rs(0.22, 0.45), 0.3, 0.1, 26, 1.8, 3.0, 2.0, 1.0, 1, floor, 1, 0);
    }
    if (y - floor < 6) smoke.add(x, floor + 0.6, z, t, rs(-1, 1), 1, rs(-1, 1), rs(0.7, 1.1), 1, 3.2, -0.4, 2.5, 0.78, 0.81, 0.86, 0.45, floor, 0, rs(-0.4, 0.4));
  }

  /** A shell going off, an orbital round landing, a vehicle blowing up: `size` is metres of radius. */
  blast(x: number, y: number, z: number, size: number, delay = 0): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time + delay;
    const glow = this.glow;
    const smoke = this.smoke;
    const s = size;
    glow.add(x, y + s * 0.3, z, t, 0, 0, 0, 0.1, s * 2.0, s * 2.8, 0, 0, 2.2, 1.5, 0.8, 1, floor, 0.3, 0);
    for (let k = this.n(3 + s * 1.2); k > 0; k--) {
      this.dir();
      const off = s * 0.5;
      glow.add(x + this.ux * off, y + Math.abs(this.uy) * off, z + this.uz * off, t + rs(0, 0.06), this.ux * rs(1, 4), rs(2, 6), this.uz * rs(1, 4), rs(0.5, 0.85), s * 0.9, s * 2.0, -3, 2.5, 1.25, 0.5, 0.14, 0.9, floor, 1, 0.75);
    }
    for (let k = this.n(10 + s * 3); k > 0; k--) {
      this.dir();
      const v = rs(10, 26) * (0.7 + s * 0.08);
      glow.add(x, y + 0.5, z, t, this.ux * v, Math.abs(this.uy) * v + 4, this.uz * v, rs(0.4, 0.9), 0.4, 0.12, 24, 1.2, 3.0, 1.9, 0.8, 1, floor, 1, 0);
    }
    for (let k = this.n(4 + s * 0.8); k > 0; k--) {
      this.dir();
      const v = rs(5, 13);
      /* Embers: hot bits of the wreck that arc out and fall. */
      glow.add(x, y + 0.5, z, t, this.ux * v, Math.abs(this.uy) * v + 6, this.uz * v, rs(1.1, 1.8), 0.55, 0.25, 20, 0.5, 1.8, 0.7, 0.25, 1, floor, 0.8, 0);
    }
    for (let k = this.n(3 + s * 0.9); k > 0; k--) {
      const off = s * 0.4;
      smoke.add(x + rs(-off, off), y + s * 0.4, z + rs(-off, off), t + rs(0.03, 0.3), rs(-1.5, 1.5), rs(3, 6), rs(-1.5, 1.5), rs(2.8, 4.8), s * 0.9, s * 3.6, -1.5, 0.7, 0.15, 0.145, 0.14, 0.7, floor, 0.9, rs(-0.3, 0.3));
    }
    if (y - floor < 4) {
      this.scorch(x, z, s * 2.4, 0.85, delay);
      glow.add(x, floor + 0.3, z, t, 0, 0, 0, rs(2, 3), s * 1.1, s * 0.6, 0, 0, 1.2, 0.45, 0.12, 0.8, floor, 0.6, 0);
    }
    this.shake(x, y, z, 0.18 + s * 0.05, delay);
  }

  /** A beast breaks apart: shards of glowing crystal, a flash, and a cloud of frost. No fire, no scorch. */
  shatter(x: number, y: number, z: number, size: number, delay = 0): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time + delay;
    const glow = this.glow;
    const s = size;
    glow.add(x, y + s * 0.5, z, t, 0, 0, 0, 0.16, s * 2.6, s * 3.6, 0, 0, 1.1, 2.4, 3.0, 1, floor, 0, 0);
    for (let k = this.n(16 + s * 5); k > 0; k--) {
      this.dir();
      const v = rs(6, 18) * (0.6 + s * 0.08);
      glow.add(x + this.ux * s * 0.4, y + s * 0.5 + this.uy * s * 0.3, z + this.uz * s * 0.4, t, this.ux * v, Math.abs(this.uy) * v + 4, this.uz * v, rs(0.6, 1.3), 0.5 + s * 0.12, 0.15, 24, 0.8, 0.5, 1.9, 2.4, 1, floor, 0, 0.3);
    }
    for (let k = this.n(6 + s); k > 0; k--) {
      this.dir();
      glow.add(x, y + s * 0.6, z, t + rs(0, 0.2), this.ux * 2, rs(1, 3), this.uz * 2, rs(1.0, 1.6), 0.25, 0.1, -0.5, 1, 1.6, 2.4, 2.8, 1, floor, 0, 0);
    }
    for (let k = this.n(3 + s * 0.8); k > 0; k--) {
      const off = s * 0.5;
      this.smoke.add(x + rs(-off, off), y + s * 0.4, z + rs(-off, off), t + rs(0, 0.15), rs(-2, 2), rs(0.5, 2), rs(-2, 2), rs(1.6, 2.6), s * 0.8, s * 2.6, -0.3, 1.6, 0.76, 0.86, 0.96, 0.55, floor, 0, rs(-0.3, 0.3));
    }
    this.shake(x, y, z, 0.08 + s * 0.03, delay);
  }

  /** A unit is gone: it shatters or it blows up, by what it was made of. */
  death(x: number, z: number, alt: number, radius: number, height: number, beast: boolean): void {
    const y = this.ground(x, z) + alt + height * 0.3;
    if (beast) this.shatter(x, y, z, Math.max(1, radius));
    else this.blast(x, y, z, Math.max(0.8, radius * 0.9));
  }

  /** A building comes down: a few blasts, one after another, over half a second. */
  ruin(x: number, z: number, radius: number, height: number, nest: boolean): void {
    const floor = this.ground(x, z);
    const n = 3 + Math.min(3, Math.floor(radius / 8));
    for (let k = 0; k < n; k++) {
      const bx = x + rs(-radius, radius) * 0.6;
      const bz = z + rs(-radius, radius) * 0.6;
      const by = floor + rs(0.2, 0.7) * height;
      if (nest) this.shatter(bx, by, bz, radius * 0.4, k * 0.14);
      else this.blast(bx, by, bz, radius * 0.35, k * 0.14);
    }
    this.shake(x, floor, z, 0.5);
  }

  /** An art falling on a point (sim EV_STRIKE): amber light, a ring of sparks and dust running outward. */
  strike(x: number, z: number, radius: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    const r = Math.max(4, radius);
    this.glow.add(x, floor + 2, z, t, 0, 0, 0, 0.25, r * 0.6, r * 0.9, 0, 0, 3.0, 2.1, 1.0, 1, floor, 0.4, 0);
    for (let k = this.n(40); k > 0; k--) {
      const a = rnd() * Math.PI * 2;
      const v = rs(20, 45);
      this.glow.add(x, floor + 1, z, t, Math.cos(a) * v, rs(2, 8), Math.sin(a) * v, rs(0.4, 0.8), 0.6, 0.2, 10, 2.2, 3.0, 2.0, 0.9, 1, floor, 0.8, 0);
    }
    for (let k = this.n(14); k > 0; k--) {
      const a = rnd() * Math.PI * 2;
      const v = rs(8, 16);
      this.smoke.add(x + Math.cos(a) * 2, floor + 1, z + Math.sin(a) * 2, t, Math.cos(a) * v, rs(0.5, 2), Math.sin(a) * v, rs(1.6, 2.6), 3, 8, -0.3, 1.4, 0.78, 0.8, 0.84, 0.55, floor, 0.4, rs(-0.3, 0.3));
    }
    this.scorch(x, z, r * 0.7, 0.75);
    this.shake(x, floor, z, 0.45);
  }

  /** A husk goes into the furnace: its light rises off it in a slow spiral. */
  smelt(x: number, z: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    for (let k = this.n(36); k > 0; k--) {
      const a = rnd() * Math.PI * 2;
      const r = rs(0.5, 3);
      this.glow.add(x + Math.cos(a) * r, floor + rs(0.3, 2), z + Math.sin(a) * r, t + rs(0, 0.5), -Math.sin(a) * 2, rs(5, 11), Math.cos(a) * 2, rs(0.9, 1.5), 0.35, 0.15, -1, 1.2, 0.7, 2.0, 2.6, 1, floor, 0, 0);
    }
  }

  /**
   * A husk being smelted, `dt` seconds of it: motes of its light drawn off it and into the hero standing
   * at (tx, tz). Called every frame while the smelting runs, so the rate is per second.
   */
  smeltFlow(x: number, z: number, tx: number, tz: number, dt: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const ty = this.ground(tx, tz) + 2.2;
    const t = this.time;
    for (let k = Math.floor(dt * 45 * this.detail + rnd()); k > 0; k--) {
      const sx = x + rs(-1.2, 1.2);
      const sy = floor + rs(0.4, 2.2);
      const sz = z + rs(-1.2, 1.2);
      const life = rs(0.4, 0.65);
      this.glow.add(sx, sy, sz, t, (tx - sx) / life, (ty - sy) / life + rs(0, 2), (tz - sz) / life, life, 0.4, 0.12, 0, 0, 0.7, 2.0, 2.6, 1, floor, 0, 0);
    }
  }

  /** A drop mech touching down: a ring of snow thrown out from its feet. */
  landing(x: number, z: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    for (let k = this.n(14); k > 0; k--) {
      const a = (k / 14) * Math.PI * 2 + rs(-0.2, 0.2);
      const v = rs(9, 15);
      this.smoke.add(x + Math.cos(a) * 3, floor + 1, z + Math.sin(a) * 3, t, Math.cos(a) * v, rs(0.5, 1.5), Math.sin(a) * v, rs(1.4, 2.2), 2.5, 6, -0.2, 1.8, 0.82, 0.85, 0.9, 0.55, floor, 0, rs(-0.3, 0.3));
    }
    this.shake(x, floor, z, 0.3);
  }

  /**
   * Beasts burst out of an ambush under the snow (sim EV_WARBAND): snow thrown up high all round and
   * falling back, glints of crystal in it, and a jolt through the ground. `radius` is how wide, in metres.
   */
  erupt(x: number, z: number, radius: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    const r = radius;
    for (let k = this.n(26); k > 0; k--) {
      const a = rnd() * Math.PI * 2;
      const d = rs(0, r);
      const v = rs(3, 8);
      this.smoke.add(x + Math.cos(a) * d, floor + 0.5, z + Math.sin(a) * d, t + rs(0, 0.2), Math.cos(a) * v, rs(9, 16), Math.sin(a) * v, rs(1.6, 2.6), 1.8, 7, 7, 1.4, 0.86, 0.89, 0.94, 0.6, floor, 0, rs(-0.3, 0.3));
    }
    for (let k = this.n(18); k > 0; k--) {
      this.dir();
      const v = rs(8, 18);
      this.glow.add(x + this.ux * r * 0.5, floor + 1, z + this.uz * r * 0.5, t + rs(0, 0.15), this.ux * v, Math.abs(this.uy) * v + 8, this.uz * v, rs(0.6, 1.2), 0.45, 0.12, 24, 0.8, 0.5, 1.9, 2.4, 1, floor, 0, 0.3);
    }
    this.shake(x, floor, z, 0.25);
  }

  /** A heavy foot coming down: a little snow thrown up round it, and the ground felt through the camera. */
  footfall(x: number, z: number): void {
    if (this.dist > 600 || !this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    for (let k = this.n(6); k > 0; k--) {
      const a = (k / 6) * Math.PI * 2 + rs(-0.4, 0.4);
      const v = rs(2, 4);
      this.smoke.add(x + Math.cos(a) * 1.2, floor + 0.3, z + Math.sin(a) * 1.2, t, Math.cos(a) * v, rs(0.6, 1.4), Math.sin(a) * v, rs(0.7, 1.1), 0.8, 2.2, -0.3, 1.6, 0.86, 0.89, 0.93, 0.4, floor, 0, rs(-0.3, 0.3));
    }
    this.shake(x, floor, z, 0.05);
  }

  /** A puff of exhaust behind a shell or a missile in flight, `delay` seconds from now. */
  trail(x: number, y: number, z: number, delay = 0): void {
    if (this.dist > 1500 || !this.seen(x, z)) return;
    this.smoke.add(x, y, z, this.time + delay, rs(-0.3, 0.3), rs(0.2, 0.8), rs(-0.3, 0.3), rs(0.7, 1.1), 0.5, 1.8, -0.2, 1.5, 0.62, 0.62, 0.64, 0.4, this.ground(x, z), 0.2, rs(-0.5, 0.5));
  }

  /**
   * The fire and smoke a body coming down out of the sky leaves behind it, `size` metres across. High
   * in the sky and far from where the camera looks, so only the camera's height limits it.
   */
  streak(x: number, y: number, z: number, size: number, sooty: boolean): void {
    if (this.dist > FX_UNTIL) return;
    const t = this.time;
    const floor = this.ground(x, z);
    const s = size;
    this.glow.add(x, y, z, t, rs(-1, 1), rs(-1, 1), rs(-1, 1), rs(0.35, 0.6), s * 1.3, s * 0.4, 0, 0, 3.0, 1.6, 0.7, 1, floor, 1, 0.4);
    this.glow.add(x + rs(-s, s) * 0.3, y, z + rs(-s, s) * 0.3, t, rs(-3, 3), rs(-3, 3), rs(-3, 3), rs(0.6, 1.0), s * 0.7, s * 0.2, 0, 0.5, 2.4, 1.0, 0.35, 1, floor, 1, 0.2);
    const grey = sooty ? 0.12 : 0.34;
    this.smoke.add(x, y, z, t, rs(-1, 1), rs(0, 2), rs(-1, 1), rs(3.5, 5.5), s * 0.8, s * 3.2, -0.2, 0.4, grey, grey, grey * 1.05, sooty ? 0.75 : 0.5, floor, 0.8, rs(-0.3, 0.3));
  }

  /** The smoke a burning wreck sends up, and a lick of flame under it. */
  plume(x: number, y: number, z: number): void {
    if (!this.seen(x, z)) return;
    const t = this.time;
    const floor = this.ground(x, z);
    this.smoke.add(x + rs(-1, 1), y, z + rs(-1, 1), t, rs(-0.6, 0.6), rs(4, 7), rs(-0.6, 0.6), rs(6, 9), 3, 16, -0.6, 0.35, 0.09, 0.085, 0.08, 0.7, floor, 0.9, rs(-0.3, 0.3));
    if (rnd() < 0.6) this.glow.add(x + rs(-1.2, 1.2), y - 1, z + rs(-1.2, 1.2), t, 0, rs(2, 4), 0, rs(0.4, 0.7), 1.6, 0.4, -1, 1, 2.6, 1.1, 0.3, 1, floor, 0.9, 0.5);
  }

  /** A cutter at work on metal: a spray of white-hot sparks that fall. */
  sparks(x: number, y: number, z: number): void {
    if (this.dist > 900 || !this.seen(x, z)) return;
    const t = this.time;
    const floor = this.ground(x, z);
    this.glow.add(x, y, z, t, 0, 0, 0, 0.08, 1.2, 1.6, 0, 0, 2.6, 2.6, 3.0, 1, floor, 0, 0);
    for (let k = this.n(9); k > 0; k--) {
      this.dir();
      const v = rs(5, 12);
      this.glow.add(x, y, z, t, this.ux * v, Math.abs(this.uy) * v * 0.6 + 2, this.uz * v, rs(0.4, 0.9), 0.22, 0.08, 22, 0.6, 3.0, 2.4, 1.6, 1, floor, 1, 0);
    }
  }

  /** Snow thrown up by something heavy running over it, `size` metres across. */
  dust(x: number, z: number, size: number): void {
    if (this.dist > 2500 || !this.seen(x, z)) return;
    const floor = this.ground(x, z);
    this.smoke.add(x + rs(-1, 1) * size, floor + 0.5, z + rs(-1, 1) * size, this.time, rs(-2, 2), rs(1, 3), rs(-2, 2), rs(1.6, 2.4), size * 0.7, size * 2.6, -0.2, 1.1, 0.84, 0.87, 0.92, 0.32, floor, 0, rs(-0.3, 0.3));
  }

  /**
   * Something big coming down out of the sky (sim EV_ENCOUNTER): a fireball, rock and ice thrown out in
   * arcs, a ring of snow running over the ground, a column of dust, and the burn it leaves. `radius` is
   * how far it does harm, in metres.
   */
  crash(x: number, z: number, radius: number): void {
    if (!this.seen(x, z)) return;
    const floor = this.ground(x, z);
    const t = this.time;
    const r = radius;
    const glow = this.glow;
    const smoke = this.smoke;
    this.blast(x, floor + 2, z, r * 0.3);
    glow.add(x, floor + r * 0.2, z, t, 0, 0, 0, 0.35, r * 1.6, r * 2.6, 0, 0, 3.0, 2.6, 2.0, 1, floor, 0.5, 0);
    for (let k = this.n(60); k > 0; k--) {
      this.dir();
      const v = rs(18, 46) * (0.6 + r / 60);
      glow.add(x, floor + 2, z, t + rs(0, 0.1), this.ux * v, Math.abs(this.uy) * v * 1.2 + 12, this.uz * v, rs(1.4, 2.6), rs(0.6, 1.4), 0.3, 22, 0.25, 2.4, 1.1, 0.35, 1, floor, 0.9, 0.6);
    }
    for (let k = this.n(28); k > 0; k--) {
      const a = (k / 28) * Math.PI * 2 + rs(-0.1, 0.1);
      const v = rs(26, 40) * (r / 45);
      smoke.add(x + Math.cos(a) * r * 0.2, floor + 1.5, z + Math.sin(a) * r * 0.2, t + 0.05, Math.cos(a) * v, rs(1, 3), Math.sin(a) * v, rs(2.2, 3.4), r * 0.15, r * 0.5, -0.2, 0.9, 0.82, 0.85, 0.9, 0.6, floor, 0.1, rs(-0.3, 0.3));
    }
    for (let k = this.n(12); k > 0; k--) {
      smoke.add(x + rs(-0.2, 0.2) * r, floor + rs(2, 8), z + rs(-0.2, 0.2) * r, t + rs(0.1, 0.8), rs(-1.5, 1.5), rs(10, 18), rs(-1.5, 1.5), rs(6, 9), r * 0.25, r * 0.9, -0.8, 0.45, 0.2, 0.19, 0.19, 0.75, floor, 1, rs(-0.3, 0.3));
    }
    this.scorch(x, z, r * 1.3, 0.95);
    this.shake(x, floor, z, 0.4 + r / 60);
  }
}
