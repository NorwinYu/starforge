import { expect, test } from '@playwright/test';

test('probe scene boots, renders and reports no errors', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto('/?scene=probe');
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
  const info = await page.evaluate(() => ({
    backend: window.__sf.backend,
    errors: window.__sf.errors,
    boxes: window.__sf.boxes,
    frames: (window.__sf.loop as { stats: { steps: number } }).stats.steps,
  }));
  console.log('backend:', info.backend);
  expect(info.errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(info.boxes).toBe(24);
  expect(['webgpu', 'webgl2']).toContain(info.backend);
  /* Playwright creates the directory for the screenshot. */
  await page.screenshot({ path: 'build/shots/probe.png' });
});
