import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, Vector3 } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { cos, float, mix, mx_noise_float, positionGeometry, pow, sin, smoothstep, time, uniform, vec3 } from 'three/tsl';
import { SUN_DIR } from './sun';

const RIBBONS = 3;
const SEGMENTS = 192;
/** How far away the curtains hang, and between what heights, in metres. */
const RADIUS = 24_000;
const BASE = 6_500;
const HEIGHT = 9_000;
/** How much of the sky they span, in radians, centred on the side away from where the star stands at noon. */
const SPAN = 1.7;

/**
 * The aurora of the long night (sim/weather.ts): three curtains of light hung low over one side of the
 * sky, rippling and slowly drifting. One mesh: each vertex carries only where it is along its curtain,
 * how high up it, and which curtain, and the shape is worked out on the GPU.
 */
export class Aurora {
  readonly mesh: Mesh;
  readonly night = uniform(0);

  constructor() {
    const pos = new Float32Array(RIBBONS * (SEGMENTS + 1) * 2 * 3);
    const index: number[] = [];
    let n = 0;
    for (let k = 0; k < RIBBONS; k++) {
      const first = n;
      for (let i = 0; i <= SEGMENTS; i++) {
        for (const v of [0, 1]) {
          pos[n * 3] = i / SEGMENTS;
          pos[n * 3 + 1] = v;
          pos[n * 3 + 2] = k;
          n++;
        }
      }
      for (let i = 0; i < SEGMENTS; i++) {
        const a = first + i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setIndex(index);

    const u = positionGeometry.x;
    const v = positionGeometry.y;
    const k = positionGeometry.z;
    const t = time;
    const centre = Math.atan2(-SUN_DIR.z, -SUN_DIR.x);
    /* Each curtain is a slow wave across the sky, at its own distance and in its own place along it. */
    const angle = float(centre - SPAN / 2).add(k.mul(0.22)).add(u.mul(SPAN - 0.4));
    const sway = sin(u.mul(7).add(k.mul(2.1)).add(t.mul(0.025))).mul(0.12).add(sin(u.mul(17).sub(t.mul(0.04))).mul(0.04));
    const r = float(RADIUS).mul(float(1).add(k.mul(0.18)).add(sway));
    const tall = float(HEIGHT).mul(float(0.7).add(mx_noise_float(vec3(u.mul(6), k, t.mul(0.02))).mul(0.3)));
    const m = new MeshBasicNodeMaterial();
    m.positionNode = vec3(cos(angle).mul(r), float(BASE).add(k.mul(900)).add(v.mul(tall)), sin(angle).mul(r));
    /* Fine vertical rays that crawl along the curtain, under slower folds of brightness. */
    const rays = smoothstep(-0.3, 0.9, mx_noise_float(vec3(u.mul(140).add(k.mul(31)), k.mul(3), t.mul(0.18))));
    const folds = sin(u.mul(9).add(k.mul(1.7)).add(t.mul(0.21))).mul(0.35).add(0.65);
    const edge = smoothstep(0, 0.05, v).mul(pow(float(1).sub(v), 1.4));
    const ends = smoothstep(0, 0.12, u).mul(smoothstep(1, 0.88, u));
    const colour = mix(vec3(0.18, 1.0, 0.55), vec3(0.62, 0.28, 1.0), smoothstep(0.35, 0.95, v));
    m.colorNode = colour.mul(rays.mul(0.75).add(0.25)).mul(folds).mul(edge).mul(ends).mul(this.night).mul(1.3);
    m.transparent = true;
    m.depthWrite = false;
    m.blending = AdditiveBlending;
    m.side = DoubleSide;
    m.fog = false;
    this.mesh = new Mesh(geo, m);
    this.mesh.frustumCulled = false;
    /* Before the clouds, so that the deck covers what is behind it. */
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  /** Per frame: the curtains hang round the point the camera looks at, and only while the weather asks for them. */
  update(focus: Vector3, amount: number, altitude: number): void {
    this.night.value = amount;
    this.mesh.visible = amount > 0.01 && altitude < 2e4;
    this.mesh.position.set(focus.x, 0, focus.z);
  }
}
