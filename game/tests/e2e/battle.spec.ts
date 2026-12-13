import { expect, test, type Page } from '@playwright/test';

/*
 * End-to-end checks of the greybox battle (M1). They drive the real page: the same code a player runs,
 * in headless Chrome with the WebGPU backend where the machine has it.
 */

interface Stats {
  simMs: number;
  renderMs: number;
  frameMs: number;
  steps: number;
  dropped: number;
}

interface BattleLike {
  sim: {
    step: number;
    uHigh: number;
    bHigh: number;
    heroId: number;
    winner: number;
    hash(): number;
    stepOnce(): void;
    spawnUnit(kind: number, team: number, x: number, z: number): number;
    issue(cmd: unknown): void;
    findSpot(kind: number, nearCell: number, minRing: number, maxRing: number): number;
    uAlive: Uint8Array;
    uTeam: Uint8Array;
    uOrder: Uint8Array;
    uKind: Uint8Array;
    uX: Float32Array;
    uZ: Float32Array;
    uAlt: Float32Array;
    uHp: Float32Array;
    bAlive: Uint8Array;
    bKind: Uint8Array;
    bTeam: Uint8Array;
    bCx: Int16Array;
    bCz: Int16Array;
    bQueue: Uint8Array;
    bProgress: Float32Array;
    teams: Array<{ minerals: number; rare: number; hq: number; units: number }>;
    beasts: { lit: boolean; wave: number; boss: number; role: Uint8Array; nestsRazed: number };
    hero: { realm: number; air: number; soar: number; stamina: number; star: number };
    nightNow(): number;
    hourNow(): number;
    coreSenses(x: number, z: number): boolean;
    /* The quest line (sim/guide.ts). */
    guideStep: number;
    coreOnline: boolean;
    smelted: number;
    kills: number;
    husks: { high: number; alive: Uint8Array; x: Float32Array; z: Float32Array };
    /* How the strongholds stand toward each other (sim/defs.ts STANCE_*). */
    stanceAt(a: number, b: number): number;
    hostile(a: number, b: number): boolean;
    blockaded(): boolean;
    talkTarget(): number;
    persuade(): boolean;
    ally(): boolean;
    buildingX(k: number): number;
    buildingZ(k: number): number;
    /* The missile silo (sim/links.ts, sim.ts). */
    bCd: Float32Array;
    strikes: number[][];
    siloReady(team: number): number;
    siloLeft(team: number): number;
    isSeenBy(team: number, x: number, z: number): boolean;
  };
  view: unknown;
  /** True while the cutscene of the well has the camera. */
  cinematic: boolean;
  terrain: { heightAt(x: number, z: number): number };
  rig: {
    dist: number;
    yaw: number;
    pitch: number;
    focus: { x: number; y: number; z: number; clone(): { set(x: number, y: number, z: number): unknown } };
    target(dist: number, yaw: number, pitch: number, focus?: unknown): void;
    snap(): void;
    update(dt: number): void;
    zoomBy(steps: number): void;
  };
  loop: { stats: Stats; paused: boolean };
  selection: number[];
  mode: string;
  worldToScreen(x: number, y: number, z: number, out: { x: number; y: number }): boolean;
  unitToScreen(id: number, out: { x: number; y: number }): boolean;
  buildingToScreen(k: number, out: { x: number; y: number }): boolean;
  save(): Promise<void>;
  load(): Promise<void>;
}

const battleOf = (page: Page): Promise<BattleLike> =>
  page.evaluate(() => window.__sf.battle as unknown as BattleLike);

/* Most checks want the base as it stands once the opening is over: `?skip` starts there. */
async function boot(page: Page, query = '?skip=1'): Promise<string[]> {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
  return pageErrors;
}

/**
 * Stand the hero at the core of 静井 and talk its keepers round. Without this the main well stays shut,
 * whichever other goals are met (sim/act.ts).
 */
async function liftBlockade(page: Page): Promise<void> {
  await page.evaluate(() => {
    const sim = (window.__sf.battle as unknown as BattleLike).sim;
    const i = sim.heroId;
    const hq = sim.teams[3].hq;
    sim.hero.realm = 2;
    sim.uX[i] = sim.buildingX(hq) + 30;
    sim.uZ[i] = sim.buildingZ(hq);
    if (!sim.persuade()) throw new Error('the keepers of the still well would not listen');
  });
}

test('the battle boots, runs and reports no errors', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    return {
      backend: window.__sf.backend,
      errors: window.__sf.errors,
      step: b.sim.step,
      units: b.sim.teams[0].units,
      buildings: b.sim.bHigh,
      hero: b.sim.heroId,
      mode: b.mode,
    };
  });
  console.log('backend:', info.backend, 'step:', info.step, 'units:', info.units, 'buildings:', info.buildings);
  expect(info.errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(['webgpu', 'webgl2']).toContain(info.backend);
  expect(info.step).toBeGreaterThan(30);
  expect(info.hero).toBeGreaterThanOrEqual(0);
  expect(info.units).toBeGreaterThanOrEqual(1);
  expect(info.buildings).toBeGreaterThanOrEqual(4);
  expect(info.mode).toBe('command');
  await page.screenshot({ path: 'build/shots/battle.png' });
});

test('the camera runs from 3 metres to 100 000 kilometres without a cut', async ({ page }) => {
  const pageErrors = await boot(page);
  const distances = [3, 30, 300, 3000, 3e4, 3e5, 3e6, 3e7, 1e8];
  for (const d of distances) {
    await page.evaluate((dist) => {
      const b = window.__sf.battle as unknown as BattleLike;
      const id = b.sim.heroId;
      /* Look at the ground beside the hero machine, so the nearest shot stands next to it, not inside it. */
      const gx = b.sim.uX[id] + 14;
      const gz = b.sim.uZ[id];
      b.rig.target(dist, 0.6, 0.95, b.rig.focus.clone().set(gx - 2000, b.terrain.heightAt(gx, gz), gz - 2000));
      b.rig.snap();
    }, d);
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'build/shots/zoom-' + String(d).replace('+', '') + '.png' });
  }
  /* A low shot from beside the machine: horizon, haze, sky and the gas giant. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const id = b.sim.heroId;
    const x = b.sim.uX[id];
    const z = b.sim.uZ[id];
    b.rig.target(40, -0.5, 0.06, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z) + 6, z - 2000));
    b.rig.snap();
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'build/shots/vista.png' });

  /*
   * The far layer (planet, star, gas giant) is drawn under the near one: both passes must be on screen.
   * They are two passes into one picture, so the picture is composed by the render pipeline rather than by
   * clearing between two direct renders.
   */
  const layers = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    b.rig.target(300, 0.6, 0.95);
    b.rig.snap();
    const view = b.view as unknown as { farScene: { children: Array<{ children: unknown[] }> }; pipeline: unknown };
    const far = view.farScene;
    return { pipeline: view.pipeline !== null, scenes: far.children.length, bodies: far.children[0].children.length };
  });
  expect(layers.pipeline).toBe(true);
  expect(layers.scenes).toBe(1);
  /* Stars, the star, its glare, the gas giant, two moons, the planet and the air. */
  expect(layers.bodies).toBeGreaterThanOrEqual(8);
  /* The easing itself: from the battlefield to orbit, every frame moves the camera by a bounded factor. */
  const sweep = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const rig = b.rig;
    rig.target(3, 0.6, 0.95);
    rig.snap();
    rig.target(1e8, 0.6, 0.95);
    let prev = rig.dist;
    let maxRatio = 1;
    let frames = 0;
    for (let i = 0; i < 2000 && rig.dist < 9.9e7; i++) {
      rig.update(1 / 60);
      const r = rig.dist / prev;
      if (r > maxRatio) maxRatio = r;
      prev = rig.dist;
      frames++;
    }
    /* And back down again. */
    rig.target(3, 0.6, 0.95);
    let minRatio = 1;
    let down = 0;
    for (let i = 0; i < 2000 && rig.dist > 3.1; i++) {
      rig.update(1 / 60);
      const r = rig.dist / prev;
      if (r < minRatio) minRatio = r;
      prev = rig.dist;
      down++;
    }
    return { frames, maxRatio, down, minRatio, dist: rig.dist };
  });
  console.log('zoom sweep:', JSON.stringify(sweep));
  expect(sweep.frames).toBeGreaterThan(30);
  expect(sweep.down).toBeGreaterThan(30);
  /* A cut would be a factor of thousands in one frame; the glide never exceeds a few percent. */
  expect(sweep.maxRatio).toBeLessThan(1.2);
  expect(sweep.minRatio).toBeGreaterThan(1 / 1.2);
  expect(sweep.dist).toBeLessThan(3.2);
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('selecting, ordering, building and training work through the real controls', async ({ page }) => {
  const pageErrors = await boot(page);
  const b = await battleOf(page);
  const hero = b.sim.heroId;

  /* Box-select the hero machine. */
  const at = { x: 0, y: 0 };
  const heroPos = await page.evaluate((id) => {
    const bb = window.__sf.battle as unknown as BattleLike;
    const out = { x: 0, y: 0 };
    bb.unitToScreen(id, out);
    return out;
  }, hero);
  await page.mouse.move(heroPos.x - 40, heroPos.y - 40);
  await page.mouse.down();
  await page.mouse.move(heroPos.x + 40, heroPos.y + 40, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((id) => (window.__sf.battle as unknown as BattleLike).selection.includes(id), hero, { timeout: 5000 });
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).selection.length)).toBeGreaterThanOrEqual(1);

  /* Order it to move: right-click on open ground a little way from the base. */
  await page.mouse.move(880, 520);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await page.waitForFunction((id) => (window.__sf.battle as unknown as BattleLike).sim.uOrder[id] === 1, hero, { timeout: 5000 });

  /* Build a barracks with the digit key (the build bar numbers the kinds 1..5) and a click. */
  const spot = await page.evaluate(() => {
    const bb = window.__sf.battle as unknown as BattleLike;
    const hq = bb.sim.teams[0].hq;
    const cell = bb.sim.findSpot(2, bb.sim.bCz[hq] * 500 + bb.sim.bCx[hq], 5, 18);
    if (cell < 0) return null;
    const cx = cell % 500;
    const cz = Math.floor(cell / 500);
    const out = { x: 0, y: 0, cx, cz };
    /*
     * Aim at the middle of the area that resolves to this cell, not at the middle of the cell: the ghost
     * puts the centre of the building under the pointer, so for a building three cells wide the border
     * between two cells runs through the middle of each one, and a hair either way lands on a neighbour.
     */
    bb.worldToScreen((cx + 2) * 8 - 2000, bb.terrain.heightAt((cx + 2) * 8, (cz + 2) * 8), (cz + 2) * 8 - 2000, out);
    return out;
  });
  expect(spot).not.toBeNull();
  /* The enemy builds too, so the new building is found by its cell rather than by its index. */
  const findBuilt = (): Promise<number> =>
    page.evaluate((s) => {
      const bb = window.__sf.battle as unknown as BattleLike;
      for (let k = 0; k < bb.sim.bHigh; k++) {
        if (bb.sim.bAlive[k] === 1 && bb.sim.bTeam[k] === 0 && bb.sim.bKind[k] === 2 && bb.sim.bCx[k] === s.cx && bb.sim.bCz[k] === s.cz) return k;
      }
      return -1;
    }, spot!);
  expect(await findBuilt()).toBe(-1);
  await page.keyboard.press('Digit2');
  await page.mouse.move(spot!.x, spot!.y);
  await page.waitForTimeout(200);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForFunction((s) => {
    const bb = window.__sf.battle as unknown as BattleLike;
    for (let k = 0; k < bb.sim.bHigh; k++) {
      if (bb.sim.bAlive[k] === 1 && bb.sim.bTeam[k] === 0 && bb.sim.bKind[k] === 2 && bb.sim.bCx[k] === s.cx && bb.sim.bCz[k] === s.cz) return true;
    }
    return false;
  }, spot!, { timeout: 5000 });
  const built = await findBuilt();
  expect(built).toBeGreaterThanOrEqual(0);

  /* Wait for it to finish, select it and train a soldier from the interface. */
  await page.waitForFunction((k) => (window.__sf.battle as unknown as BattleLike).sim.bProgress[k] >= 1, built, { timeout: 60_000 });
  const bpos = await page.evaluate((k) => {
    const bb = window.__sf.battle as unknown as BattleLike;
    const out = { x: 0, y: 0 };
    bb.buildingToScreen(k, out);
    return out;
  }, built);
  await page.mouse.move(bpos.x, bpos.y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForSelector('text=训练 外骨骼士兵', { timeout: 5000 });
  const mineralsBefore = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.teams[0].minerals);
  await page.click('text=训练 外骨骼士兵');
  await page.waitForFunction((m) => (window.__sf.battle as unknown as BattleLike).sim.teams[0].minerals < m, mineralsBefore, { timeout: 5000 });
  expect(await page.evaluate((k) => (window.__sf.battle as unknown as BattleLike).sim.bQueue[k], built)).toBe(1);

  await page.screenshot({ path: 'build/shots/battle-build.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  void at;
});

test('the command view moves the map with WASD, the edge of the window, a middle-button drag and the wheel', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.waitForTimeout(800);
  const vp = page.viewportSize()!;
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  await page.mouse.move(cx, cy);
  type Cam = { fx: number; fz: number; dist: number; yaw: number };
  const cam = (): Promise<Cam> =>
    page.evaluate(() => {
      const r = (window.__sf.battle as unknown as { rig: { targetFocus: { x: number; z: number }; targetDist: number; targetYaw: number } }).rig;
      return { fx: r.targetFocus.x, fz: r.targetFocus.z, dist: r.targetDist, yaw: r.targetYaw };
    });
  const moved = (a: Cam, b: Cam): number => Math.hypot(b.fx - a.fx, b.fz - a.fz);

  /* WASD: D and A slide the map sideways, W forward; none of them is an order any more. */
  const c0 = await cam();
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');
  const c1 = await cam();
  expect(moved(c0, c1)).toBeGreaterThan(c0.dist * 0.15);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  const c2 = await cam();
  expect(moved(c1, c2)).toBeGreaterThan(c0.dist * 0.15);
  /* Sideways and forward are at right angles on the ground. */
  const dot = (c1.fx - c0.fx) * (c2.fx - c1.fx) + (c1.fz - c0.fz) * (c2.fz - c1.fz);
  expect(Math.abs(dot) / (moved(c0, c1) * moved(c1, c2))).toBeLessThan(0.2);
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyA');
  const c3 = await cam();
  expect((c3.fx - c2.fx) * (c1.fx - c0.fx) + (c3.fz - c2.fz) * (c1.fz - c0.fz)).toBeLessThan(0);

  /* The pointer resting at the left edge slides the map left; back in the middle, it stops. */
  await page.mouse.move(2, cy);
  await page.waitForTimeout(500);
  await page.mouse.move(cx, cy);
  const c4 = await cam();
  expect((c4.fx - c3.fx) * (c1.fx - c0.fx) + (c4.fz - c3.fz) * (c1.fz - c0.fz)).toBeLessThan(0);
  await page.waitForTimeout(200);
  const c5 = await cam();
  expect(moved(c4, c5)).toBeLessThan(1);

  /* A middle-button drag carries the ground with the pointer: a spot on it follows the mouse. */
  await page.evaluate(() => (window.__sf.battle as unknown as { rig: { snap(): void } }).rig.snap());
  await page.waitForTimeout(150);
  const before = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as { rig: { targetFocus: { x: number; y: number; z: number } }; worldToScreen(x: number, y: number, z: number, o: { x: number; y: number }): boolean };
    const f = b.rig.targetFocus;
    const o = { x: 0, y: 0 };
    b.worldToScreen(f.x, f.y, f.z, o);
    return { wx: f.x, wy: f.y, wz: f.z, sx: o.x, sy: o.y };
  });
  await page.mouse.down({ button: 'middle' });
  for (let k = 1; k <= 10; k++) await page.mouse.move(cx + 18 * k, cy + 8 * k);
  await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(100);
  await page.evaluate(() => (window.__sf.battle as unknown as { rig: { snap(): void } }).rig.snap());
  await page.waitForTimeout(150);
  const after = await page.evaluate((w) => {
    const b = window.__sf.battle as unknown as { worldToScreen(x: number, y: number, z: number, o: { x: number; y: number }): boolean };
    const o = { x: 0, y: 0 };
    b.worldToScreen(w.wx, w.wy, w.wz, o);
    return { sx: o.x, sy: o.y };
  }, before);
  console.log('drag: spot went from', before.sx, before.sy, 'to', after.sx, after.sy);
  expect(after.sx - before.sx).toBeGreaterThan(180 * 0.5);
  expect(after.sx - before.sx).toBeLessThan(180 * 2);
  expect(after.sy - before.sy).toBeGreaterThan(80 * 0.3);

  /* The wheel zooms. */
  const z0 = (await cam()).dist;
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(200);
  expect((await cam()).dist).toBeLessThan(z0);

  /* X arms attack-move now. */
  await page.keyboard.press('KeyX');
  await expect(page.locator('.hud-msg.on')).toContainText('攻击移动');
  await page.keyboard.press('Escape');
  expect(pageErrors).toEqual([]);
});
test('every kind of building can be told apart: its badge, its name under the pointer, and all names with Alt', async ({ page }) => {
  const pageErrors = await boot(page);
  /* A base of a dozen kinds, finished at once. */
  const placed = await page.evaluate(() => {
    const bb = window.__sf.battle as unknown as BattleLike;
    const sim = bb.sim as unknown as BattleLike['sim'] & { addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number };
    const hq = sim.teams[0].hq;
    const out: Array<{ k: number; kind: number }> = [];
    for (const kind of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 21, 25]) {
      const cell = sim.findSpot(kind, sim.bCz[hq] * 500 + sim.bCx[hq], 4, 16);
      if (cell < 0) continue;
      const k = sim.addBuilding(kind, 0, cell % 500, Math.floor(cell / 500), true);
      out.push({ k, kind });
    }
    bb.rig.target(420, bb.rig.yaw, 0.9, bb.rig.focus.clone().set(sim.buildingX(hq) - 2000, bb.terrain.heightAt(sim.buildingX(hq), sim.buildingZ(hq)), sim.buildingZ(hq) - 2000));
    bb.rig.snap();
    return out;
  });
  expect(placed.length).toBeGreaterThanOrEqual(10);
  await page.mouse.move(5, 300);
  await page.mouse.move(640, 120);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'build/shots/buildings-badges.png' });

  /* Alt: a name over every building in sight, each with its own drawing. */
  await page.keyboard.down('AltLeft');
  await page.waitForTimeout(300);
  const names = await page.evaluate(() => [...document.querySelectorAll('.hud-blabel.on')].map((n) => n.textContent ?? ''));
  console.log('names with Alt:', names.join(' | '));
  expect(names.length).toBeGreaterThanOrEqual(placed.length);
  for (const n of ['兵营', '精炼厂', '雷达站', '矿井', '科研所', '防空阵列']) expect(names.some((t) => t.includes(n))).toBe(true);
  const labels = await page.evaluate(() =>
    [...document.querySelectorAll('.hud-blabel.on')].map((n) => ({
      kind: Number((n as HTMLElement).dataset.kind ?? '-1'),
      d: n.querySelector('.art path.s')?.getAttribute('d') ?? '',
    })),
  );
  expect(labels.length).toBe(names.length);
  /* Two cores of two strongholds are two buildings of one kind: what must differ is the drawing of each kind. */
  const byKind = new Map<number, string>();
  for (const l of labels) {
    expect(l.d.length).toBeGreaterThan(0);
    if (byKind.has(l.kind)) expect(byKind.get(l.kind)).toBe(l.d);
    byKind.set(l.kind, l.d);
  }
  expect(new Set(byKind.values()).size).toBe(byKind.size);
  await page.screenshot({ path: 'build/shots/buildings-alt.png' });
  await page.keyboard.up('AltLeft');
  await page.waitForTimeout(200);
  expect(await page.locator('.hud-blabel.on').count()).toBe(0);

  /* The pointer over one building: its name alone. */
  const radar = placed.find((p) => p.kind === 7)!;
  const at = await page.evaluate((k) => {
    const out = { x: 0, y: 0 };
    (window.__sf.battle as unknown as BattleLike).buildingToScreen(k, out);
    return out;
  }, radar.k);
  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(300);
  const hover = await page.evaluate(() => [...document.querySelectorAll('.hud-blabel.on')].map((n) => n.textContent ?? ''));
  expect(hover.length).toBe(1);
  expect(hover[0]).toContain('雷达站');
  await page.screenshot({ path: 'build/shots/buildings-hover.png' });

  /* The build buttons carry the same drawing as the badge over the building. */
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.hud-bc .tile .art path.s')].map((n) => n.getAttribute('d') ?? ''));
  expect(tiles.length).toBeGreaterThan(8);
  expect(new Set(tiles).size).toBe(tiles.length);
  const radarTile = await page.evaluate(() => {
    const tile = [...document.querySelectorAll('.hud-bc .tile')].find((n) => n.textContent?.includes('雷达站'));
    return tile?.querySelector('.art path.s')?.getAttribute('d') ?? '';
  });
  expect(radarTile.length).toBeGreaterThan(0);
  expect(byKind.get(7)).toBe(radarTile);
  expect(pageErrors).toEqual([]);
});
test('the pilot can leave the machine on foot and climb back in', async ({ page }) => {
  const pageErrors = await boot(page);
  const state = (): Promise<{ mode: string; id: number; kind: number; x: number; z: number; alive: number }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const id = b.sim.heroId;
      let alive = 0;
      for (let i = 0; i < b.sim.uHigh; i++) if (b.sim.uAlive[i] === 1) alive++;
      return { mode: b.mode, id, kind: b.sim.uKind[id], x: b.sim.uX[id], z: b.sim.uZ[id], alive };
    });

  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  const mech = await state();
  expect(mech.kind).toBe(0);

  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'foot', null, { timeout: 5000 });
  const pilot = await state();
  expect(pilot.kind).toBe(5);
  expect(pilot.alive).toBe(mech.alive + 1);

  /* Walk forward for a moment. */
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  const walked = await state();
  expect(Math.hypot(walked.x - pilot.x, walked.z - pilot.z)).toBeGreaterThan(0.5);

  /* The machine is a few metres away: climb back in. */
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  const back = await state();
  expect(back.id).toBe(mech.id);
  expect(back.kind).toBe(0);
  expect(back.alive).toBe(mech.alive);

  await page.screenshot({ path: 'build/shots/battle-mech.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('a key held down acts once when the mode changes under it', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  /* Every time the mode is set, in order: a key that is still down must not act a second time. */
  const record = (): Promise<void> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike & { mode: string };
      const w = window as unknown as { __modes: string[] };
      w.__modes = [b.mode];
      let value = b.mode;
      Object.defineProperty(b, 'mode', {
        get: () => value,
        set: (v: string) => {
          if (v !== value) w.__modes.push(v);
          value = v;
        },
        configurable: true,
      });
    });
  const modes = (): Promise<string[]> => page.evaluate(() => (window as unknown as { __modes: string[] }).__modes);
  await record();

  /* E held for a third of a second gets out of the machine once: not out and straight back in. */
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(350);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(400);
  expect(await modes()).toEqual(['vehicle', 'foot']);

  /* And held again, it climbs back in once. */
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(350);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(400);
  expect(await modes()).toEqual(['vehicle', 'foot', 'vehicle']);

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('a save loaded back gives the same battle', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.waitForTimeout(800);

  /* Through the keys: F5 saves, the battle runs on, F9 rewinds it. */
  const saved = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  await page.keyboard.press('F5');
  await page.waitForTimeout(1500);
  const later = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  expect(later).toBeGreaterThan(saved + 30);
  await page.keyboard.press('F9');
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step < s + 60, saved, { timeout: 5000 });
  const rewound = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  expect(rewound).toBeGreaterThanOrEqual(saved);

  /* Exactly: with the loop stopped, save, play on, load, and compare the state hash. */
  const exact = await page.evaluate(async () => {
    const b = window.__sf.battle as unknown as BattleLike;
    b.loop.paused = true;
    for (let i = 0; i < 120; i++) b.sim.stepOnce();
    const before = b.sim.hash();
    const t0 = performance.now();
    await b.save();
    const t1 = performance.now();
    for (let i = 0; i < 240; i++) b.sim.stepOnce();
    const drifted = b.sim.hash();
    await b.load();
    const t2 = performance.now();
    b.loop.paused = false;
    return { same: b.sim.hash() === before, moved: drifted !== before, saveMs: t1 - t0, loadMs: t2 - t1 };
  });
  console.log('save/load:', JSON.stringify(exact));
  expect(exact.moved).toBe(true);
  expect(exact.same).toBe(true);
  /* T6: a snapshot must serialise in under two seconds (docs/03 §8). */
  expect(exact.saveMs).toBeLessThan(2000);
  expect(exact.loadMs).toBeLessThan(2000);

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

/* The weather changes the fog, the snow and the sky: the budget holds under each (sim/weather.ts). */
for (const [weather, label] of [
  [0, ''],
  [1, ' in a blizzard'],
  [2, ' on an aurora night'],
] as const) test('400 units on screen stay inside the frame budget' + label, async ({ page }) => {
  const pageErrors = await boot(page);
  const spawned = await page.evaluate((kind) => {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim;
    const plan = (sim as unknown as { weatherPlan: { nextOf(kind: number, step: number): number } }).weatherPlan;
    /* Well into the spell, past the turn of the picture. */
    if (kind > 0) sim.step = plan.nextOf(kind, sim.step) + 20 * 60;
    for (let i = 0; i < 200; i++) {
      sim.spawnUnit(i % 2 === 0 ? 3 : 4, 0, 1500 + (i % 20) * 14, 1700 + Math.floor(i / 20) * 14);
      sim.spawnUnit(i % 2 === 0 ? 3 : 4, 1, 2500 - (i % 20) * 14, 2300 + Math.floor(i / 20) * 14);
    }
    const mine: number[] = [];
    const theirs: number[] = [];
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] === 0 || i === sim.heroId) continue;
      (sim.uTeam[i] === 0 ? mine : theirs).push(i);
    }
    sim.issue({ t: 'move', team: 0, ids: mine, x: 2400, z: 2200, attack: true });
    sim.issue({ t: 'move', team: 1, ids: theirs, x: 1600, z: 1800, attack: true });
    b.rig.target(900, 0.6, 0.95, b.rig.focus.clone().set(0, 0, 0));
    b.rig.snap();
    let alive = 0;
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1) alive++;
    return alive;
  }, weather);
  expect(spawned).toBeGreaterThanOrEqual(400);
  /*
   * Two seconds of warm-up first: the first steps after a big order build the flow fields and let the
   * engine compile the hot loops, which costs a few milliseconds once and is not what the budget is about.
   */
  await page.waitForTimeout(2000);

  const samples = await page.evaluate(async () => {
    const b = window.__sf.battle as unknown as BattleLike;
    /* Steps dropped while the page was starting up are not part of this measurement. */
    const droppedBefore = b.loop.stats.dropped;
    const sim: number[] = [];
    const render: number[] = [];
    const frame: number[] = [];
    const alive: number[] = [];
    await new Promise<void>((resolve) => {
      let n = 0;
      const tick = (): void => {
        const s = b.loop.stats;
        sim.push(s.simMs);
        render.push(s.renderMs);
        frame.push(s.frameMs);
        let a = 0;
        for (let i = 0; i < b.sim.uHigh; i++) if (b.sim.uAlive[i] === 1) a++;
        alive.push(a);
        if (++n >= 300) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const avg = (v: number[]): number => v.reduce((x, y) => x + y, 0) / v.length;
    const max = (v: number[]): number => v.reduce((x, y) => Math.max(x, y), 0);
    const p99 = (v: number[]): number => [...v].sort((x, y) => x - y)[Math.floor(v.length * 0.99)];
    return {
      frames: sim.length,
      simAvg: avg(sim),
      simP99: p99(sim),
      simMax: max(sim),
      renderAvg: avg(render),
      renderP99: p99(render),
      renderMax: max(render),
      frameAvg: avg(frame),
      frameMax: max(frame),
      dropped: b.loop.stats.dropped - droppedBefore,
      droppedAtStartup: droppedBefore,
      aliveStart: alive[0],
      aliveEnd: alive[alive.length - 1],
    };
  });
  console.log('400 units' + label + ':', JSON.stringify(samples));
  /* Budgets from docs/03: simulation 4 ms a step, rendering 4 ms a frame. */
  expect(samples.simAvg).toBeLessThan(4);
  expect(samples.simP99).toBeLessThan(4);
  expect(samples.renderAvg).toBeLessThan(4);
  expect(samples.renderP99).toBeLessThan(4);
  expect(samples.dropped).toBe(0);
  await page.screenshot({ path: 'build/shots/battle-400' + (weather > 0 ? '-' + weather : '') + '.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the camera goes into the pilot head and walks the base from eye height', async ({ page }) => {
  const pageErrors = await boot(page);
  /* One key from the command view: out of the machine, on the ground, in the pilot's head. */
  await page.keyboard.press('KeyV');
  await page.waitForFunction(
    function () {
      const b = window.__sf.battle as unknown as { mode: string; firstPerson: boolean; rig: { eyeK: number } };
      return b.mode === 'foot' && b.firstPerson && b.rig.eyeK > 0.999;
    },
    null,
    { timeout: 8000 },
  );
  const look = (): Promise<{ kind: number; above: number; fov: number; x: number; z: number; cx: number; cz: number; hud: boolean; cross: boolean }> =>
    page.evaluate(function () {
      const b = window.__sf.battle as unknown as {
        sim: { heroId: number; uKind: Uint8Array; uX: Float32Array; uZ: Float32Array };
        terrain: { heightAt(x: number, z: number): number };
        view: { nearCam: { position: { x: number; y: number; z: number }; fov: number } };
      };
      const i = b.sim.heroId;
      return {
        kind: b.sim.uKind[i],
        above: b.view.nearCam.position.y - b.terrain.heightAt(b.sim.uX[i], b.sim.uZ[i]),
        fov: b.view.nearCam.fov,
        x: b.sim.uX[i],
        z: b.sim.uZ[i],
        /* The picture's coordinates have their origin in the middle of the map; the simulation's at a corner. */
        cx: b.view.nearCam.position.x + 2000,
        cz: b.view.nearCam.position.z + 2000,
        hud: document.querySelector('.hud')?.classList.contains('eye') ?? false,
        cross: document.querySelector('.cross')?.classList.contains('on') ?? false,
      };
    });
  const eye = await look();
  console.log('first person:', JSON.stringify(eye));
  expect(eye.kind).toBe(5);
  /* A walker's eyes are 1.7 metres up, give or take the bob of a step. */
  expect(eye.above).toBeGreaterThan(1.55);
  expect(eye.above).toBeLessThan(1.85);
  /* Wider than the command camera, and the interface has stepped back. */
  expect(eye.fov).toBeGreaterThan(60);
  expect(eye.hud).toBe(true);
  expect(eye.cross).toBe(true);

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  const walked = await look();
  expect(Math.hypot(walked.x - eye.x, walked.z - eye.z)).toBeGreaterThan(1);

  await page.screenshot({ path: 'build/shots/battle-firstperson.png' });

  /* Back out behind the pilot: the same key, and the camera is above the ground again. */
  await page.keyboard.press('KeyV');
  await page.waitForFunction(
    function () {
      const b = window.__sf.battle as unknown as { firstPerson: boolean; rig: { eyeK: number } };
      return !b.firstPerson && b.rig.eyeK < 0.001;
    },
    null,
    { timeout: 8000 },
  );
  const back = await look();
  /* Out of the head the camera sits low behind the pilot's shoulder, a few metres back (docs/02 §3.1). */
  expect(back.above).toBeGreaterThan(1.4);
  expect(back.above).toBeLessThan(3.6);
  expect(Math.hypot(back.cx - back.x, back.cz - back.z)).toBeGreaterThan(2);
  expect(Math.hypot(back.cx - back.x, back.cz - back.z)).toBeLessThan(5);
  expect(back.fov).toBeLessThan(56);
  expect(back.hud).toBe(false);
  expect(back.cross).toBe(false);

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the wild has nests and beasts, and the hero can light the well', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.waitForTimeout(500);
  const wild = await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim;
    let nests = 0;
    for (let k = 0; k < sim.bHigh; k++) if (sim.bAlive[k] === 1 && sim.bKind[k] === 27) nests++;
    let beasts = 0;
    let master = -1;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== 4) continue;
      beasts++;
      if (sim.uKind[i] === 27) master = i;
    }
    const bar = Array.from(document.querySelectorAll('.hud-bc .wrap button')).map((n) => n.textContent ?? '?');
    return {
      nests,
      beasts,
      master,
      lit: sim.beasts.lit,
      bar: bar.length,
      nestButton: bar.some((t) => t.includes('晶巢')),
      marker: document.querySelector('.well-mark')?.classList.contains('on') ?? false,
      war: sim.hostile(0, 1),
      holds: Array.from(document.querySelectorAll('.holds .hold')).map((n) => n.textContent ?? '?'),
      goals: document.querySelectorAll('.hud-obj .goal').length,
    };
  });
  console.log('wild:', JSON.stringify(wild));
  expect(wild.nests).toBeGreaterThanOrEqual(10);
  expect(wild.beasts).toBeGreaterThanOrEqual(30);
  expect(wild.master).toBeGreaterThanOrEqual(0);
  expect(wild.lit).toBe(false);
  /* The nest is not on the build bar, and the well has a marker on the screen. */
  expect(wild.nestButton).toBe(false);
  expect(wild.bar).toBe(26);
  expect(wild.marker).toBe(true);
  /* Every stronghold starts at peace, the other three are listed by name, and the act's five goals are on the screen. */
  expect(wild.war).toBe(false);
  expect(wild.holds.length).toBe(3);
  expect(wild.holds.join(' ')).toContain('赤垒');
  expect(wild.holds.join(' ')).toContain('铁脊');
  expect(wild.holds.join(' ')).toContain('静井');
  expect(wild.goals).toBe(5);

  /* Far from the well the key only says so. */
  await page.keyboard.press('KeyL');
  await page.waitForFunction(() => document.querySelector('.hud-msg')?.textContent?.includes('太远') === true, null, { timeout: 5000 });
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.beasts.lit)).toBe(false);

  /* Talk the keepers of the still well round: without that the well stays shut. */
  await liftBlockade(page);

  /* Stand the hero at the well: the prompt shows, and the key lights it. */
  const home = await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    const at = { x: b.sim.uX[i], z: b.sim.uZ[i] };
    b.sim.uX[i] = 964 - 45;
    b.sim.uZ[i] = 836;
    /* The gate in front of the well is exercised in the unit tests; here the earlier goals are simply marked. */
    b.sim.beasts.nestsRazed = 1;
    b.sim.hero.realm = 2;
    /* A tank of ours beside the well keeps the fog open there, so the picture shows what is coming. */
    b.sim.spawnUnit(3, 0, 964 - 70, 836 + 40);
    b.rig.target(380, 0.6, 0.8, b.rig.focus.clone().set(964 - 2000, b.terrain.heightAt(964, 836), 836 - 2000));
    b.rig.snap();
    return at;
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt')?.classList.contains('on') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyL');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.beasts.lit === true, null, { timeout: 5000 });
  /* The camera leaves for the planet (the next test watches that); here the cutscene is skipped, so the picture stays at the well. */
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === true, null, { timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === false, null, { timeout: 5000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'build/shots/battle-well.png' });

  /* The hero goes home. The wild near the well marches on it, and the first wave comes out on top of the crowd:
     the ceiling is on the tide's own beasts, not on the wild the light called in. With the crowd cut down, the next wave follows. */
  const tide = await page.evaluate(function (at) {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim;
    const i = sim.heroId;
    sim.uX[i] = at.x;
    sim.uZ[i] = at.z;
    b.loop.paused = true;
    const count = (): number => {
      let n = 0;
      for (let k = 0; k < sim.uHigh; k++) if (sim.uAlive[k] === 1 && sim.uTeam[k] === 4 && sim.beasts.role[k] === 2) n++;
      return n;
    };
    for (let n = 0; n < 1900; n++) sim.stepOnce();
    const herd = count();
    const held = sim.beasts.wave;
    const hit = (sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage.bind(sim);
    for (let k = 0; k < sim.uHigh; k++) {
      if (sim.uAlive[k] === 1 && sim.uTeam[k] === 4 && sim.beasts.role[k] === 2 && k !== sim.beasts.boss) hit(-1, k, 1e9, 2);
    }
    for (let n = 0; n < 900; n++) sim.stepOnce();
    b.loop.paused = false;
    return { held, wave: sim.beasts.wave, herd, after: count(), boss: sim.beasts.boss };
  }, home);
  console.log('tide:', JSON.stringify(tide));
  expect(tide.held).toBeGreaterThanOrEqual(1);
  expect(tide.wave).toBeGreaterThan(tide.held);
  expect(tide.herd).toBeGreaterThan(10);
  expect(tide.boss).toBeGreaterThanOrEqual(0);
  /* Four of the five goals are ticked: a nest cleared, the breakthrough, the blockade lifted, the well lit. */
  await page.waitForFunction(() => document.querySelectorAll('.hud-obj .goal.done').length === 4, null, { timeout: 5000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'build/shots/battle-tide.png' });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
test('the hero can talk to the other two strongholds: persuade 静井, and buy an alliance with 铁脊', async ({ page }) => {
  const pageErrors = await boot(page);
  const look = (): Promise<{
    talk: string;
    talkOn: boolean;
    message: string;
    still: number;
    iron: number;
    blockaded: boolean;
    minerals: number;
    rare: number;
    holds: string;
  }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const sim = b.sim;
      const talk = document.querySelector('.hud-prompt.talk');
      return {
        talk: talk?.textContent ?? '',
        talkOn: talk?.classList.contains('on') ?? false,
        message: document.querySelector('.hud-msg.on')?.textContent ?? '',
        still: sim.stanceAt(0, 3),
        iron: sim.stanceAt(0, 2),
        blockaded: sim.blockaded(),
        minerals: sim.teams[0].minerals,
        rare: sim.teams[0].rare,
        holds: Array.from(document.querySelectorAll('.holds .hold')).map((n) => n.textContent ?? '?').join(' | '),
      };
    });
  /* Stand the hero at the core of a stronghold, inside speaking distance. */
  const standAt = (team: number): Promise<void> =>
    page.evaluate((t) => {
      const sim = (window.__sf.battle as unknown as BattleLike).sim;
      const i = sim.heroId;
      const hq = sim.teams[t].hq;
      sim.uX[i] = sim.buildingX(hq) + 30;
      sim.uZ[i] = sim.buildingZ(hq);
    }, team);

  /* Nowhere near a core there is nobody to talk to. */
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('没有人可以谈') === true, null, { timeout: 5000 });

  /* 静井: a hero who has not broken through is not heard. */
  await standAt(3);
  await page.waitForFunction(() => document.querySelector('.hud-prompt.talk')?.classList.contains('on') === true, null, { timeout: 5000 });
  expect((await look()).talk).toContain('熔炉境');
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('熔炉境') === true, null, { timeout: 5000 });
  expect((await look()).blockaded).toBe(true);

  /* Broken through, the same key talks them round, and the blockade is gone. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.hero.realm = 2;
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt.talk')?.textContent?.includes('说服') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.blockaded() === false, null, { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('.holds')?.textContent?.includes('已说服') === true, null, { timeout: 5000 });
  const persuaded = await look();
  console.log('persuaded:', JSON.stringify(persuaded));
  expect(persuaded.still).toBe(4);
  expect(persuaded.holds).toContain('已说服');

  /* 铁脊: the alliance is for sale, and not for sale twice. */
  await standAt(2);
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.teams[0].minerals = 100;
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt.talk')?.textContent?.includes('要价') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('钱不够') === true, null, { timeout: 5000 });
  const poor = await look();
  expect(poor.iron).toBe(0);

  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.teams[0].minerals = 900;
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt.talk')?.textContent?.includes('结盟') === true, null, { timeout: 5000 });
  const before = await look();
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.stanceAt(0, 2) === 3, null, { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('.holds')?.textContent?.includes('已结盟') === true, null, { timeout: 5000 });
  const allied = await look();
  console.log('allied:', JSON.stringify(allied));
  expect(allied.minerals).toBeLessThan(before.minerals);
  expect(allied.rare).toBeGreaterThan(before.rare);
  expect(allied.holds).toContain('已结盟');

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: 'build/shots/battle-strongholds.png' });
});

test('the act opens with its quest line, and the hero wakes the base core', async ({ page }) => {
  const pageErrors = await boot(page, '?play');
  await page.waitForTimeout(600);
  const look = (): Promise<{
    step: number;
    online: boolean;
    title: string;
    say: string;
    skip: boolean;
    goals: string;
    marker: boolean;
    markText: string;
    prompts: number;
    message: string;
    smelted: number;
  }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const shown = (sel: string): boolean => {
        const n = document.querySelector(sel);
        return n !== null && getComputedStyle(n).display !== 'none';
      };
      return {
        step: b.sim.guideStep,
        online: b.sim.coreOnline,
        title: document.querySelector('.hud-quest .title')?.textContent ?? '',
        say: document.querySelector('.hud-quest .say .text')?.textContent ?? '',
        skip: shown('.hud-quest .skip'),
        goals: getComputedStyle(document.querySelector('.hud-obj') as HTMLElement).display,
        marker: document.querySelector('.well-mark')?.classList.contains('on') ?? false,
        markText: document.querySelector('.well-mark span')?.textContent ?? '',
        prompts: document.querySelectorAll('.hud-prompt.on').length,
        message: document.querySelector('.hud-msg.on')?.textContent ?? '',
        smelted: b.sim.smelted,
      };
    });
  const open = await look();
  console.log('opening:', JSON.stringify(open));
  expect(open.step).toBe(0);
  expect(open.online).toBe(false);
  expect(open.title).toContain('醒过来');
  expect(open.say.length).toBeGreaterThan(10);
  expect(open.skip).toBe(true);
  expect(open.goals).toBe('none');
  /* The well is not part of the opening, and nothing points at it. Nor is the core to be woken yet. */
  expect(open.marker).toBe(false);
  expect(open.prompts).toBe(0);

  /* Nothing can be built while the core sleeps. */
  await page.keyboard.press('Digit1');
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('待机') === true, null, { timeout: 5000 });

  /* Walk the machine: the line moves on and points at the husk. */
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.guideStep >= 1, null, { timeout: 15000 });
  await page.keyboard.up('KeyD');
  /* Back in the command view and looking away from the husk: the marker is pinned to the edge of the frame. */
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    b.rig.target(300, 0.6, 0.9, b.rig.focus.clone().set(b.sim.uX[i] - 2000 + 600, b.terrain.heightAt(b.sim.uX[i] + 600, b.sim.uZ[i]), b.sim.uZ[i] - 2000));
    b.rig.snap();
  });
  await page.waitForTimeout(500);
  const walked = await look();
  console.log('walked:', JSON.stringify(walked));
  expect(walked.title).toContain('第一具星骸');
  expect(walked.marker).toBe(true);
  expect(walked.markText).toContain('星骸');

  /* Smelt it. */
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    let k = -1;
    for (let n = 0; n < b.sim.husks.high; n++) if (b.sim.husks.alive[n] === 1) { k = n; break; }
    b.sim.uX[i] = b.sim.husks.x[k] + 1;
    b.sim.uZ[i] = b.sim.husks.z[k];
  });
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.smelted >= 1, null, { timeout: 20000 });

  /* The hunt is taken as done (the unit tests cover it), so the line comes to the base core. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    b.sim.kills = 1;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.guideStep === 3, null, { timeout: 5000 });
  /* Stand beside the core: the prompt shows, and E wakes it after a few seconds of standing still. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const hq = b.sim.teams[0].hq;
    const i = b.sim.heroId;
    b.sim.uX[i] = (b.sim.bCx[hq] + 2) * 8 + 30;
    b.sim.uZ[i] = (b.sim.bCz[hq] + 2) * 8;
  });
  await page.waitForTimeout(400);
  const atCore = await look();
  expect(atCore.prompts).toBe(1);
  expect(atCore.title).toContain('修复核心');
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(150);
  await page.keyboard.up('KeyE');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.coreOnline === true, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const online = await look();
  console.log('online:', JSON.stringify(online));
  expect(online.step).toBe(4);
  expect(online.title).toContain('重建据点');
  /* Building and training are still part of the opening: the way to skip it stays until the goals begin. */
  expect(online.skip).toBe(true);
  expect(online.goals).toBe('none');
  expect(online.prompts).toBe(0);
  /* And now the build bar answers: back in the command view, the first building is in hand. */
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'command', null, { timeout: 5000 });
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(400);
  expect((await look()).message).not.toContain('待机');
  expect(await page.evaluate(() => document.querySelector('.hud-bc .wrap button')?.classList.contains('off') ?? false)).toBe(true);

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: 'build/shots/battle-quest.png' });
});


test('lighting the main well plays the ascent to the planet and brings the camera back', async ({ page }) => {
  const pageErrors = await boot(page);
  await liftBlockade(page);
  /* Stand the hero at the well with the earlier goals marked, and look at the well from the command camera. */
  const before = await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    b.sim.uX[i] = 964 - 45;
    b.sim.uZ[i] = 836;
    b.sim.beasts.nestsRazed = 1;
    b.sim.hero.realm = 2;
    b.rig.target(380, 0.6, 0.8, b.rig.focus.clone().set(964 - 2000, b.terrain.heightAt(964, 836), 836 - 2000));
    b.rig.snap();
    return { step: b.sim.step, dist: b.rig.dist };
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt')?.classList.contains('on') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyL');

  /* The interface leaves, and the simulation waits. */
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === true, null, { timeout: 5000 });
  const look = (): Promise<{ step: number; dist: number; cine: boolean; line: string; pillars: number; hudShown: boolean }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const hud = document.querySelector('.hud');
      return {
        step: b.sim.step,
        dist: b.rig.dist,
        cine: b.cinematic,
        line: document.querySelector('.hud-cine .line')?.textContent ?? '',
        pillars: (b.view as unknown as { pillarsLit: number }).pillarsLit,
        hudShown: hud !== null && !hud.classList.contains('cine'),
      };
    });
  /* Read the first line as soon as it is up: a screenshot can take longer than the line stays. */
  await page.waitForFunction(() => document.querySelector('.hud-cine .line')?.textContent?.includes('主井点燃') === true, null, { timeout: 5000 });
  const leaving = await look();
  await page.screenshot({ path: 'build/shots/well-1-ground.png' });
  console.log('leaving:', JSON.stringify(leaving));
  expect(leaving.cine).toBe(true);
  expect(leaving.hudShown).toBe(false);
  expect(leaving.line).toContain('主井点燃');

  /* Up through the air. */
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).rig.dist > 3e4, null, { timeout: 15000 });
  await page.screenshot({ path: 'build/shots/well-2-rise.png' });

  /* The whole planet, and the other wells answering. */
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).rig.dist > 6.5e6, null, { timeout: 15000 });
  await page.waitForTimeout(2300);
  const orbit = await look();
  console.log('orbit:', JSON.stringify(orbit));
  await page.screenshot({ path: 'build/shots/well-3-orbit.png' });
  expect(orbit.cine).toBe(true);
  expect(orbit.line).toContain('十二座地脉井');
  /* The other wells stand all over the globe: most of them are on the side of the planet that faces the camera. */
  expect(orbit.pillars).toBeGreaterThanOrEqual(3);
  /* The battle did not move while the camera was away. */
  expect(orbit.step).toBeLessThanOrEqual(leaving.step + 2);

  /* And back down, to the camera the player had, with the interface back in place. */
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === false, null, { timeout: 20000 });
  await page.waitForTimeout(300);
  const back = await look();
  console.log('back:', JSON.stringify(back));
  expect(back.cine).toBe(false);
  expect(back.hudShown).toBe(true);
  expect(Math.abs(back.dist - before.dist)).toBeLessThan(5);
  /* And the battle runs on. */
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step > s + 60, back.step, { timeout: 10000 });
  await page.screenshot({ path: 'build/shots/well-4-back.png' });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the cutscene of the well ends at once when a key is pressed', async ({ page }) => {
  const pageErrors = await boot(page);
  await liftBlockade(page);
  await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    b.sim.uX[i] = 964 - 45;
    b.sim.uZ[i] = 836;
    b.sim.beasts.nestsRazed = 1;
    b.sim.hero.realm = 2;
    b.rig.target(380, 0.6, 0.8, b.rig.focus.clone().set(964 - 2000, b.terrain.heightAt(964, 836), 836 - 2000));
    b.rig.snap();
  });
  await page.waitForFunction(() => document.querySelector('.hud-prompt')?.classList.contains('on') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyL');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).rig.dist > 2e3, null, { timeout: 15000 });
  const away = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    return { step: b.sim.step, dist: b.rig.dist };
  });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === false, null, { timeout: 3000 });
  const back = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    return { step: b.sim.step, dist: b.rig.dist, cine: b.cinematic };
  });
  console.log('skipped:', JSON.stringify({ away, back }));
  expect(back.cine).toBe(false);
  expect(Math.abs(back.dist - 380)).toBeLessThan(5);
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step > s + 60, away.step, { timeout: 10000 });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('winning the act plays the ascent into space, a key ends it, and then the act is over', async ({ page }) => {
  const pageErrors = await boot(page);
  type Voyaging = BattleLike & { voyage: { on: boolean; t: number }; view: { nearCam: { position: { y: number } } }; rig: { free: boolean } };
  await page.evaluate(() => {
    (window.__sf.battle as unknown as Voyaging).sim.winner = 0;
  });
  await page.waitForFunction(() => document.querySelector('.hud-cine .line')?.textContent?.includes('霜脊倒了') === true, null, { timeout: 5000 });
  const start = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Voyaging;
    return { step: b.sim.step, on: b.voyage.on, cine: b.cinematic, free: b.rig.free };
  });
  expect(start).toMatchObject({ on: true, cine: true, free: true });

  /* Out past the air, on the way to the station: the camera is a hundred kilometres up and the battle waits. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as Voyaging).voyage.t = 18;
  });
  await page.waitForTimeout(600);
  const high = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Voyaging;
    return { step: b.sim.step, y: b.view.nearCam.position.y, on: b.voyage.on };
  });
  console.log('voyage:', JSON.stringify({ start, high }));
  expect(high.on).toBe(true);
  expect(high.y).toBeGreaterThan(5e4);
  expect(high.step).toBe(start.step);

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === false, null, { timeout: 3000 });
  const end = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Voyaging;
    return { on: b.voyage.on, cine: b.cinematic, free: b.rig.free, paused: b.loop.paused, y: b.view.nearCam.position.y };
  });
  expect(end).toMatchObject({ on: false, cine: false, free: false, paused: true });
  expect(end.y).toBeLessThan(5e3);
  await expect(page.locator('.menu-end.on .name')).toHaveText('完成');

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the weather turns from a clear sky to a blizzard and to an aurora night, and says so', async ({ page }) => {
  const pageErrors = await boot(page);
  type Weathered = BattleLike & {
    sim: { weather: number; weatherPlan: { nextOf(kind: number, step: number): number } };
    view: { skyMix: { storm: number; night: number } };
  };
  const sky = page.locator('.hud-tl .res.sky');
  await expect(sky.locator('.v')).toHaveText('晴空');
  for (const [kind, name, cls, key] of [
    [1, '暴风雪', 'storm', 'storm'],
    [2, '极光夜', 'aurora', 'night'],
  ] as const) {
    /* A few steps before the spell begins, so that the change itself is seen. */
    await page.evaluate((k) => {
      const sim = (window.__sf.battle as unknown as Weathered).sim;
      sim.step = sim.weatherPlan.nextOf(k, sim.step) - 5;
    }, kind);
    await page.waitForFunction((k) => (window.__sf.battle as unknown as Weathered).sim.weather === k, kind, { timeout: 5000 });
    await expect(page.locator('.hud-region .name')).toHaveText(name);
    await expect(sky.locator('.v')).toHaveText(name);
    await expect(sky).toHaveClass(new RegExp('\\b' + cls + '\\b'));
    await expect(sky.locator('.sub')).toContainText('后晴空');
    /* Fifteen seconds into the spell the picture has finished turning. */
    await page.evaluate(() => {
      (window.__sf.battle as unknown as Weathered).sim.step += 15 * 60;
    });
    await page.waitForTimeout(500);
    const mix = await page.evaluate(() => ({ ...(window.__sf.battle as unknown as Weathered).view.skyMix }));
    expect(mix[key]).toBeGreaterThan(0.95);
    await page.screenshot({ path: 'build/shots/weather-' + cls + '.png' });
  }
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the day turns in eight minutes: the clock runs and the night darkens the picture', async ({ page }) => {
  const pageErrors = await boot(page);
  type Timed = BattleLike & { view: { skyMix: { storm: number; night: number } } };
  const sky = page.locator('.hud-tl .res.sky');
  const hour = sky.locator('.hour');
  await expect(hour).toHaveText(/^\d\d:\d\d$/);
  const opened = await hour.textContent();
  /* An hour of the clock goes by in twenty seconds of battle. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.step += 20 * 60;
  });
  await expect(hour).not.toHaveText(opened ?? '');
  /* Noon: the star stands highest and nothing of the night is in the picture. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.step = Math.round(0.13 * 480 * 60);
  });
  await expect(hour).toHaveText('12:00');
  await expect(sky).not.toHaveClass(/\bnight\b/);
  await page.waitForTimeout(500);
  expect((await page.evaluate(() => ({ ...(window.__sf.battle as unknown as Timed).view.skyMix }))).night).toBeLessThan(0.05);
  await page.screenshot({ path: 'build/shots/day-noon.png' });
  /* Midnight: whatever the weather, the dark is complete. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.step = Math.round(0.63 * 480 * 60);
  });
  await expect(hour).toHaveText('00:00');
  await expect(sky).toHaveClass(/\bnight\b/);
  await page.waitForTimeout(500);
  expect((await page.evaluate(() => ({ ...(window.__sf.battle as unknown as Timed).view.skyMix }))).night).toBeGreaterThan(0.95);
  await page.screenshot({ path: 'build/shots/day-night.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('encounters in the wild are announced, marked and drawn, and pay out', async ({ page }) => {
  const pageErrors = await boot(page);
  type Encountered = BattleLike & {
    sim: {
      uHp: Float32Array;
      encounters: { bag: number; next: number; phase: number; kind: number; x: number; z: number; timer: number; progress: number };
    };
  };
  /* The meteor comes next, and now: the bag is emptied of the other three. */
  const site = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    n.bag = 15 & ~1;
    n.next = b.sim.step;
    return null;
  });
  expect(site).toBeNull();
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.phase === 1, null, { timeout: 5000 });
  await expect(page.locator('.hud-region .name')).toHaveText('陨石坠落');
  const mark = page.locator('.well-mark.enc');
  await expect(mark).toHaveClass(/\bon\b/);
  await expect(mark).toHaveClass(/\blit\b/);
  await expect(mark).toContainText('陨石落点');
  /* A soldier left standing where it falls does not survive it. */
  const { victim, rare } = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    const victim = b.sim.spawnUnit(1, 0, n.x + 4, n.z);
    b.rig.target(260, 0.6, 0.5, b.rig.focus.clone().set(n.x - 2000, b.terrain.heightAt(n.x, n.z) + 4, n.z - 2000));
    b.rig.snap();
    n.timer = 1.5;
    return { victim, rare: b.sim.teams[0].rare };
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.phase === 2, null, { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('陨石落地') === true, null, { timeout: 5000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'build/shots/encounter-meteor.png' });
  expect(await page.evaluate((id) => (window.__sf.battle as unknown as Encountered).sim.uAlive[id], victim)).toBe(0);
  /* Looked at from right over it the marker keeps out of the way; from a little off it says what is there. */
  await expect(mark).not.toHaveClass(/\bon\b/);
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    b.rig.target(260, 0.6, 0.5, b.rig.focus.clone().set(n.x - 2000 + 200, b.terrain.heightAt(n.x, n.z) + 4, n.z - 2000));
    b.rig.snap();
  });
  await expect(mark).toHaveClass(/\bon\b/);
  await expect(mark).not.toHaveClass(/\blit\b/);
  await expect(mark).toContainText('星陨晶');
  /* Any unit that reaches the crater takes the crystal. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    b.sim.spawnUnit(1, 0, n.x + 6, n.z);
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.phase === 0, null, { timeout: 5000 });
  expect(await page.evaluate(() => (window.__sf.battle as unknown as Encountered).sim.teams[0].rare)).toBe(rare + 60);
  await expect(mark).not.toHaveClass(/\bon\b/);

  /* The wreck: it comes down, and a crew standing by it takes it apart. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    n.bag = 15 & ~8;
    n.next = b.sim.step;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.phase === 1, null, { timeout: 5000 });
  await expect(page.locator('.hud-region .name')).toHaveText('坠毁残骸');
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    b.rig.target(260, 0.6, 0.4, b.rig.focus.clone().set(n.x - 2000 + 120, b.terrain.heightAt(n.x, n.z) + 4, n.z - 2000));
    b.rig.snap();
    n.timer = 0.5;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.phase === 2, null, { timeout: 5000 });
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Encountered;
    const n = b.sim.encounters;
    for (let k = 0; k < 4; k++) b.sim.spawnUnit(1, 0, n.x - 12 + k * 8, n.z - 26);
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Encountered).sim.encounters.progress > 0.05, null, { timeout: 5000 });
  await expect(mark).toContainText('拆解');
  await page.screenshot({ path: 'build/shots/encounter-wreck.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the wild fights back: an ambush lies hidden, is sensed and springs, and a raid comes on an aurora night', async ({ page }) => {
  const pageErrors = await boot(page);
  type Wild = BattleLike & {
    sim: {
      uHp: Float32Array;
      hiddenFrom(i: number, team: number): boolean;
      warbands: { phase: number; timer: number; raids: number; size: number; target: number; ax: number; az: number; tx: number; tz: number };
      weatherPlan: { nextOf(kind: number, step: number): number };
    };
  };
  /* The nearest ambush to the hero: hidden at first, sensed once the hero has broken through and comes close. */
  const at = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Wild;
    const sim = b.sim;
    const h = sim.heroId;
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < sim.uHigh; i++) {
      if (!sim.uAlive[i] || sim.uTeam[i] !== 4 || sim.beasts.role[i] !== 4) continue;
      const d = Math.hypot(sim.uX[i] - sim.uX[h], sim.uZ[i] - sim.uZ[h]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    const hiddenAtFirst = sim.hiddenFrom(best, 0);
    sim.hero.realm = 2;
    sim.uX[h] = sim.uX[best] + 95;
    sim.uZ[h] = sim.uZ[best] + 10;
    b.rig.target(45, 0.9, 0.5, b.rig.focus.clone().set(sim.uX[best] + 4 - 2000, b.terrain.heightAt(sim.uX[best], sim.uZ[best]), sim.uZ[best] - 2000));
    b.rig.snap();
    return { i: best, x: sim.uX[best], z: sim.uZ[best], hiddenAtFirst };
  });
  expect(at.i).toBeGreaterThanOrEqual(0);
  expect(at.hiddenAtFirst).toBe(true);
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('星核感知') === true, null, { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'build/shots/warband-sensed.png' });
  /* A soldier walks into it: the ambush bursts out of the snow. */
  await page.evaluate((at) => {
    const sim = (window.__sf.battle as unknown as Wild).sim;
    const s = sim.spawnUnit(1, 0, at.x + 22, at.z);
    sim.uHp[s] = 1e5;
  }, at);
  await page.waitForFunction(() => document.querySelector('.hud-msg.on')?.textContent?.includes('伏击') === true, null, { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'build/shots/warband-ambush.png' });
  expect(await page.evaluate((i) => (window.__sf.battle as unknown as Wild).sim.beasts.role[i], at.i)).not.toBe(4);

  /* The first aurora night, its gathering cut short, and a raid the size of a late one. */
  await page.evaluate(() => {
    const sim = (window.__sf.battle as unknown as Wild).sim;
    sim.step = sim.weatherPlan.nextOf(2, sim.step) + 60;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Wild).sim.warbands.phase === 1, null, { timeout: 10_000 });
  await page.evaluate(() => {
    const w = (window.__sf.battle as unknown as Wild).sim.warbands;
    w.raids = 5;
    w.timer = 0.3;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as Wild).sim.warbands.phase === 2, null, { timeout: 5000 });
  await expect(page.locator('.hud-region .name')).toHaveText('夜袭');
  await expect(page.locator('.hud-region')).toContainText('兵分两路');
  await expect(page.locator('.hud-region')).toContainText('打它最痛');
  const raid = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Wild;
    const w = b.sim.warbands;
    /* The commander's view of the main prong as it sets out. */
    b.rig.target(320, 0.6, 0.8, b.rig.focus.clone().set(w.ax - 2000, b.terrain.heightAt(w.ax, w.az), w.az - 2000));
    b.rig.snap();
    return { size: w.size, target: w.target };
  });
  expect(raid.size).toBe(16);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'build/shots/warband-raid.png' });
  /*
   * What the raid costs to draw: the same view with its beasts and without. The view of the open wild
   * from 320 metres is near the budget on its own (docs/03), so the raid is held to adding next to nothing.
   */
  const measure = (): Promise<{ avg: number; p99: number; max: number }> =>
    page.evaluate(async () => {
      const b = window.__sf.battle as unknown as BattleLike;
      const render: number[] = [];
      await new Promise<void>((resolve) => {
        const tick = (): void => {
          render.push(b.loop.stats.renderMs);
          if (render.length >= 300) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      const sorted = [...render].sort((x, y) => x - y);
      return { avg: render.reduce((x, y) => x + y, 0) / render.length, p99: sorted[Math.floor(render.length * 0.99)], max: sorted[sorted.length - 1] };
    });
  const withRaid = await measure();
  await page.evaluate(() => {
    const sim = (window.__sf.battle as unknown as Wild).sim as unknown as { uHigh: number; uAlive: Uint8Array; uTeam: Uint8Array; beasts: { nest: Int16Array }; despawnUnit(i: number): void };
    for (let i = 0; i < sim.uHigh; i++) if (sim.uAlive[i] === 1 && sim.uTeam[i] === 4 && sim.beasts.nest[i] === -3) sim.despawnUnit(i);
  });
  await page.waitForTimeout(1000);
  const without = await measure();
  console.log('raid render:', JSON.stringify({ withRaid, without }));
  expect(withRaid.avg).toBeLessThan(4);
  expect(withRaid.avg - without.avg).toBeLessThan(0.4);
  expect(withRaid.max).toBeLessThan(8);
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the map in the corner, the selection card and the indicators at the edge of the frame', async ({ page }) => {
  const pageErrors = await boot(page);
  type Mapped = BattleLike & {
    sim: { uHp: Float32Array; bHp: Float32Array };
    selBuilding: number;
    minimap: { draw(sim: unknown, marks: unknown, now: number): void; fogVersion: number };
    mapMarks: unknown;
  };
  /* The labels of the markers pinned to the edge land on no panel and on no other label. */
  const overlaps = (): Promise<string[]> =>
    page.evaluate(() => {
      const labels = [...document.querySelectorAll<HTMLElement>('.hud-edge.on .text, .well-mark.on')].map((e) => [e.textContent ?? '', e.getBoundingClientRect()] as const);
      const panels = [...document.querySelectorAll<HTMLElement>('.hud-left, .hud-bc, .hud-help, .hud-right, .hud-tl')].map((e) => [e.className, e.getBoundingClientRect()] as const);
      const hit = (a: DOMRect, b: DOMRect): boolean => a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const out: string[] = [];
      for (let i = 0; i < labels.length; i++) {
        for (const [name, r] of panels) if (hit(labels[i][1], r)) out.push(labels[i][0] + ' on ' + name);
        for (let j = i + 1; j < labels.length; j++) if (hit(labels[i][1], labels[j][1])) out.push(labels[i][0] + ' on ' + labels[j][0]);
      }
      return out;
    });
  const canvas = page.locator('.hud-map canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  expect(Math.round(box.width)).toBe(208);
  expect(Math.round(box.height)).toBe(208);

  /* A click on the map takes the camera there: the map's left is the field's +x, its top the field's +z. */
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.75);
  await page.waitForFunction(() => {
    const f = (window.__sf.battle as unknown as BattleLike).rig.focus;
    return Math.hypot(f.x + 2000 - 3000, f.z + 2000 - 1000) < 40;
  }, null, { timeout: 5000 });

  /* Two kinds selected: a chip for each, the larger first; a click on one keeps only that kind. */
  const ids = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Mapped;
    const sim = b.sim;
    const hq = sim.teams[0].hq;
    const x = sim.buildingX(hq) + 60;
    const z = sim.buildingZ(hq);
    const out: number[] = [];
    for (let k = 0; k < 3; k++) out.push(sim.spawnUnit(1, 0, x + k * 6, z));
    for (let k = 0; k < 2; k++) out.push(sim.spawnUnit(3, 0, x + k * 10, z + 20));
    sim.uHp[out[0]] = 30;
    b.selection.length = 0;
    b.selection.push(...out);
    return out;
  });
  const chips = page.locator('.hud-bc .card .chip:visible');
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText('外骨骼士兵');
  await expect(chips.nth(0)).toContainText('×3');
  await expect(chips.nth(1)).toContainText('主战坦克');
  await expect(chips.nth(1)).toContainText('×2');
  await page.screenshot({ path: 'build/shots/hud-chips.png' });
  await chips.nth(1).click();
  expect(await page.evaluate(() => (window.__sf.battle as unknown as Mapped).selection.length)).toBe(2);
  await expect(chips).toHaveCount(1);

  /* One unit: what it is, to weigh it against what it is sent at. */
  await page.evaluate((id) => {
    const b = window.__sf.battle as unknown as Mapped;
    b.selection.length = 0;
    b.selection.push(id);
  }, ids[0]);
  await expect(page.locator('.hud-bc .card .stats')).toContainText('30 / 120');
  await expect(page.locator('.hud-bc .card .stats')).toContainText('动能伤害');
  await expect(page.locator('.hud-bc .card .chip.low')).toHaveCount(1);

  /* A building: its health, and what it is busy with. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Mapped;
    b.selection.length = 0;
    b.selBuilding = b.sim.teams[0].hq;
  });
  await expect(page.locator('.hud-bc .card .bcard')).toBeVisible();
  await expect(page.locator('.hud-bc .card .bcard .hp')).toContainText('/ 4000');
  await page.waitForTimeout(300);
  expect(await overlaps()).toEqual([]);
  await page.screenshot({ path: 'build/shots/hud-card.png' });

  /* A squad hit far out of the frame: a red arrow at the edge, a ring on the map, a notice; a click on the arrow goes there. */
  const far = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Mapped;
    const sim = b.sim;
    b.selBuilding = -1;
    const hq = sim.teams[0].hq;
    const x = sim.buildingX(hq);
    const z = sim.buildingZ(hq);
    b.rig.target(300, 0.6, 0.9, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z), z - 2000));
    b.rig.snap();
    const fx = x + (x < 2000 ? 900 : -900);
    return { id: sim.spawnUnit(3, 0, fx, z), x: fx, z };
  });
  await page.waitForTimeout(1200);
  await page.evaluate((id) => {
    const sim = (window.__sf.battle as unknown as Mapped).sim;
    sim.uHp[id] -= 100;
  }, far.id);
  const alert = page.locator('.hud-edge.alert.on');
  await expect(alert).toHaveCount(1, { timeout: 3000 });
  await expect(alert).toContainText('遇袭 · 部队');
  await expect(page.locator('.hud-msg').first()).toContainText('部队遇袭');
  await page.waitForTimeout(500);
  expect(await overlaps()).toEqual([]);
  await page.screenshot({ path: 'build/shots/hud-edge.png' });
  await alert.locator('.arrow').click();
  await page.waitForFunction(({ x, z }) => {
    const f = (window.__sf.battle as unknown as BattleLike).rig.focus;
    return Math.hypot(f.x + 2000 - x, f.z + 2000 - z) < 40;
  }, far, { timeout: 5000 });
  /* Once the camera is there the arrow has nothing left to point at. */
  await expect(alert).toHaveCount(0);

  /* The hero, out of the frame in the command view, has an arrow of its own. */
  await expect(page.locator('.hud-edge.hero.on')).toHaveCount(1);
  /* Looking along the right edge, past the panels hung there: whatever is pinned there goes under or beside them. */
  for (const yaw of [0.6 + Math.PI / 2, 0.6 - Math.PI / 2, 0.6 + Math.PI]) {
    await page.evaluate((a) => {
      const b = window.__sf.battle as unknown as BattleLike;
      b.rig.target(300, a, 0.9, b.rig.focus.clone());
      b.rig.snap();
    }, yaw);
    await page.waitForTimeout(400);
    expect(await overlaps()).toEqual([]);
  }

  /* The map redraws a few times a second; a redraw, fog and all, stays well under a millisecond. */
  const ms = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Mapped;
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) {
      b.minimap.fogVersion = -1;
      b.minimap.draw(b.sim, b.mapMarks, k * 0.1);
    }
    return (performance.now() - t0) / 50;
  });
  console.log('minimap draw ms:', ms.toFixed(3));
  expect(ms).toBeLessThan(1);
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the hero falls in the field, the screen says when it gets up, and it is put back in the field at the core', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  const first = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    (b.sim as unknown as { damage(a: number, t: number, base: number, type: number): void }).damage(-1, i, 1e9, 0);
    return i;
  });
  const down = page.locator('.hud-down.on');
  await expect(down).toBeVisible({ timeout: 3000 });
  await expect(down).toContainText('阵亡');
  await expect(down).toContainText('秒后在据点核心重生');
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).mode)).toBe('command');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'build/shots/hero-down.png' });

  await expect(down).toHaveCount(0, { timeout: 15000 });
  const up = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike & { sim: { uHp: Float32Array; heroMaxHp(i: number): number } };
    const i = b.sim.heroId;
    const hq = b.sim.teams[0].hq;
    return {
      id: i,
      mode: b.mode,
      full: b.sim.uHp[i] === b.sim.heroMaxHp(i),
      fromCore: Math.hypot(b.sim.uX[i] - b.sim.buildingX(hq), b.sim.uZ[i] - b.sim.buildingZ(hq)),
    };
  });
  console.log('up again:', JSON.stringify(up), 'first id', first);
  expect(up.id).toBeGreaterThanOrEqual(0);
  expect(up.mode).toBe('vehicle');
  expect(up.full).toBe(true);
  expect(up.fromCore).toBeLessThan(80);
  expect(pageErrors).toEqual([]);
});
test('the master of the tide: its bar, its ice shell and the ring its frost burst will fill', async ({ page }) => {
  const pageErrors = await boot(page);
  await liftBlockade(page);
  await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const i = b.sim.heroId;
    b.sim.uX[i] = 964 - 45;
    b.sim.uZ[i] = 836;
    b.sim.beasts.nestsRazed = 1;
    b.sim.hero.realm = 2;
    b.sim.spawnUnit(3, 0, 964 - 70, 836 + 40);
    b.rig.target(260, 0.6, 0.75, b.rig.focus.clone().set(964 - 2020, b.terrain.heightAt(964, 836), 836 - 2000));
    b.rig.snap();
  });
  /* Before the well is lit there is no bar. */
  expect(await page.evaluate(() => document.querySelector('.hud-boss')?.classList.contains('on'))).toBe(false);
  await page.waitForFunction(() => document.querySelector('.hud-prompt')?.classList.contains('on') === true, null, { timeout: 5000 });
  await page.keyboard.press('KeyL');
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === true, null, { timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.hud')?.classList.contains('cine') === false, null, { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('.hud-boss')?.classList.contains('on') === true, null, { timeout: 5000 });
  const awake = await page.evaluate(() => ({
    name: document.querySelector('.hud-boss .name')?.textContent,
    state: document.querySelector('.hud-boss .state')?.textContent,
    notches: document.querySelectorAll('.hud-boss .notch').length,
  }));
  console.log('awake:', JSON.stringify(awake));
  expect(awake.name).toBe('霜脊');
  expect(awake.state).toContain('兽群集结');
  expect(awake.notches).toBe(2);

  /* A third of its life gone: the first phase. It puts on its ice and calls its guard; then, held still, the next burst is marked. */
  const marked = await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim as unknown as BattleLike['sim'] & {
      uHp: Float32Array;
      damage(a: number, t: number, base: number, type: number): void;
      beasts: { boss: number; bossPhase: number; bossIce: number; novaWarn: number; novaX: number; novaZ: number; novaR: number };
    };
    b.loop.paused = true;
    const boss = sim.beasts.boss;
    const before = sim.uHp[boss];
    /* A third of its life gone: the first threshold is two thirds of the whole. */
    sim.uHp[boss] = before * (2 / 3) - 1;
    sim.damage(-1, boss, 1, 2);
    sim.stepOnce();
    const phase = sim.beasts.bossPhase;
    const ice = sim.beasts.bossIce;
    let n = 0;
    while (sim.beasts.novaWarn <= 0 && n < 1200) {
      sim.stepOnce();
      n++;
    }
    /* Halfway through the warning, so the ring is half filled in the picture. */
    for (let k = 0; k < 100; k++) sim.stepOnce();
    return { before, after: sim.uHp[boss], phase, ice, waited: n, warn: sim.beasts.novaWarn, r: sim.beasts.novaR, hero: sim.heroId, at: Math.hypot(sim.beasts.novaX - sim.uX[sim.heroId], sim.beasts.novaZ - sim.uZ[sim.heroId]) };
  });
  console.log('marked:', JSON.stringify(marked));
  expect(marked.phase).toBe(1);
  expect(marked.ice).toBeGreaterThan(7);
  expect(marked.warn).toBeGreaterThan(0);
  expect(marked.r).toBeGreaterThan(16);
  await page.waitForFunction(() => document.querySelector('.hud-boss')?.classList.contains('ice') === true, null, { timeout: 5000 });
  const bar = await page.evaluate(() => ({
    state: document.querySelector('.hud-boss .state')?.textContent,
    fill: (document.querySelector('.hud-boss .fill') as HTMLElement | null)?.style.width,
  }));
  console.log('bar:', JSON.stringify(bar));
  expect(bar.state).toContain('冰甲');
  expect(parseFloat(bar.fill ?? '100')).toBeLessThan(67);
  /* The cutscene gave the camera back where it was before; frame the ring for the picture. */
  await page.evaluate(function () {
    const b = window.__sf.battle as unknown as BattleLike;
    b.rig.target(150, 0.6, 0.85, b.rig.focus.clone().set(964 - 2025, b.terrain.heightAt(964, 836), 836 - 2000));
    b.rig.snap();
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'build/shots/battle-boss.png' });
  const render = await page.evaluate(async function () {
    const b = window.__sf.battle as unknown as BattleLike;
    const out: number[] = [];
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        out.push(b.loop.stats.renderMs);
        if (out.length >= 240) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    out.sort((x, y) => x - y);
    return { avg: out.reduce((x, y) => x + y, 0) / out.length, p99: out[Math.floor(out.length * 0.99)] };
  });
  console.log('boss render:', JSON.stringify(render));
  expect(render.avg).toBeLessThan(4);
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
test('the title, the pause menu with its pages, the automatic save, and the screens at the end of the act', async ({ page }) => {
  test.setTimeout(120_000);
  /* A plain address opens on the title: the world is drawn, the simulation waits at its first step. */
  const pageErrors = await boot(page, '?seed=4001');
  await expect(page.locator('.menu-title.on')).toHaveCount(1);
  await page.waitForTimeout(1200);
  const title = await page.evaluate(() => ({
    step: (window.__sf.battle as unknown as BattleLike).sim.step,
    away: document.querySelector('.hud')?.classList.contains('away'),
    carryOn: (document.querySelector('.menu-title .mbtn') as HTMLElement).style.display,
  }));
  console.log('title:', JSON.stringify(title));
  expect(title.step).toBe(0);
  expect(title.away).toBe(true);
  /* Nothing saved yet, so there is nothing to carry on from. */
  expect(title.carryOn).toBe('none');
  await page.screenshot({ path: 'build/shots/menu-title.png' });
  await page.locator('.menu-title .mbtn', { hasText: '新的旅程' }).click();
  await expect(page.locator('.menu.on')).toHaveCount(0);
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.step > 30, null, { timeout: 5000 });

  /* Esc opens the pause menu, and the battle stops under it. */
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-pause.on')).toHaveCount(1);
  const s0 = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step)).toBe(s0);
  await expect(page.locator('.menu-pause .quest')).toContainText('1-1');
  await page.screenshot({ path: 'build/shots/menu-pause.png' });

  /* Settings: a slider is written to the stored settings; Esc goes back to the pause menu. */
  await page.locator('.menu-pause .mbtn', { hasText: '设置' }).click();
  /* Three volumes, the quality, the mouse sensitivity, three switches and the reset: nine rows. */
  await expect(page.locator('.menu-page.on .set')).toHaveCount(9);
  await page.evaluate(() => {
    const input = document.querySelector('.menu-page .set input[type=range]') as HTMLInputElement;
    input.value = '35';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  });
  const master = await page.evaluate(() => (JSON.parse(localStorage.getItem('starforge.settings.v1') ?? '{}') as { settings: { master: number } }).settings.master);
  expect(master).toBeCloseTo(0.35, 5);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'build/shots/menu-settings.png' });
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-pause.on')).toHaveCount(1);

  /* Save into slot 2; the load page lists it with where the act stands. */
  await page.locator('.menu-pause .mbtn', { hasText: '存档' }).click();
  await expect(page.locator('.menu-page.on .slot')).toHaveCount(5);
  await page.locator('.menu-page .slot').nth(1).click();
  await expect(page.locator('.menu-pause.on')).toHaveCount(1);
  await expect(page.locator('.menu-toast.on')).toContainText('槽位 2');
  await page.locator('.menu-pause .mbtn', { hasText: '读档' }).click();
  await expect(page.locator('.menu-page.on .slot')).toHaveCount(6);
  await expect(page.locator('.menu-page .slot').nth(2)).toContainText('1-1');
  await expect(page.locator('.menu-page .slot').nth(0)).toContainText('空');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'build/shots/menu-load.png' });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu.on')).toHaveCount(0);
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step > s + 20, s0, { timeout: 5000 });

  /* The tactical pause: a banner, the battle stopped, P again goes on. */
  await page.keyboard.press('KeyP');
  await expect(page.locator('.hud-paused.on')).toHaveCount(1);
  const s1 = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step)).toBe(s1);
  await page.keyboard.press('KeyP');
  await expect(page.locator('.hud-paused.on')).toHaveCount(0);
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step > s + 20, s1, { timeout: 5000 });

  /* The automatic save, written as the game writes it after a step that matters. */
  const autoAt = await page.evaluate(async () => {
    const b = window.__sf.battle as unknown as { saveSlot(slot: number): Promise<boolean> };
    await b.saveSlot(0);
    return (window.__sf.battle as unknown as BattleLike).sim.step;
  });
  await expect(page.locator('.menu-toast.on')).toContainText('自动存档');

  /* The core falls: two seconds of it, then the screen of the lost act, which offers the automatic save. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim as unknown as BattleLike['sim'] & { damage(a: number, t: number, base: number, type: number): void };
    /* Buildings are hit by id: BUILDING_ID_BASE (1024) plus the index. */
    sim.damage(-1, 1024 + sim.teams[0].hq, 1e9, 2);
  });
  await expect(page.locator('.menu-end.on.lost')).toHaveCount(1, { timeout: 8000 });
  await expect(page.locator('.menu-end .row')).toHaveCount(10);
  await expect(page.locator('.menu-end .mbtn', { hasText: '读取自动存档' })).toHaveCount(1);
  await page.waitForTimeout(1700);
  await page.screenshot({ path: 'build/shots/menu-lost.png' });
  await page.locator('.menu-end .mbtn', { hasText: '读取自动存档' }).click();
  await expect(page.locator('.menu.on')).toHaveCount(0);
  const back = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    return { winner: b.sim.winner, step: b.sim.step, paused: b.loop.paused };
  });
  expect(back.winner).toBe(-1);
  expect(back.step).toBeLessThanOrEqual(autoAt + 5);
  expect(back.paused).toBe(false);

  /* The act is won: the ascent plays, a key ends it, and the screen of the finished act comes up. */
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).sim.winner = 0;
  });
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).cinematic === true, null, { timeout: 5000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-end.on:not(.lost)')).toHaveCount(1, { timeout: 5000 });
  await expect(page.locator('.menu-end .name')).toHaveText('完成');
  await page.waitForTimeout(1700);
  await page.screenshot({ path: 'build/shots/menu-won.png' });
  /* Esc does not close it; 继续探索 does, and the world goes on. */
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(page.locator('.menu-end.on')).toHaveCount(1);
  await page.locator('.menu-end .mbtn', { hasText: '继续探索' }).click();
  await expect(page.locator('.menu.on')).toHaveCount(0);
  const s2 = await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.step);
  await page.waitForFunction((s) => (window.__sf.battle as unknown as BattleLike).sim.step > s + 20, s2, { timeout: 5000 });

  /* 重新开始 asks first, then opens the act again from its opening, without the title. */
  await page.keyboard.press('Escape');
  await page.locator('.menu-pause .mbtn', { hasText: '重新开始' }).click();
  await expect(page.locator('.menu-confirm.on')).toHaveCount(1);
  await page.locator('.menu-confirm .mbtn', { hasText: '确定' }).click();
  await page.waitForFunction(() => window.__sf?.ready === true && (window.__sf.battle as unknown as BattleLike).sim.step > 30, null, { timeout: 120_000 });
  await expect(page.locator('.menu.on')).toHaveCount(0);
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.guideStep)).toBeLessThanOrEqual(1);
  /* And the title, opened again, offers to carry on from the newest save. */
  await page.reload();
  await page.waitForFunction(() => window.__sf?.ready === true, null, { timeout: 120_000 });
  await expect(page.locator('.menu-title .mbtn', { hasText: '继续游戏' })).toBeVisible({ timeout: 5000 });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the missile silo: K aims it, a ring warns where it will fall, and the missile falls there', async ({ page }) => {
  const pageErrors = await boot(page);
  const toast = (): Promise<string> =>
    page.evaluate(() => [...document.querySelectorAll('.hud-msg.on')].map((n) => n.textContent ?? '').join(' | '));
  /* No silo yet: the key says so, and the strip has no cell for it. */
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(400);
  expect(await toast()).toContain('需要导弹发射井');
  await expect(page.locator('.hud-tl .res.silo')).toBeHidden();

  const setup = await page.evaluate(() => {
    const bb = window.__sf.battle as unknown as BattleLike;
    const sim = bb.sim as unknown as BattleLike['sim'] & {
      addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number;
    };
    const hq = sim.teams[0].hq;
    const cell = sim.findSpot(26, sim.bCz[hq] * 500 + sim.bCx[hq], 4, 16);
    const silo = sim.addBuilding(26, 0, cell % 500, Math.floor(cell / 500), true);
    sim.bCd[silo] = 0;
    /* A pack of beasts in the open beside the base, where the player has eyes. */
    const x = sim.buildingX(hq) + 90;
    const z = sim.buildingZ(hq) + 90;
    const foes: number[] = [];
    for (let i = 0; i < 3; i++) foes.push(sim.spawnUnit(21, 4, x + i * 6, z));
    bb.rig.target(320, bb.rig.yaw, 0.9, bb.rig.focus.clone().set(x - 2000, bb.terrain.heightAt(x, z), z - 2000));
    bb.rig.snap();
    return { silo, foes, x, z };
  });
  await page.waitForTimeout(600);
  await expect(page.locator('.hud-tl .res.silo .v')).toHaveText('就绪');
  const seen = await page.evaluate(
    ({ x, z }) => (window.__sf.battle as unknown as BattleLike).sim.isSeenBy(0, x, z),
    setup,
  );
  expect(seen).toBe(true);

  /* K arms it, the right button calls it off, K again arms it. */
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(300);
  expect(await toast()).toContain('战略打击');
  await page.mouse.click(700, 400, { button: 'right' });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window.__sf.battle as unknown as BattleLike).sim.strikes.length)).toBe(0);
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(300);

  const at = await page.evaluate(({ x, z }) => {
    const b = window.__sf.battle as unknown as BattleLike;
    const out = { x: 0, y: 0 };
    b.worldToScreen(x - 2000, b.terrain.heightAt(x, z), z - 2000, out);
    return out;
  }, setup);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
  const fired = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const view = b.view as unknown as { siloMarks: Array<{ visible: boolean }> };
    const st = b.sim.strikes[0] ?? [0, 0, 0, 0, 0, 0];
    return { strikes: b.sim.strikes.length, left: b.sim.siloLeft(0), ring: view.siloMarks[0].visible, x: st[0], z: st[1] };
  });
  expect(fired.strikes).toBe(1);
  expect(Math.hypot(fired.x - setup.x, fired.z - setup.z)).toBeLessThan(12);
  expect(fired.left).toBeGreaterThan(100);
  expect(fired.ring).toBe(true);
  expect(await toast()).toContain('导弹发射');
  await expect(page.locator('.hud-tl .res.silo .v')).not.toHaveText('就绪');
  await page.screenshot({ path: 'build/shots/silo-warn.png' });

  /* Three seconds later it lands: the squad under it is gone, and the ring with it. */
  await page.waitForTimeout(3400);
  const after = await page.evaluate((foes) => {
    const b = window.__sf.battle as unknown as BattleLike;
    const view = b.view as unknown as { siloMarks: Array<{ visible: boolean }> };
    return { alive: foes.filter((i) => b.sim.uAlive[i] === 1).length, strikes: b.sim.strikes.length, ring: view.siloMarks[0].visible };
  }, setup.foes);
  expect(after.alive).toBe(0);
  expect(after.strikes).toBe(0);
  expect(after.ring).toBe(false);
  await page.screenshot({ path: 'build/shots/silo-fallen.png' });

  /* And the key now says how long the next one takes. */
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(300);
  expect(await toast()).toContain('发射井充能中');
  expect(pageErrors).toEqual([]);
});

test('the card under the pointer: a build button, a technology, a unit to train and a building on the field', async ({ page }) => {
  const pageErrors = await boot(page);
  const tip = page.locator('.hud-tip');
  const tipText = (): Promise<string> => page.evaluate(() => document.querySelector('.hud-tip')?.textContent ?? '');

  /* A build button: what it costs, and what to put it next to. The browser's own tooltip is gone. */
  const mineButton = page.locator('.hud-bc .tile', { hasText: '矿井' });
  expect(await mineButton.getAttribute('title')).toBeNull();
  await mineButton.hover();
  await expect(tip).toHaveClass(/\bon\b/);
  let text = await tipText();
  expect(text).toContain('矿井');
  expect(text).toContain('花费');
  expect(text).toMatch(/\d+ 矿物/);
  expect(text).toContain('挨着「精炼厂」');
  await page.screenshot({ path: 'build/shots/tip-build.png' });

  /* A technology: its cost, what it unlocks, and what it does on the field. */
  await page.locator('.hud-tl .res.research').click();
  await page.locator('.hud-tech button', { hasText: '电网调度' }).hover();
  await page.waitForTimeout(450);
  text = await tipText();
  expect(text).toContain('电网调度');
  expect(text).toContain('解锁');
  expect(text).toContain('战场效果');
  expect(text).toContain('15%');
  await page.screenshot({ path: 'build/shots/tip-tech.png' });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(200);

  /* A mine and a refinery side by side on the field: the card of the mine says what it gains there. */
  const pair = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim as unknown as BattleLike['sim'] & {
      addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number;
      links: { preview(s: unknown, kind: number, team: number, cx: number, cz: number): number };
    };
    const hq = sim.teams[0].hq;
    const base = sim.bCz[hq] * 500 + sim.bCx[hq];
    const refCell = sim.findSpot(3, base, 6, 18);
    const ref = sim.addBuilding(3, 0, refCell % 500, Math.floor(refCell / 500), true);
    if (ref < 0) throw new Error('no room for a refinery');
    for (let dz = -8; dz <= 8; dz++) {
      for (let dx = -8; dx <= 8; dx++) {
        const cx = (refCell % 500) + dx;
        const cz = Math.floor(refCell / 500) + dz;
        /* L_ORE: the mine would be refined on the spot (sim/links.ts). */
        if ((sim.links.preview(sim, 9, 0, cx, cz) & 1) === 0) continue;
        const mine = sim.addBuilding(9, 0, cx, cz, true);
        if (mine < 0) continue;
        const x = sim.buildingX(mine);
        const z = sim.buildingZ(mine);
        b.rig.target(170, b.rig.yaw, 0.9, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z), z - 2000));
        b.rig.snap();
        return { mine, ref };
      }
    }
    throw new Error('no cell beside the refinery for a mine');
  });
  await page.waitForTimeout(700);
  const at = await page.evaluate((k) => {
    const b = window.__sf.battle as unknown as BattleLike;
    const out = { x: 0, y: 0 };
    b.buildingToScreen(k, out);
    return out;
  }, pair.mine);
  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(600);
  text = await tipText();
  expect(text).toContain('矿井');
  expect(text).toContain('已联动「精炼厂」');
  expect(text).toMatch(/收入/);
  await page.screenshot({ path: 'build/shots/tip-field.png' });

  /* The barracks selected: the card of a unit to train. The base may not have one yet, so put one up. */
  const barracks = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim as unknown as BattleLike['sim'] & {
      addBuilding(kind: number, team: number, cx: number, cz: number, finished: boolean): number;
    };
    let k = -1;
    for (let i = 0; i < b.sim.bHigh; i++) {
      if (b.sim.bAlive[i] === 1 && b.sim.bTeam[i] === 0 && b.sim.bKind[i] === 2) k = i;
    }
    if (k < 0) {
      const hq = sim.teams[0].hq;
      const base = sim.bCz[hq] * 500 + sim.bCx[hq];
      const cell = sim.findSpot(2, base, 6, 18);
      k = sim.addBuilding(2, 0, cell % 500, Math.floor(cell / 500), true);
      if (k < 0) throw new Error('no room for a barracks');
    }
    const x = sim.buildingX(k);
    const z = sim.buildingZ(k);
    b.rig.target(170, b.rig.yaw, 0.9, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z), z - 2000));
    b.rig.snap();
    return k;
  });
  await page.waitForTimeout(700);
  const barracksAt = await page.evaluate((k) => {
    const b = window.__sf.battle as unknown as BattleLike;
    const out = { x: 0, y: 0 };
    b.buildingToScreen(k, out);
    return out;
  }, barracks);
  await page.mouse.click(barracksAt.x, barracksAt.y);
  await page.waitForTimeout(400);
  const train = page.locator('.hud-row.train button').first();
  await train.hover();
  await page.waitForTimeout(450);
  text = await tipText();
  expect(text).toContain('外骨骼士兵');
  expect(text).toContain('射程');
  await page.screenshot({ path: 'build/shots/tip-train.png' });
  expect(pageErrors).toEqual([]);
});

test('any machine of the team can be boarded: a tank on the ground and a fighter in the air', async ({ page }) => {
  const pageErrors = await boot(page);
  const state = (): Promise<{ mode: string; id: number; kind: number; x: number; z: number; alt: number }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const id = b.sim.heroId;
      return { mode: b.mode, id, kind: b.sim.uKind[id], x: b.sim.uX[id], z: b.sim.uZ[id], alt: b.sim.uAlt[id] };
    });
  const mode = (m: string): Promise<unknown> =>
    page.waitForFunction((want) => (window.__sf.battle as unknown as BattleLike).mode === want, m, { timeout: 5000 });
  const beside = (kind: number): Promise<number> =>
    page.evaluate((k) => {
      const b = window.__sf.battle as unknown as BattleLike;
      const i = b.sim.heroId;
      return b.sim.spawnUnit(k, 0, b.sim.uX[i] + 4, b.sim.uZ[i]);
    }, kind);

  /* Out of the command machine, on foot. */
  await page.keyboard.press('Tab');
  await mode('vehicle');
  await page.keyboard.press('KeyE');
  await mode('foot');

  /* A tank beside the pilot: E climbs into the nearest machine, which is not the command machine. */
  const tank = await beside(3);
  await page.keyboard.press('KeyE');
  await mode('vehicle');
  const inTank = await state();
  expect(inTank.id).toBe(tank);
  expect(inTank.kind).toBe(3);
  await expect(page.locator('.hud-body .name')).toHaveText('主战坦克');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  const driven = await state();
  expect(Math.hypot(driven.x - inTank.x, driven.z - inTank.z)).toBeGreaterThan(2);
  await page.screenshot({ path: 'build/shots/board-tank.png' });

  /* Out again, and into a fighter: Space takes it up. */
  await page.keyboard.press('KeyE');
  await mode('foot');
  const fighter = await beside(20);
  await page.keyboard.press('KeyE');
  await mode('vehicle');
  const inFighter = await state();
  expect(inFighter.id).toBe(fighter);
  expect(inFighter.kind).toBe(20);
  await page.keyboard.down('Space');
  await page.waitForTimeout(900);
  await page.keyboard.up('Space');
  const climbed = await state();
  expect(climbed.alt).toBeGreaterThan(inFighter.alt + 5);
  await expect(page.locator('.hud-body .gun')).toContainText('高度');
  await page.screenshot({ path: 'build/shots/board-fighter.png' });

  /* And back down to the ground on foot, with the fighter left where it is. */
  await page.keyboard.press('KeyE');
  await mode('foot');
  const onFoot = await state();
  expect(onFoot.kind).toBe(5);
  expect(await page.evaluate((k) => (window.__sf.battle as unknown as BattleLike).sim.uAlive[k], fighter)).toBe(1);

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the beasts mark the ground before their skills land, and every nest has a hue of its own', async ({ page }) => {
  const pageErrors = await boot(page);
  type Marked = BattleLike & {
    sim: BattleLike['sim'] & {
      beasts: BattleLike['sim']['beasts'] & { omens: number[]; nest: Int16Array };
      spawnBeast(kind: number, x: number, z: number, spread: number, role: number, nest: number, homeX: number, homeZ: number): number;
    };
    view: {
      omenCount: number;
      omenData: Float32Array;
      paintOfNest(sim: unknown, k: number): { getHexString(): string; r: number; g: number; b: number };
      unitPools: Array<{ color: Float32Array; count: number } | null>;
    };
  };

  /* One of each kind that marks the ground, each at a distance its own skill reaches. */
  await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Marked;
    const sim = b.sim;
    const hq = sim.teams[0].hq;
    const x = sim.buildingX(hq) + 130;
    const z = sim.buildingZ(hq) + 130;
    /* A scout of ours that nothing can kill keeps the ground in sight, so that the marks are drawn. */
    const scout = sim.spawnUnit(2, 0, x, z);
    sim.uHp[scout] = 1e9;
    /*
     * One of each kind that marks the ground, at a distance its own skill reaches, and two more so
     * that several warnings are on the ground at once. Each is spawned as the game spawns a beast, with
     * its home where it stands: a beast that is handed a target further than its leash from home lets it go.
     */
    const kinds = [22, 23, 24, 25, 28, 30, 23, 28];
    const reach = [40, 120, 120, 20, 60, 10, 100, 30];
    for (const [k, kind] of kinds.entries()) {
      const i = sim.spawnBeast(kind, x + reach[k], z, 0, 1, -1, x + reach[k], z);
      sim.uHp[i] = 1e9;
    }
    b.rig.target(340, b.rig.yaw, 0.9, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z), z - 2000));
    b.rig.snap();
  });
  /*
   * Gather every kind of mark that shows up while the prismhorn's line is waited for, and stop the
   * battle on a frame that has it, so that the picture shows the marks as they are drawn.
   */
  const marks = await page.evaluate(async () => {
    const b = window.__sf.battle as unknown as Marked;
    const skills = new Set<number>();
    let lines = 0;
    let count = 0;
    /* The first pass waits for a frame with the line and two circles at least; the second takes any line. */
    for (let pass = 0; pass < 2 && !b.loop.paused; pass++) {
      const until = performance.now() + (pass === 0 ? 30000 : 15000);
      while (performance.now() < until) {
        const omens = b.sim.beasts.omens;
        for (let at = 0; at + 7 < omens.length; at += 8) skills.add(omens[at]);
        lines = 0;
        for (let n = 0; n < b.view.omenCount; n++) if (b.view.omenData[n * 3 + 1] === 1) lines++;
        count = b.view.omenCount;
        if (lines > 0 && (pass === 1 || (count >= 3 && skills.size >= 6))) {
          b.loop.paused = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 30));
      }
    }
    return { count, lines, skills: [...skills].sort((x, y) => x - y) };
  });
  console.log('marks on the ground:', JSON.stringify(marks));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'build/shots/beast-omens.png' });
  await page.evaluate(() => {
    (window.__sf.battle as unknown as BattleLike).loop.paused = false;
  });
  expect(marks.count).toBeGreaterThan(0);
  /* The prismhorn's warning is a line, not a circle. */
  expect(marks.lines).toBeGreaterThan(0);
  /* Charge, barrage, dive, stomp, burrow and burst: every one of them marks the ground before it lands. */
  expect(marks.skills).toEqual([1, 2, 3, 4, 6, 8]);

  /* Every nest has a hue of its own, and its pack is drawn in it. */
  const nest = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as Marked;
    const sim = b.sim;
    const hq = sim.teams[0].hq;
    let best = -1;
    let bd = 1e9;
    for (let k = 0; k < sim.bHigh; k++) {
      if (sim.bAlive[k] !== 1 || sim.bKind[k] !== 27) continue;
      const d = Math.hypot(sim.buildingX(k) - sim.buildingX(hq), sim.buildingZ(k) - sim.buildingZ(hq));
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    const x = sim.buildingX(best) + 40;
    const z = sim.buildingZ(best);
    const scout = sim.spawnUnit(2, 0, x, z);
    sim.uHp[scout] = 1e9;
    b.rig.target(220, b.rig.yaw, 0.9, b.rig.focus.clone().set(x - 2000, b.terrain.heightAt(x, z), z - 2000));
    b.rig.snap();
    return { k: best, x, z };
  });
  expect(nest.k).toBeGreaterThanOrEqual(0);
  await page.waitForTimeout(900);
  const hues = await page.evaluate((k) => {
    const b = window.__sf.battle as unknown as Marked;
    const sim = b.sim;
    const all: string[] = [];
    for (let n = 0; n < sim.bHigh; n++) if (sim.bAlive[n] === 1 && sim.bKind[n] === 27) all.push(b.view.paintOfNest(sim, n).getHexString());
    /* Is a beast of this nest drawn in its hue rather than in the cold cyan of the beasts that belong to none? */
    const paint = b.view.paintOfNest(sim, k);
    const wild = { r: 0.31, g: 0.84, b: 0.94 };
    let own = 0;
    let beasts = 0;
    for (let i = 0; i < sim.uHigh; i++) {
      if (sim.uAlive[i] !== 1 || sim.uTeam[i] !== 4 || sim.beasts.nest[i] !== k) continue;
      const pool = b.view.unitPools[sim.uKind[i]];
      if (!pool) continue;
      beasts++;
      for (let n = 0; n < pool.count; n++) {
        const o = n * 3;
        const mine = Math.hypot(pool.color[o] - paint.r, pool.color[o + 1] - paint.g, pool.color[o + 2] - paint.b);
        const theirs = Math.hypot(pool.color[o] - wild.r, pool.color[o + 1] - wild.g, pool.color[o + 2] - wild.b);
        if (mine < theirs) {
          own++;
          break;
        }
      }
    }
    return { all, own, beasts };
  }, nest.k);
  console.log('nest hues:', JSON.stringify(hues));
  /* Fifteen nests, fifteen hues. */
  expect(new Set(hues.all).size).toBe(hues.all.length);
  expect(hues.beasts).toBeGreaterThan(0);
  expect(hues.own).toBe(hues.beasts);
  await page.screenshot({ path: 'build/shots/beast-nest-hue.png' });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the pilot walks, runs and jumps on foot, and the exo-suit is drawn', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'foot', null, { timeout: 5000 });

  const foot = (): Promise<{ x: number; z: number; stamina: number; air: number; exo: boolean; breath: boolean }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike & { view: { exoModel: { root: { visible: boolean } } | null } };
      const i = b.sim.heroId;
      const body = b.sim.hero as unknown as { stamina: number; air: number };
      const meter = document.querySelector('.hud-body .breath') as HTMLElement | null;
      return {
        x: b.sim.uX[i],
        z: b.sim.uZ[i],
        stamina: body.stamina,
        air: body.air,
        exo: b.view.exoModel?.root.visible === true,
        breath: !!meter && meter.style.display !== 'none',
      };
    });

  /* The breath meter comes up with the body. */
  await page.waitForFunction(() => {
    const meter = document.querySelector('.hud-body .breath') as HTMLElement | null;
    return !!meter && meter.style.display !== 'none';
  }, null, { timeout: 5000 });
  const at = await foot();
  expect(at.exo).toBe(true);
  expect(at.breath).toBe(true);
  expect(at.stamina).toBe(5);

  /* A walk. */
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  const walked = await foot();
  const walk = Math.hypot(walked.x - at.x, walked.z - at.z);
  expect(walk).toBeGreaterThan(1);

  /* A run: further in the same time, and the breath goes down. */
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(500);
  const ran = await foot();
  expect(Math.hypot(ran.x - walked.x, ran.z - walked.z)).toBeGreaterThan(walk * 1.15);
  expect(ran.stamina).toBeLessThan(5);
  await page.screenshot({ path: 'build/shots/foot-run.png' });

  /* A jump: off the ground for a moment, and the breath pays for it. */
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  const leaping = await foot();
  expect(leaping.air).toBeGreaterThan(0);
  await page.screenshot({ path: 'build/shots/foot-jump.png' });
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(1300);
  const landed = await foot();
  expect(landed.air).toBe(0);

  /* Into the pilot's head, and back out behind the shoulder. */
  await page.keyboard.press('KeyV');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike & { firstPerson: boolean }).firstPerson === true, null, { timeout: 5000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'build/shots/foot-first.png' });
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'build/shots/foot-shoulder.png' });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the fleet in orbit: the galaxy behind it and the fire of its engines', async ({ page }) => {
  const pageErrors = await boot(page);
  type Fleet = BattleLike & { view: { flames: { count: number }; sky: { backdrop: { group: { visible: boolean } } } } };
  /* A cruiser with two frigates and two destroyers in line ahead of it, all of them in orbit at once. */
  const spawned = await page.evaluate(() => {
    const b = window.__sf.battle as unknown as BattleLike;
    const sim = b.sim as unknown as { uAlt: Float32Array; uHeading: Float32Array };
    const hq = (b.sim.teams[0] as unknown as { hq: number }).hq;
    const x = b.sim.buildingX(hq);
    const z = b.sim.buildingZ(hq);
    /* The line runs across the frame and every hull is seen from its beam, engines trailing to the left. */
    const heading = 0.86;
    const ids: number[] = [];
    for (const [kind, along] of [[12, 0], [10, -560], [10, -400], [11, 420], [11, 640]]) {
      const id = b.sim.spawnUnit(kind, 0, x + Math.sin(heading) * along, z + Math.cos(heading) * along);
      if (id < 0) continue;
      /* A warship climbs to orbit at nine kilometres a second; put them there at once. */
      sim.uAlt[id] = 180000;
      sim.uHeading[id] = heading;
      ids.push(id);
    }
    /* Turn the ground camera, as a player drags it, to where the plane of the galaxy comes down to the horizon. */
    const rig = (b as unknown as { rig: { targetYaw: number; turn(dyaw: number, dpitch: number): void } }).rig;
    rig.turn(rig.targetYaw - 2.43, 0);
    return ids;
  });
  expect(spawned.length).toBe(5);
  await page.keyboard.press('KeyG');
  await page.keyboard.press('KeyO');
  await page.waitForFunction(
    () => {
      const v = (window.__sf.battle as unknown as Fleet).view;
      return v.flames.count > 0 && v.sky.backdrop.group.visible;
    },
    null,
    { timeout: 20000 },
  );
  /* Square the fleet to the camera once more: a ship with a target turns its bow to it. */
  await page.evaluate((ids) => {
    const sim = (window.__sf.battle as unknown as BattleLike).sim as unknown as { uHeading: Float32Array };
    for (const id of ids) sim.uHeading[id] = 0.86;
  }, spawned);
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => {
    const v = (window.__sf.battle as unknown as Fleet).view;
    return { flames: v.flames.count, backdrop: v.sky.backdrop.group.visible };
  });
  console.log('fleet:', JSON.stringify(state));
  expect(state.flames).toBe(20);
  expect(state.backdrop).toBe(true);
  await page.screenshot({ path: 'build/shots/fleet-orbit.png' });
  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the verbs of the higher realms: the glide, the soar and the star in the hero\'s hand', async ({ page }) => {
  const pageErrors = await boot(page);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'vehicle', null, { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).mode === 'foot', null, { timeout: 5000 });

  const body = (): Promise<{ air: number; soar: number; stamina: number; star: number; night: number; hour: number; senses: boolean }> =>
    page.evaluate(() => {
      const b = window.__sf.battle as unknown as BattleLike;
      const h = b.sim.hero;
      const i = b.sim.heroId;
      return {
        air: h.air,
        soar: h.soar,
        stamina: h.stamina,
        star: h.star,
        night: b.sim.nightNow(),
        hour: b.sim.hourNow(),
        senses: b.sim.coreSenses(b.sim.uX[i] + 1000, b.sim.uZ[i]),
      };
    });
  const realm = (r: number): Promise<void> =>
    page.evaluate((value) => {
      (window.__sf.battle as unknown as BattleLike).sim.hero.realm = value;
    }, r);

  /* The core senses nests and strongholds from the third realm on, and not before. */
  await realm(2);
  expect((await body()).senses).toBe(false);
  await realm(3);
  expect((await body()).senses).toBe(true);

  /* The third realm: holding the jump key in the air glides, and the glide spends breath. */
  const standing = await body();
  await page.keyboard.down('Space');
  await page.waitForFunction(
    (full) => {
      const h = (window.__sf.battle as unknown as BattleLike).sim.hero;
      return h.air > 0 && h.stamina < full - 1;
    },
    standing.stamina,
    { timeout: 10000 },
  );
  await page.keyboard.up('Space');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.hero.air === 0, null, { timeout: 10000 });

  /* The fifth realm: holding the same key lifts the body forty metres up, and letting go brings it down. */
  await realm(5);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.hero.soar > 39, null, { timeout: 20000 });
  await page.screenshot({ path: 'build/shots/realm-soar.png' });
  await page.keyboard.up('Space');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.hero.soar === 0, null, { timeout: 20000 });

  /* The seventh realm: R kindles the star or quenches it, and the day and the night follow. */
  await realm(7);
  const before = await body();
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => (window.__sf.battle as unknown as BattleLike).sim.hero.star !== 0, null, { timeout: 5000 });
  const first = await body();
  expect(first.star).toBe(before.night > 0.5 ? 1 : 2);
  expect(first.night).toBe(first.star === 1 ? 0 : 1);
  expect(first.hour).toBe(first.star === 1 ? 12 : 0);
  /* The sky turns in a couple of seconds, not in a frame. */
  await page.waitForTimeout(3500);
  await page.screenshot({ path: first.star === 1 ? 'build/shots/realm-star-day.png' : 'build/shots/realm-star-night.png' });
  await page.keyboard.press('KeyR');
  await page.waitForFunction((was) => (window.__sf.battle as unknown as BattleLike).sim.hero.star !== was, first.star, { timeout: 5000 });
  const second = await body();
  expect(second.star).toBe(first.star === 1 ? 2 : 1);
  expect(second.night).toBe(second.star === 1 ? 0 : 1);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: second.star === 1 ? 'build/shots/realm-star-day.png' : 'build/shots/realm-star-night.png' });

  const errors = await page.evaluate(() => window.__sf.errors);
  expect(errors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
