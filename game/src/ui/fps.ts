import { TEXT } from '../data/text';
import { settings } from '../platform/settings';

/**
 * docs/04 §12 界面 · 显示帧率: a small frame-rate readout, off by default. Where the HUD has a top-left
 * block the readout is its last line, so that it never sits on top of anything; elsewhere it takes the
 * corner. Nothing is allocated per frame: the number is worked out twice a second.
 */
export function installFps(ui: HTMLElement): void {
  const el = document.createElement('div');
  el.className = 'fps free';
  ui.appendChild(el);
  let frames = 0;
  let since = performance.now();
  let shown = -1;
  const tick = (now: number): void => {
    requestAnimationFrame(tick);
    frames++;
    const span = now - since;
    if (span < 500) return;
    since = now;
    const fps = Math.round((frames * 1000) / span);
    frames = 0;
    const on = settings.showFps;
    if (el.classList.contains('on') !== on) {
      el.classList.toggle('on', on);
      const tl = document.querySelector('.hud-tl');
      if (on && tl) {
        tl.appendChild(el);
        el.classList.remove('free');
      } else if (!on && el.parentElement !== ui) {
        ui.appendChild(el);
        el.classList.add('free');
      }
    }
    if (on && fps !== shown) {
      shown = fps;
      el.textContent = `${fps} ${TEXT.shell.settings.fpsUnit}`;
    }
  };
  requestAnimationFrame(tick);
}
