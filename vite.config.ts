import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'game',
  /*
   * Relative base: the build runs unchanged from the root of a domain and from a project page under
   * /starforge/. Everything the game fetches itself goes through import.meta.env.BASE_URL, so assets
   * resolve against the page URL either way.
   */
  base: './',
  /* Port 5174: 5173 is the reference project's dev server. */
  server: { port: 5174, strictPort: true },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    /* Two pages, both paths relative to `root`: the game, and the trailer page with the video in it. */
    rollupOptions: {
      input: {
        main: 'index.html',
        trailer: 'trailer.html',
      },
    },
  },
  test: {
    root: '.',
    include: ['game/tests/unit/**/*.test.ts'],
    environment: 'node',
    /*
     * Thirty seconds a test by default: the long simulations take several seconds on a quiet machine, and a
     * busy one must not turn a slow test into a failed one. The heaviest tests set their own, larger limit.
     */
    testTimeout: 30_000,
  },
});
