import {
  AdditiveBlending,
  BackSide,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RGBAFormat,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  UnsignedByteType,
  Vector3,
} from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import type { N } from './tsl';
import {
  abs,
  cameraPosition,
  clamp,
  dot,
  float,
  instancedBufferAttribute,
  length,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalize,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { Rng } from '../engine/rng';
import { Backdrop } from './backdrop';
import { SUN, sunDir } from './sun';

/**
 * The far layer is drawn at 1/10 000 scale by a second camera that looks the same way. Uniform scaling
 * keeps every angle, so the gas giant hangs in the sky at any zoom, and the near layer keeps full
 * precision for the ground and the units (docs/03 §4.1).
 */
export const FAR_SCALE = 1e-4;
/** The planet the battlefield sits on, in metres. */
export const PLANET_RADIUS = 2.0e6;
/** Below this height the plain around the battlefield hides the planet; above it the planet shows. */
export const PLANET_FROM = 5000;
const STAR_COUNT = 2600;
/** Far enough that the stars do not slide when the camera moves from the ground to orbit. */
const STAR_RADIUS = 1e7;
/** Which way the gas giant hangs in the sky, from anywhere near the planet. */
export const GIANT_DIR = new Vector3(-0.45, 0.21, 0.79).normalize();

function glowTexture(): DataTexture {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const d = Math.hypot((i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5) * 2;
      const o = (j * n + i) * 4;
      data[o] = 255;
      data[o + 1] = 232;
      data[o + 2] = 200;
      data[o + 3] = Math.round(Math.pow(Math.max(0, 1 - d), 2.4) * 255);
    }
  }
  const t = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A body lit by the star: the far layer has no lights, so the shading is written out. */
const lit = (strength: number) => pow(max(dot(normalize(normalWorld), SUN), 0), 0.85).mul(strength).add(0.035);

/**
 * A body seen through the air: the air scatters the star's light over it, so it fades towards the colour of
 * the sky. `haze` is how much air is left (1 on the ground, 0 in space).
 */
const THROUGH_AIR = vec3(0.24, 0.34, 0.48);

function giantMaterial(radius: number, haze: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const p = positionLocal.div(radius);
  const swirl = mx_noise_float(vec3(p.x.mul(3), p.y.mul(9), p.z.mul(3)));
  const bands = sin(p.y.mul(26).add(swirl.mul(2.2))).mul(0.5).add(0.5);
  const fine = sin(p.y.mul(71).add(swirl.mul(5))).mul(0.5).add(0.5);
  /* Deep rust and slate bands, so it reads as a world and not as a white disc. */
  const body = mix(vec3(0.2, 0.11, 0.08), vec3(0.8, 0.47, 0.27), bands)
    .mul(float(0.72).add(fine.mul(0.28)))
    .mul(lit(0.9));
  m.colorNode = mix(body, THROUGH_AIR, haze.mul(0.2));
  /* Drawn after the air dome, which would otherwise hide it: the planet hangs in the sky even from the ground. */
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  return m;
}

function ringMaterial(inner: number, width: number, haze: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const t = positionLocal.length().sub(inner).div(width);
  const bands = sin(t.mul(46)).mul(0.3).add(sin(t.mul(131)).mul(0.2)).add(0.5);
  const gap = smoothstep(0.42, 0.46, t).mul(float(1).sub(smoothstep(0.52, 0.56, t)));
  const ends = smoothstep(0, 0.04, t).mul(float(1).sub(smoothstep(0.9, 1, t)));
  m.colorNode = mix(mix(vec3(0.4, 0.36, 0.32), vec3(0.78, 0.72, 0.64), bands), THROUGH_AIR, haze.mul(0.3));
  m.opacityNode = bands.mul(0.62).mul(float(1).sub(gap)).mul(ends).mul(float(1).sub(haze.mul(0.2)));
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.side = DoubleSide;
  return m;
}

function moonMaterial(radius: number, tint: [number, number, number], haze: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const p = positionLocal.div(radius);
  const n1 = mx_fractal_noise_float(p.mul(2.4), 4, 2.0, 0.5);
  const n2 = mx_noise_float(p.mul(9));
  const shade = smoothstep(-0.35, 0.45, n1).mul(0.6).add(0.4).mul(float(0.9).add(n2.mul(0.1)));
  m.colorNode = mix(vec3(tint[0], tint[1], tint[2]).mul(shade).mul(lit(0.95)), THROUGH_AIR, haze.mul(0.45));
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  return m;
}

function planetMaterial(radius: number): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const p = positionLocal.div(radius);
  /* Fine enough that a few hundred kilometres of it shows structure from orbit. */
  const land = mx_fractal_noise_float(p.mul(9), 6, 2.0, 0.55);
  const detail = mx_noise_float(p.mul(40));
  /* Snow and ice over most of it, bare rock where the noise dips; the battlefield sits on a snow cap. */
  const snow = max(smoothstep(-0.16, 0.16, land.add(detail.mul(0.1))), smoothstep(0.9, 0.99, p.y));
  const ice = mix(vec3(0.55, 0.68, 0.8), vec3(0.93, 0.95, 0.98), smoothstep(0.05, 0.55, land));
  /* Cloud bands, seen from above. */
  const bands = mx_fractal_noise_float(vec3(p.x.mul(7), p.y.mul(22), p.z.mul(7)), 4, 2.0, 0.5);
  const cloud = smoothstep(0.08, 0.5, bands).mul(0.75);
  m.colorNode = mix(mix(vec3(0.19, 0.2, 0.23), ice, snow), vec3(0.97, 0.98, 1), cloud).mul(lit(0.95));
  return m;
}

function shellMaterial(): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const n = normalize(normalWorld);
  const v = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(abs(dot(n, v))), 2.0);
  m.colorNode = vec3(0.42, 0.62, 0.95).mul(max(dot(n, SUN), 0).mul(0.8).add(0.2));
  /* A broad glow that thins out from the limb, and a bright line on the limb itself. */
  m.opacityNode = clamp(rim.mul(0.8).add(pow(rim, 6).mul(0.7)), 0, 1);
  m.transparent = true;
  m.depthWrite = false;
  m.side = DoubleSide;
  m.blending = AdditiveBlending;
  return m;
}

/**
 * Everything beyond the battlefield: the star and its glare, the gas giant with its ring, two moons,
 * the planet below, the stars, and the air itself, which follows the camera and thins out with height.
 */
export class Sky {
  readonly group = new Group();
  readonly planet = new Group();
  /** The stars, kept apart so that they can be left out of the environment capture. */
  readonly stars: Sprite;
  /** How much air is left at the camera's height, 1 on the ground and 0 in space. */
  readonly airDensity = uniform(1);
  /** How much of a blizzard and how much of a night there is, 0 to 1 each (sim/weather.ts). */
  readonly storm = uniform(0);
  readonly night = uniform(0);
  private readonly sunMat: MeshBasicMaterial;
  private readonly glareMat: SpriteMaterial;
  private readonly star: Mesh;
  private readonly glare: Sprite;
  /** Out in deep space, far from the planet: it is not drawn at all. */
  deep = false;
  private readonly air: Mesh;
  /** The warm band low in the sky while the star stands on the horizon. */
  private readonly band: Mesh;
  /** The blizzard's lid: drawn over the giant and the moons, which the thin air of a clear day lets through. */
  private readonly lid: Mesh;
  /** What lies behind the stars: the galaxy, the faint stars of its band and its nebulae (docs/04 §14). */
  readonly backdrop: Backdrop;

  constructor(seed: number) {
    const s = FAR_SCALE;
    const rng = new Rng(seed ^ 0x27d4eb2f);

    /* Stars: instanced sprites, because WebGPU draws points one pixel wide. */
    const pos = new Float32Array(STAR_COUNT * 3);
    const col = new Float32Array(STAR_COUNT * 3);
    const size = new Float32Array(STAR_COUNT);
    for (let i = 0; i < STAR_COUNT; i++) {
      const u = rng.next() * 2 - 1;
      const a = rng.next() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * r * STAR_RADIUS;
      pos[i * 3 + 1] = u * STAR_RADIUS;
      pos[i * 3 + 2] = Math.sin(a) * r * STAR_RADIUS;
      const m = rng.next();
      const b = 0.22 + m * m * m * 0.78;
      const tint = rng.next();
      col[i * 3] = b * (0.84 + 0.16 * tint);
      col[i * 3 + 1] = b * 0.9;
      col[i * 3 + 2] = b * (1 - 0.14 * tint);
      size[i] = 1.8 + m * m * 3.4;
    }
    /* Given bare arrays, instancedBufferAttribute() drops the instanced flag: see weather.ts. */
    const starMat = new PointsNodeMaterial();
    starMat.positionNode = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(pos, 3), 'vec3');
    starMat.sizeNode = instancedBufferAttribute<'float'>(new InstancedBufferAttribute(size, 1), 'float');
    /* Through the day sky of the ground they are only a hint; above the air they are all there is. */
    starMat.colorNode = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(col, 3), 'vec3')
      .mul(mix(mix(float(1), float(0.3), this.airDensity), float(1), this.night))
      .mul(float(1).sub(this.storm.mul(this.airDensity)))
      .mul(float(1).sub(smoothstep(0.18, 0.5, length(uv().sub(0.5)))));
    starMat.sizeAttenuation = false;
    starMat.transparent = true;
    starMat.depthWrite = false;
    starMat.blending = AdditiveBlending;
    starMat.fog = false;
    const stars = new Sprite(starMat);
    stars.count = STAR_COUNT;
    stars.frustumCulled = false;
    stars.renderOrder = -20;
    this.stars = stars;
    this.group.add(stars);

    /* The star and its glare. */
    /* The world moves them round the sky as the day turns; under the horizon they fade out. */
    this.sunMat = new MeshBasicMaterial({ color: 0xfff4e0, fog: false, transparent: true });
    const star = new Mesh(new SphereGeometry(1e9 * s, 24, 16), this.sunMat);
    star.position.copy(sunDir).multiplyScalar(1.5e11 * s);
    this.star = star;
    this.group.add(star);
    this.glareMat = new SpriteMaterial({ map: glowTexture(), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    const glare = new Sprite(this.glareMat);
    glare.position.copy(star.position);
    glare.scale.setScalar(1.5e7);
    glare.renderOrder = -19;
    this.glare = glare;
    this.group.add(glare);

    /* The gas giant and its ring: the biggest thing in the sky, and the game's scale reference. */
    const giantR = 1.05e8 * s;
    const giant = new Group();
    const giantBody = new Mesh(new SphereGeometry(giantR, 64, 48), giantMaterial(giantR, this.airDensity));
    giantBody.renderOrder = -6;
    giant.add(giantBody);
    const ring = new Mesh(new RingGeometry(giantR * 1.3, giantR * 2.05, 128, 1), ringMaterial(giantR * 1.3, giantR * 0.75, this.airDensity));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = -5;
    giant.add(ring);
    /* Low enough in the sky to be seen from the ground with an ordinary camera. */
    giant.position.copy(GIANT_DIR).multiplyScalar(6e8 * s);
    giant.rotation.set(0.35, 0.6, 0.22);
    this.group.add(giant);

    const moonA = new Mesh(new SphereGeometry(1.2e6 * s, 32, 24), moonMaterial(1.2e6 * s, [0.62, 0.66, 0.72], this.airDensity));
    moonA.renderOrder = -6;
    moonA.position.set(0.3 * 4e7 * s, 0.5 * 4e7 * s, 0.8 * 4e7 * s);
    this.group.add(moonA);
    const moonB = new Mesh(new SphereGeometry(4.5e5 * s, 24, 16), moonMaterial(4.5e5 * s, [0.78, 0.7, 0.62], this.airDensity));
    moonB.renderOrder = -6;
    moonB.position.set(-0.7 * 9e7 * s, 0.25 * 9e7 * s, -0.5 * 9e7 * s);
    this.group.add(moonB);

    /* The planet below. Its top is the plain the battlefield stands on. */
    const r = PLANET_RADIUS * s;
    const body = new Mesh(new SphereGeometry(r, 128, 96), planetMaterial(r));
    body.position.set(0, -r - 2 * s, 0);
    this.planet.add(body);
    const shell = new Mesh(new SphereGeometry(r * 1.035, 96, 64), shellMaterial());
    shell.position.copy(body.position);
    this.planet.add(shell);
    this.group.add(this.planet);

    /* The air: a dome that follows the camera. Below the horizon it is haze; above it, sky. */
    const airMat = new MeshBasicNodeMaterial();
    airMat.side = BackSide;
    airMat.depthTest = false;
    airMat.depthWrite = false;
    airMat.transparent = true;
    airMat.fog = false;
    const dir = normalize(positionLocal);
    const up = max(dir.y, 0);
    const toSun = max(dot(dir, SUN), 0);
    const horizon = vec3(0.46, 0.57, 0.72);
    /* A thin air: pale at the horizon, and overhead dark enough for the giant and the stars to show through. */
    const skyColor = mix(horizon, vec3(0.015, 0.045, 0.13), pow(up, 0.5));
    const glow = pow(toSun, 6).mul(0.3).add(pow(toSun, 48).mul(0.9));
    const below = float(1).sub(smoothstep(-0.12, 0.02, dir.y));
    const day = mix(skyColor.add(vec3(1, 0.8, 0.6).mul(glow)), horizon.mul(0.85), below);
    /* A blizzard is a low grey lid over everything; the night sky is deep blue, dark enough for every star. */
    const overcast = mix(vec3(0.6, 0.64, 0.7), vec3(0.42, 0.46, 0.52), up);
    const nightSky = mix(vec3(0.05, 0.08, 0.13), vec3(0.004, 0.008, 0.022), pow(up, 0.6));
    airMat.colorNode = mix(mix(day, overcast, this.storm), nightSky, this.night);
    const thin = mix(float(0.46), float(0.2), this.night);
    airMat.opacityNode = this.airDensity.mul(mix(mix(float(0.97), thin, smoothstep(0.02, 0.5, up)), float(1), this.storm));
    this.air = new Mesh(new SphereGeometry(1e6, 48, 24), airMat);
    this.air.frustumCulled = false;
    this.air.renderOrder = -10;
    this.group.add(this.air);

    /*
     * With the star on the horizon its light comes through the long air red: a warm band low in the sky
     * on the star's side, which stays while the sky above it darkens. It is a dome of its own, drawn only
     * while the star stands near the horizon: shading it at every other hour would cost a whole screen
     * of pixels for nothing.
     */
    const bandMat = new MeshBasicNodeMaterial();
    bandMat.side = BackSide;
    bandMat.depthTest = false;
    bandMat.depthWrite = false;
    bandMat.transparent = true;
    bandMat.fog = false;
    bandMat.blending = AdditiveBlending;
    bandMat.colorNode = vec3(1.0, 0.45, 0.18)
      .mul(pow(toSun, 4).mul(0.9).add(0.22))
      .mul(float(1).sub(smoothstep(0, 0.3, abs(SUN.y.sub(0.04)))))
      .mul(float(1).sub(smoothstep(0.03, 0.42, up)))
      .mul(this.airDensity)
      .mul(float(1).sub(this.storm));
    this.band = new Mesh(this.air.geometry, bandMat);
    this.band.frustumCulled = false;
    this.band.renderOrder = -9;
    this.group.add(this.band);

    const lidMat = new MeshBasicNodeMaterial();
    lidMat.side = BackSide;
    lidMat.depthTest = false;
    lidMat.depthWrite = false;
    lidMat.transparent = true;
    lidMat.fog = false;
    lidMat.colorNode = overcast;
    lidMat.opacityNode = this.airDensity.mul(this.storm).mul(0.96);
    this.lid = new Mesh(this.air.geometry, lidMat);
    this.lid.frustumCulled = false;
    this.lid.renderOrder = -4;
    this.group.add(this.lid);

    this.backdrop = new Backdrop(seed, STAR_RADIUS);
    this.group.add(this.backdrop.group);
  }

  /** The colour of the haze at the horizon; the near layer's fog is kept in step with it. */
  static readonly HAZE = new Color(0.46, 0.57, 0.72);
  /** The haze at the horizon while the star stands on it. */
  static readonly HAZE_DUSK = new Color(1.0, 0.5, 0.26);

  /** Per frame: the camera's height above the ground in metres, and the camera of the far layer. */
  update(altitude: number, farCam: PerspectiveCamera, dt = 0): void {
    this.air.position.copy(farCam.position);
    /* Half the air is gone about five kilometres up, and all of it well before orbit. */
    this.airDensity.value = Math.exp(-Math.max(0, altitude) / 7000);
    this.air.visible = this.airDensity.value > 0.004;
    this.lid.position.copy(farCam.position);
    this.lid.visible = this.air.visible && this.storm.value > 0.004;
    this.band.position.copy(farCam.position);
    const off = Math.abs(sunDir.y - 0.04) / 0.3;
    this.band.visible = this.air.visible && off < 1;
    this.planet.visible = !this.deep && altitude > PLANET_FROM;
    /* Above the air the star is never faded out: under the horizon the planet itself hides it. */
    const hidden = this.night.value * this.airDensity.value;
    this.star.position.copy(sunDir).multiplyScalar(1.5e11 * FAR_SCALE);
    this.glare.position.copy(this.star.position);
    this.sunMat.opacity = 1 - hidden;
    this.glareMat.opacity = 1 - hidden;
    this.backdrop.update(dt, this.airDensity.value, this.night.value, this.storm.value);
  }
}
