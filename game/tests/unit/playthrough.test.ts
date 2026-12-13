import { describe, expect, it } from 'vitest';
import { OBJ_BOSS, OBJ_BLOCKADE, OBJ_COUNT, OBJ_NEST, OBJ_REALM, OBJ_WELL } from '../../src/sim/act';
import { EV_OBJECTIVE, EV_TIDE_WAVE, TEAM_BEAST } from '../../src/sim/defs';
import { GUIDE_COUNT } from '../../src/sim/guide';
import { Sim } from '../../src/sim/sim';
import { ActPlayer } from '../bot/actPlayer';

const STEPS_PER_SECOND = 60;
/** Simulated minutes the player is given for the whole act. */
const LIMIT_MINUTES = 40;
/** Three different worlds in a row, as the acceptance of the act asks for. */
const SEEDS = [4001, 4002, 4003];
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
/** Set SF_PLAY_LOG=1 to see every step of the line; the end state of each run is always printed. */
const LOG = env.SF_PLAY_LOG === '1';

/** How the fight at the well went: when the well was lit and its master fell (in steps), and how many waves came in between. */
interface Tide {
  lit: number;
  fell: number;
  waves: number;
}

function play(seed: number, solo = false): { sim: Sim; minutes: number; tide: Tide } {
  const tide: Tide = { lit: -1, fell: -1, waves: 0 };
  const sim = new Sim(seed, true, false, true);
  const bot = new ActPlayer(sim, solo);
  const limit = LIMIT_MINUTES * 60 * STEPS_PER_SECOND;
  let guide = -1;
  for (let n = 0; n < limit && sim.winner < 0; n++) {
    bot.update();
    sim.stepOnce();
    for (let e = 0; e < sim.ev.count; e++) {
      if (sim.ev.type[e] === EV_TIDE_WAVE) tide.waves++;
      if (sim.ev.type[e] !== EV_OBJECTIVE) continue;
      if (sim.ev.a[e] === OBJ_WELL) tide.lit = sim.step;
      if (sim.ev.a[e] === OBJ_BOSS) tide.fell = sim.step;
    }
    if (LOG) {
      for (let e = 0; e < sim.ev.count; e++) {
        if (sim.ev.type[e] === EV_OBJECTIVE) console.log(`  @${(sim.step / 3600).toFixed(1)}min objective ${evName(sim.ev.a[e])}`);
      }
      if (sim.guideStep !== guide) {
        guide = sim.guideStep;
        console.log(`  @${(sim.step / 3600).toFixed(1)}min guide ${guide} realm ${sim.hero.realm} ep ${sim.hero.ep} store ${sim.hero.husks.join('/')} units ${sim.teams[0].units}`);
      }
    }
    sim.ev.clear();
  }
  return { sim, minutes: sim.step / 3600, tide };
}

function report(sim: Sim): string {
  const i = sim.heroId;
  const hero = i >= 0 && sim.uAlive[i] === 1;
  let husks = 0;
  for (let k = 0; k < sim.husks.high; k++) if (sim.husks.alive[k]) husks++;
  let beasts = 0;
  for (let u = 0; u < sim.uHigh; u++) if (sim.uAlive[u] === 1 && sim.uTeam[u] === TEAM_BEAST) beasts++;
  return (
    `winner ${sim.winner}; objectives ${Array.from(sim.obj).join('')}; guide ${sim.guideStep}; realm ${sim.hero.realm} stage ${sim.hero.stage}` +
    ` ep ${sim.hero.ep}; store ${sim.hero.husks.join('/')}; husks on the ground ${husks};` +
    ` hero ${hero ? `hp ${sim.uHp[i].toFixed(0)}` : 'dead'}; troops ${sim.teams[0].units}; beasts ${beasts}; nests razed ${sim.beasts.nestsRazed}`
  );
}

function evName(a: number): string {
  return ['nest', 'realm', 'blockade', 'well', 'boss'][a] ?? String(a);
}

describe('the first act, played from a new game', () => {
  for (const seed of SEEDS) {
    it(`is finished on seed ${seed} by a player that only issues orders and uses the verbs of the line`, { timeout: 180_000 }, () => {
      const { sim, minutes, tide } = play(seed);
      const fight = (tide.fell - tide.lit) / STEPS_PER_SECOND;
      console.log(`seed ${seed}: ${minutes.toFixed(1)} min, ${report(sim)}; the well lit to its master down ${fight.toFixed(0)} s, ${tide.waves} waves`);
      expect(sim.obj[OBJ_NEST]).toBe(1);
      expect(sim.obj[OBJ_REALM]).toBe(1);
      expect(sim.obj[OBJ_BLOCKADE]).toBe(1);
      expect(sim.obj[OBJ_WELL]).toBe(1);
      expect(sim.obj[OBJ_BOSS]).toBe(1);
      for (let o = 0; o < OBJ_COUNT; o++) expect(sim.obj[o]).toBe(1);
      expect(sim.winner).toBe(0);
      /* The tide is seen: its master holds out long enough for the wild near the well to arrive (waves come only below a ceiling of the tide). */
      expect(tide.lit).toBeGreaterThan(0);
      expect(tide.fell - tide.lit).toBeGreaterThan(60 * STEPS_PER_SECOND);
      /* And it comes in waves, at least three of them, before the master is down. */
      expect(tide.waves).toBeGreaterThanOrEqual(3);
      expect(sim.guideStep).toBe(GUIDE_COUNT);
      expect(sim.heroId).toBeGreaterThanOrEqual(0);
      expect(sim.uAlive[sim.heroId]).toBe(1);
    });
  }

  it('is not finished by the hero alone, with a base that fields nobody', { timeout: 180_000 }, () => {
    const army = play(SEEDS[0]);
    const lone = play(SEEDS[0], true);
    const fight = (t: Tide): string => (t.lit < 0 ? 'the well never lit' : `lit to its master down ${((t.fell - t.lit) / STEPS_PER_SECOND).toFixed(0)} s, ${t.waves} waves`);
    console.log(
      `seed ${SEEDS[0]}: with the army ${army.minutes.toFixed(1)} min (${report(army.sim)}; ${fight(army.tide)});` +
        ` hero alone ${lone.minutes.toFixed(1)} min (${report(lone.sim)}; ${fight(lone.tide)})`,
    );
    /* Either it does not get there at all, or it takes far longer than the army does. */
    expect(lone.sim.winner < 0 || lone.minutes > army.minutes * 1.5).toBe(true);
  });
});
