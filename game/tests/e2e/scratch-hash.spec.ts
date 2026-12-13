import { test } from '@playwright/test';

const SEED = 4001;
const MARK = 300;
const LIMIT = 9000;

test('hashes along the act', async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(`/?seed=${SEED}&hold`);
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
  await page.evaluate(async () => {
    const url = '/tests/bot/actPlayer.ts';
    const mod = (await import(/* @vite-ignore */ url)) as { ActPlayer: new (sim: unknown) => { update(): void } };
    const b = window.__sf.battle as unknown as { sim: unknown; loop: { paused: boolean } };
    (window as unknown as { __bot: { update(): void } }).__bot = new mod.ActPlayer(b.sim);
    b.loop.paused = true;
  });

  const played = page.evaluate(
    async ({ mark, limit }) => {
      const b = window.__sf.battle as unknown as {
        sim: {
          step: number;
          winner: number;
          hash(): number;
          heroId: number;
          uHigh: number;
          uAlive: Uint8Array;
          uTeam: Uint8Array;
          uHp: Float32Array;
          uX: Float32Array;
          uZ: Float32Array;
          bHigh: number;
          bAlive: Uint8Array;
          bHp: Float32Array;
          teams: { hq: number }[];
        };
        loop: { stepOnce(steps: number): void };
      };
      const bot = (window as unknown as { __bot: { update(): void } }).__bot;
      const sim = b.sim;
      const out: string[] = [];
      let next = mark;
      let frames = 0;
      while (sim.winner < 0 && sim.step < limit) {
        bot.update();
        b.loop.stepOnce(20);
        frames++;
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        while (sim.step >= next) {
          let mine = 0;
          let beasts = 0;
          for (let i = 0; i < sim.uHigh; i++) {
            if (sim.uAlive[i] !== 1) continue;
            if (sim.uTeam[i] === 0) mine++;
            else if (sim.uTeam[i] === 4) beasts++;
          }
          let buildings = 0;
          for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] === 1) buildings++;
          const h = sim.heroId;
          const hq = sim.teams[0].hq;
          out.push(
            [
              next,
              sim.hash() >>> 0,
              h >= 0 ? Math.round(sim.uHp[h]) : -1,
              h >= 0 ? Math.round(sim.uX[h]) : 0,
              h >= 0 ? Math.round(sim.uZ[h]) : 0,
              mine,
              beasts,
              buildings,
              hq >= 0 ? Math.round(sim.bHp[hq]) : -1,
            ].join(','),
          );
          next += mark;
        }
      }
      out.push(`end ${sim.step} winner ${sim.winner} frames ${frames}`);
      return out;
    },
    { mark: MARK, limit: LIMIT },
  );

  for (;;) {
    const tick = await page.evaluate(() => {
      const b = window.__sf.battle as unknown as { sim: { step: number; winner: number }; cinematic: boolean };
      return { step: b.sim.step, winner: b.sim.winner, cinematic: b.cinematic };
    });
    if (tick.cinematic) await page.keyboard.press('Escape');
    if (tick.winner >= 0 || tick.step >= LIMIT) break;
    await page.waitForTimeout(200);
  }
  const lines = await played;
  for (const line of lines) console.log(line);
});
