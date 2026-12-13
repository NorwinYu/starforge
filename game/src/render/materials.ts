import {
  type InstancedBufferAttribute,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  type Node,
  type StorageInstancedBufferAttribute,
  type Texture,
  Vector4,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  floor,
  fract,
  hash,
  instanceIndex,
  instancedBufferAttribute,
  int,
  mat4,
  max,
  mix,
  mx_fractal_noise_float,
  min,
  mx_noise_float,
  normalGeometry,
  normalLocal,
  normalWorld,
  normalWorldGeometry,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  storage,
  time,
  transformNormal,
  transformNormalToView,
  texture,
  uniformArray,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { bumpNormal, bumpNormalOn, hex, type N, type V3 } from './tsl';
import { NIGHT } from './sun';

/**
 * The material library (docs/04 §5). An asset script names a slot (tools/blender/lib/kit.py MATERIALS);
 * the loader turns the slot into three per-vertex attributes — `baseColor`, `bake` (ambient occlusion, edge
 * wear, cavity dirt) and `params` — and these three shaders read them. One material serves every model, so
 * a kind of unit costs one draw call per class however many parts and slots it has.
 */
export type SlotClass = 'opaque' | 'emissive' | 'glass' | 'skip';

export interface SlotSpec {
  cls: SlotClass;
  color: number;
  rough: number;
  metal: number;
  /** Takes the team paint colour. */
  painted?: boolean;
  /** Brightness of an emissive slot. */
  gain?: number;
  /** Flashes like a beacon. */
  blink?: boolean;
}

/** Slot order is the order of tools/blender/lib/kit.py; ids go into `params.w`. */
export const SLOT_NAMES = ['paint', 'metal', 'dark', 'cloth', 'glass', 'screen', 'lamp', 'white', 'gold',
  'paint2', 'hazard', 'decal', 'glow', 'thrust', 'ice', 'cable', 'visor', 'solar', 'net',
  'shell', 'crystal', 'vein'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

export const SLOTS: Record<SlotName, SlotSpec> = {
  paint: { cls: 'opaque', color: 0xb9b7ae, rough: 0.46, metal: 0, painted: true },
  paint2: { cls: 'opaque', color: 0x3d4e63, rough: 0.6, metal: 0 },
  white: { cls: 'opaque', color: 0xd2d0c8, rough: 0.44, metal: 0, painted: true },
  hazard: { cls: 'opaque', color: 0xe3b21c, rough: 0.6, metal: 0 },
  metal: { cls: 'opaque', color: 0x8c8f93, rough: 0.4, metal: 1 },
  gold: { cls: 'opaque', color: 0xc9a545, rough: 0.35, metal: 1 },
  dark: { cls: 'opaque', color: 0x2c2f33, rough: 0.72, metal: 0 },
  cable: { cls: 'opaque', color: 0x1d1f22, rough: 0.8, metal: 0 },
  cloth: { cls: 'opaque', color: 0xc9c4b4, rough: 0.9, metal: 0 },
  ice: { cls: 'opaque', color: 0xc9dce8, rough: 0.15, metal: 0 },
  solar: { cls: 'opaque', color: 0x0e1b33, rough: 0.2, metal: 0.3 },
  net: { cls: 'opaque', color: 0x6e6a5c, rough: 0.9, metal: 0 },
  /* Stencil lettering: the quads stay in the file with their UVs, and the atlas that fills them arrives with M3. */
  decal: { cls: 'skip', color: 0x161616, rough: 0.6, metal: 0 },
  glass: { cls: 'glass', color: 0x0c1216, rough: 0.05, metal: 0 },
  screen: { cls: 'emissive', color: 0x45d9ff, rough: 0, metal: 0, gain: 1.8 },
  lamp: { cls: 'emissive', color: 0xe4f3ff, rough: 0, metal: 0, gain: 4 },
  glow: { cls: 'emissive', color: 0xffa21c, rough: 0, metal: 0, gain: 4, blink: true },
  thrust: { cls: 'emissive', color: 0xff8a3a, rough: 0, metal: 0, gain: 0.5 },
  visor: { cls: 'emissive', color: 0x7fdcff, rough: 0, metal: 0, gain: 2.4 },
  /* Crystal life (docs/01): a beast is mineral shell, crystal shards and the light in the cracks. */
  shell: { cls: 'opaque', color: 0x2b3440, rough: 0.5, metal: 0 },
  crystal: { cls: 'glass', color: 0x5fdcf7, rough: 0.06, metal: 0 },
  vein: { cls: 'emissive', color: 0x66e8ff, rough: 0, metal: 0, gain: 1.8 },
};

export const slotId = (name: string): number => {
  const i = SLOT_NAMES.indexOf(name as SlotName);
  return i < 0 ? -1 : i;
};

const ID = {
  hazard: slotId('hazard'), solar: slotId('solar'), screen: slotId('screen'), thrust: slotId('thrust'), visor: slotId('visor'),
};

/** Atlases baked by tools/blender/lib/texbake.py, sampled through the second UV set. */
export interface BakedMaps {
  /** R = ambient occlusion, G = convex edge, B = cavity (1 open). */
  mask: Texture;
  /** Object-space normals in glTF axes with every hard edge rounded. */
  normal: Texture;
}

export interface SurfaceOptions {
  /** The paint colour as a node. Left out for instanced meshes, where each instance carries its own. */
  paint?: V3;
  /** 0 = fresh, 1 = paint gone from every edge. */
  wear?: number;
  /** White water marks left by ice. */
  frost?: number;
  /** Snow lying on whatever faces up. 0 keeps a hull clean (a ship in orbit). */
  snow?: number;
  /** Baked atlases; without them the per-vertex bake drives the wear. */
  maps?: BakedMaps;
  /** Keeps the light slots lit instead of flashing them like beacons. */
  steady?: boolean;
}

export interface SurfaceMaterials {
  opaque: MeshStandardNodeMaterial;
  emissive: MeshBasicNodeMaterial;
  glass: MeshStandardNodeMaterial;
}

const PRIMER = 0x7a3b2a;
const BARE = 0x8c8f93;
const GRIME = 0x241f1a;

interface Baked {
  ao: N;
  wear: N;
  dirt: N;
  normal: V3 | null;
}

function bakedData(maps?: BakedMaps): Baked {
  if (!maps) {
    const b = attribute('bake', 'vec3');
    return { ao: b.x, wear: b.y, dirt: b.z, normal: null };
  }
  const m = texture(maps.mask, uv(1));
  const n = texture(maps.normal, uv(1)).xyz.mul(2).sub(1).normalize();
  return {
    ao: m.x,
    wear: smoothstep(0.08, 0.7, m.y),
    dirt: float(1).sub(m.z).mul(1.6).clamp(0, 1),
    normal: transformNormalToView(n) as unknown as V3,
  };
}

const isSlot = (id: number, slot: N): N => float(1).sub(step(0.5, abs(slot.sub(float(id)))));

/**
 * Moving parts (docs/04 §11). A model with parts carries its part number in `params.w` (slot + 32 × part),
 * and the pool that draws it a table of its joints and a pose per instance (models.ts). The position node
 * turns each part on its joint and then places the instance, so the shadow pass, which only takes the
 * position node, sees the same pose as the picture.
 *
 * Where the backend reads storage buffers in the vertex stage (WebGPU), the matrices and poses are storage
 * buffers. Not uniform buffers: three writes a uniform buffer every time it is bound and keeps the update
 * range for the first bind only, so the other classes and the shadow pass would each upload the whole buffer
 * every frame; a storage attribute goes up once a frame. WebGL 2 has no storage buffers in the vertex stage,
 * so there they are instanced vertex attributes: the matrix as four columns, the pose as one more.
 */
export interface PartRig {
  /** Two vec4 per part: (pivot xyz, kind) and (parent part, gait phase, swing or slide, knee bend). */
  joints: ReturnType<typeof uniformArray>;
  /** This instance's matrix and pose: (turret yaw, recoil, gait phase, gait amount). */
  matrix: M4;
  pose: V4;
}

type V4 = Node<'vec4'>;
type M4 = Node<'mat4'>;
/** Element `i` of a uniform array (three's typings leave the element type unknown). */
const row = <T>(array: unknown, i: unknown): T => (array as { element(i: unknown): T }).element(i);

/** The part number a vertex's `params.w` carries; the slot is what is left. */
const partOf = (w: N): N => floor(w.add(1).div(32));
const slotOf = (w: N): N => w.sub(partOf(w).mul(32));

/** `matrix` and `pose` are storage attributes on WebGPU; on WebGL an interleaved buffer and an attribute. */
export function partRig(
  joints: Float32Array,
  matrix: StorageInstancedBufferAttribute | InstancedInterleavedBuffer,
  pose: InstancedBufferAttribute,
  cap: number,
): PartRig {
  const rows: Vector4[] = [];
  for (let i = 0; i < joints.length; i += 4) rows.push(new Vector4(joints[i], joints[i + 1], joints[i + 2], joints[i + 3]));
  if (matrix instanceof InstancedInterleavedBuffer) {
    const columns = [0, 4, 8, 12].map((offset) => instancedBufferAttribute(new InterleavedBufferAttribute(matrix, 4, offset) as never, 'vec4'));
    return {
      joints: uniformArray(rows, 'vec4'),
      matrix: (mat4 as unknown as (...c: unknown[]) => M4)(...columns),
      pose: instancedBufferAttribute(pose, 'vec4') as unknown as V4,
    };
  }
  return {
    joints: uniformArray(rows, 'vec4'),
    matrix: storage(matrix, 'mat4', cap).toReadOnly().element(instanceIndex) as unknown as M4,
    pose: storage(pose, 'vec4', cap).toReadOnly().element(instanceIndex) as unknown as V4,
  };
}

const isKind = (kind: N, k: number): N => float(1).sub(step(0.5, abs(kind.sub(k))));

/** Turns `p` about the model's X axis (across the body) by the angle whose cosine and sine are c and s. */
const turnX = (p: V3, c: N, s: N): V3 => vec3(p.x, p.y.mul(c).sub(p.z.mul(s)), p.y.mul(s).add(p.z.mul(c)));
/** Turns `p` about the model's Y axis (up). */
const turnY = (p: V3, c: N, s: N): V3 => vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s)));

function posedPosition(rig: PartRig): V3 {
  return Fn(() => {
    const w = attribute('params', 'vec4').w;
    const k = int(partOf(w)).mul(2);
    const a = row<V4>(rig.joints, k);
    const b = row<V4>(rig.joints, k.add(1));
    const q = int(b.x).mul(2);
    const pa = row<V4>(rig.joints, q);
    const pb = row<V4>(rig.joints, q.add(1));
    const kind = a.w;
    const turret = isKind(kind, 1);
    const rail = isKind(kind, 2);
    const thigh = isKind(kind, 3);
    const shin = isKind(kind, 4);
    const pose = rig.pose;
    /* A shin walks with its thigh: the phase and swing are the thigh's, the bend its own. */
    const phase = pose.z.add(mix(b.y, pb.y, shin));
    const swing = sin(phase).mul(mix(b.z, pb.z, shin)).mul(pose.w).mul(thigh.add(shin)).toVar();
    /* The knee folds while the foot swings forward (when the foot moves toward +Z) and is straight on the ground. */
    const bend = max(cos(phase).negate(), 0).mul(b.w).mul(pose.w).mul(shin).toVar();
    const yaw = pose.x.mul(turret.add(rail)).toVar();
    const slide = b.z.mul(pose.y).mul(rail);
    const hip = mix(a.xyz, pa.xyz, shin);
    const ring = mix(a.xyz, pa.xyz, rail);
    const cb = cos(bend);
    const sb = sin(bend);
    const cs = cos(swing);
    const ss = sin(swing);
    const cy = cos(yaw);
    const sy = sin(yaw);
    let p: V3 = positionGeometry.sub(vec3(0, 0, slide)) as V3;
    p = turnX(p.sub(a.xyz) as V3, cb, sb).add(a.xyz) as V3;
    p = turnX(p.sub(hip) as V3, cs, ss).add(hip) as V3;
    p = turnY(p.sub(ring) as V3, cy, sy).add(ring) as V3;
    const n = turnY(turnX(turnX(normalGeometry as V3, cb, sb), cs, ss), cy, sy);
    const m = rig.matrix;
    normalLocal.assign(transformNormal(n, m));
    return m.mul(vec4(p, 1)).xyz;
  })() as V3;
}

/** Puts a material set on a part rig: every class turns its parts the same way. */
export function withRig(materials: SurfaceMaterials, rig: PartRig): SurfaceMaterials {
  const position = posedPosition(rig);
  materials.opaque.positionNode = position;
  materials.emissive.positionNode = position;
  materials.glass.positionNode = position;
  return materials;
}

/**
 * The shared wear model: paint chips through rust-red primer to bare metal on edges, grime gathers in
 * creases, frost runs down in streaks. Every surface class is layered on top of it.
 */
function opaqueMaterial(o: SurfaceOptions): MeshStandardNodeMaterial {
  const col = attribute('baseColor', 'vec3') as V3;
  const prm = attribute('params', 'vec4');
  const bk = bakedData(o.maps);
  const p = positionGeometry;
  const wear = o.wear ?? 0.8;
  const paintCol = (o.paint ?? (attribute('teamColor', 'vec3') as V3)) as V3;

  /*
   * Team paint: a coat on units and machines, a band across a building. A base then reads as one
   * structure in its own colours, and the side it belongs to is still plain to see from any distance.
   */
  const tint = attribute('tint', 'vec3');
  const band = smoothstep(0.33, 0.36, tint.x).mul(float(1).sub(smoothstep(0.44, 0.47, tint.x)));
  const painted = prm.z.mul(mix(float(1), band, tint.y));
  const slot = slotOf(prm.w);
  const hazard = isSlot(ID.hazard, slot);
  const solar = isSlot(ID.solar, slot);
  let base: V3 = mix(col, paintCol, painted);
  base = mix(base, mix(hex(0xe3b21c), hex(0x151515), step(0.5, fract(p.x.add(p.y).add(p.z).mul(3.2)))), hazard);
  const cell = fract(p.xz.mul(2.5));
  base = mix(base, base.mul(step(0.07, cell.x).mul(step(0.07, cell.y)).mul(0.6).add(0.4)), solar);

  /*
   * Hard-surface panelling. The model is cut into plates along its own axes and the joints between them are
   * dark, slightly recessed lines: the look of built things rather than of poured concrete. The plate size
   * comes from the model (tint.z), so a hall gets plates a couple of metres across and a soldier gets plates
   * a hand wide.
   */
  const nrm = abs(normalGeometry);
  const pickX = step(nrm.y, nrm.x).mul(step(nrm.z, nrm.x));
  const pickY = step(nrm.x, nrm.y).mul(step(nrm.z, nrm.y));
  const pickZ = float(1).sub(pickX).sub(pickY);
  const q = p.div(tint.z);
  const pv = q.z.mul(pickX.add(pickY)).add(q.y.mul(pickZ));
  /* Plates are wider than they are tall and every other row is shifted half a plate, so the wall reads as
   * built from parts and not as graph paper. */
  const row = floor(pv);
  const pu = q.x.mul(pickY.add(pickZ)).add(q.y.mul(pickX)).mul(0.42).add(row.mul(0.5));
  const du = min(fract(pu), float(1).sub(fract(pu))).mul(tint.z).div(0.42);
  const dv = min(fract(pv), float(1).sub(fract(pv))).mul(tint.z);
  const joint = float(1).sub(smoothstep(0.012, 0.09, min(du, dv))).mul(float(1).sub(hazard)).mul(float(1).sub(solar));
  /* Each plate is its own batch of composite: a few percent apart in tone. */
  const plate = hash(floor(pu).add(row.mul(31.7)));
  base = base.mul(float(0.92).add(plate.mul(0.16)));

  const big = mx_noise_float(p.mul(0.45));
  const mid = mx_fractal_noise_float(p.mul(3.2), 3, 2.0, 0.5, 1.0);
  const fine = mx_noise_float(p.mul(48));
  const tinted = base.mul(big.mul(0.1).add(0.95));
  const chalk = clamp(mid.mul(0.6).add(0.25), 0, 1).mul(0.25 + 0.2 * wear);
  const faded = mix(tinted, tinted.mul(1.08).add(0.03), chalk);
  const patch = smoothstep(-0.25, 0.6, mx_noise_float(p.mul(1.2)));
  const scuff = smoothstep(0.15, 0.75, mx_fractal_noise_float(p.mul(0.9).add(5.3), 2, 2, 0.5, 1)).mul(0.3 * wear);
  const wearAmt = bk.wear.mul(0.6 + 0.9 * wear).mul(patch).add(scuff).add(mid.mul(0.12 + 0.2 * wear)).add(fine.mul(0.07));
  const primer = smoothstep(0.6, 0.65, wearAmt).mul(painted);
  const bare = smoothstep(0.8, 0.86, wearAmt).mul(painted);
  const grime = clamp(float(1).sub(bk.ao).mul(1.3).add(bk.dirt.mul(0.9)).add(mid.mul(0.18)).sub(0.15), 0, 1);

  let color: V3 = mix(faded, hex(PRIMER), primer);
  color = mix(color, hex(BARE).mul(fine.mul(0.08).add(0.95)), bare);
  color = mix(color, hex(GRIME), grime.mul(0.38));
  color = color.mul(float(1).sub(joint.mul(0.62)));
  let rough: N = mix(mix(prm.x.add(mid.mul(0.08)), float(0.8), primer), float(0.42).add(fine.mul(0.08)), bare)
    .add(grime.mul(0.15))
    .add(joint.mul(0.2));
  let metal: N = mix(prm.y, float(0.75), bare);
  const frost = o.frost ?? 0;
  if (frost > 0) {
    // Meltwater ran down the frozen hull: vertical streaks (Y is up in the glTF) where the ice sat thickest.
    const zone = smoothstep(-0.1, 0.45, mx_noise_float(p.mul(0.22).add(3.1)));
    const runs = smoothstep(0.3, 0.65, mx_noise_float(p.mul(vec3(3.5, 0.22, 3.5))).add(mid.mul(0.25)));
    const tide = smoothstep(0.82, 0.95, mx_noise_float(p.mul(vec3(0.8, 6, 0.8)))).mul(0.5);
    const f = clamp(runs.mul(0.75).add(tide), 0, 1).mul(zone).mul(bk.ao.mul(0.5).add(0.5)).mul(frost);
    color = mix(color, hex(0xc4ccd3).mul(mid.mul(0.1).add(0.9)), f.mul(0.55));
    rough = mix(rough, float(0.85), f);
    metal = mix(metal, float(0), f);
  }
  /* Snow lies on what faces up: roofs, decks, the tops of machines. */
  const snowCover = o.snow ?? 0.7;
  if (snowCover > 0) {
    const patch = mx_noise_float(positionWorld.mul(0.3)).mul(0.16);
    const lying = smoothstep(0.7, 0.95, normalWorldGeometry.y.add(patch))
      .mul(snowCover)
      .mul(float(1).sub(primer))
      .mul(float(1).sub(bare))
      .mul(float(1).sub(solar));
    color = mix(color, hex(0xe4e9f0), lying);
    rough = mix(rough, float(0.93), lying);
    metal = mix(metal, float(0), lying);
  }
  color = color.mul(bk.ao.mul(0.6).add(0.4));
  const height = mid.mul(0.0012).add(fine.mul(0.00012)).sub(primer.mul(0.00025)).sub(bare.mul(0.00025)).sub(joint.mul(0.004));

  const m = new MeshStandardNodeMaterial();
  m.colorNode = color;
  m.roughnessNode = rough.clamp(0.08, 1);
  m.metalnessNode = metal;
  m.aoNode = bk.ao;
  m.normalNode = (bk.normal ? bumpNormalOn(height as N, float(1), bk.normal) : bumpNormal(height as N, float(1))) as V3;
  return m;
}

/** Screens, lamps, beacons, nozzle liners and the sensor slit: unlit, and the only things that bloom later. */
function emissiveMaterial(steady = false): MeshBasicNodeMaterial {
  const col = attribute('baseColor', 'vec3') as V3;
  const prm = attribute('params', 'vec4');
  const u = uv();
  const flick = abs(time.mul(23).sin()).mul(0.08).add(0.92);
  const blink = steady ? float(1) : step(0.82, fract(time.mul(0.75)));
  const slot = slotOf(prm.w);
  const screen = isSlot(ID.screen, slot);
  const visor = isSlot(ID.visor, slot);
  const thrust = isSlot(ID.thrust, slot);
  // A screen is rows of amber blocks; the slit lights from its centre outward; a nozzle glows hotter at the throat.
  const line = floor(u.y.mul(7));
  const inLine = smoothstep(0.2, 0.3, fract(u.y.mul(7))).mul(float(1).sub(smoothstep(0.7, 0.8, fract(u.y.mul(7)))));
  const chars = step(0.3, fract(u.x.mul(18))).mul(step(u.x, hash(line.add(3)).mul(0.6).add(0.3))).mul(step(0.06, u.x));
  const screenCol = col.mul(inLine.mul(chars).mul(0.9).add(0.08)).mul(flick).mul(1.6);
  const scan = smoothstep(0.0, 0.5, abs(u.x.sub(0.5)).oneMinus());
  const visorCol = col.mul(scan.mul(0.7).add(0.3));
  const liner = col.mul(mx_noise_float(positionGeometry.mul(14)).mul(0.25).add(0.85));
  /* Lamps and beacons burn brighter as the dark comes on: by day they are a detail, at night they are the picture. */
  const dark = mix(float(1), float(1.8), NIGHT);
  let c: V3 = col.mul(prm.x).mul(mix(float(1), blink, prm.y)).mul(dark);
  c = mix(c, screenCol, screen);
  c = mix(c, visorCol, visor);
  c = mix(c, liner, thrust);
  const m = new MeshBasicNodeMaterial();
  m.colorNode = c;
  return m;
}

function glassMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false });
  const smudge = mx_fractal_noise_float(positionGeometry.mul(5), 3, 2, 0.5, 1).mul(0.5).add(0.5);
  m.colorNode = hex(0x0c1216);
  m.roughnessNode = float(0.05).add(smudge.mul(0.12));
  m.metalnessNode = float(0);
  m.opacityNode = float(0.4).add(smudge.mul(0.15));
  return m;
}

export function surfaceMaterials(options: SurfaceOptions = {}): SurfaceMaterials {
  return { opaque: opaqueMaterial(options), emissive: emissiveMaterial(options.steady === true), glass: glassMaterial() };
}

/** How much a surface turns away from the eye: 0 looking straight at it, 1 at a grazing angle. */
function rimOf(): N {
  const eye = normalize(cameraPosition.sub(positionWorld));
  return pow(float(1).sub(abs(dot(normalize(normalWorld), eye))), 2.5);
}

/**
 * The colour a crystal beast is drawn in. Its own, or — for a pool that writes an instance colour — the hue
 * of the nest it belongs to (docs/02 §7.5): every nest has one, so a pack is told from its neighbour at a glance.
 */
function crystalBase(tint: boolean): V3 {
  const col = attribute('baseColor', 'vec3') as V3;
  return tint ? mix(col, attribute('teamColor', 'vec3') as V3, 0.62) : col;
}

/**
 * The mineral body of a crystal beast: banded like slate, darker in the creases, pale where the edges
 * have been knocked about, with rime in the hollows and a cold rim of light. No paint, no panels, no snow.
 */
function shellMaterial(tint: boolean): MeshStandardNodeMaterial {
  const col = crystalBase(tint);
  const prm = attribute('params', 'vec4');
  const bk = attribute('bake', 'vec3');
  const p = positionGeometry;
  const mid = mx_fractal_noise_float(p.mul(2.6), 3, 2.0, 0.5, 1.0);
  const fine = mx_noise_float(p.mul(40));
  const bands = sin(p.y.mul(3.1).add(mx_noise_float(p.mul(0.6)).mul(5))).mul(0.5).add(0.5);
  const hollow = clamp(float(1).sub(bk.x).mul(0.9).add(bk.z.mul(0.5)), 0, 1);
  const rime = smoothstep(0.35, 0.8, mx_noise_float(p.mul(1.4))).mul(hollow).mul(0.55);
  let color: V3 = col.mul(mid.mul(0.24).add(0.88)).mul(bands.mul(0.18).add(0.9));
  color = mix(color, col.mul(2.1).add(0.03), bk.y.mul(0.6));
  color = mix(color, hex(0x070b10), hollow.mul(0.55));
  color = mix(color, hex(0xb9d3e2), rime);
  const m = new MeshStandardNodeMaterial();
  m.colorNode = color.mul(fine.mul(0.06).add(0.97));
  m.roughnessNode = prm.x.add(mid.mul(0.14)).add(rime.mul(0.35)).clamp(0.1, 1);
  m.metalnessNode = float(0);
  m.aoNode = bk.x;
  m.emissiveNode = hex(0x2ad4ff).mul(rimOf().mul(0.22));
  return m;
}

/**
 * A crystal: deep where you look straight into it, bright where it turns away, so the light inside shows
 * at the edges and in the creases. Drawn solid: a beast carries dozens of them and they must sort.
 */
function crystalMaterial(tint: boolean): MeshStandardNodeMaterial {
  const col = crystalBase(tint);
  const bk = attribute('bake', 'vec3');
  const p = positionGeometry;
  const inner = mx_fractal_noise_float(p.mul(1.8), 2, 2, 0.5, 1).mul(0.5).add(0.5);
  const rim = rimOf();
  const color = mix(hex(0x052a3c), col, inner.mul(0.5).add(0.12)).add(hex(0x9ff4ff).mul(rim.mul(0.5)));
  const m = new MeshStandardNodeMaterial();
  m.colorNode = color;
  m.roughnessNode = float(0.07).add(inner.mul(0.08));
  m.metalnessNode = float(0);
  m.aoNode = bk.x;
  m.emissiveNode = col.mul(rim.mul(0.7).add(inner.mul(0.15)).add(float(1).sub(bk.x).mul(0.3)));
  return m;
}

/** The light in the cracks: unlit, and breathing slowly so a beast reads as alive even when it stands still. */
function veinMaterial(tint: boolean): MeshBasicNodeMaterial {
  const col = crystalBase(tint);
  const prm = attribute('params', 'vec4');
  const p = positionGeometry;
  const breath = sin(time.mul(1.3).add(mx_noise_float(p.mul(0.35)).mul(6))).mul(0.24).add(0.88);
  const m = new MeshBasicNodeMaterial();
  m.colorNode = col.mul(prm.x).mul(breath);
  return m;
}

/** The three shaders a crystal beast is drawn with, in place of the worn paint of the machines. */
export function crystalMaterials(tint = false): SurfaceMaterials {
  return { opaque: shellMaterial(tint), emissive: veinMaterial(tint), glass: crystalMaterial(tint) };
}

/** The materials an assembly (the hero machine) uses: its paint is one colour, not per instance. */
export function assemblyMaterials(paint: number, options: Omit<SurfaceOptions, 'paint'> = {}): SurfaceMaterials {
  return surfaceMaterials({ ...options, paint: hex(paint) });
}

export function materialFor(materials: SurfaceMaterials, cls: SlotClass): Material | null {
  return cls === 'opaque' ? materials.opaque : cls === 'emissive' ? materials.emissive : cls === 'glass' ? materials.glass : null;
}
