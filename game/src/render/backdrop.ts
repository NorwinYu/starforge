import {
  AdditiveBlending,
  BackSide,
  ClampToEdgeWrapping,
  DataTexture,
  Group,
  InstancedBufferAttribute,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  SphereGeometry,
  Sprite,
  UnsignedByteType,
  Vector3,
} from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { float, instancedBufferAttribute, length, smoothstep, texture, uniform, uv } from 'three/tsl';
import { Rng } from '../engine/rng';

/**
 * What lies behind the stars (docs/04 §14): the galaxy the planet sits in, as a band of unresolved light
 * with dust lanes cut through it, a few thousand faint stars crowding that band, and a handful of nebulae
 * that turn slowly on their own axes. All of it is baked once from seeded noise, so it costs a texture
 * lookup a pixel and never a noise call a frame; and it is drawn only where the air and the day let it
 * through, which is to say at night from the ground and always from orbit.
 */

/** The pole of the galaxy's plane: the band runs round the sky at right angles to it. */
export const GALAXY_AXIS = new Vector3(0.62, 0.58, 0.53).normalize();
/** Where the bright core of the galaxy stands, in the plane. */
export const GALAXY_CENTRE = new Vector3(0.45, 0.35, -0.82).normalize();

/** How many faint stars crowd the band. */
const BAND_STARS = 1500;
/** How far the band stars spread either side of the plane, in radians. */
const BAND_SPREAD = 0.17;

/** Seeded gradient noise in three dimensions, about -1 to 1. */
class Noise3 {
  private readonly perm = new Uint8Array(512);

  constructor(seed: number) {
    const rng = new Rng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static grad(h: number, x: number, y: number, z: number): number {
    switch (h & 15) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x + z;
      case 5: return -x + z;
      case 6: return x - z;
      case 7: return -x - z;
      case 8: return y + z;
      case 9: return -y + z;
      case 10: return y - z;
      case 11: return -y - z;
      case 12: return x + y;
      case 13: return -x + y;
      case 14: return -y + z;
      default: return -y - z;
    }
  }

  at(x: number, y: number, z: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const p = this.perm;
    const u = Noise3.fade(xf), v = Noise3.fade(yf), w = Noise3.fade(zf);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    const x1 = Noise3.grad(p[AA], xf, yf, zf) + (Noise3.grad(p[BA], xf - 1, yf, zf) - Noise3.grad(p[AA], xf, yf, zf)) * u;
    const x2 = Noise3.grad(p[AB], xf, yf - 1, zf) + (Noise3.grad(p[BB], xf - 1, yf - 1, zf) - Noise3.grad(p[AB], xf, yf - 1, zf)) * u;
    const y1 = x1 + (x2 - x1) * v;
    const x3 = Noise3.grad(p[AA + 1], xf, yf, zf - 1) + (Noise3.grad(p[BA + 1], xf - 1, yf, zf - 1) - Noise3.grad(p[AA + 1], xf, yf, zf - 1)) * u;
    const x4 = Noise3.grad(p[AB + 1], xf, yf - 1, zf - 1) + (Noise3.grad(p[BB + 1], xf - 1, yf - 1, zf - 1) - Noise3.grad(p[AB + 1], xf, yf - 1, zf - 1)) * u;
    const y2 = x3 + (x4 - x3) * v;
    return y1 + (y2 - y1) * w;
  }

  /** Fractal sum, about -1 to 1. */
  fbm(x: number, y: number, z: number, octaves: number): number {
    let amp = 1, sum = 0, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += this.at(x, y, z) * amp;
      norm += amp;
      amp *= 0.5;
      x *= 2.03;
      y *= 2.03;
      z *= 2.03;
    }
    return sum / norm;
  }
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function dataTexture(data: Uint8Array, w: number, h: number, wrap: boolean): DataTexture {
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  t.wrapS = wrap ? RepeatWrapping : ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/**
 * The band, baked over the whole sky: the texel at (u, v) is the direction three's SphereGeometry gives
 * that uv, so the texture wraps without a seam and the poles fall where the band is not.
 */
function galaxyTexture(seed: number): DataTexture {
  const W = 512, H = 256;
  const cloud = new Noise3(seed ^ 0x51a7);
  const dust = new Noise3(seed ^ 0x9e3779b9);
  const knots = new Noise3(seed ^ 0x2545f491);
  const data = new Uint8Array(W * H * 4);
  const cosPhi = new Float32Array(W), sinPhi = new Float32Array(W);
  for (let i = 0; i < W; i++) {
    const phi = ((i + 0.5) / W) * Math.PI * 2;
    cosPhi[i] = Math.cos(phi);
    sinPhi[i] = Math.sin(phi);
  }
  const ax = GALAXY_AXIS.x, ay = GALAXY_AXIS.y, az = GALAXY_AXIS.z;
  const cx = GALAXY_CENTRE.x, cy = GALAXY_CENTRE.y, cz = GALAXY_CENTRE.z;
  for (let j = 0; j < H; j++) {
    const theta = (1 - (j + 0.5) / H) * Math.PI;
    const st = Math.sin(theta), ct = Math.cos(theta);
    for (let i = 0; i < W; i++) {
      const dx = -cosPhi[i] * st, dy = ct, dz = sinPhi[i] * st;
      const t = dx * ax + dy * ay + dz * az;
      const s = dx * cx + dy * cy + dz * cz;
      const band = Math.exp(-((t / 0.2) ** 2));
      const halo = Math.exp(-((t / 0.46) ** 2)) * 0.2;
      const bulge = Math.exp(-(1 - s) / 0.2);
      const c = 0.5 + 0.5 * cloud.fbm(dx * 2.6, dy * 2.6, dz * 2.6, 4);
      const arms = smooth(0.34, 0.72, c);
      const d = smooth(0.02, 0.42, dust.fbm(dx * 5.1 + 3.7, dy * 5.1 - 1.9, dz * 5.1 + 0.4, 3)) * Math.exp(-((t / 0.12) ** 2));
      const k = smooth(0.6, 0.8, knots.fbm(dx * 9.3, dy * 9.3, dz * 9.3, 2)) * band;
      const light = (band * (0.3 + 0.95 * arms) + halo * (0.55 + 0.45 * c)) * (0.5 + 0.85 * bulge) * (1 - 0.82 * d);
      const warm = Math.min(1, bulge * 1.2 + 0.15 * (1 - Math.abs(t)));
      const o = (j * W + i) * 4;
      data[o] = Math.min(255, Math.round(((0.62 + 0.38 * warm) * light + k * 0.55) * 200));
      data[o + 1] = Math.min(255, Math.round(((0.74 + 0.1 * warm) * light + k * 0.16) * 200));
      data[o + 2] = Math.min(255, Math.round(((1.0 - 0.36 * warm) * light + k * 0.3) * 200));
      data[o + 3] = 255;
    }
  }
  return dataTexture(data, W, H, true);
}

/** One nebula: a cloud with an outline the noise draws, drawn out into filaments, with a bright core. */
function nebulaTexture(seed: number, tint: readonly [number, number, number]): DataTexture {
  const S = 96;
  const n = new Noise3(seed);
  const data = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const x = (i + 0.5) / S - 0.5, y = (j + 0.5) / S - 0.5;
      /* The outline is warped, so the cloud is not a disc. */
      const wx = x + 0.2 * n.fbm(x * 2.1, y * 2.1, 0.3, 3);
      const wy = y + 0.2 * n.fbm(x * 2.1 - 4, y * 2.1, 1.7, 3);
      const fall = 1 - smooth(0.12, 0.92, Math.hypot(wx, wy) * 2);
      const body = 0.5 + 0.5 * n.fbm(wx * 3.4, wy * 3.4, 0.37, 4);
      const fil = 1 - Math.abs(n.fbm(wx * 5.5, wy * 5.5, 2.2, 3));
      const a = fall * smooth(0.3, 0.85, body * 0.55 + fil * fil * 0.65) * (0.45 + 0.55 * fil);
      const core = fall * smooth(0.55, 0.95, body) * 0.5;
      const o = (j * S + i) * 4;
      data[o] = Math.min(255, Math.round((tint[0] * a + core) * 255));
      data[o + 1] = Math.min(255, Math.round((tint[1] * a + core) * 255));
      data[o + 2] = Math.min(255, Math.round((tint[2] * a + core) * 255));
      data[o + 3] = 255;
    }
  }
  return dataTexture(data, S, S, false);
}

export class Backdrop {
  readonly group = new Group();
  /** How much of it shows: 0 in the day sky of the ground, 1 out in space. */
  private readonly gain = uniform(0);
  private readonly nebulae: Mesh[] = [];
  private readonly rates: number[] = [];

  constructor(seed: number, radius: number) {
    const rng = new Rng(seed ^ 0x6a09e667);

    const galaxy = new Mesh(
      new SphereGeometry(radius * 0.94, 48, 24),
      additive((m) => {
        m.side = BackSide;
        m.colorNode = texture(galaxyTexture(seed), uv()).rgb.mul(this.gain).mul(0.42);
      }),
    );
    galaxy.frustumCulled = false;
    galaxy.renderOrder = -22;
    this.group.add(galaxy);

    /* Faint stars crowding the plane: the band's own, resolved. */
    const u = new Vector3().copy(GALAXY_CENTRE).addScaledVector(GALAXY_AXIS, -GALAXY_CENTRE.dot(GALAXY_AXIS)).normalize();
    const v = new Vector3().crossVectors(GALAXY_AXIS, u);
    const pos = new Float32Array(BAND_STARS * 3);
    const col = new Float32Array(BAND_STARS * 3);
    const size = new Float32Array(BAND_STARS);
    const d = new Vector3();
    for (let i = 0; i < BAND_STARS; i++) {
      const lon = rng.next() * Math.PI * 2;
      /* Four uniforms make a bell curve wide enough for a band and narrow enough for a lane. */
      const lat = (rng.next() + rng.next() + rng.next() + rng.next() - 2) * 0.87 * BAND_SPREAD;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      d.copy(u).multiplyScalar(Math.cos(lon) * cl).addScaledVector(v, Math.sin(lon) * cl).addScaledVector(GALAXY_AXIS, sl);
      pos[i * 3] = d.x * radius;
      pos[i * 3 + 1] = d.y * radius;
      pos[i * 3 + 2] = d.z * radius;
      const m = rng.next();
      const b = 0.1 + m * m * 0.5;
      const tint = rng.next();
      col[i * 3] = b * (0.86 + 0.14 * tint);
      col[i * 3 + 1] = b * 0.9;
      col[i * 3 + 2] = b * (1 - 0.16 * tint);
      size[i] = 1.2 + m * m * 1.8;
    }
    const starMat = new PointsNodeMaterial();
    starMat.positionNode = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(pos, 3), 'vec3');
    starMat.sizeNode = instancedBufferAttribute<'float'>(new InstancedBufferAttribute(size, 1), 'float');
    starMat.colorNode = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(col, 3), 'vec3')
      .mul(this.gain)
      .mul(float(1).sub(smoothstep(0.18, 0.5, length(uv().sub(0.5)))));
    starMat.sizeAttenuation = false;
    starMat.transparent = true;
    starMat.depthWrite = false;
    starMat.blending = AdditiveBlending;
    starMat.fog = false;
    const stars = new Sprite(starMat);
    stars.count = BAND_STARS;
    stars.frustumCulled = false;
    stars.renderOrder = -20;
    this.group.add(stars);

    /* Nebulae along the plane, each turning on its own axis: a tenth of a degree a second, some one way, some the other. */
    const tints: ReadonlyArray<readonly [number, number, number]> = [
      [0.25, 0.75, 0.95],
      [0.75, 0.35, 0.95],
      [0.95, 0.45, 0.55],
      [0.35, 0.55, 1.0],
      [1.0, 0.7, 0.4],
    ];
    tints.forEach((tint, k) => {
      const lon = (k / tints.length) * Math.PI * 2 + 0.4;
      const lat = (rng.next() - 0.5) * 0.5;
      const cl = Math.cos(lat);
      d.copy(u).multiplyScalar(Math.cos(lon) * cl).addScaledVector(v, Math.sin(lon) * cl).addScaledVector(GALAXY_AXIS, Math.sin(lat));
      const tex = nebulaTexture(seed + k * 977, tint);
      const mesh = new Mesh(
        new PlaneGeometry(1, 1),
        additive((m) => {
          m.colorNode = texture(tex, uv()).rgb.mul(this.gain).mul(0.5);
        }),
      );
      mesh.position.copy(d).multiplyScalar(radius * 0.9);
      mesh.lookAt(0, 0, 0);
      mesh.scale.setScalar(radius * (0.3 + 0.2 * rng.next()));
      mesh.renderOrder = -21;
      this.nebulae.push(mesh);
      this.rates.push((k % 2 === 0 ? 1 : -1) * (0.0018 + 0.0012 * rng.next()));
      this.group.add(mesh);
    });
  }

  /**
   * Per frame: how much air is left at the camera (1 on the ground, 0 in space), how much of a night it
   * is, how much of a blizzard, and the seconds since the last frame.
   */
  update(dt: number, air: number, night: number, storm: number): void {
    /* From the ground only a clear night shows it, and then dimly; above the air nothing is in the way. */
    const ground = night * 0.55 * (1 - storm);
    const gain = ground + (1 - air) * (1 - ground);
    this.gain.value = gain;
    this.group.visible = gain > 0.004;
    for (let k = 0; k < this.nebulae.length; k++) this.nebulae[k].rotateZ(this.rates[k] * dt);
  }
}

function additive(setup: (m: MeshBasicNodeMaterial) => void): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.transparent = true;
  m.depthWrite = false;
  m.blending = AdditiveBlending;
  m.fog = false;
  setup(m);
  return m;
}
