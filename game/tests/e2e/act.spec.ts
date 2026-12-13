import { expect, test } from '@playwright/test';

/*
 * The acceptance of the first act (docs/00-overview.md §7, S2): from a new game to the end of the act, three
 * times in a row, in the real page, with nothing broken on the way. The player is the scripted one of
 * tests/bot/actPlayer.ts — it issues orders and uses the verbs of the quest line and writes nothing into
 * the state of the battle — and the battle runs in the page's own loop, frame-stepped so that a whole act
 * takes a minute or so instead of the ten or so it simulates.
 *
 * `?hold` starts the battle with its loop paused, so the run begins at the first step of the simulation
 * and is the same every time: without it the page plays in real time until this side pauses the loop, and
 * how many steps that is depends on how fast the machine happens to be.
 */

interface EndState {
  minutes: number;
  winner: number;
  guide: number;
  objectives: number[];
  heroAlive: boolean;
  realm: number;
  errors: string[];
}

const SEEDS = [4001, 4002, 4003];
/** Steps between two decisions of the player; one frame runs them all. */
const THOUGHT = 20;
/** Simulated steps the player is given for the whole act: forty minutes. */
const LIMIT = 40 * 60 * 60;

test('the first act is finished three times in a row from a new game', async ({ page }) => {
  test.setTimeout(600_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  for (const seed of SEEDS) {
    await page.goto(`/?seed=${seed}&hold`);
    await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
    const start = await page.evaluate(async () => {
      const url = '/tests/bot/actPlayer.ts';
      const mod = (await import(/* @vite-ignore */ url)) as { ActPlayer: new (sim: unknown) => { update(): void } };
      const b = window.__sf.battle as unknown as { sim: { step: number }; loop: { paused: boolean } };
      (window as unknown as { __bot: { update(): void } }).__bot = new mod.ActPlayer(b.sim);
      return b.sim.step;
    });
    expect(start).toBe(0);

    /* The player itself runs in the page, a frame at a time; this side only watches for the cutscene. */
    const played = page.evaluate(
      async ({ thought, limit }) => {
        const b = window.__sf.battle as unknown as {
          sim: { step: number; winner: number };
          loop: { stepOnce(steps: number): void };
        };
        const bot = (window as unknown as { __bot: { update(): void } }).__bot;
        let frames = 0;
        while (b.sim.winner < 0 && b.sim.step < limit) {
          bot.update();
          b.loop.stepOnce(thought);
          frames++;
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
        return frames;
      },
      { thought: THOUGHT, limit: LIMIT },
    );
    for (;;) {
      const tick = await page.evaluate(() => {
        const b = window.__sf.battle as unknown as { sim: { step: number; winner: number }; cinematic: boolean };
        return { step: b.sim.step, winner: b.sim.winner, cinematic: b.cinematic };
      });
      /* The lighting of the main well takes the camera for ten seconds: the player skips it, as one would. */
      if (tick.cinematic) await page.keyboard.press('Escape');
      if (tick.winner >= 0 || tick.step >= LIMIT) break;
      await page.waitForTimeout(200);
    }
    const frames = await played;

    const end: EndState = await page.evaluate(() => {
      const b = window.__sf.battle as unknown as {
        sim: { step: number; winner: number; guideStep: number; obj: Uint8Array; heroId: number; uAlive: Uint8Array; hero: { realm: number } };
      };
      const hero = b.sim.heroId;
      return {
        minutes: b.sim.step / 3600,
        winner: b.sim.winner,
        guide: b.sim.guideStep,
        objectives: Array.from(b.sim.obj),
        heroAlive: hero >= 0 && b.sim.uAlive[hero] === 1,
        realm: b.sim.hero.realm,
        errors: window.__sf.errors,
      };
    });

    console.log(
      `seed ${seed}: ${end.minutes.toFixed(1)} min simulated in ${frames} frames, winner ${end.winner}, objectives ${end.objectives.join('')}` +
        `, guide ${end.guide}, realm ${end.realm}, hero ${end.heroAlive ? 'alive' : 'dead'}`,
    );
    await page.screenshot({ path: `build/shots/act-${seed}.png` });
    expect(end.errors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(end.objectives).toEqual([1, 1, 1, 1, 1]);
    expect(end.winner).toBe(0);
    expect(end.guide).toBe(13);
    expect(end.heroAlive).toBe(true);
  }
});
