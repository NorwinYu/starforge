/**
 * The production build, opened in a browser on both renderers: the page has to come up, draw, run its
 * simulation for a few seconds and report no error. The preview server is started and stopped here.
 *
 *   npm run smoke
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const PORT = 5175;
const base = `http://localhost:${PORT}`;

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
let failed = false;
try {
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    try {
      up = (await fetch(base)).ok;
    } catch {
      await sleep(200);
    }
  }
  if (!up) throw new Error('the preview server did not come up on port ' + PORT);

  mkdirSync(join(root, 'build/shots'), { recursive: true });
  /* The same browser flags as playwright.config.ts. */
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  for (const [name, query] of [['webgpu', ''], ['webgl2', '&backend=webgl']]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    const t0 = Date.now();
    await page.goto(`${base}/?skip=1${query}`);
    await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
    const readyMs = Date.now() - t0;
    await sleep(4000);
    const state = await page.evaluate(() => {
      const b = window.__sf.battle;
      return { backend: window.__sf.backend, errors: window.__sf.errors, step: b.sim.step, renderMs: +b.loop.stats.renderMs.toFixed(2), simMs: +b.loop.stats.simMs.toFixed(2), dropped: b.loop.stats.dropped };
    });
    await page.screenshot({ path: join(root, `build/shots/smoke-${name}.png`) });
    const ok = state.errors.length === 0 && pageErrors.length === 0 && state.step > 60 && (name === 'webgl2' ? state.backend === 'webgl2' : state.backend === 'webgpu');
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ready in ${readyMs} ms`, JSON.stringify({ ...state, pageErrors }));
    await page.close();
  }
  await browser.close();
} catch (err) {
  failed = true;
  console.error(String(err));
} finally {
  server.kill();
}
process.exit(failed ? 1 : 0);
