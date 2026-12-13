import { chromium, expect, test } from '@playwright/test';

/*
 * S6 (docs/00-overview.md §7): a save survives closing the browser and opening it again — the hero's realm
 * and arts, the units, the buildings, the knowledge, the quest line and the core all come back.
 *
 * The state is one a player could be in: the scripted player of tests/bot/actPlayer.ts plays until the hero
 * has broken through, the hero smelts what an art costs and learns it — which is what the F key and the art
 * bar do — and the base goes on until it has finished a piece of knowledge. Nothing is written into the
 * battle. The browser is a real profile on disk, closed and opened again between the save and the load.
 *
 * The comparison is the simulation's own state hash plus the items the standard names, read with the loop
 * stopped so that nothing moves between the save and the reading. The F5 and F9 keys call the same save()
 * and load() as used here (game/battle.ts); the keys themselves are covered by battle.spec.ts.
 */

interface Digest {
  hash: number;
  step: number;
  realm: number;
  stage: number;
  ep: number;
  store: number[];
  arts: number[];
  units: number;
  buildings: number;
  knowledge: number;
  objectives: number[];
  guide: number;
  coreHp: number;
  husksOnGround: number;
  stance: number[];
}

const SEED = 4001;
/** Steps between two decisions of the player; one frame runs them all. */
const THOUGHT = 20;

test('a save comes back whole after the browser is closed and opened again', async ({}, testInfo) => {
  test.setTimeout(600_000);
  const profile = testInfo.outputPath('profile');
  const open = (): ReturnType<typeof chromium.launchPersistentContext> =>
    chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      headless: true,
      viewport: { width: 1440, height: 900 },
      args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
  const pageErrors: string[] = [];

  /* The first browser: play, learn an art, save. */
  let context = await open();
  let page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(`/?seed=${SEED}&hold`);
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });

  const before: Digest = await page.evaluate(async (thought) => {
    const url = '/tests/bot/actPlayer.ts';
    const mod = (await import(/* @vite-ignore */ url)) as {
      ActPlayer: new (sim: unknown) => { update(): void };
    };
    const b = window.__sf.battle as unknown as {
      sim: {
        step: number;
        winner: number;
        heroId: number;
        hero: { realm: number; stage: number; ep: number; husks: number[]; skills: number[]; smeltTier: number };
        uHigh: number;
        uAlive: Uint8Array;
        uX: Float32Array;
        uZ: Float32Array;
        bHigh: number;
        bAlive: Uint8Array;
        bHp: Float32Array;
        husks: { high: number; alive: Uint8Array; x: Float32Array; z: Float32Array };
        tech: Uint8Array[];
        obj: Uint8Array;
        stance: Uint8Array;
        teams: Array<{ hq: number }>;
        guideStep: number;
        issue(cmd: unknown): void;
        huskTierNear(i: number): number;
        startSmelt(): void;
        learnSkill(id: number): boolean;
        hash(): number;
      };
      loop: { paused: boolean; stepOnce(steps: number): void };
      save(): Promise<void>;
    };
    const s = b.sim;
    /* The loop only steps on a frame, so every turn of the player waits for one. */
    const frame = (): Promise<void> => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const known = (): number => Array.from(s.tech[0]).reduce((a, v) => a + v, 0);
    const bot = new mod.ActPlayer(s);
    b.loop.paused = true;
    /* Until the hero has broken through. */
    while (s.hero.realm < 2 && s.winner < 0 && s.step < 40 * 3600) {
      bot.update();
      b.loop.stepOnce(thought);
      await frame();
    }
    /* Then as a player: smelt what is lying about until the first art can be learned, and learn it. */
    const hero = s.heroId;
    for (let guard = 0; guard < 900 && !s.learnSkill(0); guard++) {
      if (s.huskTierNear(hero) === 0) {
        let best = -1;
        let bestD = Infinity;
        for (let k = 0; k < s.husks.high; k++) {
          if (s.husks.alive[k] === 0) continue;
          const d = Math.hypot(s.husks.x[k] - s.uX[hero], s.husks.z[k] - s.uZ[hero]);
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        }
        if (best >= 0) s.issue({ t: 'move', team: 0, ids: [hero], x: s.husks.x[best], z: s.husks.z[best], attack: true });
      } else if (s.hero.smeltTier === 0) {
        s.startSmelt();
      }
      b.loop.stepOnce(thought);
      await frame();
    }
    /*
     * And then the base: a laboratory and a first piece of knowledge. The mind that runs the player's base
     * builds in its own order and takes its time, so the line goes on past the end of the act for this.
     */
    while (known() === 0 && s.step < 40 * 3600) {
      bot.update();
      b.loop.stepOnce(thought);
      await frame();
    }
    await b.save();

    let units = 0;
    for (let i = 0; i < s.uHigh; i++) if (s.uAlive[i] === 1) units++;
    let buildings = 0;
    for (let k = 0; k < s.bHigh; k++) if (s.bAlive[k] === 1) buildings++;
    let husks = 0;
    for (let k = 0; k < s.husks.high; k++) if (s.husks.alive[k] === 1) husks++;
    const hq = s.teams[0].hq;
    return {
      hash: s.hash(),
      step: s.step,
      realm: s.hero.realm,
      stage: s.hero.stage,
      ep: s.hero.ep,
      store: Array.from(s.hero.husks),
      arts: Array.from(s.hero.skills),
      units,
      buildings,
      knowledge: Array.from(s.tech[0]).reduce((a, v) => a + v, 0),
      objectives: Array.from(s.obj),
      guide: s.guideStep,
      coreHp: hq >= 0 ? s.bHp[hq] : -1,
      husksOnGround: husks,
      stance: Array.from(s.stance),
    };
  }, THOUGHT);

  const firstErrors = await page.evaluate(() => window.__sf.errors);
  await page.waitForTimeout(1000);
  await context.close();

  /* The second browser: the same profile, opened again, and the save read back. */
  context = await open();
  page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(`/?seed=${SEED}&hold`);
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });

  const after: Digest = await page.evaluate(async () => {
    const b = window.__sf.battle as unknown as {
      sim: {
        step: number;
        heroId: number;
        hero: { realm: number; stage: number; ep: number; husks: number[]; skills: number[] };
        uHigh: number;
        uAlive: Uint8Array;
        bHigh: number;
        bAlive: Uint8Array;
        bHp: Float32Array;
        husks: { high: number; alive: Uint8Array };
        tech: Uint8Array[];
        obj: Uint8Array;
        stance: Uint8Array;
        teams: Array<{ hq: number }>;
        guideStep: number;
        hash(): number;
      };
      loop: { paused: boolean };
      load(): Promise<void>;
    };
    const s = b.sim;
    b.loop.paused = true;
    await b.load();
    /* load() sets the loop going again; it has not run a frame yet, so the state is still the saved one. */
    b.loop.paused = true;

    let units = 0;
    for (let i = 0; i < s.uHigh; i++) if (s.uAlive[i] === 1) units++;
    let buildings = 0;
    for (let k = 0; k < s.bHigh; k++) if (s.bAlive[k] === 1) buildings++;
    let husks = 0;
    for (let k = 0; k < s.husks.high; k++) if (s.husks.alive[k] === 1) husks++;
    const hq = s.teams[0].hq;
    return {
      hash: s.hash(),
      step: s.step,
      realm: s.hero.realm,
      stage: s.hero.stage,
      ep: s.hero.ep,
      store: Array.from(s.hero.husks),
      arts: Array.from(s.hero.skills),
      units,
      buildings,
      knowledge: Array.from(s.tech[0]).reduce((a, v) => a + v, 0),
      objectives: Array.from(s.obj),
      guide: s.guideStep,
      coreHp: hq >= 0 ? s.bHp[hq] : -1,
      husksOnGround: husks,
      stance: Array.from(s.stance),
    };
  });
  const secondErrors = await page.evaluate(() => window.__sf.errors);
  await context.close();

  console.log('saved:  ' + JSON.stringify(before));
  console.log('loaded: ' + JSON.stringify(after));
  expect(pageErrors).toEqual([]);
  expect(firstErrors).toEqual([]);
  expect(secondErrors).toEqual([]);
  /* What the standard names, one by one, and then the whole state. */
  expect(after.realm).toBeGreaterThanOrEqual(2);
  expect(after.arts[0]).toBeGreaterThanOrEqual(1);
  expect(after.units).toBeGreaterThan(0);
  expect(after.buildings).toBeGreaterThan(0);
  expect(after.knowledge).toBeGreaterThan(0);
  expect(after.objectives.filter((o) => o === 1).length).toBeGreaterThanOrEqual(2);
  expect(after.coreHp).toBeGreaterThan(0);
  expect(after).toEqual(before);
});
