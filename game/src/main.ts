import { createApp, type App } from './platform/renderer';
import { installAppearance } from './ui/appearance';
import { installFps } from './ui/fps';

/** State exposed for automated tests and for poking at from the console. */
export interface DebugHandle {
  ready: boolean;
  scene: string;
  backend: string;
  errors: string[];
  [key: string]: unknown;
}

declare global {
  interface Window {
    __sf: DebugHandle;
  }
}

const SCENES: Record<string, () => Promise<{ run(app: App): Promise<void> }>> = {
  battle: () => import('./scenes/battle'),
  probe: () => import('./scenes/probe'),
};

/** Resolves once n more animation frames have gone by, by which time the scene has drawn and presented them. */
function drawn(n: number): Promise<void> {
  return new Promise((resolve) => {
    const tick = (): void => {
      if (n-- > 0) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const scene = params.get('scene') ?? 'battle';
  window.__sf = { ready: false, scene, backend: 'none', errors: [] };
  window.addEventListener('error', (e) => window.__sf.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => window.__sf.errors.push(String(e.reason)));

  const load = SCENES[scene];
  if (!load) throw new Error('unknown scene "' + scene + '". known: ' + Object.keys(SCENES).join(', '));
  const app = await createApp(params);
  window.__sf.backend = app.backend;
  window.__sf.app = app;
  installAppearance();
  installFps(app.ui);
  const mod = await load();
  await mod.run(app);
  /*
   * The first real frames can still take a while on the slow WebGL2 fallback (the rest of the pipelines are
   * built then): keep the loading card up for them, so the card never hands over to a black canvas.
   */
  await drawn(3);
  document.getElementById('boot')?.classList.remove('on');
  window.__sf.ready = true;
}

boot().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message + '\n' + (err.stack ?? '') : String(err);
  window.__sf?.errors.push(msg);
  const el = document.createElement('div');
  el.className = 'fatal';
  el.textContent = msg;
  document.body.appendChild(el);
  console.error(err);
});
