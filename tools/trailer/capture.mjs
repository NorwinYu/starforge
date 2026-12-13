/**
 * Captures the trailer frame by frame out of the real game (build/trailer/frames/<shot>-<n>.jpg).
 *
 * The game's own loop is stopped and driven by hand: every video frame is exactly two simulation steps and
 * one render at a fixed 1/30 s, so the picture does not depend on how fast this machine draws. Titles,
 * captions and the letterbox are plain DOM laid over the canvas, so they are in the screenshots too.
 *
 *   node tools/trailer/capture.mjs                 every shot
 *   node tools/trailer/capture.mjs title well      only these shots
 *   node tools/trailer/capture.mjs battle --every=6   one frame in six (a quick look)
 *   node tools/trailer/capture.mjs well --every=36 --out=build/trailer/preview   a quick look kept apart
 *
 * The page must be served: `npm run dev` on port 5174.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, HEIGHT, SHOTS, WIDTH } from './storyboard.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const base = process.env.SF_URL ?? 'http://localhost:5174';
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const every = Number((args.find((a) => a.startsWith('--every=')) ?? '--every=1').split('=')[1]);
const quality = Number((args.find((a) => a.startsWith('--quality=')) ?? '--quality=94').split('=')[1]);
/* --out=<dir> writes somewhere else, so that a quick look at a few frames does not replace a full capture. */
const outArg = args.find((a) => a.startsWith('--out='));
const frames = outArg ? resolve(root, outArg.slice('--out='.length)) : join(root, 'build/trailer/frames');

const BAR = 12.2; /* percent of the height: 2.35 : 1 */
const CSS = `
  * { transition: none !important; animation: none !important; }
  /* The film's grade: the snow is so bright that the picture needs its shadows put back. */
  #view { filter: contrast(1.1) saturate(1.12); }
  #tr-bars, #tr-top { position: fixed; inset: 0; pointer-events: none; }
  #tr-bars { z-index: 100; }
  #tr-top { z-index: 102; }
  #tr-bars .bar { position: absolute; left: 0; right: 0; height: ${BAR}%; background: #000; }
  #tr-bars .bar.t { top: 0; }
  #tr-bars .bar.b { bottom: 0; }
  #tr-bars .vig { position: absolute; inset: ${BAR}% 0; background: radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.5) 100%); }
  #tr-top .fade, #tr-top .flash { position: absolute; left: 0; right: 0; top: ${BAR}%; bottom: ${BAR}%; opacity: 0; }
  #tr-top .fade { background: #000; }
  #tr-top .flash { background: #f4f8fc; }
  #tr-top .cap { position: absolute; left: 7.2%; bottom: ${BAR + 4.2}%; opacity: 0; }
  #tr-top .cap::before { content: ''; position: absolute; z-index: -1; left: -90px; right: -140px; top: -56px; bottom: -64px; background: radial-gradient(ellipse at 34% 58%, rgba(2,5,9,0.62) 0%, rgba(2,5,9,0.34) 46%, rgba(2,5,9,0) 74%); }
  #tr-top .cap.right { left: auto; right: 7.2%; text-align: right; }
  #tr-top .cap.right::before { left: -140px; right: -90px; background: radial-gradient(ellipse at 66% 58%, rgba(2,5,9,0.62) 0%, rgba(2,5,9,0.34) 46%, rgba(2,5,9,0) 74%); }
  #tr-top .cap .rule { width: 72px; height: 2px; background: #ffb000; box-shadow: 0 0 12px rgba(255,176,0,0.8); margin-bottom: 16px; }
  #tr-top .cap.right .rule { margin-left: auto; }
  #tr-top .cap .zh { font: 300 42px/1.2 'PingFang SC', 'Hiragino Sans GB', sans-serif; letter-spacing: 0.26em; color: #f3f7fb; text-shadow: 0 2px 16px rgba(0,0,0,0.95), 0 0 3px #000; }
  #tr-top .cap .en { margin-top: 12px; font: 400 15px/1.2 'PingFang SC', 'Helvetica Neue', sans-serif; letter-spacing: 0.46em; color: #a9bccb; text-shadow: 0 1px 8px #000; }
  #tr-top .ttl { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-bottom: 14%; opacity: 0; }
  #tr-top .ttl::before { content: ''; position: absolute; left: 12%; right: 12%; top: 8%; bottom: 14%; background: radial-gradient(ellipse at 50% 50%, rgba(4,8,14,0.62) 0%, rgba(4,8,14,0.38) 45%, rgba(4,8,14,0) 72%); }
  #tr-top .ttl > * { position: relative; }
  #tr-top .ttl .name { font: 200 190px/1.1 'PingFang SC', 'Hiragino Sans GB', sans-serif; letter-spacing: 0.34em; margin-left: 0.34em; color: #ffe2a0; text-shadow: 0 0 46px rgba(255,176,0,0.5), 0 4px 12px #000; }
  #tr-top .ttl .rule { width: 120px; height: 1px; margin: 26px 0 24px; background: linear-gradient(90deg, rgba(255,176,0,0), rgba(255,176,0,0.9), rgba(255,176,0,0)); }
  #tr-top .ttl .act { font: 300 24px/1.2 'PingFang SC', sans-serif; letter-spacing: 0.8em; margin-left: 0.8em; color: #e3eaf0; text-shadow: 0 2px 8px #000; }
  #tr-top .ttl .sub { margin-top: 16px; font: 400 14px/1.2 'PingFang SC', sans-serif; letter-spacing: 0.5em; margin-left: 0.5em; color: #b4c3d0; text-shadow: 0 1px 6px #000; }
`;

const OVERLAY = `
  const sf = window.__sf;
  const mk = (cls, parent, text) => {
    const n = document.createElement('div');
    n.className = cls;
    if (text) n.textContent = text;
    parent.appendChild(n);
    return n;
  };
  const style = document.createElement('style');
  style.textContent = ${JSON.stringify(CSS)};
  document.head.appendChild(style);
  const bars = mk('', document.body); bars.id = 'tr-bars';
  mk('vig', bars); mk('bar t', bars); mk('bar b', bars);
  const top = mk('', document.body); top.id = 'tr-top';
  const cap = mk('cap', top); mk('rule', cap); const capZh = mk('zh', cap); const capEn = mk('en', cap);
  const ttl = mk('ttl', top); const nameEl = mk('name', ttl); mk('rule', ttl); const actEl = mk('act', ttl); const subEl = mk('sub', ttl);
  const flash = mk('flash', top); const fade = mk('fade', top);
  const ui = document.getElementById('ui');
  sf.overlay = (ov) => {
    fade.style.opacity = String(ov.fade ?? 0);
    flash.style.opacity = String(ov.flash ?? 0);
    const t = ov.title;
    ttl.style.opacity = String(t ? t.o : 0);
    if (t) { nameEl.textContent = t.name; nameEl.style.letterSpacing = t.spacing; actEl.textContent = t.act; subEl.textContent = t.sub; }
    const c = ov.caption;
    cap.style.opacity = String(c ? c.o : 0);
    if (c) { capZh.textContent = c.zh; capEn.textContent = c.en; }
    ui.style.zIndex = ov.hud ? '101' : '';
  };
`;

/** Everything the page needs to be driven by hand: the loop, a focus helper and the overlay. */
const INSTALL = `
  const sf = window.__sf;
  const b = sf.battle;
  const s = b.sim;
  const rig = b.rig;
  sf.app.setFrame(null);
  const scratch = rig.focus.clone();
  sf.F = (x, z, lift = 0) => scratch.set(x - 2000, b.terrain.heightAt(x, z) + lift, z - 2000);
  sf.hq = () => { const k = s.teams[0].hq; return { x: s.buildingX(k), z: s.buildingZ(k) }; };
  sf.T = { now: performance.now() + 60, dt: 1000 / ${FPS} };
  /* One video frame: the shot's own camera, then n simulation steps and one render at a fixed 1/30 s. */
  sf.tick = (i, n, ov) => {
    if (sf.hook) sf.hook(i, n);
    sf.T.now += sf.T.dt;
    b.loop.paused = true;
    b.loop.stepOnce(n);
    b.loop.frame(sf.T.now);
    sf.overlay(ov);
  };
  /* Steps of the game without a picture, for setting a scene up before the shot starts. */
  sf.roll = (n) => { for (let k = 0; k < n; k++) b.step(); };
  /* The plates over the buildings and the bars over the hurt are part of the interface: without it they go too. */
  sf.clean = () => { b.view.badges.sprite.visible = false; b.view.bars.sprite.visible = false; };
  const V3 = rig.focus.constructor;
  /* A point of the world from a place on the field and a height over the ground. */
  sf.P = (x, z, lift = 0) => new V3(x - 2000, b.terrain.heightAt(x, z) + lift, z - 2000);
  /* The film's own lens: a field of view in degrees, or null for the game's. */
  const setFov = b.view.setFov.bind(b.view);
  b.view.setFov = (f) => setFov(sf.fov ?? f);
  /* The trigger of the film: a shot says when the pilot fires, whatever the pointer is doing. */
  const control = s.heroControl.bind(s);
  s.heroControl = (mx, mz, ax, az, fire, climb, sprint, jump, glide) => control(mx, mz, ax, az, fire || sf.trigger === true, climb, sprint, jump, glide);
  /* A camera of the film's own: stand at a point, look at another. */
  sf.cam = (pos, look, far = 0) => rig.lookFrom(pos, look, far);
  /* The sky of the shot: 0 clear, 1 blizzard, 2 aurora night. The plan is rewritten from this step on. */
  sf.sky = (kind) => {
    const wp = s.weatherPlan;
    const k = wp.indexAt(s.step);
    wp.kinds[k] = kind;
    wp.starts[k] = s.step - 1e7;
    for (let j = k + 1; j < wp.starts.length; j++) {
      wp.starts[j] = s.step + 1e9;
      wp.kinds[j] = 0;
    }
    s.weather = kind;
  };
  /* A shake of the lens, the same every time: sines that never line up. */
  sf.shake = (i, amp) => [Math.sin(i * 1.7) + Math.sin(i * 0.9 + 1.3) * 0.6, Math.sin(i * 2.3 + 0.4) + Math.sin(i * 1.1 + 2.1) * 0.6, Math.sin(i * 1.3 + 0.9) * 0.7].map((v) => v * amp);
  /* A field of two lines facing each other: the order of the day for most of the ground shots. */
  sf.lines = (x0, z0, mine, theirs, gap, ranks, kinds) => {
    const a = [];
    const c = [];
    for (let r = 0; r < ranks; r++) {
      for (let k = 0; k < mine[1]; k++) {
        const id = s.spawnUnit(kinds[(r + k) % kinds.length], 0, x0 + r * 14, z0 - ((mine[1] - 1) * mine[0]) / 2 + k * mine[0]);
        if (id >= 0) a.push(id);
      }
      for (let k = 0; k < theirs[1]; k++) {
        const id = s.spawnUnit(kinds[(r * 2 + k + 1) % kinds.length], 1, x0 + gap + r * 14, z0 - ((theirs[1] - 1) * theirs[0]) / 2 + k * theirs[0]);
        if (id >= 0) c.push(id);
      }
    }
    s.setStance(0, 1, 1);
    return [a, c];
  };
`;

const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, u) => a + (b - a) * u;

/** What is written over a frame of a shot: fades, the flash of a cut, the caption and the title. */
function overlayFor(shot, i) {
  const t = i / FPS;
  const end = shot.frames / FPS;
  let fade = 0;
  if (shot.fadeIn) fade = Math.max(fade, 1 - Math.min(1, t / shot.fadeIn));
  if (shot.fadeOut) fade = Math.max(fade, Math.min(1, (t - (end - shot.fadeOut)) / shot.fadeOut));
  const flash = shot.flashIn ? Math.max(0, 1 - t / shot.flashIn) ** 2 * 0.85 : 0;
  const out = { fade, flash, hud: shot.hud === true };
  if (shot.caption) {
    const o = Math.min(1, Math.max(0, (t - 0.35) / 0.5)) * Math.min(1, Math.max(0, (end - 0.3 - t) / 0.45));
    out.caption = { ...shot.caption, o: ease(o) };
  }
  if (shot.title) {
    const o = Math.min(1, Math.max(0, (t - 0.25) / 0.9)) * (shot.fadeOut ? 1 : Math.min(1, Math.max(0, (end - 0.25 - t) / 0.6)));
    out.title = { ...shot.title, o: ease(o), spacing: (0.3 + 0.1 * (t / end)).toFixed(3) + 'em' };
  }
  return out;
}

/**
 * Each shot: what the page is told before the first frame, and what it is told on every frame.
 * `n` is the number of frames of the shot.
 */
const SHOT_CODE = {
  /* From orbit down to the world. */
  open: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const rig = sf.battle.rig;
      const hq = sf.hq();
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        const d = Math.exp(Math.log(3.2e7) + (Math.log(1.4e5) - Math.log(3.2e7)) * e);
        rig.set(d, 0.2 + 0.5 * u, 0.98 - 0.42 * e, sf.F(hq.x, hq.z));
      };
    }, n),

  /* The title, over the base and the gas giant: the framing the game's own title screen uses. */
  title: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const rig = sf.battle.rig;
      const hq = sf.hq();
      sf.hook = (i) => {
        const u = i / (n - 1);
        rig.set(190 - 40 * u, -0.06 + 0.2 * u, 0.13 - 0.03 * u, sf.F(hq.x, hq.z, 34));
      };
    }, n),

  /* A base that has grown, its people marching out: the camera comes down low and turns round it. */
  /* The camp's machines drawn up in ranks outside it, and a crane that starts among them and rises to the whole camp. */
  command: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const st = s.teams[0];
      st.minerals = 99999;
      st.rare = 9999;
      /* A camp of this size has its technologies by now: without them most of the plan below is still locked. */
      s.tech[0].fill(1);
      const cell = Math.floor(hq.z / 8) * 500 + Math.floor(hq.x / 8);
      /* Power first, then what a camp of this size would have put up by the middle of the act. */
      const plan = [[1, 4, 12], [1, 4, 14], [14, 4, 16], [13, 5, 18], [3, 5, 16], [3, 6, 18], [2, 5, 16], [10, 5, 16], [10, 6, 18], [6, 5, 16], [7, 6, 18], [4, 6, 18], [21, 7, 20], [5, 8, 22], [5, 8, 22], [25, 8, 22]];
      for (const [kind, lo, hi] of plan) {
        if (!s.buildingUnlocked(0, kind)) continue;
        const spot = s.findSpot(kind, cell, lo, hi);
        if (spot < 0) continue;
        s.issue({ t: 'build', team: 0, kind, cx: spot % 500, cz: (spot / 500) | 0 });
        /* The order is carried out on the next step, so that the next spot is looked for around what stands. */
        sf.roll(1);
      }
      sf.roll(2400);
      /*
       * One kind to a rank, the tallest at the back, facing out of the camp. The ranks stand where the whole
       * block of them is clear of what the plan put up, as near the camp as that allows.
       */
      const rows = [[3, 8, 11], [13, 12, 7], [17, 8, 11], [4, 6, 14]];
      const cz = hq.z + 48;
      const slots = [];
      rows.forEach(function ([kind, files, gap], r) {
        for (let k = 0; k < files; k++) slots.push({ kind, r, z: cz + (k - (files - 1) / 2) * gap });
      });
      const blocked = (x0) => slots.some((p) => s.grid.isBlockedAt(x0 - p.r * 15, p.z));
      let x0 = hq.x + 164;
      while (blocked(x0) && x0 < hq.x + 420) x0 += 8;
      const ids = [];
      for (const p of slots) {
        const id = s.spawnUnit(p.kind, 0, x0 - p.r * 15, p.z);
        if (id < 0) continue;
        s.uHeading[id] = Math.PI / 2;
        ids.push(id);
      }
      sf.roll(30);
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const rig = sf.battle.rig;
      const hq = sf.hq();
      /* The line of sight runs from the camera through the ranks to the core. */
      const cx = hq.x + 142;
      const cz = hq.z + 48;
      const yaw0 = Math.atan2(hq.x - cx, hq.z - cz);
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        rig.set(78 * (300 / 78) ** e, yaw0 + 0.14 - 0.34 * e, 0.2 + 0.24 * e, sf.F(cx + (hq.x + 80 - cx) * e, cz + (hq.z + 34 - cz) * e, 5 + 5 * e));
      };
    }, n);
  },
  /* The pilot runs up to a tank and climbs in; the tank leads a column out while the camera tracks beside it and lets it pull ahead. */
  armor: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 200;
      const z0 = hq.z - 150;
      /* A pilot on foot is the hero from the first frame: the command machine it left stands at the camp, out of reach. */
      const pilot = s.spawnUnit(5, 0, x0, z0);
      s.setHero(pilot);
      const tank = s.spawnUnit(3, 0, x0 + 10, z0);
      s.uHeading[tank] = Math.PI / 2;
      sf.tank = tank;
      const column = [];
      for (let k = 0; k < 5; k++) {
        const id = s.spawnUnit(k % 2 ? 4 : 3, 0, x0 - 26 - k * 16, z0 + (k % 2 ? 9 : -9));
        if (id < 0) continue;
        s.uHeading[id] = Math.PI / 2;
        column.push(id);
      }
      s.issue({ t: 'move', team: 0, ids: column, x: x0 + 400, z: z0, attack: true });
      /* Somebody to shoot at, far enough ahead that the first frames are quiet. */
      const foes = [];
      for (let k = 0; k < 4; k++) {
        const id = s.spawnUnit(k % 2 ? 3 : 13, 1, x0 + 118 + (k % 2) * 12, z0 - 16 + k * 11);
        if (id >= 0) foes.push(id);
      }
      s.setStance(0, 1, 1);
      sf.foes = foes;
      sf.roll(2);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const tank = sf.tank;
      const tx = s.uX[tank];
      const tz = s.uZ[tank];
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        b.heroYaw = Math.PI / 2;
        if (i === 30) b.mount();
        sf.trigger = i >= 34;
        const k = sf.shake(i, i > 30 ? 0.02 : 0);
        const pos = sf.P(tx + 2 + 9 * e, tz + 13, 1.4 + 1.2 * e);
        pos.y += k[1];
        sf.fov = 42 - 8 * e;
        sf.cam(pos, sf.P(s.uX[tank], s.uZ[tank], 2.2));
      };
    }, n);
  },

  /* Inside the line: the pilot's own eyes, running between the machines as they fire. */
  eyes: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 220;
      const z0 = hq.z - 150;
      const mine = [];
      const theirs = [];
      const kinds = [3, 4, 13, 17];
      for (let r = 0; r < 3; r++) {
        for (let k = -4; k <= 4; k++) {
          /* The middle of the line is left open: it is the lane the pilot runs down. */
          if (k === 0) continue;
          const id = s.spawnUnit(kinds[(r + k + 8) % kinds.length], 0, x0 + r * 18, z0 + k * 13);
          if (id >= 0) mine.push(id);
        }
      }
      for (let r = 0; r < 2; r++) {
        for (let k = -5; k <= 5; k++) {
          const id = s.spawnUnit(kinds[(r * 2 + k + 10) % kinds.length], 1, x0 + 150 + r * 16, z0 + k * 13);
          if (id >= 0) theirs.push(id);
        }
      }
      s.setStance(0, 1, 1);
      s.issue({ t: 'move', team: 1, ids: theirs, x: x0 + 40, z: z0, attack: true });
      const mech = s.heroId;
      s.uX[mech] = x0 - 26;
      s.uZ[mech] = z0;
      sf.roll(90);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.press('KeyE');
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      /* The lane between the ranks is the middle of the line: put the pilot on it exactly. */
      s.uZ[s.heroId] = sf.hq().z - 150;
      sf.roll(4);
    });
    await page.keyboard.press('KeyV');
    await page.evaluate(() => {
      const sf = window.__sf;
      for (let k = 0; k < 40; k++) sf.tick(k, 0, { fade: 1 });
    });
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      sf.hook = (i) => {
        const u = i / (n - 1);
        b.heroYaw = Math.PI / 2 + 0.05 * Math.sin(u * 9);
        b.fpPitch = -0.1 - 0.14 * u;
      };
    }, n);
  },

  /* A heavy machine walks past the lens: the camera sits on the ice, looks up at it, and cranes up as it goes by. */
  mech: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 200;
      const z0 = hq.z - 150;
      const hero = s.spawnUnit(4, 0, x0, z0);
      s.setHero(hero);
      s.uHeading[hero] = Math.PI / 2;
      sf.pilot = hero;
      const wing = [];
      for (const [dx, dz, kind] of [[-24, -18, 4], [-28, 16, 17], [-52, -6, 13], [-48, 30, 17], [-56, -34, 4]]) {
        const id = s.spawnUnit(kind, 0, x0 + dx, z0 + dz);
        if (id < 0) continue;
        s.uHeading[id] = Math.PI / 2;
        wing.push(id);
      }
      s.issue({ t: 'move', team: 0, ids: wing, x: x0 + 400, z: z0, attack: true });
      const foes = [];
      for (let k = 0; k < 8; k++) {
        const id = s.spawnUnit(k % 2 ? 3 : 13, 1, x0 + 140 + (k % 4) * 10, z0 - 30 + k * 9);
        if (id >= 0) foes.push(id);
      }
      s.setStance(0, 1, 1);
      sf.roll(2);
      sf.at = { x0, z0 };
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.down('KeyW');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const hero = sf.pilot;
      const { x0, z0 } = sf.at;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        b.heroYaw = Math.PI / 2;
        sf.trigger = true;
        const k = sf.shake(i, 0.03);
        const pos = sf.P(x0 + 44, z0 - 24, 1.2 + 5 * e);
        pos.x += k[0];
        pos.y += k[1];
        sf.fov = 38 - 6 * e;
        sf.cam(pos, sf.P(s.uX[hero], s.uZ[hero], 6.5));
      };
    }, n);
  },

  /* The blizzard: a column comes out of the white toward the lens. */
  storm: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 200;
      const z0 = hq.z - 150;
      sf.sky(1);
      const ids = [];
      for (let r = 0; r < 12; r++) {
        for (let k = 0; k < 4; k++) {
          const id = s.spawnUnit(1, 0, x0 - r * 4.5, z0 + (k - 1.5) * 3.2);
          if (id >= 0) ids.push(id);
        }
      }
      for (const dz of [-10, 10]) {
        const id = s.spawnUnit(3, 0, x0 - 34, z0 + dz);
        if (id >= 0) ids.push(id);
      }
      s.issue({ t: 'move', team: 0, ids, x: x0 + 400, z: z0, attack: false });
      sf.roll(90);
      sf.lead = ids[0];
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const lead = sf.lead;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        const x = s.uX[lead];
        const z = s.uZ[lead];
        const k = sf.shake(i, 0.04);
        const pos = sf.P(x + 24 - 9 * e, z + 4 - 5 * e, 1.2);
        pos.y += k[1];
        sf.fov = 44 - 8 * e;
        sf.cam(pos, sf.P(x - 6, z, 1.9));
      };
    }, n);
  },

  /* The aurora night: two lines closing, the camera pulling up and back from behind the near line. */
  night: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 300;
      const z0 = hq.z - 60;
      sf.sky(2);
      const [mine, theirs] = sf.lines(x0, z0, [14, 12], [14, 10], 120, 2, [3, 4, 13, 17]);
      s.issue({ t: 'move', team: 0, ids: mine, x: x0 + 120, z: z0, attack: true });
      s.issue({ t: 'move', team: 1, ids: theirs, x: x0, z: z0, attack: true });
      sf.roll(150);
      sf.at = { x0, z0 };
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const rig = sf.battle.rig;
      const { x0, z0 } = sf.at;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        /* From behind the far line, looking back over both lines at the curtains of light. */
        const d = 80 + 150 * e;
        const h = 10 + 30 * e;
        sf.fov = 58;
        sf.cam(sf.P(x0 + 60 + 0.932 * d, z0 - 0.362 * d, h), sf.P(x0 + 60, z0, h + 0.05 * d));
      };
    }, n);
  },

  /* The hover warship comes in over the lens, which stands on the ice and turns to watch it go. */
  hover: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 200;
      const z0 = hq.z - 150;
      const ship = s.spawnUnit(8, 0, x0, z0);
      s.setHero(ship);
      s.uAlt[ship] = 26;
      s.uHeading[ship] = Math.PI / 2;
      sf.ship = ship;
      const wing = [];
      for (const [dx, dz] of [[-75, -42], [-85, 46]]) {
        const id = s.spawnUnit(8, 0, x0 + dx, z0 + dz);
        if (id < 0) continue;
        s.uAlt[id] = 32;
        s.uHeading[id] = Math.PI / 2;
        wing.push(id);
      }
      s.issue({ t: 'move', team: 0, ids: wing, x: x0 + 600, z: z0, attack: true });
      const foes = [];
      for (let k = 0; k < 10; k++) {
        const id = s.spawnUnit(k % 2 ? 3 : 4, 1, x0 + 330 + (k % 5) * 12, z0 - 30 + k * 7);
        if (id >= 0) foes.push(id);
      }
      s.setStance(0, 1, 1);
      sf.roll(2);
      sf.at = { x0, z0 };
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.down('KeyW');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const ship = sf.ship;
      const { x0, z0 } = sf.at;
      sf.hook = (i) => {
        const u = i / (n - 1);
        b.heroYaw = Math.PI / 2;
        sf.trigger = true;
        const k = sf.shake(i, 0.05 * u);
        const pos = sf.P(x0 + 72, z0 + 9, 1.6);
        pos.y += k[1];
        sf.fov = 58 - 20 * u;
        sf.cam(pos, sf.P(s.uX[ship], s.uZ[ship], s.uAlt[ship] + 3));
      };
    }, n);
  },

  /* The fighter: the camera starts on the nose and pulls back along the fuselage to the tail. */
  fighter: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 120;
      const z0 = hq.z - 150;
      const jet = s.spawnUnit(20, 0, x0, z0);
      s.setHero(jet);
      s.uAlt[jet] = 110;
      s.uHeading[jet] = Math.PI / 2;
      sf.jet = jet;
      const wing = [];
      for (const [dx, dz] of [[-46, -30], [-52, 32]]) {
        const id = s.spawnUnit(20, 0, x0 + dx, z0 + dz);
        if (id < 0) continue;
        s.uAlt[id] = 118;
        s.uHeading[id] = Math.PI / 2;
        wing.push(id);
      }
      s.issue({ t: 'move', team: 0, ids: wing, x: x0 + 900, z: z0, attack: true });
      const [mine, theirs] = sf.lines(x0 + 60, z0, [16, 8], [16, 8], 150, 2, [3, 4, 13, 17]);
      s.issue({ t: 'move', team: 0, ids: mine, x: x0 + 300, z: z0, attack: true });
      s.issue({ t: 'move', team: 1, ids: theirs, x: x0 + 60, z: z0, attack: true });
      /* The machines below hold their fire: the point of the shot is the fighter, not its last second. */
      sf.ceasefire = theirs;
      sf.roll(2);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.down('KeyW');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const jet = sf.jet;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        b.heroYaw = Math.PI / 2;
        sf.trigger = true;
        for (const k of sf.ceasefire) s.uCd[k] = 1;
        const x = s.uX[jet];
        const z = s.uZ[jet];
        const alt = s.uAlt[jet];
        const k = sf.shake(i, 0.12);
        const pos = sf.P(x - 5 - 17 * e, z + 4 * e, alt + 1.8 + 6 * e);
        pos.y += k[1];
        sf.fov = 72 - 24 * e;
        sf.cam(pos, sf.P(x + 80 + 30 * e, z, alt - 6 - 10 * e));
      };
    }, n);
  },

  /* The lander comes down in front of the lens with its wingmen behind it. */
  lander: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const x0 = hq.x + 200;
      const z0 = hq.z - 150;
      const ship = s.spawnUnit(9, 0, x0, z0);
      s.setHero(ship);
      s.uAlt[ship] = 70;
      s.uHeading[ship] = Math.PI / 2;
      sf.ship = ship;
      const wing = [];
      for (const [dx, dz] of [[-62, -46], [-74, 42], [-136, -4]]) {
        const id = s.spawnUnit(9, 0, x0 + dx, z0 + dz);
        if (id < 0) continue;
        s.uAlt[id] = 78;
        s.uHeading[id] = Math.PI / 2;
        wing.push(id);
      }
      s.issue({ t: 'move', team: 0, ids: wing, x: x0 + 20, z: z0, attack: false });
      /* The troops it is bringing stand waiting on the ice. */
      const wait = [];
      for (let k = 0; k < 24; k++) {
        const id = s.spawnUnit(1, 0, x0 + 96 + (k % 6) * 4, z0 - 44 + Math.floor(k / 6) * 4);
        if (id >= 0) wait.push(id);
      }
      sf.roll(2);
      sf.at = { x0, z0 };
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyC');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const ship = sf.ship;
      const { x0, z0 } = sf.at;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        b.heroYaw = Math.PI / 2;
        const k = sf.shake(i, 0.05);
        const pos = sf.P(x0 + 78, z0 + 20, 1.5);
        pos.y += k[1];
        sf.fov = 52 - 14 * e;
        sf.cam(pos, sf.P(s.uX[ship], s.uZ[ship], s.uAlt[ship] + 3));
      };
    }, n);
  },
  /* Four hundred units in two lines across the open: the camera comes down from above them to the line. */
  battle: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const mine = [];
      const theirs = [];
      const front = [3, 4, 13, 17];
      const rear = [15, 7, 15, 3];
      for (let i = 0; i < 200; i++) {
        const rank = Math.floor(i / 50);
        const kind = rank < 2 ? front[i % 4] : rear[i % 4];
        const a = s.spawnUnit(kind, 0, hq.x + 160 + (i % 50) * 14, hq.z - 110 + rank * 14);
        const b = s.spawnUnit(kind, 1, hq.x + 160 + (i % 50) * 14, hq.z + 4 + rank * 14);
        if (a >= 0) mine.push(a);
        if (b >= 0) theirs.push(b);
      }
      /* The warlord's side is at peace until someone strikes: this is the battle, so it is war. */
      s.setStance(0, 1, 1);
      s.issue({ t: 'move', team: 0, ids: mine, x: hq.x + 500, z: hq.z + 30, attack: true });
      s.issue({ t: 'move', team: 1, ids: theirs, x: hq.x + 500, z: hq.z - 60, attack: true });
      sf.roll(200);
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const rig = sf.battle.rig;
      const hq = sf.hq();
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        rig.set(280 - 190 * e, 0.3 + 0.45 * u, 0.55 - 0.39 * e, sf.F(hq.x + 510, hq.z - 30 - 16 * e, 4));
      };
    }, n);
  },

  /* The pilot out of the machine, running. */
  foot: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const i = s.heroId;
      s.uX[i] = hq.x + 90;
      s.uZ[i] = hq.z + 120;
      sf.roll(2);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.press('KeyE');
    await page.evaluate(() => window.__sf.roll(4));
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      sf.hook = (i) => {
        const u = i / (n - 1);
        b.heroYaw = 0.25 + 1.5 * u * u;
        b.heroDist = 5.2 + 3 * u;
        b.heroPitch = 0.2 - 0.06 * u;
      };
    }, n);
  },

  /* The fifth realm: the body lifts off the ground and holds forty metres up. */
  soar: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const i = s.heroId;
      s.uX[i] = hq.x + 90;
      s.uZ[i] = hq.z + 120;
      s.hero.realm = 5;
      sf.roll(2);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.press('KeyE');
    await page.evaluate(() => window.__sf.roll(4));
    await page.keyboard.down('Space');
    await page.evaluate(() => window.__sf.roll(90));
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      sf.hook = (i) => {
        const u = i / (n - 1);
        b.heroYaw = 0.4 + 1.9 * u;
        b.heroDist = 9 + 5 * u;
        b.heroPitch = 0.55 - 0.37 * u;
      };
    }, n);
  },

  /* The seventh realm: the star is kindled and the day comes up over the ridge. */
  star: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const i = s.heroId;
      s.uX[i] = hq.x + 90;
      s.uZ[i] = hq.z + 120;
      s.hero.realm = 7;
      /* The night before the shot: the star is put out, and the sky is given two seconds to turn. */
      s.hero.star = 2;
      sf.roll(2);
    });
    await page.keyboard.press('Tab');
    await page.evaluate(() => window.__sf.roll(2));
    await page.keyboard.press('KeyE');
    /* Out of the machine and away from it, so that the body is alone under the stars. */
    await page.evaluate(() => {
      window.__sf.battle.heroYaw = 3.6;
    });
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.evaluate(() => {
      const sf = window.__sf;
      sf.roll(200);
      /* Let the sky come down to night before the first frame is taken. */
      for (let k = 0; k < 90; k++) sf.tick(k, 0, { fade: 1 });
    });
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      /* Where the star stands at noon (SUN_DIR in game/src/render/sun.ts). */
      const SUN_AZIMUTH = Math.atan2(0.62, -0.69);
      sf.hook = (i) => {
        const u = i / (n - 1);
        /* A second of night, then the star is kindled and the day comes up where the camera is looking. */
        if (i === 45) s.commandStar();
        b.heroYaw = SUN_AZIMUTH + 1.22 + 0.12 * u;
        b.heroDist = 7.5 - 1.5 * u;
        b.heroPitch = 0.08 + 0.03 * u;
      };
    }, n);
  },

  /* The master of the tide at the well, its ice on and its frost burst marked on the ground. */
  boss: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const i = s.heroId;
      s.hero.realm = 2;
      const hq = s.teams[3].hq;
      s.uX[i] = s.buildingX(hq) + 30;
      s.uZ[i] = s.buildingZ(hq);
      if (!s.persuade()) throw new Error('the keepers of the still well would not listen');
      s.uX[i] = 964 - 45;
      s.uZ[i] = 836;
      s.beasts.nestsRazed = 1;
      s.spawnUnit(3, 0, 964 - 70, 836 + 40);
      s.spawnUnit(4, 0, 964 - 60, 836 + 60);
      s.spawnUnit(3, 0, 964 - 80, 836 + 20);
      /* The goals of the act are ticked by the simulation itself: give it the steps to notice them. */
      let n = 0;
      while (!s.canLightWell() && n++ < 900) b.step();
      if (!s.lightWell(964, 836)) throw new Error('the well would not light');
      const boss = s.beasts.boss;
      if (boss < 0) throw new Error('the master of the tide did not wake');
      /* A third of its life gone: the ice comes on and the ring of the frost burst is marked. */
      s.uHp[boss] = s.uHp[boss] * (2 / 3) - 1;
      s.damage(-1, boss, 1, 2);
      n = 0;
      while (s.beasts.novaWarn <= 0 && n++ < 2400) b.step();
      sf.roll(70);
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const rig = sf.battle.rig;
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        const boss = s.beasts.boss;
        const x = boss >= 0 ? s.uX[boss] : 964;
        const z = boss >= 0 ? s.uZ[boss] : 836;
        rig.set(120 - 35 * e, 0.55 + 0.6 * u, 0.5 - 0.14 * e, sf.F(x, z, 6));
      };
    }, n);
  },

  /* The well is lit and the camera goes up to the planet, where the other wells answer. */
  well: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const i = s.heroId;
      s.hero.realm = 2;
      const hq = s.teams[3].hq;
      s.uX[i] = s.buildingX(hq) + 30;
      s.uZ[i] = s.buildingZ(hq);
      if (!s.persuade()) throw new Error('the keepers of the still well would not listen');
      s.uX[i] = 964 - 45;
      s.uZ[i] = 836;
      s.beasts.nestsRazed = 1;
      s.spawnUnit(3, 0, 964 - 70, 836 + 40);
      sf.battle.rig.set(380, 0.6, 0.8, sf.F(964, 836));
      let n = 0;
      while (!s.canLightWell() && n++ < 900) sf.battle.step();
      sf.roll(4);
      for (let k = 0; k < 4; k++) sf.tick(k, 0, { fade: 1 });
    });
    await page.keyboard.press('KeyL');
    await page.evaluate(() => {
      const sf = window.__sf;
      sf.roll(2);
      if (!sf.battle.cine.on) throw new Error('the well would not light');
    });
    /* The cutscene is a pure function of its own clock: it is played from 0 to 7.4 s in the shot's 7.2 s. */
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const dt = 1 / 30;
      sf.hook = (i) => {
        b.cine.t = Math.max(0, (i / n) * 7.4 - dt);
      };
    }, n);
  },

  /* The fleet in orbit, the galaxy behind it. */
  fleet: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const hq = sf.hq();
      const heading = 0.86;
      for (const [kind, along] of [[12, 0], [10, -560], [10, -400], [11, 420], [11, 640]]) {
        const id = s.spawnUnit(kind, 0, hq.x + Math.sin(heading) * along, hq.z + Math.cos(heading) * along);
        if (id < 0) continue;
        s.uAlt[id] = 180000;
        s.uHeading[id] = heading;
        /* They hold their fire: a shot from orbit is a column of light over a battle nobody is watching. */
        s.uCd[id] = 1;
      }
      sf.roll(2);
      b.toggleOrbit();
      sf.roll(2);
      for (let k = 0; k < 30; k++) sf.tick(k, 0, { fade: 1 });
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      const rig = b.rig;
      const s = b.sim;
      const hq = sf.hq();
      const ships = [];
      for (let k = 0; k < s.uHigh; k++) if (s.uAlive[k] === 1 && s.uKind[k] >= 10 && s.uKind[k] <= 12) ships.push(k);
      sf.hook = (i) => {
        const u = i / (n - 1);
        rig.set(880 - 180 * u, 2.43 + 0.09 * u, 0.16, sf.F(hq.x, hq.z, 180000));
        /* A ship with a target turns its bow to it; keep the line square to the camera, and the guns cold. */
        for (const k of ships) {
          s.uHeading[k] = 0.86;
          s.uCd[k] = 1;
        }
      };
    }, n);
  },

  /* A cruiser at the edge of the world: the camera flies the length of the hull and leaves it astern. */
  hull: async (page, n) => {
    await page.evaluate(() => {
      const sf = window.__sf;
      const b = sf.battle;
      const s = b.sim;
      const hq = sf.hq();
      const heading = 0.86;
      const ships = [];
      for (const [kind, along, across] of [[12, 0, 0], [10, -520, 260], [11, 520, -300]]) {
        const id = s.spawnUnit(kind, 0, hq.x + Math.sin(heading) * along - Math.cos(heading) * across, hq.z + Math.cos(heading) * along + Math.sin(heading) * across);
        if (id < 0) continue;
        s.uAlt[id] = 180000;
        s.uHeading[id] = heading;
        s.uCd[id] = 1;
        ships.push(id);
      }
      sf.ships = ships;
      sf.roll(2);
      b.toggleOrbit();
      sf.roll(2);
      for (let k = 0; k < 30; k++) sf.tick(k, 0, { fade: 1 });
    });
    await page.evaluate((n) => {
      const sf = window.__sf;
      const s = sf.battle.sim;
      const hq = sf.hq();
      const V3 = sf.battle.rig.focus.constructor;
      const heading = 0.86;
      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      const sx = -Math.cos(heading);
      const sz = Math.sin(heading);
      const cx = hq.x - 2000;
      const cz = hq.z - 2000;
      /* A point given as metres along the ship, metres across it and metres above it. */
      const at = (along, across, up) => new V3(cx + fx * along + sx * across, 180000 + up, cz + fz * along + sz * across);
      sf.hook = (i) => {
        const u = i / (n - 1);
        const e = u * u * (3 - 2 * u);
        for (const k of sf.ships) {
          s.uHeading[k] = heading;
          s.uCd[k] = 1;
        }
        sf.fov = 48 - 10 * e;
        sf.cam(at(820 - 1500 * u, 300 - 60 * u, 110 - 50 * e), at(160 - 400 * u, 0, 0));
      };
    }, n);
  },

  /* The old station in orbit, and the lane through the rocks: two shots of the voyage that the first cut left out. */
  station: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 19.3 + (i / n) * 4.8 - 1 / 30;
      };
    }, n),
  belt: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 27.2 + (i / n) * 4.8 - 1 / 30;
      };
    }, n),

  /* The end of the act: the ship leaves the pad. The cutscene is a function of its clock, so it is set per frame. */
  lift: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 4.4 + (i / n) * 7.4 - 1 / 30;
      };
    }, n),
  upper: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 12.5 + (i / n) * 4.8 - 1 / 30;
      };
    }, n),
  gate: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 33.0 + (i / n) * 7.2 - 1 / 30;
      };
    }, n),
  end: (page, n) =>
    page.evaluate((n) => {
      const sf = window.__sf;
      const b = sf.battle;
      b.startVoyage();
      sf.roll(2);
      sf.hook = (i) => {
        b.voyage.t = 40.2 + (i / n) * 5.6 - 1 / 30;
      };
    }, n),
};

/** Keys let go of in the middle of a shot, on the frame they are let go. */
const ON_FRAME = {
  /* The lander: the throttle is let go half way, and the rest of the shot is the descent. */
  lander: async (page, i) => {
    if (i === 60) await page.keyboard.up('KeyW');
  },
};

async function open(browser, shot) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (let i = 0; ; i++) {
    try {
      await page.goto(base + '/' + shot.url);
      break;
    } catch (e) {
      if (i > 30) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 180_000 });
  await page.evaluate(([install, overlay, hud]) => {
    new Function(install)();
    new Function(overlay)();
    /* Shots without the interface keep only the game's own flashes; the panels that would sit on the bars go. */
    const hide = document.createElement('style');
    hide.textContent = hud
      ? '.hud-tl, .hud-bc, .hud-help, .hud-tip, .fps { visibility: hidden !important; }'
      : '#ui > *:not(.hud-veil):not(.hud-flash) { visibility: hidden !important; }';
    document.head.appendChild(hide);
    if (!hud) window.__sf.clean();
  }, [INSTALL, OVERLAY, shot.hud === true]);
  return { page, errors };
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});

mkdirSync(frames, { recursive: true });
for (const shot of SHOTS) {
  if (only.length > 0 && !only.includes(shot.id)) continue;
  rmSync(join(frames, shot.id), { recursive: true, force: true });
  mkdirSync(join(frames, shot.id), { recursive: true });
  const t0 = Date.now();
  const { page, errors } = await open(browser, shot);
  await SHOT_CODE[shot.id](page, shot.frames);
  /* The first picture drawn after the game's own loop is stopped can still be the one before it: draw it twice. */
  await page.evaluate((ov) => window.__sf.tick(0, 2, ov), overlayFor(shot, 0));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (let i = 0; i < shot.frames; i++) {
    if (ON_FRAME[shot.id]) await ON_FRAME[shot.id](page, i);
    await page.evaluate(([i, n, ov]) => window.__sf.tick(i, n, ov), [i, 2, overlayFor(shot, i)]);
    if (i % every !== 0) continue;
    /* Two real frames, so the picture of this one is on the canvas before it is taken. */
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: join(frames, shot.id, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality });
  }
  const info = await page.evaluate(() => ({ backend: window.__sf.backend, errors: window.__sf.errors, stats: window.__sf.battle.loop.stats, dbg: window.__sf.dbg ?? [] }));
  await page.close();
  if (info.dbg.length > 0) console.log('  ' + info.dbg.map((d) => JSON.stringify(d)).join('\n'));
  console.log(`${shot.id}: ${shot.frames} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s, backend ${info.backend}, render ${info.stats.renderMs.toFixed(1)} ms${errors.length ? ', page errors ' + errors.join(' | ') : ''}${info.errors.length ? ', game errors ' + info.errors.join(' | ') : ''}`);
}
await browser.close();
