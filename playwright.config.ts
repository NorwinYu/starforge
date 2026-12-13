import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'game/tests/e2e',
  /* The Safari path has its own configuration (playwright.safari.config.ts, `npm run e2e:safari`). */
  testIgnore: /safari\.spec\.ts$/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5174',
    /* Never reuse: a foreign server on the port would be tested instead of this game. */
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
