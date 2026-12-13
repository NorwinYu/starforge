import { CylinderGeometry, DoubleSide, Group, Mesh, TorusGeometry } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, cameraPosition, dot, float, fract, max, mix, normalWorld, normalize, positionLocal, positionWorld, pow, smoothstep, vec3 } from 'three/tsl';
import { addLight } from './blend';
import { SUN } from './sun';
import type { N } from './tsl';

/**
 * The vein wells: spires that draw power out of the crust, standing far beyond the battlefield. They are
 * the first thing that says the planet is inhabited and that someone built at a scale the player has not
 * reached yet (docs/00 §4). Drawn unlit and without fog: at seven kilometres the fog would swallow them,
 * and a silhouette with lights on it reads better than a shaded model ever could. A blizzard still
 * hides them: they fade into its grey as far as the storm has the sky (sim/weather.ts).
 */

const HAZE = vec3(0.46, 0.57, 0.72);
const ENERGY = vec3(0.36, 0.84, 1.0);
/** What the light of a well turns to once the main well is lit: the amber of the tide. */
const AMBER = vec3(1.0, 0.7, 0.28);
/** The grey of a blizzard, the near layer's fog in a storm (world.ts HAZE_STORM). */
const STORM = vec3(0.7, 0.74, 0.8);

interface WellSpec {
  /** Metres from the centre of the battlefield. */
  distance: number;
  /** Compass direction, radians: 0 is +Z, positive towards +X. */
  bearing: number;
  height: number;
  /** Radius of the foot, metres. */
  foot: number;
}

/* The nearest stands under the gas giant; the others show that the network is planetary. */
const WELLS: WellSpec[] = [
  { distance: 7000, bearing: -0.52, height: 2400, foot: 260 },
  { distance: 12500, bearing: 1.9, height: 3000, foot: 300 },
  { distance: 17000, bearing: -2.2, height: 3600, foot: 340 },
];

function spireMaterial(height: number, glow: N, veil: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.fog = false;
  const t = positionLocal.y.div(height).add(0.5);
  const lit = max(dot(normalize(normalWorld), SUN), 0);
  const body = mix(vec3(0.012, 0.018, 0.03), vec3(0.09, 0.11, 0.15), lit.mul(0.8));
  /* Rings of light up the shaft, and a crown at the top where the beam leaves. */
  const rings = smoothstep(0.86, 1, fract(t.mul(16)));
  const crown = smoothstep(0.965, 1, t);
  m.colorNode = mix(mix(body, HAZE, float(0.22)).add(mix(ENERGY, AMBER, glow).mul(rings.mul(1.1).add(crown.mul(2.4)))), STORM, veil);
  return m;
}

function beamMaterial(height: number, glow: N, veil: N): MeshBasicNodeMaterial {
  const m = addLight(new MeshBasicNodeMaterial({ side: DoubleSide }));
  m.fog = false;
  /* Brightest where the cylinder faces the camera, so the beam has a soft edge instead of a hard one. */
  const facing = abs(dot(normalize(normalWorld), normalize(cameraPosition.sub(positionWorld))));
  const t = positionLocal.y.div(height).add(0.5);
  m.colorNode = mix(ENERGY, AMBER, glow).mul(mix(float(2.4), float(1.1), t)).mul(pow(facing, 1.7)).mul(mix(float(0.9), float(0.35), t)).mul(float(1).sub(veil));
  return m;
}

function ringMaterial(glow: N, veil: N): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.fog = false;
  m.colorNode = mix(mix(ENERGY, AMBER, glow).mul(1.6), STORM, veil);
  return m;
}

/**
 * `groundY` is the height of the plain the wells stand on; `glow` is 0 while the main well is dark and 1
 * once it is lit; `veil` is how much of them a blizzard hides, 0 to 1.
 */
export function buildLandmarks(groundY: number, glow: N, veil: N): Group {
  const group = new Group();
  for (const w of WELLS) {
    const well = new Group();
    well.position.set(Math.sin(w.bearing) * w.distance, groundY, Math.cos(w.bearing) * w.distance);
    /* Six flat faces: the geometry is split and its normals rebuilt, so each face is lit as one plate. */
    const spireGeometry = new CylinderGeometry(w.foot * 0.16, w.foot, w.height, 6, 1).toNonIndexed();
    spireGeometry.computeVertexNormals();
    const spire = new Mesh(spireGeometry, spireMaterial(w.height, glow, veil));
    spire.position.y = w.height / 2;
    well.add(spire);
    /* Two hoops that hold the beam: they give the shaft a readable shape from far away. */
    for (const [at, scale] of [[0.62, 1.5], [0.86, 1.1]] as const) {
      const radius = w.foot * scale * (1 - at * 0.84);
      const hoop = new Mesh(new TorusGeometry(radius, radius * 0.035, 6, 48), ringMaterial(glow, veil));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = w.height * at;
      well.add(hoop);
    }
    const beamHeight = w.height * 16;
    const beam = new Mesh(new CylinderGeometry(w.foot * 0.07, w.foot * 0.1, beamHeight, 10, 1, true), beamMaterial(beamHeight, glow, veil));
    beam.position.y = w.height + beamHeight / 2 - w.height * 0.04;
    well.add(beam);
    group.add(well);
  }
  return group;
}
