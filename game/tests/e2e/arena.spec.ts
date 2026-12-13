import { expect, test } from '@playwright/test';

/*
 * The orbit arena (docs/02 §10.8): a battlefield where everything flies, 180 km up, with no ground under it.
 * This checks that the page opens on one, that the simulation runs there, and that nothing breaks.
 */

interface ArenaSim {
  step: number;
  arena: number;
  heroId: number;
  uHigh: number;
  bHigh: number;
  uAlive: Uint8Array;
  uTeam: Uint8Array;
  uAlt: Float32Array;
  uX: Float32Array;
  uZ: Float32Array;
  teams: Array<{ hq: number }>;
}

test('an orbit arena boots, runs and reports no errors', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto('/?arena=orbit&skip=1');
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
  const info = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as { sim: ArenaSim; loop: { stats: { steps: number; renderMs: number } } };
    const sim = b.sim;
    let alive = 0;
    let mine = 0;
    let theirs = 0;
    let low = 0;
    let far = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1) continue;
      alive++;
      if (sim.uTeam[i] === 0) mine++;
      else theirs++;
      if (sim.uAlt[i] < 1.8e5 - 1) low++;
      if (Math.hypot(sim.uX[i] - 2000, sim.uZ[i] - 2000) > 1900 + 1) far++;
    }
    return {
      arena: sim.arena,
      step: sim.step,
      alive,
      mine,
      theirs,
      low,
      far,
      buildings: sim.bHigh,
      hq: sim.teams[0].hq,
      hero: sim.heroId,
      errors: window.__sf.errors,
      render: b.loop.stats.renderMs,
    };
  });
  console.log('orbit arena:', JSON.stringify(info));
  expect(info.arena).toBe(1);
  expect(info.errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(info.buildings).toBe(0);
  expect(info.hq).toBe(-1);
  expect(info.hero).toBeGreaterThanOrEqual(0);
  expect(info.mine).toBeGreaterThanOrEqual(10);
  expect(info.theirs).toBeGreaterThanOrEqual(10);
  expect(info.low).toBe(0);
  expect(info.far).toBe(0);
  await page.waitForTimeout(3000);
  const later = await page.evaluate(() => (window.__sf.battle as unknown as { sim: ArenaSim }).sim.step);
  expect(later).toBeGreaterThan(info.step);
  /* Playwright creates the directory for the screenshot. */
  await page.screenshot({ path: 'build/shots/arena-orbit.png' });
});
