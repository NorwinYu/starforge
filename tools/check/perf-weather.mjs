/**
 * What a blizzard (1) or an aurora night (2) costs, feature by feature: one page, one set of 400 units,
 * the same camera, and each configuration measured twice so that a drifting machine load shows up as drift
 * rather than as a result.
 *
 *   npm run dev                                   (port 5174)
 *   node tools/check/perf-weather.mjs 1           the blizzard
 *   node tools/check/perf-weather.mjs 2           the aurora night
 *   node tools/check/perf-weather.mjs 0           a clear sky, for comparison
 */
import { chromium } from 'playwright';

const KIND = Number(process.argv[2] ?? 1);
/* The same browser flags as playwright.config.ts, so that this measures the same renderer the game runs on. */
/* SF_UNTHROTTLED=1 takes the frame-rate limit off, so that the frame interval shows what the GPU can do. */
const unthrottled = process.env.SF_UNTHROTTLED === '1';
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', ...(unthrottled ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])],
});
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:5174/?skip=1');
await p.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120000 });

await p.evaluate((kind) => {
  const bb = window.__sf.battle;
  const sim = bb.sim;
  const plan = sim.weatherPlan;
  /* The sky is forced the way the trailer does it: this spell never ends, so every configuration is
   * measured under the same sky however long the run takes. */
  const k = plan.indexAt(sim.step);
  plan.kinds[k] = kind;
  plan.starts[k] = sim.step - 1e7;
  for (let j = k + 1; j < plan.starts.length; j++) {
    plan.starts[j] = sim.step + 1e9;
    plan.kinds[j] = 0;
  }
  sim.weather = kind;
  for (let i = 0; i < 200; i++) {
    sim.spawnUnit(i % 2 === 0 ? 3 : 4, 0, 1500 + (i % 20) * 14, 1700 + Math.floor(i / 20) * 14);
    sim.spawnUnit(i % 2 === 0 ? 3 : 4, 1, 2500 - (i % 20) * 14, 2300 + Math.floor(i / 20) * 14);
  }
  const mine = [];
  const theirs = [];
  for (let i = 0; i < sim.uHigh; i++) {
    if (sim.uAlive[i] === 0 || i === sim.heroId) continue;
    (sim.uTeam[i] === 0 ? mine : theirs).push(i);
  }
  sim.issue({ t: 'move', team: 0, ids: mine, x: 2400, z: 2200, attack: true });
  sim.issue({ t: 'move', team: 1, ids: theirs, x: 1600, z: 1800, attack: true });
  bb.rig.target(900, 0.6, 0.95, bb.rig.focus.clone().set(0, 0, 0));
  bb.rig.snap();
  /* Switches the frame loop cannot undo: each is applied after the view has done its own update. */
  const v = bb.view;
  window.__off = new Set();
  const guard = (obj, key, name) => {
    const orig = obj[key].bind(obj);
    obj[key] = (...a) => {
      orig(...a);
      if (window.__off.has(name)) {
        if (name === 'snow') v.weather.snow.visible = false;
        if (name === 'clouds') v.weather.clouds.visible = false;
        if (name === 'aurora') v.aurora.mesh.visible = false;
        if (name === 'lid') v.sky.lid.visible = false;
        if (name === 'air') v.sky.air.visible = false;
        if (name === 'stars') v.sky.stars.visible = false;
      }
    };
  };
  guard(v.weather, 'update', 'snow');
  guard(v.weather, 'update', 'clouds');
  guard(v.aurora, 'update', 'aurora');
  guard(v.sky, 'update', 'lid');
  guard(v.sky, 'update', 'air');
  guard(v.sky, 'update', 'stars');
}, KIND);

await p.waitForTimeout(2500);
const before = await p.evaluate(() => ({ storm: window.__sf.battle.view.skyMix.storm, night: window.__sf.battle.view.skyMix.night }));
console.log('backend', await p.evaluate(() => window.__sf.backend));
console.log('sky at the start', JSON.stringify(before));

const measure = (off) =>
  p.evaluate(async (names) => {
    window.__off = new Set(names);
    await new Promise((r) => setTimeout(r, 250));
    const bb = window.__sf.battle;
    const render = [];
    const sim = [];
    const frame = [];
    await new Promise((resolve) => {
      let n = 0;
      const tick = () => {
        const s = bb.loop.stats;
        render.push(s.renderMs);
        sim.push(s.simMs);
        frame.push(s.frameMs);
        if (++n >= 300) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const avg = (v) => v.reduce((x, y) => x + y, 0) / v.length;
    const p99 = (v) => [...v].sort((x, y) => x - y)[Math.floor(v.length * 0.99)];
    return { avg: +avg(render).toFixed(2), p99: +p99(render).toFixed(2), max: +Math.max(...render).toFixed(2), sim: +avg(sim).toFixed(2), frame: +avg(frame).toFixed(1) };
  }, off);

const configs = [['all on', []], ['no snow', ['snow']], ['no clouds', ['clouds']], ['no lid', ['lid']], ['no air', ['air']], ['no stars', ['stars']], ['no aurora', ['aurora']], ['nothing', ['snow', 'clouds', 'lid', 'air', 'stars', 'aurora']]];
const seen = {};
for (let round = 0; round < 2; round++) {
  for (const [name, off] of configs) {
    const r = await measure(off);
    (seen[name] ??= []).push(r);
    console.log(`round ${round} ${name.padEnd(10)}`, JSON.stringify(r));
  }
}
const info = await p.evaluate(() => {
  const v = window.__sf.battle.view;
  return { storm: v.skyMix.storm, night: v.skyMix.night, air: v.sky.airDensity.value, auroraK: v.auroraK };
});
console.log('state', JSON.stringify(info));
console.log('errors', errs);
await b.close();
