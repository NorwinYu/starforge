import type { App } from '../platform/renderer';
import { createStore } from '../platform/storage';
import { Battle, FRESH_KEY } from '../game/battle';
import { loadLibrary } from '../render/library';
import { ARENA_ORBIT } from '../sim/defs';

const DEFAULT_SEED = 20261207;

/**
 * The battle scene. Address options: `?seed=123` picks the map and the battle, `?auto` lets an AI
 * play the player's side too (used by the automatic checks), `?hold` starts with the loop paused so that
 * a check steps the simulation itself from its first step, `?play` starts the act without the title screen,
 * `?arena=orbit` opens an orbit arena instead of the planet's surface (docs/02 §10.8).
 */
export async function run(app: App): Promise<void> {
  const raw = Number(app.params.get('seed') ?? DEFAULT_SEED);
  const seed = Number.isFinite(raw) ? raw >>> 0 : DEFAULT_SEED;
  /* `?nomodels` draws the greybox boxes: the fallback the game uses for any model that fails to load. */
  const library = app.params.has('nomodels') ? null : await loadLibrary(app.backend === 'webgpu');
  /* `?skip` starts without the opening of the act: the base is online and the quest line starts at the goals. */
  /* `?nocine` lights the main well without the cutscene that would otherwise take the camera to the planet. */
  /* A page reloaded by 重新开始 goes straight into the act; so does any page a check opens with its own options. */
  let fresh = false;
  try {
    fresh = sessionStorage.getItem(FRESH_KEY) === '1';
    sessionStorage.removeItem(FRESH_KEY);
  } catch {
    /* No session storage: the title is shown. */
  }
  const title = !fresh && !['play', 'skip', 'hold', 'auto'].some((p) => app.params.has(p));
  const battle = new Battle(app, await createStore(), {
    seed,
    arena: app.params.get('arena') === 'orbit' ? ARENA_ORBIT : undefined,
    autoAlly: app.params.has('auto'),
    intro: !app.params.has('skip'),
    cinematic: !app.params.has('nocine'),
    hold: app.params.has('hold'),
    title,
    library,
  });
  battle.start();
  window.__sf.battle = battle;
}
