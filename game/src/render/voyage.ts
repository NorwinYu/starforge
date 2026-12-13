import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Mesh,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Sprite,
  TorusGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import {
  abs,
  atan,
  cameraPosition,
  dot,
  float,
  fract,
  hash,
  instanceIndex,
  instancedBufferAttribute,
  length,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalWorld,
  normalize,
  positionGeometry,
  positionLocal,
  positionView,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { Rng } from '../engine/rng';
import {
  BELT_LANE,
  BELT_LENGTH,
  SHOT_BELT,
  SHOT_GATE,
  SHOT_LIFT,
  SHOT_PAD,
  SHOT_STATION,
  SHOT_TITLE,
  SHOT_UPPER,
  SHOT_WARP,
  beltLane,
  type VoyagePlan,
  type VoyagePose,
} from '../game/voyage';
import { addLight } from './blend';
import { SUN_DIR } from './sun';
import type { N, V3 } from './tsl';

const SUN = vec3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
const UP = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
const ZERO = new Vector3();

const DUST = 420;
const PUFFS = 560;
const SWARM = 44;
const ROCKS = [260, 220, 180];
const STATION_R = 240;
const GATE_R = 760;
/** The gate is broken here: these segments of its ring are gone, and these two have come loose. */
const GATE_SEGMENTS = 40;
const GATE_GONE = [11, 12, 13];
const GATE_LOOSE = [14, 27];
const STATION_SEGMENTS = 18;
const STATION_GONE = [5, 6];
const STATION_LOOSE = 7;

/* Scratch objects for the frame. */
const m4 = new Matrix4();
const q4 = new Quaternion();
const p4 = new Vector3();
const s4 = new Vector3();
const e4 = new Euler();
const v4 = new Vector3();
const w4 = new Vector3();

/** One piece of a merged set: no index, no texture coordinates, so that any two can be merged. */
function part(g: BufferGeometry, m?: Matrix4): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat.getAttribute('uv')) flat.deleteAttribute('uv');
  if (m) flat.applyMatrix4(m);
  return flat;
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  if (!g) throw new Error('voyage: pieces that do not merge');
  return g;
}

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));

// ------------------------------------------------------------------ materials

/** Painted metal with panel seams cut every few metres; `scale` is how many seams to a metre. */
function hullMaterial(base: [number, number, number], scale: number, stripe: boolean): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const p = positionGeometry;
  const seamZ = step(0.96, fract(p.z.mul(scale)));
  const seamX = step(0.975, fract(p.x.mul(scale * 1.4).add(0.5)));
  const grime = mx_noise_float(p.mul(0.35)).mul(0.08);
  let color = vec3(base[0], base[1], base[2]).mul(float(1).sub(max(seamZ, seamX).mul(0.35)).sub(grime));
  if (stripe) {
    /* A band of the base's amber along each flank. */
    const band = step(abs(p.y.sub(0.15)), 0.32).mul(step(1.6, abs(p.x)));
    color = mix(color, vec3(0.72, 0.5, 0.14), band.mul(0.85));
  }
  m.colorNode = color;
  m.roughnessNode = float(0.42).add(grime);
  m.metalnessNode = float(0.55);
  return m;
}

/** The plume's shape: a cone one unit long running down minus z from its open end, one unit wide at the nozzle. */
export function plumeGeometry(): BufferGeometry {
  const geo = new CylinderGeometry(1, 0.12, 1, 18, 1, true);
  geo.translate(0, -0.5, 0);
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * The engines' fire: a hot blue-white core at the nozzle that cools to orange and is gone down the plume.
 * Blended by its own alpha rather than added: against the empty sky the near layer has no alpha to carry
 * added light, and the fire would vanish but for its glow.
 */
export function plumeMaterial(burn: N, phase?: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  const k = positionGeometry.z.negate().clamp(0, 1);
  /* `phase` tells one engine from another, so that a fleet's plumes do not flicker in step. */
  const seed = phase ?? float(0);
  const flicker = mx_noise_float(vec3(positionGeometry.z.mul(7).sub(time.mul(46)), time.mul(13).add(seed.mul(37)), positionGeometry.x.mul(2).add(seed.mul(11)))).mul(0.25).add(0.85);
  const eye = normalize(cameraPosition.sub(positionWorld));
  const facing = pow(abs(dot(normalize(normalWorld), eye)), 1.4);
  m.colorNode = mix(vec3(0.8, 0.9, 1.0).mul(3), vec3(1.0, 0.5, 0.16).mul(1.4), smoothstep(0.02, 0.55, k));
  m.opacityNode = pow(float(1).sub(k), 1.6).mul(facing).mul(flicker).mul(burn.min(1.5)).clamp(0, 1);
  m.fog = false;
  return m;
}

/** Crystal life: dark glass lit from inside, with a band of light that climbs through it. */
function crystalMaterial(flap: boolean): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, flatShading: true });
  const id = hash(instanceIndex);
  if (flap) {
    /* The wing membranes beat: what is far from the body's middle rises and falls. */
    const beat = sin(time.mul(float(4).add(id.mul(2))).add(id.mul(40)));
    m.positionNode = positionLocal.add(vec3(0, beat.mul(abs(positionLocal.x)).mul(0.22), 0));
  }
  m.colorNode = vec3(0.04, 0.12, 0.2);
  m.roughnessNode = float(0.15);
  m.metalnessNode = float(0.1);
  const tint = mix(vec3(0.15, 0.8, 1.0), vec3(0.6, 0.38, 1.0), step(0.7, id));
  const band = pow(float(1).sub(abs(fract(positionGeometry.y.mul(0.4).add(positionGeometry.z.mul(0.15)).sub(time.mul(0.3)).add(id)).sub(0.5)).mul(2)), 8);
  const eye = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(abs(dot(normalWorld, eye))), 3);
  m.emissiveNode = tint.mul(float(0.35).add(band.mul(1.6)).add(rim.mul(0.6)));
  return m;
}

/** A lamp that blinks: `rate` blinks a second, lit for `duty` of each. */
function lampMaterial(color: [number, number, number], rate: number, duty: number, phase = 0): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const on = step(float(1 - duty), fract(time.mul(rate).add(phase)));
  m.colorNode = vec3(color[0], color[1], color[2]).mul(on.mul(5).add(0.3));
  m.fog = false;
  return m;
}

// ------------------------------------------------------------------ the ship

interface ShipParts {
  root: Group;
  gear: Mesh;
  plumes: Mesh[];
  jets: Mesh[];
}

/**
 * The hero's ship: a lifting body some 46 metres long with swept wings, two main engines in the tail and
 * four lift jets under the belly. Off-white with an amber stripe, the colour of the base it flies from.
 */
function buildShip(burn: N, lift: N): ShipParts {
  const root = new Group();
  const profile = [
    [0, 24],
    [1.2, 22.5],
    [2.4, 19.5],
    [3.5, 13],
    [4.2, 4],
    [4.2, -6],
    [3.8, -15],
    [3.0, -21],
    [2.4, -22.4],
    [0, -22.4],
  ].map(([r, y]) => new Vector2(r, y));
  const body = new LatheGeometry(profile, 28);
  body.rotateX(Math.PI / 2);
  body.scale(1, 0.55, 1);
  const hull = new Mesh(body, hullMaterial([0.66, 0.68, 0.7], 0.22, true));

  const wing = (side: number): BufferGeometry => {
    const s = new Shape();
    const pts: Array<[number, number]> = [
      [3.0, -2],
      [15.5, 15],
      [15.5, 19.5],
      [3.0, 20],
    ];
    s.moveTo(pts[0][0] * side, pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0] * side, pts[i][1]);
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false });
    /* Shape y is minus z of the ship; the extrusion becomes the thickness of the wing. */
    g.rotateX(-Math.PI / 2);
    g.translate(0, -1.1, 0);
    return part(g, at(0, 0, 0, 0, 0, side * -0.06));
  };
  const fin = (): BufferGeometry => {
    const s = new Shape();
    s.moveTo(-9, 1.4);
    s.lineTo(-21.6, 1.4);
    s.lineTo(-22.4, 8);
    s.lineTo(-18.6, 8);
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(0.25, 0, 0);
    return part(g);
  };
  const nacelles: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    nacelles.push(part(new CylinderGeometry(1.7, 2.0, 13, 16, 1), at(side * 5.4, -0.7, -15, Math.PI / 2)));
    nacelles.push(part(new CylinderGeometry(2.05, 1.5, 1.4, 16, 1, true), at(side * 5.4, -0.7, -22.1, Math.PI / 2)));
  }
  const trim = new Mesh(merged([wing(1), wing(-1), fin(), ...nacelles]), hullMaterial([0.17, 0.18, 0.2], 0.3, false));

  const canopyGeo = new SphereGeometry(2.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  canopyGeo.scale(0.95, 0.5, 2.1);
  const glass = new MeshStandardNodeMaterial();
  glass.colorNode = vec3(0.02, 0.03, 0.04);
  glass.roughnessNode = float(0.08);
  glass.metalnessNode = float(0.9);
  glass.emissiveNode = vec3(0.9, 0.55, 0.18).mul(0.12);
  const canopy = new Mesh(canopyGeo, glass);
  canopy.position.set(0, 1.7, 12.5);

  /* The nozzles glow through the plume. */
  const nozzles = new Mesh(
    merged([-1, 1].map((side) => part(new CircleGeometry(1.45, 16), at(side * 5.4, -0.7, -22.75, 0, Math.PI)))),
    (() => {
      const m = new MeshBasicNodeMaterial();
      m.colorNode = vec3(1.0, 0.62, 0.3).mul(burn.min(1.5).mul(4).add(0.15));
      m.fog = false;
      return m;
    })(),
  );

  const legs: BufferGeometry[] = [];
  for (const [x, z] of [
    [0, 13],
    [-4.4, -9],
    [4.4, -9],
  ]) {
    legs.push(part(new BoxGeometry(0.45, 3.6, 0.45), at(x, -1.9, z)));
    legs.push(part(new CylinderGeometry(0.9, 1.0, 0.25, 10), at(x, -3.7, z)));
  }
  const gear = new Mesh(merged(legs), hullMaterial([0.22, 0.22, 0.23], 1, false));

  const red = new Mesh(new SphereGeometry(0.35, 8, 6), lampMaterial([1, 0.1, 0.06], 1, 0.5));
  red.position.set(-15.6, -0.8, -17);
  const green = new Mesh(new SphereGeometry(0.35, 8, 6), lampMaterial([0.1, 1, 0.3], 1, 0.5));
  green.position.set(15.6, -0.8, -17);
  const strobe = new Mesh(new SphereGeometry(0.3, 8, 6), lampMaterial([1, 1, 1], 0.9, 0.08, 0.3));
  strobe.position.set(0, 8.1, -20.5);

  /* The plume is a cone one unit long that runs down minus z from its open end. */
  const plumeGeo = plumeGeometry();
  const burnMat = plumeMaterial(burn);
  const liftMat = plumeMaterial(lift);
  const plumes = [-1, 1].map((side) => {
    const mesh = new Mesh(plumeGeo, burnMat);
    mesh.position.set(side * 5.4, -0.7, -22.8);
    mesh.renderOrder = 6;
    return mesh;
  });
  const jets = (
    [
      [-3.4, 7],
      [3.4, 7],
      [-3.4, -7],
      [3.4, -7],
    ] as const
  ).map(([x, z]) => {
    const mesh = new Mesh(plumeGeo, liftMat);
    mesh.position.set(x, -2.2, z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 6;
    return mesh;
  });

  for (const mesh of [hull, trim, canopy, gear]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  root.add(hull, trim, canopy, nozzles, gear, red, green, strobe, ...plumes, ...jets);
  return { root, gear, plumes, jets };
}

// ------------------------------------------------------------------ the pad, and the clouds over it

/** Snow blown off the pad by the lift jets: a ring of puffs that runs out over the ground and thins. */
function dustSprite(origin: V3, age: N, rng: Rng): Sprite {
  const seeds = new Float32Array(DUST * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng.next();
  const seed = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(seeds, 3), 'vec3');
  const mat = new PointsNodeMaterial();
  const t = age.sub(seed.z.mul(2.2)).max(0);
  const angle = seed.x.mul(Math.PI * 2);
  const reach = t.pow(0.6).mul(seed.y.mul(22).add(12));
  mat.positionNode = origin.add(vec3(sin(angle).mul(reach), t.mul(seed.y.mul(2.5).add(0.6)).add(0.8), sin(angle.add(Math.PI / 2)).mul(reach)));
  const depth = positionView.z.negate();
  mat.sizeNode = t.mul(5).add(4).min(depth.max(0).mul(0.5));
  mat.sizeAttenuation = true;
  mat.colorNode = vec3(0.9, 0.93, 0.97);
  const disc = float(1).sub(smoothstep(0.15, 1, length(uv().sub(0.5)).mul(2)));
  const life = smoothstep(0, 0.25, t).mul(float(1).sub(smoothstep(2.5, 5.5, t))).mul(step(seed.z.mul(2.2), age));
  mat.opacityNode = life.mul(0.42).mul(disc).mul(smoothstep(1, 5, depth));
  mat.transparent = true;
  mat.depthWrite = false;
  const sprite = new Sprite(mat);
  sprite.count = DUST;
  sprite.frustumCulled = false;
  sprite.renderOrder = 5;
  return sprite;
}

/**
 * The cloud the ship climbs through: big soft puffs in a column over the pad, between 1 and 2.5 km up. Seen
 * from below they are grey bellies, from inside white, and the ones the camera passes through fade out
 * before they can fill the lens.
 */
function cloudSprite(origin: V3, rng: Rng): Sprite {
  const at = new Float32Array(PUFFS * 3);
  const seeds = new Float32Array(PUFFS * 3);
  for (let i = 0; i < PUFFS; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = Math.sqrt(rng.next()) * 820;
    at[i * 3] = Math.cos(a) * r;
    at[i * 3 + 1] = 1050 + Math.pow(rng.next(), 0.8) * 1450;
    at[i * 3 + 2] = Math.sin(a) * r;
    seeds[i * 3] = rng.next();
    seeds[i * 3 + 1] = rng.next();
    seeds[i * 3 + 2] = rng.next();
  }
  const base = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(at, 3), 'vec3');
  const seed = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(seeds, 3), 'vec3');
  const mat = new PointsNodeMaterial();
  const drift = vec3(time.mul(3).add(seed.x.mul(10)), 0, time.mul(1.4));
  mat.positionNode = vec3(origin.x, float(0), origin.z).add(base).add(drift);
  const depth = positionView.z.negate();
  mat.sizeNode = seed.y.mul(520).add(320).min(depth.max(0).mul(1.8));
  mat.sizeAttenuation = true;
  const h = smoothstep(1050, 2400, positionWorld.y);
  const sunward = dot(normalize(positionWorld.sub(cameraPosition)), SUN).mul(0.5).add(0.5);
  mat.colorNode = mix(vec3(0.5, 0.56, 0.65), vec3(0.97, 0.98, 1.0), h.mul(0.7).add(0.3)).mul(mix(float(1), float(1.08), sunward));
  /* A ragged billow, not a disc: the falloff from the middle is broken up by noise of its own. */
  const r = length(uv().sub(0.5)).mul(2);
  const n = mx_fractal_noise_float(vec3(uv().mul(2.4), seed.z.mul(31)), 3, 2.0, 0.5);
  const density = float(1).sub(r.mul(r)).add(n.mul(0.6));
  mat.opacityNode = smoothstep(0.3, 0.95, density).mul(0.34).mul(smoothstep(10, 120, depth));
  mat.transparent = true;
  mat.depthWrite = false;
  mat.fog = false;
  const sprite = new Sprite(mat);
  sprite.count = PUFFS;
  sprite.frustumCulled = false;
  sprite.renderOrder = 5;
  return sprite;
}

// ------------------------------------------------------------------ the station

/**
 * The old station in orbit: a ring on four spokes round a long hub, with solar wings on a truss. Two
 * segments of the ring are gone and a third has come loose; crystal has grown over what is left, and
 * only a few of its windows still have light behind them.
 */
function buildStation(rng: Rng): { root: Group; spin: Group } {
  const root = new Group();
  const spin = new Group();
  root.add(spin);
  const metal = hullMaterial([0.42, 0.43, 0.45], 0.05, false);

  const ring: BufferGeometry[] = [];
  const arc = (Math.PI * 2) / STATION_SEGMENTS;
  for (let i = 0; i < STATION_SEGMENTS; i++) {
    if (STATION_GONE.includes(i)) continue;
    const g = new TorusGeometry(STATION_R, 13, 10, 12, arc - 0.03);
    g.rotateX(Math.PI / 2);
    g.rotateY(-i * arc);
    if (i === STATION_LOOSE) {
      g.applyMatrix4(at(0, 0, 0, 0.12, 0.05, 0.3));
      const mid = (i + 0.5) * arc;
      g.translate(Math.cos(mid) * 60, 25, Math.sin(mid) * 60);
    }
    ring.push(part(g));
  }
  const hub: BufferGeometry[] = [];
  hub.push(part(new CylinderGeometry(34, 34, 150, 24, 1)));
  hub.push(part(new CylinderGeometry(48, 48, 18, 24, 1), at(0, 62, 0)));
  hub.push(part(new CylinderGeometry(48, 48, 18, 24, 1), at(0, -62, 0)));
  hub.push(part(new BoxGeometry(6, 520, 6)));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.2;
    const len = k === 2 ? (STATION_R - 40) * 0.55 : STATION_R - 30;
    hub.push(part(new BoxGeometry(len, 9, 9), at(Math.cos(a) * (34 + len / 2), 0, Math.sin(a) * (34 + len / 2), 0, -a)));
  }
  /* The docking arms on the hub's far end, and antennae. */
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    hub.push(part(new BoxGeometry(5, 5, 60), at(Math.cos(a) * 40, -95, Math.sin(a) * 40, 0.5 * Math.cos(a), 0, 0.5 * Math.sin(a))));
  }
  hub.push(part(new CylinderGeometry(1.2, 1.2, 80, 6), at(10, 110, 0, 0, 0, 0.2)));
  const body = new Mesh(merged([...ring, ...hub]), metal);

  /* The solar wings: dark cells in a lit grid, one of them torn half away. */
  const panels: BufferGeometry[] = [];
  for (const y of [200, -200]) {
    for (const side of [-1, 1]) {
      const torn = y < 0 && side > 0;
      const len = torn ? 70 : 150;
      panels.push(part(new BoxGeometry(len, 1.6, 52), at(side * (10 + len / 2), y, 0, torn ? 0.5 : 0, 0, torn ? 0.25 : 0)));
    }
  }
  const panelMat = new MeshStandardNodeMaterial();
  const cell = step(0.92, fract(positionGeometry.x.mul(0.2))).add(step(0.9, fract(positionGeometry.z.mul(0.2)))).min(1);
  panelMat.colorNode = mix(vec3(0.03, 0.05, 0.12), vec3(0.4, 0.42, 0.45), cell);
  panelMat.roughnessNode = float(0.25);
  panelMat.metalnessNode = float(0.7);
  const solar = new Mesh(merged(panels), panelMat);

  /* A few windows along the ring still lit, amber and flickering. */
  const windows: BufferGeometry[] = [];
  for (let i = 0; i < STATION_SEGMENTS; i++) {
    if (STATION_GONE.includes(i) || i === STATION_LOOSE) continue;
    for (let w = 0; w < 6; w++) {
      if (rng.next() > 0.32) continue;
      const a = (i + (w + 0.5) / 6) * arc;
      windows.push(part(new BoxGeometry(5, 3, 1.2), at(Math.cos(a) * (STATION_R + 13.2), 0, Math.sin(a) * (STATION_R + 13.2), 0, -a + Math.PI / 2)));
    }
  }
  const windowMat = new MeshBasicNodeMaterial();
  windowMat.colorNode = vec3(1.0, 0.66, 0.28).mul(sin(time.mul(7).add(positionGeometry.x)).mul(0.25).add(1.4));
  const lit = new Mesh(merged(windows), windowMat);

  /* Red lamps that still blink on the hub and the ring. */
  const lampGeo: BufferGeometry[] = [];
  for (const [x, y, z] of [
    [0, 72, 48],
    [0, -72, -48],
    [STATION_R, 14, 0],
    [-STATION_R, 14, 0],
    [0, 260, 0],
  ]) {
    lampGeo.push(part(new SphereGeometry(2.4, 8, 6), at(x, y, z)));
  }
  const lamps = new Mesh(merged(lampGeo), lampMaterial([1, 0.12, 0.08], 0.7, 0.25));

  /* Crystal grown over the ring and the hub, in clusters. */
  const crystals = new InstancedMesh(new OctahedronGeometry(1, 0), crystalMaterial(false), 90);
  let n = 0;
  for (let c = 0; c < 14; c++) {
    const a = rng.next() * Math.PI * 2;
    const onHub = c < 4;
    const cx = onHub ? Math.cos(a) * 36 : Math.cos(a) * STATION_R;
    const cz = onHub ? Math.sin(a) * 36 : Math.sin(a) * STATION_R;
    const cy = onHub ? (rng.next() - 0.5) * 120 : 12;
    const k = 4 + Math.floor(rng.next() * 4);
    for (let j = 0; j < k && n < crystals.count; j++) {
      const len = 8 + rng.next() * 30;
      p4.set(cx + (rng.next() - 0.5) * 14, cy + rng.next() * 6, cz + (rng.next() - 0.5) * 14);
      e4.set((rng.next() - 0.5) * 1.4, rng.next() * Math.PI, (rng.next() - 0.5) * 1.4);
      q4.setFromEuler(e4);
      s4.set(len * 0.16, len, len * 0.16);
      crystals.setMatrixAt(n++, m4.compose(p4, q4, s4));
    }
  }
  crystals.count = n;
  crystals.instanceMatrix.needsUpdate = true;

  for (const mesh of [body, solar]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  spin.add(body, solar, lit, lamps, crystals);
  return { root, spin };
}

// ------------------------------------------------------------------ the 碎脊带

/** A smooth pseudo-random value at a point in space, -1 to 1: a lattice of hashed corners, blended. */
function lattice(x: number, y: number, z: number, seed: number): number {
  const h = (i: number, j: number, k: number): number => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 19.19) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}

/** A lump of metal-bearing rock about one unit across: a sphere pushed in and out, with a dent or two. */
function rockGeometry(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 3);
  const pos = g.getAttribute('position');
  const v = new Vector3();
  const dents = [new Vector3(0.6, 0.5, -0.6).normalize(), new Vector3(-0.7, -0.2, 0.7).normalize()];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 1;
    r += 0.32 * lattice(v.x * 1.6, v.y * 1.6, v.z * 1.6, seed);
    r += 0.12 * lattice(v.x * 4.1, v.y * 4.1, v.z * 4.1, seed + 3);
    r += 0.04 * lattice(v.x * 9, v.y * 9, v.z * 9, seed + 7);
    for (const d of dents) {
      const c = v.dot(d);
      if (c > 0.82) r -= 0.22 * Math.sqrt((c - 0.82) / 0.18);
    }
    v.multiplyScalar(r);
    pos.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  /* A polyhedron comes without an index already: every face has its own corners, and so its own normal. */
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Dark metal-bearing rock; the larger ones carry veins of crystal that glow through the cracks. */
function rockMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ flatShading: true });
  const id = hash(instanceIndex);
  const p = positionGeometry.add(vec3(id.mul(17), id.mul(5), id.mul(11)));
  const n = mx_fractal_noise_float(p.mul(2.2), 3, 2.0, 0.5);
  m.colorNode = mix(vec3(0.07, 0.065, 0.06), vec3(0.3, 0.28, 0.26), smoothstep(-0.4, 0.5, n)).mul(mix(float(0.8), float(1.15), id));
  m.roughnessNode = mix(float(0.55), float(0.9), smoothstep(-0.2, 0.4, n));
  m.metalnessNode = float(0.45);
  /* Thin cracks along the zero line of a noise, in patches, on some rocks only. */
  const crack = float(1).sub(smoothstep(0, 0.045, abs(mx_noise_float(p.mul(1.7)))));
  const vein = crack.mul(smoothstep(0.05, 0.35, mx_noise_float(p.mul(0.6)))).mul(step(0.55, id));
  m.emissiveNode = mix(vec3(0.15, 0.8, 1.0), vec3(0.55, 0.4, 1.0), step(0.85, id)).mul(vein.mul(2.4));
  return m;
}

interface Rocks {
  root: Group;
  meshes: InstancedMesh[];
  /** Per rock, in the order of the meshes: where, how big, the axis it turns on and how fast. */
  place: Float32Array;
}

/** The 碎脊带 as seen from its lane: rocks on either side of it, crowding in toward it, a few of them huge. */
function buildBelt(rng: Rng): Rocks {
  const root = new Group();
  const mat = rockMaterial();
  const meshes: InstancedMesh[] = [];
  const total = ROCKS.reduce((a, b) => a + b, 0);
  const place = new Float32Array(total * 12);
  const lane = new Vector3();
  let o = 0;
  for (let k = 0; k < ROCKS.length; k++) {
    const mesh = new InstancedMesh(rockGeometry(k * 13 + 5), mat, ROCKS[k]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (let i = 0; i < ROCKS[k]; i++) {
      const z = (rng.next() * 2 - 1) * BELT_LENGTH * 1.05;
      beltLane(z, lane);
      const big = rng.next();
      const size = 3 + 150 * big ** 6 + 6 * rng.next();
      const away = BELT_LANE + size * 1.3 + rng.next() ** 1.4 * 1500;
      const a = rng.next() * Math.PI * 2;
      const x = lane.x + Math.cos(a) * away;
      const y = lane.y + Math.sin(a) * away * 0.5;
      place[o] = x;
      place[o + 1] = y;
      place[o + 2] = z;
      place[o + 3] = size;
      place[o + 4] = 0.7 + rng.next() * 0.3;
      place[o + 5] = 0.8 + rng.next() * 0.4;
      place[o + 6] = rng.next() * Math.PI * 2;
      place[o + 7] = rng.next() * Math.PI * 2;
      place[o + 8] = rng.next() * Math.PI * 2;
      /* Small rocks tumble faster than big ones. */
      place[o + 9] = (0.02 + rng.next() * 0.15) / (1 + size * 0.03);
      place[o + 10] = rng.next() * 2 - 1;
      place[o + 11] = rng.next() * 2 - 1;
      o += 12;
    }
    mesh.frustumCulled = false;
    meshes.push(mesh);
    root.add(mesh);
  }
  return { root, meshes, place };
}

// ------------------------------------------------------------------ the gate

/**
 * The old star gate: a ring a kilometre and a half across, braced by ribs, with an emitter rail round its
 * inner edge. Three segments are gone and two have drifted loose. Its rail is dim until light runs round it
 * once; the surface inside flickers, and is still.
 */
function buildGate(pulse: N, sheet: N): Group {
  const root = new Group();
  const metal = hullMaterial([0.3, 0.31, 0.33], 0.02, false);
  const arc = (Math.PI * 2) / GATE_SEGMENTS;
  const frame: BufferGeometry[] = [];
  const rail: BufferGeometry[] = [];
  for (let i = 0; i < GATE_SEGMENTS; i++) {
    if (GATE_GONE.includes(i)) continue;
    const loose = GATE_LOOSE.indexOf(i);
    const mid = (i + 0.5) * arc;
    const move = loose < 0 ? null : at(Math.cos(mid) * (loose === 0 ? 140 : 40), Math.sin(mid) * (loose === 0 ? 140 : 40), loose === 0 ? 60 : -20, loose === 0 ? 0.3 : 0.1, 0.2, loose === 0 ? 0.25 : 0.05);
    const seg = new TorusGeometry(GATE_R, 34, 6, 6, arc - 0.012);
    seg.rotateZ(i * arc);
    const rib = new BoxGeometry(130, 26, 96);
    rib.translate(GATE_R + 6, 0, 0);
    rib.rotateZ(i * arc);
    const r = new TorusGeometry(GATE_R - 46, 6, 6, 8, arc - 0.02);
    r.rotateZ(i * arc + 0.004);
    if (move) {
      /* A loose piece turns about its own middle, then drifts out. */
      const c = new Vector3(Math.cos(mid) * GATE_R, Math.sin(mid) * GATE_R, 0);
      const spin = new Matrix4().makeTranslation(-c.x, -c.y, -c.z).premultiply(new Matrix4().makeRotationFromEuler(new Euler(0.3, 0.2, 0.1))).premultiply(new Matrix4().makeTranslation(c.x, c.y, c.z)).premultiply(move);
      seg.applyMatrix4(spin);
      rib.applyMatrix4(spin);
      r.applyMatrix4(spin);
    }
    frame.push(part(seg), part(rib));
    rail.push(part(r));
  }
  /* Docking pylons top and bottom. */
  frame.push(part(new BoxGeometry(60, 260, 60), at(0, GATE_R + 150, 0)));
  frame.push(part(new BoxGeometry(60, 200, 60), at(0, -GATE_R - 120, 0)));
  const body = new Mesh(merged(frame), metal);
  body.castShadow = true;
  body.receiveShadow = true;

  const railMat = new MeshBasicNodeMaterial();
  const ang = fract(atan(positionGeometry.y, positionGeometry.x).div(Math.PI * 2).add(1));
  const head = pulse;
  const band = float(1).sub(smoothstep(0, 0.05, abs(ang.sub(head))));
  const behind = step(ang, head).mul(step(0, head));
  const hum = sin(time.mul(2.3).add(ang.mul(40))).mul(0.03).add(0.08);
  railMat.colorNode = vec3(0.35, 0.8, 1.0).mul(hum.add(behind.mul(1.3)).add(band.mul(7)));
  railMat.fog = false;
  const glow = new Mesh(merged(rail), railMat);

  /* Blended by alpha, so it shows against the empty sky (see plumeMaterial). */
  const sheetMat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  const p = positionGeometry.xy.div(GATE_R);
  const rr = length(p);
  const swirl = mx_fractal_noise_float(vec3(p.mul(3), time.mul(0.6)), 3, 2.0, 0.5);
  const ripple = sin(rr.mul(40).sub(time.mul(6)).add(swirl.mul(6))).mul(0.5).add(0.5);
  sheetMat.colorNode = vec3(0.5, 0.82, 1.0).mul(1.6);
  sheetMat.opacityNode = ripple.mul(0.6).add(0.4).mul(float(1).sub(smoothstep(0.6, 0.98, rr))).mul(rr.add(0.25)).mul(sheet).clamp(0, 1);
  sheetMat.fog = false;
  const veil = new Mesh(new CircleGeometry(GATE_R - 52, 96), sheetMat);
  veil.renderOrder = 6;

  const lampGeo: BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    if (a > GATE_GONE[0] * arc - 0.1 && a < (GATE_GONE[GATE_GONE.length - 1] + 1) * arc + 0.1) continue;
    lampGeo.push(part(new SphereGeometry(6, 8, 6), at(Math.cos(a) * (GATE_R + 60), Math.sin(a) * (GATE_R + 60), 50)));
  }
  const lamps = new Mesh(merged(lampGeo), lampMaterial([1, 0.15, 0.08], 0.5, 0.2, 0.4));

  root.add(body, glow, veil, lamps);
  return root;
}

// ------------------------------------------------------------------ the swarm

/** A floating crystal beast (浮晶兽): a flat cut disc with two membranes, some 20 metres across. */
function beastGeometry(): BufferGeometry {
  const body = part(new OctahedronGeometry(1, 0), at(0, 0, 0, 0, 0, 0, 4.5, 1.3, 7));
  const wings: number[] = [];
  for (const s of [-1, 1]) {
    wings.push(s * 3.6, 0, 3, s * 13, 0.6, -2.5, s * 3.6, 0, -4);
  }
  const membrane = new BufferGeometry();
  membrane.setAttribute('position', new BufferAttribute(new Float32Array(wings), 3));
  membrane.computeVertexNormals();
  return merged([body, membrane]);
}

// ------------------------------------------------------------------ the whole set

/**
 * What the end of the first act shows beyond the battle (game/voyage.ts): the ship and its fire, the snow
 * it blows off the pad, the cloud it climbs through, the station, the 碎脊带, the gate, and the crystal
 * beasts around all three. Hidden whenever that cutscene is not playing; drawn in the near layer, with the
 * same lights as the battlefield.
 */
export class VoyageView {
  readonly root = new Group();
  private readonly burn = uniform(0);
  private readonly lift = uniform(0);
  private readonly dustAge = uniform(-1);
  private readonly padAt = uniform(new Vector3());
  private readonly cloudAt = uniform(new Vector3());
  private readonly pulse = uniform(-1);
  private readonly sheet = uniform(0);
  private readonly ship: ShipParts;
  private readonly dust: Sprite;
  private readonly clouds: Sprite;
  private readonly padGlow: Mesh;
  private readonly station: { root: Group; spin: Group };
  private readonly belt: Rocks;
  private readonly gate: Group;
  private readonly swarm: InstancedMesh;
  private readonly swarmSeeds = new Float32Array(SWARM * 4);
  private plan: VoyagePlan | null = null;
  private clock = 0;
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();

  constructor(seed: number) {
    const rng = new Rng(seed ^ 0x5bd1e995);
    this.ship = buildShip(this.burn, this.lift);
    this.dust = dustSprite(this.padAt, this.dustAge, rng);
    this.clouds = cloudSprite(this.cloudAt, rng);
    const glowMat = addLight(new MeshBasicNodeMaterial());
    const r = length(positionGeometry.xz).mul(2);
    glowMat.colorNode = vec3(1.0, 0.6, 0.3).mul(pow(float(1).sub(r.clamp(0, 1)), 2.2)).mul(this.lift.mul(0.9));
    glowMat.depthTest = false;
    glowMat.fog = false;
    this.padGlow = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat);
    this.padGlow.scale.set(70, 1, 70);
    this.padGlow.renderOrder = 4;
    this.station = buildStation(rng);
    this.belt = buildBelt(rng);
    this.gate = buildGate(this.pulse, this.sheet);
    this.swarm = new InstancedMesh(beastGeometry(), crystalMaterial(true), SWARM);
    for (let i = 0; i < this.swarmSeeds.length; i++) this.swarmSeeds[i] = rng.next();
    this.root.add(this.ship.root, this.dust, this.clouds, this.padGlow, this.station.root, this.belt.root, this.gate, this.swarm);
    this.root.traverse((o: Object3D) => {
      o.frustumCulled = false;
    });
    this.root.visible = false;
  }

  /** Lay the sets out for one launch. */
  place(plan: VoyagePlan): void {
    this.plan = plan;
    this.padAt.value.copy(plan.pad);
    this.cloudAt.value.copy(plan.pad).addScaledVector(plan.f, 220);
    this.padGlow.position.copy(plan.pad).addScaledVector(UP, 0.5);
    /* The ring opens toward where the camera comes from: its axis leans back along the ship's approach. */
    v4.copy(UP).addScaledVector(plan.f, -0.55).addScaledVector(plan.r, -0.6).normalize();
    this.station.root.position.copy(plan.station);
    this.station.root.quaternion.setFromUnitVectors(UP, v4);
    m4.makeBasis(plan.left, UP, plan.f);
    this.belt.root.position.copy(plan.belt);
    this.belt.root.quaternion.setFromRotationMatrix(m4);
    this.gate.position.copy(plan.gate);
    this.gate.quaternion.setFromUnitVectors(AXIS_Z, plan.gateAxis).multiply(q4.setFromAxisAngle(UP, 0.42));
  }

  /** Show or hide the whole set. */
  set visible(on: boolean) {
    this.root.visible = on;
  }

  update(pose: VoyagePose, dt: number): void {
    const plan = this.plan;
    if (!plan) return;
    this.clock += dt;
    const shot = pose.shot;
    const ship = this.ship;
    ship.root.position.copy(pose.ship);
    /* +z of the ship along its nose, its top toward the sky as far as the nose allows. */
    w4.copy(UP).addScaledVector(pose.fwd, -pose.fwd.dot(UP));
    if (w4.lengthSq() < 0.01) w4.copy(plan.f).negate();
    m4.lookAt(pose.fwd, ZERO, w4.normalize());
    ship.root.quaternion.setFromRotationMatrix(m4);
    ship.gear.visible = pose.gear > 0.02;
    ship.gear.scale.set(1, Math.max(0.05, pose.gear), 1);
    ship.gear.position.y = (1 - pose.gear) * 1.6;
    this.burn.value = pose.throttle;
    this.lift.value = pose.hover;
    const len = 4 + 26 * pose.throttle;
    const wide = 1.5 * (0.6 + 0.4 * Math.min(1, pose.throttle));
    for (const p of ship.plumes) {
      p.visible = pose.throttle > 0.01;
      p.scale.set(wide, wide, len);
    }
    for (const j of ship.jets) {
      j.visible = pose.hover > 0.01;
      j.scale.set(0.9, 0.9, 2 + 9 * pose.hover);
    }
    ship.root.visible = shot !== SHOT_TITLE || pose.veil < 0.7;

    const onPad = shot === SHOT_PAD || shot === SHOT_LIFT;
    this.dust.visible = onPad && pose.dust > 0;
    this.dustAge.value = pose.dust;
    this.padGlow.visible = onPad && pose.hover > 0.01;
    this.clouds.visible = shot === SHOT_LIFT || shot === SHOT_UPPER;
    this.station.root.visible = shot === SHOT_STATION || shot === SHOT_WARP;
    this.belt.root.visible = shot === SHOT_BELT;
    this.gate.visible = shot === SHOT_GATE || shot === SHOT_TITLE;
    this.pulse.value = pose.pulse;
    this.sheet.value = pose.sheet;
    this.station.spin.rotation.y += dt * 0.025;

    if (this.belt.root.visible) this.tumble();
    this.flock(shot, pose);
  }

  /** The rocks turn slowly about their own axes. */
  private tumble(): void {
    const b = this.belt;
    const t = this.clock;
    let o = 0;
    for (const mesh of b.meshes) {
      for (let i = 0; i < mesh.count; i++) {
        const pl = b.place;
        const spin = pl[o + 9] * t;
        e4.set(pl[o + 6] + spin * pl[o + 10], pl[o + 7] + spin, pl[o + 8] + spin * pl[o + 11]);
        q4.setFromEuler(e4);
        p4.set(pl[o], pl[o + 1], pl[o + 2]);
        const s = pl[o + 3];
        s4.set(s, s * pl[o + 4], s * pl[o + 5]);
        mesh.setMatrixAt(i, m4.compose(p4, q4, s4));
        o += 12;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** The crystal beasts circle whatever the shot is looking at: the station, the lane ahead, the gate. */
  private flock(shot: number, pose: VoyagePose): void {
    const plan = this.plan!;
    const swarm = this.swarm;
    let inner = 0;
    let outer = 0;
    let tall = 0;
    let axis = UP;
    const c = v4;
    if (shot === SHOT_STATION || shot === SHOT_WARP) {
      c.copy(plan.station);
      inner = 300;
      outer = 720;
      tall = 220;
    } else if (shot === SHOT_BELT) {
      /* Ahead of the camera, round the lane. */
      c.copy(pose.cam).addScaledVector(pose.fwd, 650);
      inner = 140;
      outer = 520;
      tall = 160;
      axis = pose.fwd;
    } else if (shot === SHOT_GATE || shot === SHOT_TITLE) {
      c.copy(plan.gate);
      inner = 850;
      outer = 1250;
      tall = 300;
      axis = plan.gateAxis;
    }
    swarm.visible = outer > 0;
    if (!swarm.visible) return;
    /* A frame round the axis to set the circles in. */
    const a1 = w4.copy(Math.abs(axis.y) < 0.9 ? UP : plan.f).cross(axis).normalize();
    const a2 = s4.copy(axis).cross(a1).normalize();
    const t = this.clock;
    const seeds = this.swarmSeeds;
    for (let i = 0; i < SWARM; i++) {
      const sx = seeds[i * 4];
      const sy = seeds[i * 4 + 1];
      const sz = seeds[i * 4 + 2];
      const sw = seeds[i * 4 + 3];
      const r = inner + (outer - inner) * sx;
      const speed = (0.05 + sy * 0.08) * (sw > 0.5 ? 1 : -1) * (400 / r);
      const ang = sz * Math.PI * 2 + t * speed;
      const h = (sy - 0.5) * 2 * tall + Math.sin(t * 0.4 + sw * 9) * 20;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      p4.copy(c).addScaledVector(a1, ca * r).addScaledVector(a2, sa * r).addScaledVector(axis, h);
      /* Facing along its circle. */
      const dir = this.tmp.copy(a1).multiplyScalar(-sa).addScaledVector(a2, ca).multiplyScalar(speed > 0 ? 1 : -1);
      m4.lookAt(dir, ZERO, axis);
      q4.setFromRotationMatrix(m4);
      const size = 0.8 + sw * 1.6;
      swarm.setMatrixAt(i, m4.compose(p4, q4, this.tmp2.set(size, size, size)));
    }
    swarm.instanceMatrix.needsUpdate = true;
  }
}
