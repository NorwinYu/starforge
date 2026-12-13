import { DoubleSide, InstancedBufferAttribute, Mesh, PlaneGeometry, Sprite, Vector3 } from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { atan, cameraPosition, cameraViewMatrix, dot, float, fract, instancedBufferAttribute, length, mix, mx_fractal_noise_float, normalize, positionView, positionWorld, smoothstep, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Rng } from '../engine/rng';
import { SUN } from './sun';


/** How many flakes the box can hold: a blizzard draws them all, a clear sky a third of them. */
const FLAKES = 12000;
/** The cloud deck sits above the highest ground of the battlefield. */
const CLOUD_HEIGHT = 1500;
const CLOUD_SPAN = 90_000;
/** A flake never covers more than this share of the screen's height, however close it is to the lens. */
const FLAKE_MAX_SCREEN = 0.0125;
/** Flakes fade in between these depths in front of the lens, in metres. */
const FLAKE_NEAR = 2.5;
const FLAKE_FADE = 0.6;

/** How fast the snow drifts, in lengths of the snow box a second: a light fall, and the blizzard's wind. */
const DRIFT_CALM = new Vector3(0.35, -1, 0.18).multiplyScalar(0.05);
const DRIFT_STORM = new Vector3(5.2, -1.8, 2.2).multiplyScalar(0.05);
/** Which way that wind blows, and how many times longer than wide a flake is drawn in it. */
const WIND = DRIFT_STORM.clone().normalize();
const STREAK = 6;

/**
 * What the air carries: a cloud deck and falling snow. Both are drawn entirely on the GPU. A blizzard
 * (sim/weather.ts) thickens and darkens the deck and drives the snow sideways; at night both go dark.
 */
export class Weather {
  readonly clouds: Mesh;
  readonly snow: Sprite;
  /** How much of a blizzard and how much of a night there is, 0 to 1 each. */
  readonly storm = uniform(0);
  readonly night = uniform(0);
  /** How much of an aurora the weather asks for: it is what lights the deck from below at night. */
  readonly aurora = uniform(0);
  /** Where the snow has drifted to, in lengths of the box: kept on the CPU so that a change of wind never makes it jump. */
  private readonly drift = uniform(new Vector3());
  private readonly vel = new Vector3();
  /** How far the snow reaches around the camera, in metres. */
  private readonly box = uniform(60);
  /** The size of one flake, in metres. */
  private readonly flake = uniform(0.06);
  private readonly amount = uniform(0.55);
  /** How much of the cloud deck shows: full from below, a thin veil once the camera is above it. */
  private readonly deck = uniform(1);

  constructor(seed: number) {
    const cloudMat = new MeshBasicNodeMaterial();
    const wp = positionWorld;
    /*
     * From high up the deck is seen whole: its cells grow into weather systems and it reaches as far as
     * the eye can, instead of being a patch of cloud under the camera.
     */
    const high = smoothstep(2e4, 1.6e5, cameraPosition.y);
    const drift = time.mul(mix(float(7), float(60), high));
    const cell = mix(float(1 / 9000), float(1 / 110000), high);
    const wisp = mix(float(1 / 1700), float(1 / 21000), high);
    const base = mx_fractal_noise_float(vec3(wp.x.add(drift).mul(cell), wp.z.mul(cell), time.mul(0.002)), 4, 2.0, 0.55);
    const wisps = mx_fractal_noise_float(vec3(wp.x.add(drift.mul(1.6)).mul(wisp), wp.z.mul(wisp), time.mul(0.004)), 3, 2.0, 0.5);
    const n = base.mul(0.75).add(wisps.mul(0.3));
    /* A blizzard closes the deck up. */
    const cover = smoothstep(mix(float(0.12), float(0.26), high).sub(this.storm.mul(0.3)), mix(float(0.5), float(0.6), high).sub(this.storm.mul(0.15)), n);
    const edge = float(1).sub(smoothstep(0.32, 0.5, length(uv().sub(0.5))));
    /* Seen from below the thick parts are dark bellies and the thin edges glow; from above the deck is white. */
    const above = smoothstep(CLOUD_HEIGHT - 100, CLOUD_HEIGHT + 100, cameraPosition.y);
    const belly = mix(vec3(0.95, 0.96, 0.98), vec3(0.46, 0.52, 0.62), smoothstep(0.25, 0.95, cover));
    const top = mix(vec3(0.78, 0.82, 0.88), vec3(1.0, 1.0, 1.0), smoothstep(0.25, 0.95, cover));
    const toCam = wp.sub(cameraPosition);
    const sunward = dot(normalize(toCam), SUN).mul(0.5).add(0.5);
    const warm = mix(vec3(1.0, 1.0, 1.0), vec3(1.1, 1.0, 0.88), sunward);
    const day = mix(belly, top, above).mul(warm).mul(float(1).sub(this.storm.mul(0.3)));
    /* At night the deck keeps only a cold grey of the starlight, and under an aurora a faint green from below. */
    cloudMat.colorNode = mix(day, mix(vec3(0.045, 0.06, 0.09), vec3(0.05, 0.1, 0.11), this.aurora), this.night);
    /* The deck dissolves into the haze long before its edge, so it never reads as a wall at the horizon. */
    const reach = mix(float(26000), float(4e5), high);
    const haze = float(1).sub(smoothstep(reach.mul(0.2), reach, length(toCam.xz)));
    cloudMat.opacityNode = cover.mul(0.85).mul(edge).mul(haze).mul(this.deck);
    cloudMat.transparent = true;
    cloudMat.depthWrite = false;
    cloudMat.side = DoubleSide;
    cloudMat.fog = false;
    this.clouds = new Mesh(new PlaneGeometry(CLOUD_SPAN, CLOUD_SPAN), cloudMat);
    this.clouds.rotation.x = -Math.PI / 2;
    this.clouds.position.y = CLOUD_HEIGHT;
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 5;

    const rng = new Rng(seed ^ 0x165667b1);
    const seeds = new Float32Array(FLAKES * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng.next();
    /*
     * The seeds have to be handed over as an InstancedBufferAttribute. Given a bare array, three's
     * instancedBufferAttribute() drops the instanced flag (only its matrix branches keep it), so the
     * four corners of the sprite quad each read a different seed and every flake is drawn as a quad
     * stretched across the whole snow box.
     */
    const seedAttribute = new InstancedBufferAttribute(seeds, 3);
    const snowMat = new PointsNodeMaterial();
    const moved = fract(instancedBufferAttribute<'vec3'>(seedAttribute, 'vec3').add(this.drift));
    snowMat.positionNode = cameraPosition.add(moved.sub(0.5).mul(this.box));
    /*
     * A point sprite is as many pixels wide as its size times half the canvas height over its depth in
     * front of the lens, so a flake at the lens fills the screen and one behind it is flipped across the
     * whole view. Both are stopped here: the size is capped at what a flake has FLAKE_NEAR metres out,
     * and flakes fade in between FLAKE_FADE and FLAKE_NEAR metres of depth.
     */
    const depth = positionView.z.negate();
    /*
     * In a blizzard a flake is drawn as a streak along the wind: the quad itself is turned to the wind as
     * the lens sees it and stretched along it, so that a streak shades only the pixels it covers.
     */
    const wind = normalize(cameraViewMatrix.mul(vec4(WIND.x, WIND.y, WIND.z, 0)).xy.add(vec2(1e-4, 0)));
    const long = float(1).add(this.storm.mul(STREAK - 1));
    const size = this.flake.min(depth.max(0).mul(FLAKE_MAX_SCREEN));
    snowMat.sizeNode = vec2(size.mul(long), size.mul(float(1).sub(this.storm.mul(0.3))));
    snowMat.rotationNode = atan(wind.y, wind.x);
    snowMat.sizeAttenuation = true;
    snowMat.colorNode = mix(vec3(0.95, 0.97, 1), vec3(0.3, 0.38, 0.42), this.night);
    /* A soft ellipse rather than the hard quad the sprite would otherwise give: a disc in a calm sky. */
    const soft = float(1).sub(smoothstep(0.5, 1, length(uv().sub(0.5)).mul(2)));
    snowMat.opacityNode = this.amount.add(this.storm.mul(0.4)).mul(smoothstep(FLAKE_FADE, FLAKE_NEAR, depth)).mul(soft);
    snowMat.transparent = true;
    snowMat.depthWrite = false;
    snowMat.fog = false;
    this.snow = new Sprite(snowMat);
    this.snow.count = FLAKES;
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 6;
  }

  /** Per frame: where the camera is looking, how far away it is and how high it has climbed. */
  update(focus: Vector3, dist: number, altitude: number, dt: number): void {
    const storm = this.storm.value;
    const d = this.drift.value;
    d.addScaledVector(this.vel.copy(DRIFT_CALM).lerp(DRIFT_STORM, storm), dt);
    d.set(d.x - Math.floor(d.x), d.y - Math.floor(d.y), d.z - Math.floor(d.z));
    /* The deck spreads to cover what a camera that high can see. */
    const span = 1 + Math.min(7, Math.max(0, (altitude - 2e4) / 4e4));
    this.clouds.scale.set(span, span, 1);
    this.clouds.position.set(focus.x, CLOUD_HEIGHT, focus.z);
    /* Flakes grow with the view so that the fall is visible from the command camera as well as on foot. */
    /* In a blizzard the same flakes are packed closer round the lens: the fall is thicker. */
    this.box.value = (30 + dist * 0.25) * (1 - 0.4 * storm);
    this.flake.value = (0.03 + dist * 0.0011) * (1 + 0.5 * storm);
    /* A blizzard fills the box; a clear sky draws a third of it. */
    this.snow.count = Math.round(FLAKES * (0.3 + 0.7 * storm));
    this.snow.visible = altitude < 2500;
    /* Above the deck the clouds must not hide the battlefield: they thin to a veil. */
    this.deck.value = altitude > 2e4 ? 0.9 : Math.min(1, Math.max(0.12, 1 - (altitude - CLOUD_HEIGHT + 300) / 900));
  }
}
