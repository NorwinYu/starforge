import { describe, expect, it } from 'vitest';
import { Ai } from '../../src/sim/ai';
import { CELL, UNIT_MECH, UNIT_SOLDIER, UNIT_TANK } from '../../src/sim/defs';
import { cellOf } from '../../src/sim/grid';
import { Sim } from '../../src/sim/sim';

/** Long checks are opt-in: SF_LONG=1 npx vitest run game/tests/unit/long.test.ts */
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const LONG = env.SF_LONG === '1';

describe.skipIf(!LONG)('long checks', () => {
  it('two AIs fight for sixty simulated minutes without a deadlock or a broken number', { timeout: 900_000 }, () => {
    const sim = new Sim(41);
    const ais = [new Ai(0), new Ai(1)];
    const spawned = [0, 0];
    const lost = [0, 0];
    const steps = 60 * 60 * 60;
    const t0 = performance.now();
    let stepsRun = 0;
    for (let i = 0; i < steps; i++) {
      ais.forEach((ai) => ai.update(sim));
      sim.stepOnce();
      stepsRun++;
      for (let e = 0; e < sim.ev.count; e++) {
        if (sim.ev.type[e] === 6) spawned[sim.ev.d[e]]++;
        else if (sim.ev.type[e] === 2) lost[sim.ev.d[e]]++;
      }
      sim.ev.clear();
      if (i % 1800 === 0) {
        for (let u = 0; u < sim.uHigh; u++) {
          if (sim.uAlive[u] && !(Number.isFinite(sim.uX[u]) && Number.isFinite(sim.uZ[u]) && Number.isFinite(sim.uHp[u]))) {
            throw new Error('unit ' + u + ' has a broken number at step ' + i);
          }
        }
      }
      if (sim.winner >= 0) break;
    }
    const ms = performance.now() - t0;
    console.log(
      'ai battle: ' + (stepsRun / 3600).toFixed(1) + ' sim minutes, winner ' + sim.winner +
        ', spawned ' + spawned.join('/') + ', lost ' + lost.join('/') +
        ', ' + (ms / stepsRun).toFixed(3) + ' ms per step, ' + (ms / 1000).toFixed(1) + ' s in all',
    );
    expect(stepsRun).toBeGreaterThan(0);
    expect(spawned[0] + spawned[1]).toBeGreaterThan(50);
  });

  it('four hundred units in contact stay inside the simulation budget', { timeout: 300_000 }, () => {
    const sim = new Sim(42);
    const kinds = [UNIT_SOLDIER, UNIT_TANK, UNIT_MECH];
    for (let i = 0; i < 200; i++) {
      const a = sim.grid.nearestFree(cellOf(1900 + (i % 20) * 14, 1800 + Math.floor(i / 20) * 14));
      const b = sim.grid.nearestFree(cellOf(2100 + (i % 20) * 14, 2200 + Math.floor(i / 20) * 14));
      sim.spawnUnit(kinds[i % 3], 0, ((a % 500) + 0.5) * CELL, (((a / 500) | 0) + 0.5) * CELL);
      sim.spawnUnit(kinds[i % 3], 1, ((b % 500) + 0.5) * CELL, (((b / 500) | 0) + 0.5) * CELL);
    }
    const left: number[] = [];
    const right: number[] = [];
    for (let u = 0; u < sim.uHigh; u++) {
      if (!sim.uAlive[u]) continue;
      (sim.uTeam[u] === 0 ? left : right).push(u);
    }
    sim.issue({ t: 'move', team: 0, ids: left, x: 2100, z: 2200, attack: true });
    sim.issue({ t: 'move', team: 1, ids: right, x: 1900, z: 1800, attack: true });
    /* Let them close in and start shooting. */
    for (let i = 0; i < 600; i++) {
      sim.stepOnce();
      sim.ev.clear();
    }
    const samples = 3000;
    const t0 = performance.now();
    let worst = 0;
    for (let i = 0; i < samples; i++) {
      const s = performance.now();
      sim.stepOnce();
      const d = performance.now() - s;
      if (d > worst) worst = d;
      sim.ev.clear();
    }
    const mean = (performance.now() - t0) / samples;
    let alive = 0;
    for (let u = 0; u < sim.uHigh; u++) if (sim.uAlive[u]) alive++;
    console.log('400 units: ' + mean.toFixed(3) + ' ms per step on average, worst ' + worst.toFixed(2) + ' ms, ' + alive + ' still alive');
    /* docs/03 §5 gives the simulation 4 ms of the 16.6 ms frame. */
    expect(mean).toBeLessThan(4);
  });
});
