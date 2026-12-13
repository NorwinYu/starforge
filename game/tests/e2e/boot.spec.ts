import { chromium, expect, test } from '@playwright/test';
// @ts-expect-error there are no node types in this project; the test only needs spawn
import { spawn } from 'node:child_process';

/*
 * S1 (docs/00-overview.md §7): from opening the page to the game being up, under ten seconds cold and under
 * three once the browser has cached it. "Up" is the loading card gone and the title screen over the drawn
 * world, which is when window.__sf.ready turns true.
 *
 * The measurement is taken on the production build served by `vite preview`: the dev server hands out a few
 * hundred separate modules and is not what a player opens. The first load is a fresh browser profile, so
 * nothing is cached; the two after it are the same profile, opened again.
 */

const PORT = 4173;
const URL = `http://localhost:${PORT}/?seed=4001`;

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'ignore' });
    child.on('exit', (code: number | null) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`))));
    child.on('error', reject);
  });
}

test('the game is up in under ten seconds cold and under three warm', async ({ request }, testInfo) => {
  test.setTimeout(300_000);
  await run('npx', ['vite', 'build']);
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await request.get(URL)).ok()) break;
      } catch {
        /* not up yet */
      }
      await new Promise((r) => setTimeout(r, 500));
    }

    const profile = testInfo.outputPath('profile');
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      headless: true,
      viewport: { width: 1440, height: 900 },
      args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
    const errors: string[] = [];
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(URL);
      await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 60_000 });
      /* Milliseconds since the navigation started, read the moment the game says it is up. */
      times.push(await page.evaluate(() => performance.now()));
      const pageErrors = await page.evaluate(() => window.__sf.errors);
      expect(pageErrors).toEqual([]);
      await page.close();
    }
    await context.close();

    console.log('boot, cold then warm (ms): ' + times.map((t) => Math.round(t)).join(', '));
    expect(errors).toEqual([]);
    expect(times[0]).toBeLessThan(10_000);
    expect(times[1]).toBeLessThan(3_000);
    expect(times[2]).toBeLessThan(3_000);
  } finally {
    server.kill();
  }
});
