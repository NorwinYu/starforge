import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InstancedMesh,
  type Material,
  Matrix3,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { StorageInstancedBufferAttribute } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type PartRig, SLOTS, type SlotClass, type SlotName, type SurfaceMaterials, materialFor, partRig, slotId } from './materials';

/**
 * Loading the models the Blender scripts write (tools/blender). Two shapes:
 *
 *  - a static model is merged into at most three geometries (opaque, emissive, glass) and drawn instanced;
 *  - an assembly keeps its node hierarchy, one mesh per rigid part, for a machine the game poses by hand.
 *
 * Both carry the same three extra vertex attributes the material library reads (materials.ts).
 */
export interface ModelGeometry {
  opaque: BufferGeometry | null;
  emissive: BufferGeometry | null;
  glass: BufferGeometry | null;
  triangles: number;
  /**
   * The moving parts (docs/04 §11), eight floats each: pivot xyz, kind (1 turret, 2 rail, 3 leg, 4 shin),
   * parent part, gait phase, swing or slide, knee bend. Part 0 is the fixed body. Null for a rigid model.
   */
  joints: Float32Array | null;
  /** How far a foot travels per radian of gait, in metres (hip height × swing); 0 without legs. */
  reach: number;
}

export interface AssemblyModel {
  root: Object3D;
  parts: Map<string, Object3D>;
  sockets: Map<string, Object3D>;
}

const _c = new Color();
const _v = new Vector3();
const _n3 = new Matrix3();

/**
 * Adds baseColor, bake, params and tint to a primitive's geometry and says which class its slot belongs to.
 * `tint` is (height in the model 0..1, whether the team paint is a band, panel size in metres).
 */
function annotate(mesh: Mesh, slot: string, height: number, banded: boolean, panel: number): SlotClass {
  const geometry = mesh.geometry;
  const spec = SLOTS[slot as SlotName] ?? SLOTS.dark;
  const pos = geometry.getAttribute('position');
  const n = pos.count;
  const base = new Float32Array(n * 3);
  const prm = new Float32Array(n * 4);
  const bake = new Float32Array(n * 3);
  const tint = new Float32Array(n * 3);
  const col = geometry.getAttribute('color');
  _c.setHex(spec.color);
  const id = slotId(slot);
  for (let i = 0; i < n; i++) {
    base[i * 3] = _c.r;
    base[i * 3 + 1] = _c.g;
    base[i * 3 + 2] = _c.b;
    if (spec.cls === 'emissive') {
      prm[i * 4] = spec.gain ?? 1;
      prm[i * 4 + 1] = spec.blink ? 1 : 0;
    } else {
      prm[i * 4] = spec.rough;
      prm[i * 4 + 1] = spec.metal;
      prm[i * 4 + 2] = spec.painted ? 1 : 0;
    }
    prm[i * 4 + 3] = id;
    /* How high the vertex sits in the model, and whether the team paint is a band rather than a coat. */
    tint[i * 3] = Math.min(1, Math.max(0, _v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).y / height));
    tint[i * 3 + 1] = banded ? 1 : 0;
    tint[i * 3 + 2] = panel;
    /* COLOR_0 from tools/blender/lib/bake.py: ambient occlusion, edge wear, cavity dirt. */
    bake[i * 3] = col ? col.getX(i) : 1;
    bake[i * 3 + 1] = col ? col.getY(i) : 0;
    bake[i * 3 + 2] = col ? col.getZ(i) : 0;
  }
  geometry.setAttribute('baseColor', new BufferAttribute(base, 3));
  geometry.setAttribute('bake', new BufferAttribute(bake, 3));
  geometry.setAttribute('params', new BufferAttribute(prm, 4));
  geometry.setAttribute('tint', new BufferAttribute(tint, 3));
  if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
  return spec.cls;
}

interface Accumulator {
  pos: number[];
  nor: number[];
  uv: number[];
  base: number[];
  bake: number[];
  prm: number[];
  tint: number[];
  idx: number[];
  count: number;
}

const newAcc = (): Accumulator => ({ pos: [], nor: [], uv: [], base: [], bake: [], prm: [], tint: [], idx: [], count: 0 });

/** `part` goes into params.w as slot + 32 × part (materials.ts). */
function append(acc: Accumulator, mesh: Mesh, part = 0): void {
  const g = mesh.geometry;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const base = g.getAttribute('baseColor');
  const bake = g.getAttribute('bake');
  const prm = g.getAttribute('params');
  const tint = g.getAttribute('tint');
  const m = mesh.matrixWorld;
  _n3.getNormalMatrix(m);
  const off = acc.count;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).applyMatrix4(m);
    acc.pos.push(_v.x, _v.y, _v.z);
    if (nor) _v.fromBufferAttribute(nor, i).applyMatrix3(_n3).normalize();
    else _v.set(0, 1, 0);
    acc.nor.push(_v.x, _v.y, _v.z);
    acc.uv.push(uv.getX(i), uv.getY(i));
    acc.base.push(base.getX(i), base.getY(i), base.getZ(i));
    acc.bake.push(bake.getX(i), bake.getY(i), bake.getZ(i));
    acc.prm.push(prm.getX(i), prm.getY(i), prm.getZ(i), prm.getW(i) + part * 32);
    acc.tint.push(tint.getX(i), tint.getY(i), tint.getZ(i));
  }
  const idx = g.index;
  if (idx) for (let i = 0; i < idx.count; i++) acc.idx.push(off + idx.getX(i));
  else for (let i = 0; i < pos.count; i++) acc.idx.push(off + i);
  acc.count += pos.count;
}

function build(acc: Accumulator): BufferGeometry | null {
  if (acc.count === 0) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(acc.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(acc.nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(acc.uv), 2));
  g.setAttribute('baseColor', new BufferAttribute(new Float32Array(acc.base), 3));
  g.setAttribute('bake', new BufferAttribute(new Float32Array(acc.bake), 3));
  g.setAttribute('params', new BufferAttribute(new Float32Array(acc.prm), 4));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(acc.tint), 3));
  g.setIndex(new BufferAttribute(acc.count > 65535 ? new Uint32Array(acc.idx) : new Uint16Array(acc.idx), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** Loads a static model and merges it into one geometry per material class. */
export async function loadModel(url: string, options: { banded?: boolean } = {}): Promise<ModelGeometry> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return mergeModel(gltf.scene, options);
}

/** Merges a loaded scene into one geometry per material class and reads its moving parts. */
export function mergeModel(scene: Object3D, options: { banded?: boolean } = {}): ModelGeometry {
  scene.updateMatrixWorld(true);
  /*
   * How tall the model stands above the ground, so the shader can lay a band of team paint across it, and
   * how wide it is, so the shader can cut panels that suit its size: a few metres on a hall, a hand's width
   * on a soldier.
   */
  let height = 1e-3;
  let reach = 0;
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      height = Math.max(height, _v.y);
      reach = Math.max(reach, Math.abs(_v.x), Math.abs(_v.z));
    }
  });
  const panel = Math.min(2.6, Math.max(0.32, Math.max(height, reach * 2) / 9));
  /*
   * Moving parts are child nodes with a `part` extra (tools/blender/lib/kit.py Builder.part), their origin on
   * the joint. A node is reached before its children, so a part's parent is numbered before it.
   */
  const partOf = new Map<Object3D, number>();
  const joints = [0, 0, 0, 0, 0, 0, 0, 0];
  let stride = 0;
  scene.traverse((o) => {
    const d = o.userData as { part?: number; phase?: number; swing?: number; slide?: number; bend?: number };
    if (d.part === undefined) return;
    partOf.set(o, joints.length / 8);
    o.getWorldPosition(_v);
    const parent = (o.parent && partOf.get(o.parent)) ?? 0;
    joints.push(_v.x, _v.y, _v.z, d.part, parent, d.phase ?? 0, d.swing ?? d.slide ?? 0, d.bend ?? 0);
    if (d.part === 3) stride = Math.max(stride, _v.y * (d.swing ?? 0));
  });
  const acc: Record<Exclude<SlotClass, 'skip'>, Accumulator> = { opaque: newAcc(), emissive: newAcc(), glass: newAcc() };
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const cls = annotate(o, (o.material as Material).name, height, options.banded === true, panel);
    let node: Object3D | null = o;
    while (node && !partOf.has(node)) node = node.parent;
    if (cls !== 'skip') append(acc[cls], o, node ? partOf.get(node) : 0);
  });
  const opaque = build(acc.opaque);
  const emissive = build(acc.emissive);
  const glass = build(acc.glass);
  const triangles = (acc.opaque.idx.length + acc.emissive.idx.length + acc.glass.idx.length) / 3;
  return { opaque, emissive, glass, triangles, joints: partOf.size > 0 ? new Float32Array(joints) : null, reach: stride };
}

/** Loads an assembly and swaps every material slot for the shader of its class. */
export async function loadAssembly(url: string, materials: SurfaceMaterials): Promise<AssemblyModel> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene.children[0] ?? gltf.scene;
  const parts = new Map<string, Object3D>();
  const sockets = new Map<string, Object3D>();
  root.traverse((o) => {
    const id = o.userData.id as string | undefined;
    if (id?.startsWith('socket.')) sockets.set(id, o);
    else if (id) parts.set(id, o);
    if (!(o instanceof Mesh)) return;
    const cls = annotate(o, (o.material as Material).name, 1, false, 0.9);
    const mat = materialFor(materials, cls);
    if (mat) o.material = mat;
    o.castShadow = cls === 'opaque';
    o.receiveShadow = cls === 'opaque';
    if (cls === 'glass') o.renderOrder = 1;
  });
  return { root, parts, sockets };
}

/**
 * One kind of unit or building, drawn instanced. The three classes share one matrix buffer and one team
 * colour buffer, so an instance costs three small uploads at most and one draw call per class that exists.
 * With `storage` (WebGPU) the matrices are a storage buffer: the models carry eight vertex buffers already,
 * so three cannot bind them as one more attribute and would fall back to a uniform buffer, which it uploads
 * whole at every draw. WebGL 2 reads no storage buffers in the vertex stage, so there they stay an attribute.
 * A model with moving parts also gets a pose per instance and its own materials, which read the pool's
 * matrices and poses (materials.ts PartRig).
 */
export class ModelPool {
  /** Instance matrices, 16 floats each, and paint colours, 3 floats each: write slot `count`, then call add(). */
  readonly matrix: Float32Array;
  readonly color: Float32Array;
  /** Per instance (turret yaw, recoil 0 to 1, gait phase, gait amount 0 to 1), for a model with parts. */
  readonly pose: Float32Array | null;
  count = 0;
  private readonly meshes: Mesh[] = [];
  private readonly instanced: InstancedMesh[] = [];
  private readonly views: InstancedBufferGeometry[] = [];
  private readonly matrixAttr: InstancedBufferAttribute;
  private readonly colorAttr: InstancedBufferAttribute;
  /** The matrices as a rigged pool reads them on WebGL: the same array, as four instanced columns. */
  private readonly columns: InstancedInterleavedBuffer | null = null;
  private readonly poseAttr: InstancedBufferAttribute | null = null;
  private readonly rig: PartRig | null = null;

  constructor(
    model: ModelGeometry,
    materials: SurfaceMaterials,
    cap: number,
    parent: Object3D,
    rigged?: (rig: PartRig) => SurfaceMaterials,
    storage = false,
  ) {
    this.matrix = new Float32Array(cap * 16);
    this.color = new Float32Array(cap * 3);
    this.matrixAttr = storage ? new StorageInstancedBufferAttribute(this.matrix, 16) : new InstancedBufferAttribute(this.matrix, 16);
    this.colorAttr = new InstancedBufferAttribute(this.color, 3);
    this.pose = model.joints && rigged ? new Float32Array(cap * 4) : null;
    if (model.joints && rigged && this.pose) {
      if (storage) {
        this.poseAttr = new StorageInstancedBufferAttribute(this.pose, 4);
        this.rig = partRig(model.joints, this.matrixAttr as StorageInstancedBufferAttribute, this.poseAttr, cap);
      } else {
        this.columns = new InstancedInterleavedBuffer(this.matrix, 16, 1);
        this.poseAttr = new InstancedBufferAttribute(this.pose, 4);
        this.rig = partRig(model.joints, this.columns, this.poseAttr, cap);
      }
      materials = rigged(this.rig);
    }
    const groups: [BufferGeometry | null, Material, boolean][] = [
      [model.opaque, materials.opaque, true],
      [model.emissive, materials.emissive, false],
      [model.glass, materials.glass, false],
    ];
    for (const [geometry, material, shadow] of groups) {
      if (!geometry) continue;
      /*
       * The team colour rides on the geometry as a plain instanced attribute. `mesh.instanceColor` would be
       * simpler, but three multiplies every instanced mesh that carries one into its diffuse colour, which
       * would tint the whole model and not just its paint.
       */
      geometry.setAttribute('teamColor', this.colorAttr);
      let mesh: Mesh;
      if (this.rig) {
        /*
         * A rigged pool places its instances itself (materials.ts posedPosition), so it is a plain mesh over
         * an instanced geometry: an InstancedMesh would have three read the matrices a second time, and on
         * WebGL that costs four more of the sixteen vertex attributes than there are.
         */
        const view = new InstancedBufferGeometry();
        view.setIndex(geometry.index);
        for (const [name, attr] of Object.entries(geometry.attributes)) view.setAttribute(name, attr);
        view.boundingSphere = geometry.boundingSphere;
        view.boundingBox = geometry.boundingBox;
        view.instanceCount = 0;
        this.views.push(view);
        mesh = new Mesh(view, material);
      } else {
        const instanced = new InstancedMesh(geometry, material, cap);
        instanced.instanceMatrix = this.matrixAttr;
        instanced.count = 0;
        this.instanced.push(instanced);
        mesh = instanced;
      }
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      if (!shadow) mesh.renderOrder = 1;
      parent.add(mesh);
      this.meshes.push(mesh);
    }
  }

  begin(): void {
    this.count = 0;
  }

  add(): void {
    this.count++;
  }

  commit(): void {
    const n = this.count;
    if (n > 0) {
      this.matrixAttr.clearUpdateRanges();
      this.matrixAttr.addUpdateRange(0, n * 16);
      this.matrixAttr.needsUpdate = true;
      this.colorAttr.clearUpdateRanges();
      this.colorAttr.addUpdateRange(0, n * 3);
      this.colorAttr.needsUpdate = true;
      const pose = this.poseAttr;
      if (pose) {
        pose.clearUpdateRanges();
        pose.addUpdateRange(0, n * 4);
        pose.needsUpdate = true;
      }
      const columns = this.columns;
      if (columns) {
        columns.clearUpdateRanges();
        columns.addUpdateRange(0, n * 16);
        columns.needsUpdate = true;
      }
    }
    for (const mesh of this.instanced) mesh.count = n;
    for (const view of this.views) view.instanceCount = n;
    for (const mesh of this.meshes) mesh.visible = n > 0;
  }
}
