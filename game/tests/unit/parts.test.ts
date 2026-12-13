// @ts-expect-error there are no node types in this project; the test only needs readFileSync
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, UNIT_DEFS, UNIT_MECH, UNIT_TANK } from '../../src/sim/defs';
import type { Sim } from '../../src/sim/sim';
import { Terrain } from '../../src/sim/terrain';
import { type ModelGeometry, mergeModel } from '../../src/render/models';
import { Motion } from '../../src/render/motion';

const HALF = MAP_SIZE / 2;
const DT = 1 / 60;
const terrain = new Terrain(5);

async function load(name: string): Promise<ModelGeometry> {
  const buf: Uint8Array = readFileSync(new URL(`../../public/assets/units/${name}.glb`, import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '');
  return mergeModel(gltf.scene);
}

/** joint `p` as (pivot y, kind, parent, phase, swing or slide, bend). */
const joint = (m: ModelGeometry, p: number) => {
  const j = m.joints!;
  return { y: j[p * 8 + 1], kind: j[p * 8 + 3], parent: j[p * 8 + 4], phase: j[p * 8 + 5], swing: j[p * 8 + 6], bend: j[p * 8 + 7] };
};

/** How many vertices each part owns, across the three geometries (params.w = slot + 32 × part). */
function vertsPerPart(m: ModelGeometry): number[] {
  const out: number[] = [];
  for (const g of [m.opaque, m.emissive, m.glass]) {
    const prm = g?.getAttribute('params');
    if (!prm) continue;
    for (let i = 0; i < prm.count; i++) {
      const part = Math.floor(prm.getW(i) / 32);
      out[part] = (out[part] ?? 0) + 1;
    }
  }
  return out;
}

describe('moving parts', () => {
  it('reads a turret with its gun rail riding on it', async () => {
    const tank = await load('tank');
    expect(tank.joints!.length).toBe(3 * 8);
    expect(joint(tank, 1)).toMatchObject({ kind: 1, parent: 0 });
    expect(joint(tank, 2)).toMatchObject({ kind: 2, parent: 1 });
    expect(joint(tank, 2).swing).toBeCloseTo(0.5, 5);
    expect(tank.reach).toBe(0);
    const verts = vertsPerPart(tank);
    expect(verts.length).toBe(3);
    for (const n of verts) expect(n).toBeGreaterThan(50);
  });

  it('reads four legs that step in diagonal pairs, and how far a foot travels', async () => {
    const mech = await load('mech');
    const legs = [1, 2, 3, 4, 5].map((p) => joint(mech, p)).filter((j) => j.kind === 3);
    expect(legs.length).toBe(4);
    const phases = legs.map((l) => l.phase).sort();
    expect(phases).toEqual([0, 0, Math.PI, Math.PI].map((v) => Math.fround(v)));
    expect(mech.reach).toBeCloseTo(legs[0].y * legs[0].swing, 4);
    expect(mech.reach).toBeGreaterThan(1);
  });

  it('hangs each shin from its thigh', async () => {
    const lm = await load('lightmech');
    const n = lm.joints!.length / 8;
    let shins = 0;
    for (let p = 1; p < n; p++) {
      const j = joint(lm, p);
      if (j.kind !== 4) continue;
      shins++;
      expect(joint(lm, j.parent).kind).toBe(3);
      expect(j.parent).toBeLessThan(p);
    }
    expect(shins).toBe(2);
    for (const v of vertsPerPart(lm)) expect(v).toBeGreaterThan(50);
  });

  it('leaves a model without parts rigid', async () => {
    const soldier = await load('soldier');
    expect(soldier.joints).toBeNull();
    expect(vertsPerPart(soldier).length).toBe(1);
  });
});

/** Two units: slot 0 the one posed, slot 1 something to aim at. */
function fakeSim(kind: number): Sim {
  const sim = {
    uKind: new Uint8Array([kind, kind]),
    uX: new Float32Array([HALF, HALF + 50]),
    uZ: new Float32Array([HALF, HALF]),
    uHeading: new Float32Array([0, 0]),
    uHp: new Float32Array([UNIT_DEFS[kind].hp, UNIT_DEFS[kind].hp]),
    uAlt: new Float32Array([0, 0]),
    uTarget: new Int32Array([-1, -1]),
    targetX: (t: number) => sim.uX[t],
    targetZ: (t: number) => sim.uZ[t],
  };
  return sim as unknown as Sim;
}

describe('part pose', () => {
  it('swings the turret round to its target at a steady rate, and kicks the gun back when it fires', () => {
    const sim = fakeSim(UNIT_TANK);
    const motion = new Motion(terrain);
    const m = new Float32Array(16);
    const pose = new Float32Array(4);
    const ground = terrain.heightAt(HALF, HALF);
    const frame = (t: number) => {
      motion.begin(t, DT);
      motion.place(sim, 0, ground, m, 0, 0, 0);
      motion.pose(sim, 0, pose, 0);
    };
    frame(0);
    sim.uTarget[0] = 1;
    frame(DT);
    expect(pose[0]).toBeCloseTo(2.2 * DT, 4);
    for (let f = 2; f < 30; f++) frame(f * DT);
    expect(pose[0]).toBeGreaterThan(0.9);
    expect(pose[0]).toBeLessThan(1.2);
    for (let f = 30; f < 90; f++) frame(f * DT);
    /* The target is due +x of a hull facing +z: a quarter turn. */
    expect(pose[0]).toBeCloseTo(Math.PI / 2, 3);
    expect(pose[1]).toBe(0);
    motion.fired(0);
    frame(90 * DT);
    expect(pose[1]).toBeGreaterThan(0.8);
    for (let f = 91; f < 150; f++) frame(f * DT);
    expect(pose[1]).toBeLessThan(0.01);
    /* With nothing to shoot at, a parked crew looks about but not behind itself. */
    sim.uTarget[0] = -1;
    for (let f = 150; f < 600; f++) {
      frame(f * DT);
      if (f > 300) expect(Math.abs(pose[0])).toBeLessThan(0.55);
    }
  });

  it('turns the legs one stride per reach of ground, so a planted foot does not slide', () => {
    const sim = fakeSim(UNIT_MECH);
    const motion = new Motion(terrain);
    const reach = 2.1;
    motion.setReach(UNIT_MECH, reach);
    const m = new Float32Array(16);
    const pose = new Float32Array(4);
    const speed = UNIT_DEFS[UNIT_MECH].speed;
    let t = 0;
    const frame = () => {
      const ground = terrain.heightAt(sim.uX[0], sim.uZ[0]);
      motion.begin(t, DT);
      motion.place(sim, 0, ground, m, 0, sim.uX[0] - HALF, sim.uZ[0] - HALF);
      motion.pose(sim, 0, pose, 0);
      t += DT;
    };
    for (let f = 0; f < 30; f++) frame();
    expect(pose[3]).toBe(0);
    const still = pose[2];
    for (let f = 0; f < 120; f++) {
      sim.uZ[0] += speed * DT;
      frame();
    }
    expect(pose[3]).toBe(1);
    const from = pose[2];
    const z0 = sim.uZ[0];
    for (let f = 0; f < 120; f++) {
      sim.uZ[0] += speed * DT;
      frame();
    }
    expect(pose[2] - from).toBeCloseTo((sim.uZ[0] - z0) / reach, 1);
    expect(from).toBeGreaterThan(still);
  });
});
