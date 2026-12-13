import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Quaternion,
  RGBAFormat,
  Sprite,
  TorusGeometry,
  UnsignedByteType,
  Vector3,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshStandardNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import {
  abs,
  atan,
  bumpMap,
  cameraPosition,
  dot,
  float,
  fract,
  hash,
  instanceIndex,
  instancedBufferAttribute,
  length,
  mix,
  normalWorld,
  normalize,
  positionGeometry,
  positionView,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uv,
  vec3,
} from 'three/tsl';
import { Rng } from '../engine/rng';
import { Noise2 } from '../engine/noise';
import {
  PROP_CLUSTER,
  PROP_COLUMNS,
  PROP_KINDS,
  PROP_PILLAR,
  PROP_RING,
  PROP_SHARD,
  PROP_SHELL,
  PROP_SPIRE,
  PROP_VENT,
  PROP_WALL,
  type Biomes,
} from '../sim/biome';
import { CELL, GRID, MAP_SIZE } from '../sim/defs';
import type { Terrain } from '../sim/terrain';
import { addLight } from './blend';
import type { GroundTextures } from './textures';

const HALF = MAP_SIZE / 2;
const PUFFS_PER_VENT = 28;
const MOTES_PER_SPIRE = 24;

/**
 * The weights of the kinds of ground as a texture over the map, one texel a cell: red crystal, green
 * rift, blue ruins, alpha lake. The ground shader reads it (render/terrainView.ts); outside the map it
 * clamps to the edge, where every weight is zero, so the plain beyond is frost.
 */
export function biomeTexture(bio: Biomes): DataTexture {
  const data = new Uint8Array(GRID * GRID * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(bio.weight[i] * 255);
  const tex = new DataTexture(data, GRID, GRID, RGBAFormat, UnsignedByteType);
  tex.wrapS = ClampToEdgeWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Flat shading: every face its own normal, so cut crystal and broken stone read as facets. */
function faceted(g: BufferGeometry): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

/** Hexagonal prisms with pointed tips leaning out of one root, one unit tall. */
function crystalGeometry(seed: number, count: number, spire: boolean): BufferGeometry {
  const rng = new Rng(seed);
  const parts: BufferGeometry[] = [];
  for (let n = 0; n < count; n++) {
    const main = spire && n === 0;
    const h = main ? 1 : spire ? 0.2 + rng.next() * 0.35 : 0.35 + rng.next() * 0.65;
    const r = main ? 0.075 : spire ? 0.03 + rng.next() * 0.03 : 0.08 + rng.next() * 0.09;
    const tip = h * (main ? 0.16 : 0.3);
    const body = new CylinderGeometry(r * 0.82, r, h - tip, 6, 1, false);
    body.translate(0, (h - tip) / 2, 0);
    const cone = new ConeGeometry(r * 0.82, tip, 6, 1, false);
    cone.translate(0, h - tip / 2, 0);
    const g = mergeGeometries([body.toNonIndexed(), cone.toNonIndexed()]);
    const lean = main ? 0.04 : 0.25 + rng.next() * 0.5;
    const turn = rng.next() * Math.PI * 2;
    const q = new Quaternion().setFromEuler(new Euler(Math.cos(turn) * lean, rng.next() * Math.PI, Math.sin(turn) * lean));
    g.applyQuaternion(q);
    const off = main ? 0 : (spire ? 0.06 : 0.12) * Math.sqrt(rng.next());
    g.translate(Math.cos(turn) * off, -0.04, Math.sin(turn) * off);
    parts.push(g);
  }
  return faceted(mergeGeometries(parts));
}

/** Basalt: tight hexagonal columns of different heights, one unit tall at the highest. */
function columnsGeometry(seed: number): BufferGeometry {
  const rng = new Rng(seed);
  const parts: BufferGeometry[] = [];
  const r = 0.16;
  for (let q = -3; q <= 3; q++) {
    for (let s = -3; s <= 3; s++) {
      if (Math.abs(q + s) > 3 || rng.next() < 0.3) continue;
      const x = (q + s * 0.5) * r * 1.75;
      const z = s * r * 1.52;
      const h = 0.25 + rng.next() * 0.75 * Math.max(0.1, 1 - Math.hypot(x, z) * 0.9);
      const g = new CylinderGeometry(r, r, h, 6, 1, false).toNonIndexed();
      g.rotateY(Math.PI / 6);
      g.translate(x, h / 2 - 0.05, z);
      parts.push(g);
    }
  }
  return faceted(mergeGeometries(parts));
}

/** A box one unit on each side, standing on its base, with the top broken off unevenly. */
function brokenBox(seed: number, sx: number, sy: number, sz: number, ragged: number): BufferGeometry {
  const g = new BoxGeometry(1, 1, 1, sx, sy, sz);
  g.translate(0, 0.5, 0);
  const noise = new Noise2(seed);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    /* The higher a vertex, the more it has crumbled. */
    const bite = Math.max(0, noise.fbm(x * 3 + 4, z * 3 + 1, 2) * 0.5 + 0.5) * ragged * y * y;
    p.setXYZ(i, x * (1 - y * 0.06), y - bite, z * (1 - y * 0.06));
  }
  return faceted(g);
}

/** Three walls and the stub of a fourth on a unit square, one unit tall, each crumbled on its own. */
function shellGeometry(seed: number): BufferGeometry {
  const t = 0.07;
  const parts: BufferGeometry[] = [];
  const wall = (n: number, w: number, d: number, x: number, z: number, h: number): void => {
    const g = brokenBox(seed + n * 17, 4, 3, 1, 0.8);
    g.scale(w, h, d);
    g.translate(x, 0, z);
    parts.push(g);
  };
  wall(0, 1, t, 0, -0.5, 1);
  wall(1, t, 1, -0.5, 0, 0.85);
  wall(2, t, 1, 0.5, 0, 0.7);
  /* The front has fallen in, all but one stub beside where the door was. */
  wall(3, 0.3, t, -0.35, 0.5, 0.55);
  return mergeGeometries(parts);
}

/** An ice slab thrust up from the lake: thin, wider at the foot, the top edge sheared. */
function shardGeometry(): BufferGeometry {
  const g = new BoxGeometry(1, 1, 0.16, 2, 2, 1);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const x = p.getX(i);
    p.setXYZ(i, x * (1 - y * 0.55), y * (1 - (x + 0.5) * 0.35), p.getZ(i) * (1 - y * 0.5));
  }
  return faceted(g);
}

/** A vent: a low cone of crust with a mouth that glows from below. One unit across. */
function ventGeometry(): BufferGeometry {
  const g = new CylinderGeometry(0.22, 0.5, 0.22, 12, 1, false);
  g.translate(0, 0.08, 0);
  return faceted(g);
}

function crystalMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const y = positionGeometry.y;
  const id = hash(instanceIndex);
  m.colorNode = mix(vec3(0.04, 0.14, 0.22), vec3(0.32, 0.64, 0.8), y.mul(0.8).add(0.1));
  m.roughnessNode = float(0.16);
  m.metalnessNode = float(0.1);
  /* Light climbs through the crystal from the vein under it: a band that rises up each prism and fades at the tip. */
  const tint = mix(vec3(0.12, 0.75, 1.0), vec3(0.62, 0.36, 1.0), step(0.62, id));
  const band = pow(float(1).sub(abs(fract(y.mul(0.9).sub(time.mul(0.22)).add(id)).sub(0.5)).mul(2)), 10);
  const eye = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(abs(dot(normalWorld, eye))), 3);
  m.emissiveNode = tint.mul(float(0.1).add(float(1).sub(y).mul(0.22)).add(band.mul(1.1)).add(rim.mul(0.4)));
  return m;
}

function basaltMaterial(t: GroundTextures): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const uvw = positionWorld.xz.add(positionWorld.y).mul(1 / 7);
  const tex = texture(t.rock, uvw);
  const top = smoothstep(0.75, 0.95, normalWorld.y);
  /* Ash and rime settle on the flat tops; the sides stay black, and glow faintly where the heat leaks out at the foot. */
  m.colorNode = mix(mix(vec3(0.03, 0.028, 0.032), vec3(0.09, 0.085, 0.09), tex.r), vec3(0.5, 0.5, 0.52), top.mul(0.45));
  m.roughnessNode = float(0.9);
  m.metalnessNode = float(0);
  const foot = float(1).sub(smoothstep(0.0, 0.12, positionGeometry.y));
  m.emissiveNode = vec3(1.0, 0.32, 0.05).mul(foot.mul(0.6));
  m.normalNode = bumpMap(tex, float(1.6));
  return m;
}

function ventMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const mouth = smoothstep(0.7, 0.95, normalWorld.y).mul(float(1).sub(smoothstep(0.12, 0.22, length(positionGeometry.xz))));
  m.colorNode = mix(vec3(0.07, 0.06, 0.06), vec3(0.2, 0.06, 0.02), mouth);
  m.roughnessNode = float(0.85);
  m.metalnessNode = float(0);
  const throb = sin(time.mul(2.1).add(hash(instanceIndex).mul(40))).mul(0.25).add(0.75);
  m.emissiveNode = vec3(1.0, 0.42, 0.08).mul(mouth.mul(throb).mul(3.2));
  return m;
}

/** The stone and metal of the old age: weathered grey, rime on top, and the indigo trim of the keepers' wells, gone dim. */
function ruinMaterial(t: GroundTextures, ring: boolean): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const uvw = positionWorld.xz.add(positionWorld.y.mul(0.7)).mul(1 / 9);
  const tex = texture(t.rock, uvw);
  const top = smoothstep(0.6, 0.9, normalWorld.y);
  const streak = texture(t.snow, positionWorld.xz.mul(1 / 31).add(positionWorld.y.mul(1 / 13))).r;
  const stone = mix(vec3(0.12, 0.12, 0.13), vec3(0.3, 0.29, 0.28), tex.g.mul(0.7).add(streak.mul(0.3)));
  m.colorNode = mix(stone, vec3(0.88, 0.91, 0.96), top.mul(0.6));
  m.roughnessNode = mix(float(0.78), float(0.85), top);
  m.metalnessNode = float(ring ? 0.35 : 0.08);
  m.normalNode = bumpMap(tex, float(1.2));
  const flicker = sin(time.mul(1.3).add(hash(instanceIndex).mul(30))).mul(0.3).add(0.7);
  let trim;
  if (ring) {
    /* The collector panels around the ring, with a lit seam between each two. */
    const angle = atan(positionGeometry.y, positionGeometry.x);
    const seam = float(1).sub(smoothstep(0.02, 0.06, abs(fract(angle.mul(18 / (Math.PI * 2))).sub(0.5)).mul(2).oneMinus()));
    trim = seam.mul(smoothstep(0.0, 0.05, positionGeometry.z.abs()).oneMinus());
  } else {
    /* One band near the top of every piece, as if the old builders marked their levels. */
    trim = float(1).sub(smoothstep(0.004, 0.018, abs(positionGeometry.y.sub(0.74))));
  }
  m.emissiveNode = vec3(0.2, 0.32, 1.0).mul(trim.mul(flicker).mul(float(1).sub(top)).mul(1.4));
  return m;
}

function iceMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const top = smoothstep(0.7, 0.95, normalWorld.y);
  const eye = normalize(cameraPosition.sub(positionWorld));
  const edge = pow(float(1).sub(abs(dot(normalWorld, eye))), 2);
  m.colorNode = mix(mix(vec3(0.2, 0.4, 0.55), vec3(0.62, 0.8, 0.9), edge), vec3(0.92, 0.95, 0.99), top);
  m.roughnessNode = mix(float(0.06), float(0.6), top);
  m.metalnessNode = float(0);
  /* Light caught in the slab: the edges glow a little, as thick ice does against the sky. */
  m.emissiveNode = vec3(0.05, 0.16, 0.24).mul(edge.mul(1.5).add(0.2));
  return m;
}

/**
 * What stands on each kind of ground (sim/biome.ts): crystal spires and clusters in the grove, basalt
 * and steam vents in the rift, pillars, walls and collector rings in the ruins, and ice slabs pushed up
 * along the lakes. Each kind of thing is one instanced mesh; the steam and the motes of light around the
 * spires are point sprites moved entirely on the GPU.
 */
export class BiomeView {
  readonly objects: Object3D[] = [];

  constructor(bio: Biomes, terrain: Terrain, textures: GroundTextures) {
    const seed = bio.seed;
    const rng = new Rng(seed ^ 0x1f83d9ab);
    const counts = new Array<number>(PROP_KINDS).fill(0);
    for (const p of bio.props) counts[p.kind]++;

    const crystal = crystalMaterial();
    const ruin = ruinMaterial(textures, false);
    const geometry: (BufferGeometry | null)[] = [
      crystalGeometry(seed + 1, 6, true),
      crystalGeometry(seed + 2, 8, false),
      columnsGeometry(seed + 3),
      ventGeometry(),
      brokenBox(seed + 4, 1, 6, 1, 0.35),
      brokenBox(seed + 5, 8, 3, 1, 0.7),
      null,
      shardGeometry(),
      shellGeometry(seed + 6),
    ];
    const ringGeo = new TorusGeometry(1, 0.075, 10, 72, Math.PI * 2 * 0.84);
    /* The gap where the ring has broken goes on the upper side, not into the ground. */
    ringGeo.rotateZ(Math.PI * 0.5 + Math.PI * 2 * 0.08);
    geometry[PROP_RING] = faceted(ringGeo);
    const materials = [crystal, crystal, basaltMaterial(textures), ventMaterial(), ruin, ruin, ruinMaterial(textures, true), iceMaterial(), ruin];
    const meshes: InstancedMesh[] = [];
    for (let k = 0; k < PROP_KINDS; k++) {
      const mesh = new InstancedMesh(geometry[k]!, materials[k], Math.max(1, counts[k]));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = k !== PROP_VENT;
      mesh.receiveShadow = true;
      meshes.push(mesh);
      this.objects.push(mesh);
    }

    const m = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    const s = new Vector3();
    const p = new Vector3();
    const vents: number[] = [];
    const spires: number[] = [];
    for (const prop of bio.props) {
      const x = (prop.cx + 0.5) * CELL;
      const z = (prop.cz + 0.5) * CELL;
      const ground = terrain.heightAt(x, z);
      const size = prop.size;
      const lean = rng.next();
      const turn = rng.next() * Math.PI * 2;
      switch (prop.kind) {
        case PROP_SPIRE:
          e.set(Math.cos(turn) * lean * 0.12, prop.rot, Math.sin(turn) * lean * 0.12);
          s.set(size * 0.9, size, size * 0.9);
          p.set(x - HALF, ground - 0.5, z - HALF);
          spires.push(x - HALF, ground, z - HALF, size);
          break;
        case PROP_CLUSTER:
          e.set(Math.cos(turn) * lean * 0.3, prop.rot, Math.sin(turn) * lean * 0.3);
          s.set(size, size, size);
          p.set(x - HALF, ground - 0.2, z - HALF);
          break;
        case PROP_COLUMNS:
          e.set(Math.cos(turn) * lean * 0.08, prop.rot, Math.sin(turn) * lean * 0.08);
          s.set(size * 0.62, size, size * 0.62);
          p.set(x - HALF, ground - 0.3, z - HALF);
          break;
        case PROP_VENT:
          e.set(0, prop.rot, 0);
          s.set(size * 3, size * 1.5, size * 3);
          p.set(x - HALF, ground - 0.1, z - HALF);
          vents.push(x - HALF, ground + size * 0.4, z - HALF);
          break;
        case PROP_PILLAR:
          e.set(Math.cos(turn) * lean * 0.14, prop.rot, Math.sin(turn) * lean * 0.14);
          s.set(1.6 + lean * 1.2, size, 1.6 + lean * 1.2);
          p.set(x - HALF, ground - 0.6, z - HALF);
          break;
        case PROP_WALL:
          e.set(0, prop.rot, Math.cos(turn) * lean * 0.05);
          s.set(12 + lean * 8, size, 1.4);
          p.set(x - HALF, ground - 0.8, z - HALF);
          break;
        case PROP_RING:
          /* Its feet are where the simulation blocked them (sim/biome.ts propCells): along rot, the radius out. */
          e.set(lean * 0.1, -prop.rot, 0);
          s.set(size, size, size);
          p.set(x - HALF, ground + size * 0.3, z - HALF);
          break;
        case PROP_SHELL:
          e.set(0, prop.rot, 0);
          s.set(15 + lean * 3, size, 15 + lean * 3);
          p.set(x - HALF, ground - 0.8, z - HALF);
          break;
        case PROP_SHARD:
          e.set(0.25 + lean * 0.5, prop.rot, (rng.next() - 0.5) * 0.4);
          s.set(size * 0.9, size, size);
          p.set(x - HALF, ground - size * 0.15, z - HALF);
          break;
      }
      q.setFromEuler(e);
      m.compose(p, q, s);
      const mesh = meshes[prop.kind];
      mesh.setMatrixAt(mesh.count++, m);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;

    if (vents.length > 0) this.objects.push(steam(vents, rng));
    if (spires.length > 0) this.objects.push(motes(spires, rng));
  }
}

/** Steam rising off the vents: puffs that swell and thin as they climb and lean with the wind. */
function steam(vents: number[], rng: Rng): Sprite {
  const n = (vents.length / 3) * PUFFS_PER_VENT;
  const at = new Float32Array(n * 3);
  const seeds = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(i / PUFFS_PER_VENT) * 3;
    at[i * 3] = vents[v];
    at[i * 3 + 1] = vents[v + 1];
    at[i * 3 + 2] = vents[v + 2];
    seeds[i * 3] = rng.next();
    seeds[i * 3 + 1] = rng.next();
    seeds[i * 3 + 2] = rng.next();
  }
  /* Instanced attributes, not bare arrays: see render/weather.ts for why. */
  const base = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(at, 3), 'vec3');
  const seed = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(seeds, 3), 'vec3');
  const mat = new PointsNodeMaterial();
  const t = fract(time.mul(seed.z.mul(0.05).add(0.07)).add(seed.x));
  const rise = t.mul(seed.y.mul(14).add(16));
  const wind = vec3(0.35, 0, 0.18).mul(t.mul(t).mul(22));
  const wobble = vec3(sin(t.mul(9).add(seed.x.mul(20))), 0, sin(t.mul(7).add(seed.y.mul(20)))).mul(t.mul(1.6));
  mat.positionNode = base.add(vec3(0, rise, 0)).add(wind).add(wobble);
  const depth = positionView.z.negate();
  mat.sizeNode = t.mul(11).add(1.5).min(depth.max(0).mul(0.25));
  mat.sizeAttenuation = true;
  /* Lit orange from the vent at first, then the grey-white of steam in daylight. */
  mat.colorNode = mix(vec3(1.0, 0.55, 0.3), vec3(0.86, 0.88, 0.92), smoothstep(0, 0.25, t));
  const disc = float(1).sub(smoothstep(0.2, 1, length(uv().sub(0.5)).mul(2)));
  mat.opacityNode = smoothstep(0, 0.08, t).mul(float(1).sub(t)).mul(0.5).mul(disc).mul(smoothstep(1, 4, depth));
  mat.transparent = true;
  mat.depthWrite = false;
  const sprite = new Sprite(mat);
  sprite.count = n;
  sprite.frustumCulled = false;
  sprite.renderOrder = 4;
  return sprite;
}

/** Motes of light that drift slowly around each crystal spire and up its height. */
function motes(spires: number[], rng: Rng): Sprite {
  const n = (spires.length / 4) * MOTES_PER_SPIRE;
  const at = new Float32Array(n * 4);
  const seeds = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(i / MOTES_PER_SPIRE) * 4;
    at.set(spires.slice(v, v + 4), i * 4);
    seeds[i * 3] = rng.next();
    seeds[i * 3 + 1] = rng.next();
    seeds[i * 3 + 2] = rng.next();
  }
  const base = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(at, 4), 'vec4');
  const seed = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(seeds, 3), 'vec3');
  const mat = addLight(new PointsNodeMaterial());
  const angle = seed.x.mul(Math.PI * 2).add(time.mul(seed.z.mul(0.12).add(0.04)));
  const reach = seed.y.mul(9).add(3).add(base.w.mul(0.12));
  const climb = fract(seed.z.add(time.mul(0.012)));
  mat.positionNode = base.xyz.add(vec3(sin(angle).mul(reach), climb.mul(base.w.mul(1.1)), sin(angle.add(Math.PI / 2)).mul(reach)));
  const depth = positionView.z.negate();
  mat.sizeNode = float(0.45).min(depth.max(0).mul(0.02));
  mat.sizeAttenuation = true;
  const disc = float(1).sub(smoothstep(0, 1, length(uv().sub(0.5)).mul(2)));
  const fade = smoothstep(0, 0.1, climb).mul(float(1).sub(smoothstep(0.85, 1, climb)));
  const twinkle = sin(time.mul(3).add(seed.x.mul(60))).mul(0.4).add(0.6);
  mat.colorNode = vec3(0.4, 0.85, 1.0).mul(disc.mul(fade).mul(twinkle).mul(2.2));
  const sprite = new Sprite(mat);
  sprite.count = n;
  sprite.frustumCulled = false;
  sprite.renderOrder = 4;
  return sprite;
}
