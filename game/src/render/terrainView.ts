import {
  BufferAttribute,
  BufferGeometry,
  type DataTexture,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  abs,
  bumpMap,
  cameraPosition,
  dot,
  float,
  floor,
  fract,
  hash,
  min,
  mix,
  mx_noise_float,
  normalWorldGeometry,
  normalize,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  time,
  vec2,
  vec3,
} from 'three/tsl';
import { CELL, MAP_SIZE } from '../sim/defs';
import { Noise2, type Terrain } from '../sim/terrain';
import { Rng } from '../engine/rng';
import { SUN } from './sun';
import type { GroundTextures } from './textures';

const HALF = MAP_SIZE / 2;
const ROCK_VARIANTS = 3;

function groundMaterial(t: GroundTextures, biome: DataTexture, fade = false): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const wp = positionWorld;
  const n = normalWorldGeometry;
  /* Rise over run: what the eye reads as slope. */
  const grad = n.xz.length().div(n.y.max(0.05));
  const snowUv = wp.xz.mul(1 / 26);
  /* The second snow sample is turned 45 degrees, so its drifts cross the first one's instead of doubling them. */
  const snowUv2 = vec2(wp.x.add(wp.z), wp.z.sub(wp.x)).mul(1 / 9.9);
  const rockUv = wp.xz.mul(1 / 19);
  const iceUv = wp.xz.mul(1 / 55);
  /*
   * Detail is dropped with distance. Close up the snow shows every drift; further out the fine layers
   * would only alias into stripes, and from high above the plain is read through its large shapes.
   */
  const toCam = wp.sub(cameraPosition).length();
  const fine = float(1).sub(smoothstep(20, 150, toCam));
  /* From eye height the ground is a metre or two away: it needs bumps of its own size, or it reads as a painted sheet. */
  const near = float(1).sub(smoothstep(3, 24, toCam));
  const mid = float(1).sub(smoothstep(220, 1800, toCam));
  const far = float(1).sub(mid);
  const hSnow = mix(float(0.5), texture(t.snow, snowUv).r, mid);
  const hSnow2 = mix(float(0.5), texture(t.snow, snowUv2).r, fine);
  /* As with the ice, the cracks live in red and the smooth rock in green, so they never cut the mask. */
  const rockTex = texture(t.rock, rockUv);
  const hRock = mix(float(0.58), rockTex.r, mid);
  const rockBase = mix(float(0.58), rockTex.g, mid);
  /* The ice texture carries its cracks in red and the smooth plates in green, so the cracks never cut the patch. */
  const iceTex = texture(t.ice, iceUv);
  const hIce = mix(float(0.55), iceTex.r, mid);
  const icePlates = mix(float(0.55), iceTex.g, mid);
  const hGrain = mix(float(0.5), texture(t.grain, wp.xz.mul(1 / 2.5)).r, fine);
  /* Wind ripples: the same drifts as the snow, three metres across and sheared along the wind. */
  const rippleUv = vec2(wp.x.mul(1 / 3.3).add(wp.z.mul(1 / 8.1)), wp.z.mul(1 / 3.3).sub(wp.x.mul(1 / 8.1)));
  /* Wind lanes: what the plain looks like from the command camera, hundreds of metres of scoured streaks. */
  const streakUv = vec2(wp.x.mul(1 / 380).add(wp.z.mul(1 / 950)), wp.z.mul(1 / 120));
  const hStreak = texture(t.snow, streakUv).r;
  /* Tens of kilometres out the plain is not one white sheet: wind-scoured ice and darker drifts show. */
  const hFar = texture(t.snow, wp.xz.mul(1 / 9000)).r.mul(0.6).add(texture(t.snow, wp.xz.mul(1 / 37000)).r.mul(0.4));

  /* Snow on the flats, bare rock on the steeps, blue ice in the low hollows. */
  /* Rock thins out toward the rim, where the battlefield meets the plain beyond it. */
  const rim = smoothstep(0.8, 0.95, wp.xz.length().div(HALF));
  const rockW = smoothstep(0.16, 0.3, grad.add(rockBase.mul(0.08))).mul(float(1).sub(rim));
  const low = float(1).sub(smoothstep(-16, 2, wp.y));
  const iceW = smoothstep(0.45, 0.65, icePlates)
    .mul(float(1).sub(smoothstep(0.06, 0.18, grad)))
    .mul(low)
    .max(smoothstep(0.5, 0.66, hFar).mul(far).mul(0.85));
  const snowW = float(1).sub(rockW).sub(iceW).max(0);

  /* Glazed crust: patches where the wind has packed the snow into ice that takes the colour of the sky. */
  const crust = smoothstep(0.06, 0.3, mx_noise_float(vec3(wp.x.mul(1 / 17), 2.2, wp.z.mul(1 / 17)))).mul(fine);
  const lanes = smoothstep(0.42, 0.68, hStreak).mul(mid);
  const snowCol = mix(vec3(0.72, 0.79, 0.88), vec3(0.94, 0.96, 0.99), hSnow.mul(0.7).add(hSnow2.mul(0.3)))
    .mul(mix(float(1), float(0.84), smoothstep(0.35, 0.6, hFar).mul(far)))
    .mul(float(1).sub(lanes.mul(0.13)))
    .mul(float(1).sub(crust.mul(0.15)));
  /* Cracks read as dark lines in the ice, not as snow showing through. */
  const crack = float(1).sub(smoothstep(0.04, 0.2, hIce)).mul(mid);
  const iceCol = mix(vec3(0.3, 0.47, 0.6), vec3(0.58, 0.73, 0.84), hIce).mul(float(1).sub(crack.mul(0.45)));
  const rockCol = mix(vec3(0.12, 0.13, 0.15), vec3(0.29, 0.3, 0.32), hRock);
  /*
   * 地脉: the planet's energy runs in veins under the ice, and the wells on the horizon tap them. A vein is
   * the zero line of a slow noise field, so it wanders and branches instead of repeating like a texture
   * would; a second, slower field bends it and says where the veins surface at all. Far away the line is
   * widened to stay about a pixel across and then faded out, so it never shimmers.
   */
  const bend = mx_noise_float(vec3(wp.x.mul(1 / 2600), 0.5, wp.z.mul(1 / 2600)));
  const field = mx_noise_float(vec3(wp.x.add(bend.mul(240)).mul(1 / 700), 1.5, wp.z.add(bend.mul(240)).mul(1 / 700)));
  const halfWidth = float(0.0032).add(toCam.mul(2.2e-6));
  const dVein = abs(field);
  const veinZone = smoothstep(-0.08, 0.22, mx_noise_float(vec3(wp.x.mul(1 / 5200), 3.5, wp.z.mul(1 / 5200))));
  const veinFade = float(1).sub(smoothstep(1800, 9000, toCam));
  /* Energy flows: a slow swell that travels along the vein rather than a lamp that blinks. */
  const swell = sin(time.mul(0.6).add(bend.mul(9))).mul(0.3).add(0.7);
  const live = veinZone.mul(veinFade).mul(swell);
  const core = float(1).sub(smoothstep(halfWidth.mul(0.45), halfWidth, dVein)).mul(live);
  const halo = float(1).sub(smoothstep(halfWidth, halfWidth.mul(5), dVein)).mul(live);
  /* The ice has split open along the vein: a dark fissure, so the light in it reads against bright snow. */
  const fissure = float(1)
    .sub(smoothstep(halfWidth.mul(1.1), halfWidth.mul(5.5), dVein))
    .mul(veinZone)
    .mul(veinFade)
    .mul(mx_noise_float(vec3(wp.x.mul(1 / 23), 7.5, wp.z.mul(1 / 23))).mul(0.35).add(0.75));

  const frost = mix(mix(snowCol, iceCol, iceW), rockCol, rockW);

  /*
   * The kinds of ground (sim/biome.ts), one weight each from the biome texture. The detail already
   * sampled frays the edges, so a boundary wanders through the drifts instead of following the 8 m cells.
   */
  const bw = texture(biome, wp.xz.div(MAP_SIZE).add(0.5));
  const fray = hSnow.sub(0.5).mul(0.5).add(rockBase.sub(0.58).mul(0.8));
  const wC = smoothstep(0.25, 0.75, bw.r.add(fray));
  const wR = smoothstep(0.25, 0.75, bw.g.add(fray));
  const wU = smoothstep(0.3, 0.7, bw.b.add(fray));
  const wL = smoothstep(0.45, 0.7, bw.a.add(fray.mul(0.5)));
  /* Crystal grove: snow gone violet under the crystal light, and glassy sheets of crystal grown over it. */
  const glassy = smoothstep(0.56, 0.66, icePlates).mul(float(1).sub(rockW.mul(0.7)));
  const glassCol = mix(vec3(0.08, 0.27, 0.37), vec3(0.34, 0.7, 0.84), hIce);
  const crystalCol = mix(snowCol.mul(vec3(0.86, 0.88, 1.02)), glassCol, glassy.mul(0.6));
  /* Rift: black basalt with grey ash where snow used to lie, torn by fissures that glow with the heat below. */
  /* Only part of the rift is open to the heat: a slow mask keeps the fissures to a few broken runs, not a web over all of it. */
  const bigRock = texture(t.rock, wp.xz.mul(1 / 260));
  const open = smoothstep(0.5, 0.66, texture(t.snow, wp.xz.mul(1 / 1100)).r);
  const split = bigRock.g.sub(bigRock.r);
  const lava = smoothstep(0.2, 0.32, split).mul(open);
  const lavaHalo = smoothstep(0.06, 0.3, split).mul(open.mul(0.7).add(0.3));
  const cinder = smoothstep(0.2, 0.32, rockTex.g.sub(rockTex.r)).mul(fine).mul(open);
  const ash = smoothstep(0.55, 0.75, hSnow).mul(float(1).sub(lavaHalo));
  const basalt = mix(vec3(0.05, 0.045, 0.05), vec3(0.16, 0.145, 0.14), hRock);
  const riftCol = mix(mix(basalt, vec3(0.42, 0.41, 0.42), ash.mul(0.8)), vec3(0.09, 0.03, 0.01), lavaHalo.mul(0.6));
  /* Ruins: the paving of the old town, six-metre slabs, half buried by drifts. */
  /* Measured from the corner of the map: the hash below takes whole numbers, and a negative one would come out the same everywhere. */
  const slabUv = wp.xz.add(HALF).div(6);
  const slab = floor(slabUv);
  const sf = fract(slabUv);
  const seam = min(min(sf.x, sf.y), min(float(1).sub(sf.x), float(1).sub(sf.y)));
  /* The seams widen with distance, as the veins do, so they stay about a pixel across instead of shimmering, and go at last. */
  const seamWidth = float(0.025).add(toCam.mul(1.2e-4));
  const joint = float(1).sub(smoothstep(seamWidth.mul(0.5), seamWidth, seam)).mul(float(1).sub(smoothstep(300, 900, toCam)));
  const tone = hash(slab.x.add(slab.y.mul(131.7)));
  /* Not a floor laid edge to edge: the paving survives in patches, and here and there a slab is gone. */
  const paved = smoothstep(0.42, 0.56, texture(t.snow, wp.xz.mul(1 / 240)).r).mul(step(0.22, hash(slab.y.add(slab.x.mul(17.3)))));
  const stone = mix(vec3(0.25, 0.26, 0.29), vec3(0.46, 0.47, 0.5), tone.mul(0.55).mul(mid).add(hRock.mul(0.45))).mul(float(1).sub(joint.mul(0.35)));
  const cover = smoothstep(0.48, 0.62, hStreak.mul(0.5).add(hSnow.mul(0.5))).max(float(1).sub(paved));
  const ruinCol = mix(stone, snowCol, cover);
  /* Lake: clear black-blue ice with white cracks, swept bare but for a little dust of snow. */
  const dust = smoothstep(0.62, 0.78, hSnow);
  const lakeCol = mix(mix(vec3(0.04, 0.13, 0.22), vec3(0.2, 0.4, 0.54), icePlates), vec3(0.7, 0.82, 0.9), crack.mul(0.25));

  const ground = mix(mix(mix(mix(frost, crystalCol, wC), riftCol, wR), ruinCol, wU.mul(float(1).sub(rockW))), mix(lakeCol, snowCol, dust), wL)
    .mul(float(0.93).add(hGrain.mul(0.14)));
  m.colorNode = mix(ground, vec3(0.02, 0.07, 0.13), fissure.mul(0.9));
  const frostRough = mix(mix(float(0.84), float(0.14), iceW), float(0.94), rockW)
    .sub(hGrain.mul(0.1).mul(snowW))
    .sub(crust.mul(0.32).mul(snowW));
  m.roughnessNode = mix(mix(mix(mix(frostRough, mix(float(0.7), float(0.24), glassy), wC), float(0.9), wR), mix(float(0.72), float(0.84), cover), wU), mix(float(0.2), float(0.7), dust), wL)
    .sub(fissure.mul(0.5));
  m.metalnessNode = float(0);
  /*
   * Snow crystals: a few cells of the surface flash when they happen to face the sun and the eye at once,
   * and they flash differently as the eye moves, which is what makes snow look like snow.
   */
  const cell = floor(wp.xz.mul(55));
  const eye = normalize(cameraPosition.sub(wp));
  const turn = floor(dot(eye, vec3(7.1, 3.3, 5.7)).mul(28));
  /* Where the ground is no longer snow it has nothing to drift or sparkle: basalt, paving, bare ice. */
  const snowy = snowW
    .mul(float(1).sub(wR))
    .mul(float(1).sub(wU.mul(float(1).sub(cover))))
    .mul(float(1).sub(wL.mul(float(1).sub(dust))));
  const glint = step(0.9935, hash(cell.x.add(cell.y.mul(57.3)).add(turn.mul(13.7))))
    .mul(fine)
    .mul(snowy.add(glassy.mul(wC)))
    .mul(smoothstep(0.02, 0.2, dot(n, SUN)));
  /* The crystal light comes in slow waves across the grove; the rift's heat swells and ebbs along its cracks. */
  const wave = sin(time.mul(0.9).sub(wp.x.add(wp.z.mul(0.7)).mul(0.012))).mul(0.35).add(0.65);
  const heat = sin(time.mul(0.7).add(bend.mul(7))).mul(0.25).add(0.75);
  const crystalGlow = mix(vec3(0.1, 0.62, 1.0), vec3(0.5, 0.3, 1.0), hFar).mul(crack.mul(1.6).add(0.12).mul(glassy).mul(wave).mul(wC));
  const riftGlow = vec3(1.0, 0.36, 0.06).mul(lava.mul(2.4).add(cinder.mul(0.5)).mul(heat))
    .add(vec3(0.5, 0.1, 0.02).mul(lavaHalo.mul(0.3)))
    .mul(wR);
  const inlay = vec3(0.18, 0.28, 1.0).mul(joint.mul(step(0.86, hash(slab.y.add(slab.x.mul(57.1))))).mul(float(1).sub(cover)).mul(1.1).mul(wU));
  m.emissiveNode = vec3(0.16, 0.8, 1.0)
    .mul(core.mul(2.6))
    .add(vec3(0.04, 0.3, 0.72).mul(halo.mul(0.5)))
    .add(vec3(1.0, 0.96, 0.9).mul(glint.mul(1.6)))
    .add(crystalGlow)
    .add(riftGlow)
    .add(inlay);
  m.normalNode = bumpMap(
    texture(t.rock, rockUv),
    /* Only where rock really shows: on a gentle snow slope the cracks would read as scratches. The basalt of the rift is rock all over. */
    smoothstep(0.35, 0.9, rockW).max(wR.mul(0.7)).mul(2.4).mul(mid),
    bumpMap(texture(t.snow, snowUv), snowy.mul(0.9).mul(mid),
      bumpMap(texture(t.snow, snowUv2), snowy.mul(1.2).mul(fine),
        bumpMap(texture(t.snow, rippleUv), snowy.mul(1.0).mul(fine),
          bumpMap(texture(t.grain, wp.xz.mul(1 / 2.6)), snowy.mul(0.32).mul(near))))),
  );
  if (fade) {
    /* The plain beyond the battlefield thins out into the haze instead of ending at an edge. */
    m.opacityNode = float(1).sub(smoothstep(6000, 22000, wp.xz.length()));
    m.transparent = true;
    m.side = DoubleSide;
  }
  return m;
}

/** The plain around the battlefield: rings from the edge of the map out to the horizon, flat at the rim's level. */
function apronGeometry(): BufferGeometry {
  const rings = [1, 1.5, 3, 6, 12, 20];
  const seg = 64;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r < rings.length; r++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      /* The first ring is the square edge of the map; the rest are round. */
      const d = r === 0 ? HALF / Math.max(Math.abs(cx), Math.abs(cz)) : HALF * rings[r];
      pos.push(cx * d, 0, cz * d);
      nor.push(0, 1, 0);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * seg + s;
      const b = r * seg + ((s + 1) % seg);
      const c = (r + 1) * seg + s;
      const d = (r + 1) * seg + ((s + 1) % seg);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}

function rockMaterial(t: GroundTextures): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const uv = positionWorld.xz.mul(1 / 12);
  const hRock = texture(t.rock, uv).r;
  const top = smoothstep(0.5, 0.85, normalWorldGeometry.y);
  m.colorNode = mix(mix(vec3(0.11, 0.12, 0.14), vec3(0.27, 0.28, 0.3), hRock), vec3(0.88, 0.92, 0.97), top.mul(0.85));
  m.roughnessNode = mix(float(0.93), float(0.82), top);
  m.metalnessNode = float(0);
  m.normalNode = bumpMap(texture(t.rock, uv), float(2.6));
  return m;
}

/** A boulder: a displaced icosphere, flat shaded, so it reads as broken stone. */
function rockGeometry(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 3);
  const noise = new Noise2(seed);
  const p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + noise.fbm(x * 1.7 + y * 1.3 + 5, z * 1.7 - y * 0.9 + 9, 3) * 0.42;
    p.setXYZ(i, x * k, Math.max(-0.35, y * k * 0.85), z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** The ground of the battlefield: one mesh over the whole map, and boulders where the map has rocks. */
export class TerrainView {
  readonly mesh: Mesh;
  /** The ground beyond the map, out to the horizon. */
  readonly apron: Mesh;
  readonly rocks: InstancedMesh[] = [];
  private readonly terrain: Terrain;
  private version = -1;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;

  constructor(terrain: Terrain, textures: GroundTextures, biome: DataTexture) {
    this.terrain = terrain;
    const res = terrain.res;
    const pos = new Float32Array(res * res * 3);
    const nor = new Float32Array(res * res * 3);
    const idx = new Uint32Array((res - 1) * (res - 1) * 6);
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const o = (j * res + i) * 3;
        pos[o] = i * CELL - HALF;
        pos[o + 2] = j * CELL - HALF;
      }
    }
    let k = 0;
    for (let j = 0; j < res - 1; j++) {
      for (let i = 0; i < res - 1; i++) {
        const v00 = j * res + i;
        const v10 = v00 + 1;
        const v01 = v00 + res;
        const v11 = v01 + 1;
        idx[k++] = v00;
        idx[k++] = v01;
        idx[k++] = v10;
        idx[k++] = v10;
        idx[k++] = v01;
        idx[k++] = v11;
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('normal', new BufferAttribute(nor, 3));
    geo.setIndex(new BufferAttribute(idx, 1));
    geo.boundingSphere = new Sphere(new Vector3(0, 0, 0), MAP_SIZE);
    this.positions = pos;
    this.normals = nor;
    this.mesh = new Mesh(geo, groundMaterial(textures, biome));
    this.mesh.frustumCulled = false;
    this.sync();
    this.apron = new Mesh(apronGeometry(), groundMaterial(textures, biome, true));
    this.apron.frustumCulled = false;
    this.apron.renderOrder = -1;

    /* Boulders: one instanced mesh per shape, sized from the blocked disc of each rock. */
    const rng = new Rng(terrain.seed ^ 0x3c6ef372);
    const material = rockMaterial(textures);
    const perVariant = Math.ceil(terrain.rocks.length / ROCK_VARIANTS);
    for (let v = 0; v < ROCK_VARIANTS; v++) {
      const mesh = new InstancedMesh(rockGeometry(terrain.seed + v * 101), material, Math.max(1, perVariant));
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.rocks.push(mesh);
    }
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const s = new Vector3();
    const p = new Vector3();
    terrain.rocks.forEach((rock, n) => {
      const mesh = this.rocks[n % ROCK_VARIANTS];
      const sx = (rock.cx + 0.5) * CELL;
      const sz = (rock.cz + 0.5) * CELL;
      const rad = rock.r * CELL * 0.92;
      const tall = 3.5 + rock.r * 2.4 + rng.next() * 3;
      q.setFromAxisAngle(up, rng.next() * Math.PI * 2);
      s.set(rad * (0.9 + rng.next() * 0.25), tall, rad * (0.9 + rng.next() * 0.25));
      p.set(sx - HALF, terrain.heightAt(sx, sz) + tall * 0.25, sz - HALF);
      m.compose(p, q, s);
      mesh.setMatrixAt(mesh.count++, m);
    });
    for (const mesh of this.rocks) mesh.instanceMatrix.needsUpdate = true;

    /*
     * The plain beyond the map is not empty either: broken stone lies out towards the horizon, each a
     * little larger with distance so it still reads, and the eye gets a scale for the towers out there.
     */
    const far = new Rng(terrain.seed ^ 0x51ed270b);
    const FAR_ROCKS = 420;
    const perFar = Math.ceil(FAR_ROCKS / ROCK_VARIANTS);
    const farMeshes: InstancedMesh[] = [];
    for (let v = 0; v < ROCK_VARIANTS; v++) {
      const mesh = new InstancedMesh(rockGeometry(terrain.seed + 1000 + v * 77), material, perFar);
      mesh.count = 0;
      mesh.frustumCulled = false;
      farMeshes.push(mesh);
    }
    for (let n = 0; n < FAR_ROCKS; n++) {
      const a = far.next() * Math.PI * 2;
      const d = HALF * (1.15 + 3.4 * Math.pow(far.next(), 1.5));
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      /* The map is square and the ring is round: keep the stones out of the battlefield itself. */
      if (Math.abs(x) < HALF * 1.06 && Math.abs(z) < HALF * 1.06) continue;
      const rad = 5 + 26 * far.next() * (d / (HALF * 4.5));
      const tall = rad * (0.55 + far.next() * 0.6);
      q.setFromAxisAngle(up, far.next() * Math.PI * 2);
      s.set(rad, tall, rad * (0.8 + far.next() * 0.4));
      p.set(x, tall * 0.2 - 0.6, z);
      m.compose(p, q, s);
      farMeshes[n % ROCK_VARIANTS].setMatrixAt(farMeshes[n % ROCK_VARIANTS].count++, m);
    }
    for (const mesh of farMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      this.rocks.push(mesh);
    }
  }

  /** Copy the heights and their normals into the mesh after the terrain changed. */
  sync(): void {
    const terrain = this.terrain;
    if (this.version === terrain.version) return;
    this.version = terrain.version;
    const res = terrain.res;
    const h = terrain.h;
    const pos = this.positions;
    const nor = this.normals;
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const k = j * res + i;
        const o = k * 3;
        pos[o + 1] = h[k];
        const left = i > 0 ? k - 1 : k;
        const right = i < res - 1 ? k + 1 : k;
        const up = j > 0 ? k - res : k;
        const down = j < res - 1 ? k + res : k;
        const sx = (h[right] - h[left]) / ((right - left) * CELL);
        const sz = (h[down] - h[up]) / (((down - up) / res) * CELL);
        const inv = 1 / Math.hypot(sx, 1, sz);
        nor[o] = -sx * inv;
        nor[o + 1] = inv;
        nor[o + 2] = -sz * inv;
      }
    }
    const geo = this.mesh.geometry;
    geo.getAttribute('position').needsUpdate = true;
    geo.getAttribute('normal').needsUpdate = true;
  }
}
