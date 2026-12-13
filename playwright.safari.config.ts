import { defineConfig } from '@playwright/test';

/**
 * The Safari path (S4): Playwright's WebKit, which has no WebGPU, so the game falls back to WebGL2 on its
 * own. Only the Safari spec runs here; the Chrome suite is playwright.config.ts.
 */
export default defineConfig({
  testDir: 'game/tests/e2e',
  testMatch: /safari\.spec\.ts$/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    browserName: 'webkit',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5174',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
