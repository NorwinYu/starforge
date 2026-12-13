import { test } from '@playwright/test';

test('how far the simulation has run when the page is ready', async ({ page }) => {
  test.setTimeout(600_000);
  for (let run = 0; run < 4; run++) {
    await page.goto('/?seed=4001');
    await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
    const atReady = await page.evaluate(() => {
      const b = window.__sf.battle as unknown as { sim: { step: number }; loop: { paused: boolean; stats: { steps: number; dropped: number } } };
      const step = b.sim.step;
      b.loop.paused = true;
      return { step, paused: b.loop.paused, lastSteps: b.loop.stats.steps, dropped: b.loop.stats.dropped };
    });
    await page.waitForTimeout(300);
    const later = await page.evaluate(() => {
      const b = window.__sf.battle as unknown as { sim: { step: number } };
      return b.sim.step;
    });
    console.log(`run ${run}: step at ready ${atReady.step} (last frame ran ${atReady.lastSteps} steps, dropped ${atReady.dropped}), after pause ${later}`);
  }
});
