import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  abs,
  attribute,
  float,
  floor,
  fract,
  hash,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  normalGeometry,
  positionGeometry,
  positionWorld,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addLight } from './blend';
import { CELL, MAP_SIZE } from '../sim/defs';
import { MAX_LAMPS, MAX_TOWERS, MAX_WALLS, type CityPlan } from '../sim/city';
import type { Terrain } from '../sim/terrain';

const HALF = MAP_SIZE / 2;
const MAX_SLABS = 2800;
const MAX_GATES = 96;
const TOWER_KINDS = 4;
/** How thick the deck is where it stands above the ice. */
const DECK_THICK = 1.6;
const WALL_HEIGHT = 5;
const PYLON_HEIGHT = 9;
const LAMP_HEIGHT = 7;

/** A box by its centre and size, merged into one geometry with the others. */
function boxes(specs: Array<[number, number, number, number, number, number]>): BufferGeometry {
  const parts = specs.map(([cx, cy, cz, sx, sy, sz]) => {
    const g = new BoxGeometry(sx, sy, sz);
    g.translate(cx, cy, cz);
    return g;
  });
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

/** The four tower shapes, each a unit footprint and one unit tall, scaled per instance. */
function towerGeometries(): BufferGeometry[] {
  return [
    /* A slab block between four piers, with a crown and a mast. */
    boxes([
      [0, 0.5, 0, 1, 1, 1],
      [-0.48, 0.5, -0.48, 0.1, 1, 0.1],
      [0.48, 0.5, -0.48, 0.1, 1, 0.1],
      [-0.48, 0.5, 0.48, 0.1, 1, 0.1],
      [0.48, 0.5, 0.48, 0.1, 1, 0.1],
      [0, 1.04, 0, 0.6, 0.08, 0.6],
      [-0.2, 1.16, 0.1, 0.03, 0.24, 0.03],
    ]),
    /* A tower that steps back twice, with plant on the terrace it leaves. */
    boxes([
      [0, 0.3, 0, 1, 0.6, 1],
      [0, 0.8, 0, 0.72, 0.4, 0.72],
      [0, 0.61, 0, 1.04, 0.025, 1.04],
      [-0.4, 0.66, 0.38, 0.12, 0.1, 0.12],
      [0.4, 0.66, -0.38, 0.14, 0.12, 0.1],
      [0, 1.02, 0, 0.3, 0.05, 0.3],
      [0.1, 1.12, 0, 0.02, 0.16, 0.02],
    ]),
    /* A tall wing with a lower one beside it. */
    boxes([
      [-0.14, 0.5, 0, 0.72, 1, 1],
      [0.36, 0.35, 0, 0.28, 0.7, 0.6],
      [-0.14, 1.03, 0, 0.4, 0.06, 0.5],
      [-0.3, 1.08, -0.25, 0.14, 0.06, 0.14],
      [-0.1, 1.08, 0.25, 0.2, 0.05, 0.12],
      [-0.14, 1.14, 0, 0.02, 0.18, 0.02],
      [0.36, 0.71, 0, 0.3, 0.02, 0.64],
    ]),
    /* Two towers of different heights joined by a bridge. */
    boxes([
      [-0.27, 0.5, 0, 0.42, 1, 0.9],
      [0.27, 0.42, 0, 0.42, 0.84, 0.9],
      [0, 0.55, 0, 0.2, 0.1, 0.5],
      [-0.27, 1.03, 0, 0.24, 0.06, 0.5],
      [0.27, 0.87, 0, 0.24, 0.06, 0.5],
      [-0.27, 1.14, 0.2, 0.02, 0.18, 0.02],
      [0.27, 0.96, -0.2, 0.02, 0.16, 0.02],
    ]),
  ];
}

/** A street lamp: a post with an arm along +X, and the lit head at the end of the arm. */
function lampGeometries(): [BufferGeometry, BufferGeometry] {
  const post = new CylinderGeometry(0.13, 0.2, LAMP_HEIGHT, 8);
  post.translate(0, LAMP_HEIGHT / 2, 0);
  const foot = new BoxGeometry(0.6, 0.5, 0.6);
  foot.translate(0, 0.25, 0);
  const arm = new BoxGeometry(2.4, 0.14, 0.16);
  arm.translate(1.1, LAMP_HEIGHT - 0.1, 0);
  const body = mergeGeometries([post, foot, arm]);
  post.dispose();
  foot.dispose();
  arm.dispose();
  const head = new BoxGeometry(1.0, 0.14, 0.5);
  head.translate(2.1, LAMP_HEIGHT - 0.24, 0);
  return [body, head];
}

/**
 * The deck: dark plating on a four-metre grid, lane markings on the streets, and snow that has drifted
 * over both. `slab` is (kind, half the length along x, half the length along z, seed) per instance.
 */
function deckMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const wp = positionWorld;
  const info = attribute('slab', 'vec4');
  const kind = info.x;
  const lx = positionGeometry.x.mul(info.y);
  const lz = positionGeometry.z.mul(info.w);
  const top = step(0.5, normalGeometry.y);
  const streetX = step(0.5, kind).mul(step(kind, 1.5));
  const isStreet = step(0.5, kind);
  const across = mix(lx, lz, streetX);
  const along = mix(lz, lx, streetX);
  const halfW = mix(info.y, info.w, streetX);

  const panel = wp.xz.mul(1 / 4);
  const row = floor(panel.y);
  const pu = panel.x.add(row.mul(0.5));
  const du = min(fract(pu), float(1).sub(fract(pu)));
  const dv = min(fract(panel.y), float(1).sub(fract(panel.y)));
  const joint = float(1).sub(smoothstep(0.012, 0.04, min(du, dv))).mul(top);
  const tone = hash(floor(pu).add(row.mul(31.7))).mul(0.14).add(0.92);
  let col = vec3(0.105, 0.12, 0.145).mul(tone);

  const centre = float(1).sub(smoothstep(0.14, 0.24, abs(across)));
  const dash = step(0.5, fract(along.mul(1 / 8)));
  const edge = float(1).sub(smoothstep(0.1, 0.2, abs(abs(across).sub(halfW.sub(1.1)))));
  const mark = max(centre.mul(dash), edge.mul(0.55)).mul(isStreet).mul(top);
  col = mix(col, vec3(0.78, 0.6, 0.24), mark.mul(0.85));

  /* Snow: drifts blown across the deck, and what is banked against its edge. */
  const drift = smoothstep(0.5, 0.74, mx_noise_float(vec3(wp.x.mul(0.085), 1.7, wp.z.mul(0.085))).mul(0.5).add(0.5));
  const grain = mx_noise_float(vec3(wp.x.mul(0.7), 4.2, wp.z.mul(0.7))).mul(0.5).add(0.5);
  const snow = max(drift.mul(smoothstep(0.25, 0.7, grain)).mul(0.9), float(1).sub(top)).mul(float(1).sub(mark.mul(0.8)));
  col = mix(col, vec3(0.8, 0.85, 0.92), snow);
  m.colorNode = col.mul(float(1).sub(joint.mul(0.55)));
  m.roughnessNode = mix(float(0.5), float(0.92), snow).add(joint.mul(0.2));
  m.metalnessNode = float(0.2).mul(top).mul(float(1).sub(snow));
  return m;
}

/**
 * A tower: walls of small windows, some of them lit, a band of team paint at the height the buildings
 * wear theirs, and snow on the roof. `tower` is (seed, height, unused, unused) per instance.
 */
function towerMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const wp = positionWorld;
  const n = normalGeometry;
  const info = attribute('tower', 'vec4');
  const team = attribute('teamColor', 'vec3');
  const h = positionGeometry.y.mul(info.y);
  const wall = float(1).sub(step(0.5, abs(n.y)));
  const faceZ = step(0.5, abs(n.z));
  const u = mix(wp.x, wp.z, faceZ);
  /* The corners stay solid, and every seventh floor is plant: both break the grid of windows. */
  const lu = mix(positionGeometry.x, positionGeometry.z, faceZ);
  const pier = step(abs(lu), 0.43);
  const cu = u.mul(1 / 3.2);
  const cv = h.mul(1 / 3.4);
  const fu = fract(cu);
  const fv = fract(cv);
  const plant = step(fract(cv.div(7)), 0.86);
  const pane = step(0.2, fu).mul(step(fu, 0.8)).mul(step(0.28, fv)).mul(step(fv, 0.82)).mul(wall).mul(pier).mul(plant);
  const spandrel = float(1).sub(smoothstep(0.0, 0.1, fv)).mul(wall).mul(pier).mul(plant);
  const id = hash(floor(cu).add(floor(cv).mul(57.3)).add(info.x));
  const lit = step(0.62, id);
  /* No two lit rooms are the same brightness. */
  const level = hash(floor(cu).mul(7.1).add(floor(cv).mul(23.9)).add(info.x.mul(3.3)));
  const warm = vec3(1.0, 0.78, 0.48);
  const cold = vec3(0.62, 0.86, 1.0);
  const lightCol = mix(warm, cold, step(0.93, id));
  const t = positionGeometry.y;
  const band = step(0.33, t).mul(step(t, 0.47));
  const plate = hash(floor(cu.mul(0.5)).add(floor(cv.mul(0.5)).mul(13.1))).mul(0.1).add(0.9);
  let col = mix(vec3(0.15, 0.17, 0.2), team, band.mul(0.85)).mul(plate).mul(float(1).sub(spandrel.mul(0.35)));
  const inWin = pane;
  col = mix(col, vec3(0.02, 0.035, 0.05), inWin);
  const roof = step(0.5, n.y);
  col = mix(col, vec3(0.82, 0.87, 0.93), roof);
  m.colorNode = col;
  m.roughnessNode = mix(mix(float(0.62), float(0.12), inWin), float(0.92), roof);
  m.metalnessNode = mix(float(0.1), float(0.3), inWin);
  m.emissiveNode = lightCol.mul(inWin.mul(lit)).mul(mix(float(0.5), float(1.1), level));
  return m;
}

/** The wall and the gate pylons: armour plate with a snow cap. */
function wallMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const wp = positionWorld;
  const n = normalGeometry;
  const panel = wp.xz.add(wp.y.mul(0.7)).mul(1 / 2.6);
  const du = min(fract(panel.x), float(1).sub(fract(panel.x)));
  const dv = min(fract(panel.y), float(1).sub(fract(panel.y)));
  const joint = float(1).sub(smoothstep(0.02, 0.06, min(du, dv)));
  const cap = step(0.5, n.y);
  const col = mix(vec3(0.13, 0.15, 0.18).mul(float(1).sub(joint.mul(0.5))), vec3(0.82, 0.87, 0.93), cap);
  m.colorNode = col;
  m.roughnessNode = mix(float(0.6), float(0.92), cap);
  m.metalnessNode = float(0.25).mul(float(1).sub(cap));
  return m;
}

function lampMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  m.colorNode = vec3(0.09, 0.1, 0.12);
  m.roughnessNode = float(0.5);
  m.metalnessNode = float(0.6);
  return m;
}

/** What glows: lamp heads, the strip along the top of the wall, the caps of the gate pylons. */
function glowMaterial(): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.colorNode = attribute('glowColor', 'vec3');
  m.fog = false;
  return m;
}

/** The pool of light a lamp throws on the ground: a disc that only adds light. */
function poolMaterial(): MeshBasicNodeMaterial {
  const m = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
  const r = length(uv().sub(vec2(0.5, 0.5))).mul(2);
  const fall = float(1).sub(r).max(0);
  m.colorNode = vec3(1.0, 0.72, 0.42).mul(fall.mul(fall)).mul(0.5);
  m.fog = false;
  return m;
}

const WARM = new Color(1.0, 0.78, 0.5).multiplyScalar(1.7);
const CYAN = new Color(0.35, 0.85, 1.0).multiplyScalar(1.3);
/**
 * One team's city on screen. Everything is instanced, and it is laid out again only when the plan's version
 * changes (a building was finished or lost): the simulation owns the layout, this only draws it.
 */
export class CityView {
  readonly group = new Group();
  private readonly slabs: InstancedMesh;
  private readonly posts: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly pools: InstancedMesh;
  private readonly towers: InstancedMesh[] = [];
  private readonly walls: InstancedMesh;
  private readonly lights: InstancedMesh;
  private version = -1;
  private empty = true;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  constructor(
    private readonly terrain: Terrain,
    private readonly teamColor: Color,
    materials: CityMaterials,
    parent: Object3D,
  ) {
    this.group.visible = false;
    parent.add(this.group);
    const slabGeo = new BoxGeometry(1, 1, 1);
    slabGeo.setAttribute('slab', new InstancedBufferAttribute(new Float32Array(MAX_SLABS * 4), 4));
    this.slabs = this.instanced(slabGeo, materials.deck, MAX_SLABS, false);
    this.slabs.receiveShadow = true;

    const [body, head] = lampGeometries();
    head.setAttribute('glowColor', new InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 3), 3));
    this.posts = this.instanced(body, materials.lamp, MAX_LAMPS, true);
    this.heads = this.instanced(head, materials.glow, MAX_LAMPS, false);
    const pool = new CircleGeometry(1, 20);
    pool.rotateX(-Math.PI / 2);
    this.pools = this.instanced(pool, materials.pool, MAX_LAMPS, false);
    this.pools.renderOrder = 2;

    for (const geometry of towerGeometries()) {
      geometry.setAttribute('tower', new InstancedBufferAttribute(new Float32Array(MAX_TOWERS * 4), 4));
      geometry.setAttribute('teamColor', new InstancedBufferAttribute(new Float32Array(MAX_TOWERS * 3), 3));
      this.towers.push(this.instanced(geometry, materials.tower, MAX_TOWERS, true));
    }

    const lightGeo = new BoxGeometry(1, 1, 1);
    lightGeo.setAttribute('glowColor', new InstancedBufferAttribute(new Float32Array((MAX_WALLS + MAX_GATES) * 3), 3));
    this.walls = this.instanced(new BoxGeometry(1, 1, 1), materials.wall, MAX_WALLS + MAX_GATES, true);
    this.lights = this.instanced(lightGeo, materials.glow, MAX_WALLS + MAX_GATES, false);
  }

  private instanced(geometry: BufferGeometry, material: MeshStandardNodeMaterial | MeshBasicNodeMaterial, cap: number, shadow: boolean): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, cap);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    this.group.add(mesh);
    return mesh;
  }

  /** The height of the deck: just above the highest ground the city stands on. */
  private deckHeight(plan: CityPlan): number {
    const [x0, z0, x1, z1] = plan.bounds;
    let top = -1e9;
    for (let z = z0; z < z1; z += 2) {
      for (let x = x0; x < x1; x += 2) top = Math.max(top, this.terrain.heightAt((x + 0.5) * CELL, (z + 0.5) * CELL));
    }
    return top + 0.3;
  }

  /** Draw the plan, or hide the city when the camera is too far away to make it out. */
  update(plan: CityPlan, shown = true): void {
    if (plan.version === this.version) {
      this.group.visible = shown && !this.empty;
      return;
    }
    this.version = plan.version;
    this.empty = plan.slabs.length === 0 && plan.towers.length === 0 && plan.walls.length === 0;
    this.group.visible = shown && !this.empty;
    if (this.empty) return;
    const deck = this.deckHeight(plan);
    const { m, q, p, s, up } = this;

    /* Deck plates. */
    const slabInfo = this.slabs.geometry.getAttribute('slab') as InstancedBufferAttribute;
    let n = 0;
    for (let i = 0; i + 4 < plan.slabs.length && n < MAX_SLABS; i += 5) {
      const w = plan.slabs[i + 2] * CELL;
      const d = plan.slabs[i + 3] * CELL;
      p.set(plan.slabs[i] * CELL + w / 2 - HALF, deck - DECK_THICK / 2, plan.slabs[i + 1] * CELL + d / 2 - HALF);
      s.set(w, DECK_THICK, d);
      q.identity();
      m.compose(p, q, s);
      this.slabs.setMatrixAt(n, m);
      slabInfo.setXYZW(n, plan.slabs[i + 4], w / 2, d / 2, (i * 0.37) % 1);
      n++;
    }
    this.slabs.count = n;
    this.slabs.instanceMatrix.needsUpdate = true;
    slabInfo.needsUpdate = true;

    /* Lamps: the post, its lit head, and the pool of light under it. */
    const headColor = this.heads.geometry.getAttribute('glowColor') as InstancedBufferAttribute;
    n = 0;
    for (const lamp of plan.lamps) {
      if (n >= MAX_LAMPS) break;
      q.setFromAxisAngle(up, Math.atan2(-lamp.dz, lamp.dx));
      p.set(lamp.x - HALF, deck, lamp.z - HALF);
      s.set(1, 1, 1);
      m.compose(p, q, s);
      this.posts.setMatrixAt(n, m);
      this.heads.setMatrixAt(n, m);
      headColor.setXYZ(n, WARM.r, WARM.g, WARM.b);
      p.set(lamp.x - HALF + lamp.dx * 2.1, deck + 0.14, lamp.z - HALF + lamp.dz * 2.1);
      q.identity();
      s.set(11, 1, 11);
      m.compose(p, q, s);
      this.pools.setMatrixAt(n, m);
      n++;
    }
    this.posts.count = n;
    this.heads.count = n;
    this.pools.count = n;
    for (const mesh of [this.posts, this.heads, this.pools]) mesh.instanceMatrix.needsUpdate = true;
    headColor.needsUpdate = true;

    /* Towers. */
    const counts = [0, 0, 0, 0];
    for (const tower of plan.towers) {
      const kind = tower.kind % TOWER_KINDS;
      const mesh = this.towers[kind];
      const i = counts[kind];
      if (i >= MAX_TOWERS) continue;
      const w = tower.size * CELL * 0.84;
      p.set((tower.x + tower.size / 2) * CELL - HALF, deck, (tower.z + tower.size / 2) * CELL - HALF);
      s.set(w, tower.height, w);
      q.identity();
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      (mesh.geometry.getAttribute('tower') as InstancedBufferAttribute).setXYZW(i, tower.seed % 1000, tower.height, 0, 0);
      (mesh.geometry.getAttribute('teamColor') as InstancedBufferAttribute).setXYZ(i, this.teamColor.r, this.teamColor.g, this.teamColor.b);
      counts[kind]++;
    }
    for (let k = 0; k < TOWER_KINDS; k++) {
      const mesh = this.towers[k];
      mesh.count = counts[k];
      mesh.instanceMatrix.needsUpdate = true;
      (mesh.geometry.getAttribute('tower') as InstancedBufferAttribute).needsUpdate = true;
      (mesh.geometry.getAttribute('teamColor') as InstancedBufferAttribute).needsUpdate = true;
    }

    /* Walls, and pylons on both sides of every gate. */
    const lightColor = this.lights.geometry.getAttribute('glowColor') as InstancedBufferAttribute;
    n = 0;
    const put = (x: number, z: number, sx: number, sy: number, sz: number, glow: Color, lightX: number, lightZ: number): void => {
      if (n >= MAX_WALLS + MAX_GATES) return;
      p.set(x - HALF, deck + sy / 2 - 0.5, z - HALF);
      s.set(sx, sy, sz);
      q.identity();
      m.compose(p, q, s);
      this.walls.setMatrixAt(n, m);
      /* A strip of light along the top, a little wider than the wall it sits on. */
      p.y = deck + sy - 0.42;
      s.set(lightX, 0.3, lightZ);
      m.compose(p, q, s);
      this.lights.setMatrixAt(n, m);
      lightColor.setXYZ(n, glow.r, glow.g, glow.b);
      n++;
    };
    for (const w of plan.walls) {
      const lx = w.x1 - w.x0;
      const lz = w.z1 - w.z0;
      if (lx >= lz) put((w.x0 + w.x1) / 2, w.z0, Math.max(lx, 0.1), WALL_HEIGHT, 1.6, CYAN, Math.max(lx, 0.1), 1.9);
      else put(w.x0, (w.z0 + w.z1) / 2, 1.6, WALL_HEIGHT, Math.max(lz, 0.1), CYAN, 1.9, Math.max(lz, 0.1));
    }
    /* A gate is as wide as the street: a pylon stands on each kerb, which is the outer edge of its two cells. */
    const key = (g: { x: number; z: number }): number => Math.floor(g.x / CELL) + Math.floor(g.z / CELL) * 4096;
    const gates = new Set(plan.gates.map(key));
    for (const g of plan.gates) {
      /* Of the two cells a street takes, the one whose neighbour is also a gate is the far one. */
      const far = gates.has(key(g) - (g.alongX ? 1 : 4096));
      const side = far ? 1 : -1;
      put(g.x + (g.alongX ? side * 4 : 0), g.z + (g.alongX ? 0 : side * 4), 1.9, PYLON_HEIGHT, 1.9, WARM, 1.1, 1.1);
    }
    this.walls.count = n;
    this.lights.count = n;
    this.walls.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
    lightColor.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
  }
}

export interface CityMaterials {
  deck: MeshStandardNodeMaterial;
  tower: MeshStandardNodeMaterial;
  wall: MeshStandardNodeMaterial;
  lamp: MeshStandardNodeMaterial;
  glow: MeshBasicNodeMaterial;
  pool: MeshBasicNodeMaterial;
}

/** One set of materials for every city. */
export function cityMaterials(): CityMaterials {
  return {
    deck: deckMaterial(),
    tower: towerMaterial(),
    wall: wallMaterial(),
    lamp: lampMaterial(),
    glow: glowMaterial(),
    pool: poolMaterial(),
  };
}
