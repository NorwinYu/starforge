import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, UNIT_HERO, UNIT_TANK } from '../../src/sim/defs';
import type { Sim } from '../../src/sim/sim';
import { Terrain } from '../../src/sim/terrain';
import { HeroGait } from '../../src/render/gait';
import type { AssemblyModel } from '../../src/render/models';
import { Motion } from '../../src/render/motion';

const HALF = MAP_SIZE / 2;
const DT = 1 / 60;
const terrain = new Terrain(5);

/** Just the unit arrays the animation reads, for one unit in slot 0. */
function fakeSim(kind: number, hp: number): Sim {
  return {
    uKind: new Uint8Array([kind]),
    uX: new Float32Array([HALF]),
    uZ: new Float32Array([HALF]),
    uHeading: new Float32Array([0]),
    uHp: new Float32Array([hp]),
    uAlt: new Float32Array([0]),
  } as unknown as Sim;
}

/** The hero's joints as tools/blender/mech/hero.py places them, in glTF axes, with the same parenting. */
function heroAssembly(): AssemblyModel {
  const root = new Object3D();
  const parts = new Map<string, Object3D>();
  const at = new Map<string, Vector3>();
  const add = (name: string, pos: [number, number, number], parent: string | null): void => {
    const o = new Object3D();
    const p = new Vector3(pos[0], pos[2], -pos[1]);
    at.set(name, p);
    o.position.copy(parent ? p.clone().sub(at.get(parent)!) : p);
    (parent ? parts.get(parent)! : root).add(o);
    parts.set(name, o);
  };
  add('pelvis', [0, 0.3, 5.9], null);
  add('waist', [0, 0.3, 6.6], 'pelvis');
  add('chest', [0, 0.2, 7.2], 'waist');
  for (const [tag, s] of [['L', 1], ['R', -1]] as const) {
    add(`upperarm.${tag}`, [2.75 * s, 0.2, 8.85], 'chest');
    add(`forearm.${tag}`, [3.05 * s, 0.55, 6.85], `upperarm.${tag}`);
    add(`thigh.${tag}`, [1.45 * s, 0.3, 5.6], 'pelvis');
    add(`shin.${tag}`, [1.55 * s, -1.05, 3.5], `thigh.${tag}`);
    add(`foot.${tag}`, [1.6 * s, 0.55, 1.05], `shin.${tag}`);
  }
  return { root, parts, sockets: new Map() };
}

describe('whole-body motion', () => {
  it('keeps the body square, swings round instead of snapping, and stands on the slope', () => {
    const sim = fakeSim(UNIT_TANK, 560);
    const motion = new Motion(terrain);
    const m = new Float32Array(16);
    /* The steepest of a few spots, so the slope is plain to see. */
    let best = 0;
    for (let k = 0; k < 400; k++) {
      const x = 900 + (k % 20) * 110;
      const z = 900 + Math.floor(k / 20) * 110;
      const g = Math.abs(terrain.heightAt(x + 4, z) - terrain.heightAt(x - 4, z)) / 8;
      if (g > best) {
        best = g;
        sim.uX[0] = x;
        sim.uZ[0] = z;
      }
    }
    expect(best).toBeGreaterThan(0.05);
    const ground = terrain.heightAt(sim.uX[0], sim.uZ[0]);
    for (let f = 0; f < 120; f++) {
      motion.begin(f * DT, DT);
      motion.place(sim, 0, ground, m, 0, sim.uX[0] - HALF, sim.uZ[0] - HALF);
    }
    for (const c of [0, 4, 8]) expect(Math.hypot(m[c], m[c + 1], m[c + 2])).toBeCloseTo(1, 4);
    expect(m[0] * m[4] + m[1] * m[5] + m[2] * m[6]).toBeCloseTo(0, 4);
    expect(m[4] * m[8] + m[5] * m[9] + m[6] * m[10]).toBeCloseTo(0, 4);
    /* Up leans the way the ground falls away. */
    const gx = (terrain.heightAt(sim.uX[0] + 4, sim.uZ[0]) - terrain.heightAt(sim.uX[0] - 4, sim.uZ[0])) / 8;
    expect(Math.sign(m[4])).toBe(-Math.sign(gx));
    expect(Math.abs(m[4])).toBeGreaterThan(0.03);

    /* Told to face the other way, it is still nearly where it was one frame later and round within a second. */
    sim.uHeading[0] = Math.PI * 0.9;
    motion.begin(2, DT);
    motion.place(sim, 0, ground, m, 0, sim.uX[0] - HALF, sim.uZ[0] - HALF);
    expect(m[10]).toBeGreaterThan(0.9);
    for (let f = 1; f < 60; f++) {
      motion.begin(2 + f * DT, DT);
      motion.place(sim, 0, ground, m, 0, sim.uX[0] - HALF, sim.uZ[0] - HALF);
    }
    expect(m[10]).toBeLessThan(-0.85);
  });

  it('throws a body back when it fires, and settles again', () => {
    const sim = fakeSim(UNIT_TANK, 560);
    const motion = new Motion(terrain);
    const m = new Float32Array(16);
    const ground = terrain.heightAt(HALF, HALF);
    for (let f = 0; f < 60; f++) {
      motion.begin(f * DT, DT);
      motion.place(sim, 0, ground, m, 0, 0, 0);
    }
    const rest = m[14];
    motion.fired(0);
    motion.begin(1, DT);
    motion.place(sim, 0, ground, m, 0, 0, 0);
    expect(rest - m[14]).toBeGreaterThan(0.2);
    for (let f = 1; f < 90; f++) {
      motion.begin(1 + f * DT, DT);
      motion.place(sim, 0, ground, m, 0, 0, 0);
    }
    expect(Math.abs(m[14] - rest)).toBeLessThan(0.01);
  });
});

describe('hero gait', () => {
  function walk(gait: HeroGait, model: AssemblyModel, sim: Sim, frames: number, speed: number, t0: number, z0: number) {
    const feet = model.parts;
    const rows: { x: number; z: number; above: number; planted: boolean }[][] = [];
    let z = z0;
    for (let f = 0; f < frames; f++) {
      z += speed * DT;
      const ground = terrain.heightAt(HALF, z + HALF);
      gait.update(sim, 0, 0, z, ground, t0 + f * DT, DT);
      model.root.updateMatrixWorld(true);
      const row = [];
      for (const tag of ['L', 'R']) {
        const p = feet.get(`foot.${tag}`)!.getWorldPosition(new Vector3());
        const swing = (gait as unknown as { legs: { swing: number }[] }).legs[tag === 'L' ? 0 : 1].swing;
        row.push({ x: p.x, z: p.z, above: p.y - terrain.heightAt(p.x + HALF, p.z + HALF), planted: swing < 0 });
      }
      rows.push(row);
    }
    return { rows, z };
  }

  it('plants each foot on the ground and steps them in turn', () => {
    const model = heroAssembly();
    const sim = fakeSim(UNIT_HERO, 1200);
    const gait = new HeroGait(model, terrain);
    const { rows } = walk(gait, model, sim, 180, 16, 0, 0);
    let landings = 0;
    let slip = 0;
    for (let f = 30; f < rows.length; f++) {
      for (let l = 0; l < 2; l++) {
        const a = rows[f - 1][l];
        const b = rows[f][l];
        if (a.planted && b.planted) {
          slip = Math.max(slip, Math.hypot(a.x - b.x, a.z - b.z));
          expect(b.above).toBeGreaterThan(0.95);
          expect(b.above).toBeLessThan(1.2);
        }
        if (!a.planted && b.planted) landings++;
      }
      /* Never both feet in the air. */
      expect(rows[f][0].planted || rows[f][1].planted).toBe(true);
    }
    expect(slip).toBeLessThan(0.05);
    expect(landings).toBeGreaterThanOrEqual(5);
  });

  it('comes to a stand with both feet down and the legs at rest', () => {
    const model = heroAssembly();
    const sim = fakeSim(UNIT_HERO, 1200);
    const gait = new HeroGait(model, terrain);
    const { z } = walk(gait, model, sim, 90, 16, 0, 0);
    const { rows } = walk(gait, model, sim, 150, 0, 1.5, z);
    const last = rows[rows.length - 1];
    expect(last[0].planted && last[1].planted).toBe(true);
    for (const tag of ['L', 'R']) expect(Math.abs(model.parts.get(`thigh.${tag}`)!.rotation.x)).toBeLessThan(0.15);
  });
});
