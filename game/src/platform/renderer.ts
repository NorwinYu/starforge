import { WebGPURenderer, ACESFilmicToneMapping, SRGBColorSpace } from 'three/webgpu';
import { QUALITY_SCALE, onSettings, settings } from './settings';

export type BackendName = 'webgpu' | 'webgl2';

export interface App {
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
  renderer: WebGPURenderer;
  backend: BackendName;
  params: URLSearchParams;
  /** Called with the drawing buffer size in CSS pixels whenever it changes. */
  onResize(cb: (w: number, h: number) => void): void;
  /** The fraction of the device's pixels the renderer draws at (the quality setting). */
  setScale(scale: number): void;
  /** The scene's frame callback; the loop starts when it is set. */
  setFrame(fn: ((t: number) => void) | null): void;
  /** Stop calling the frame callback: the last picture stays on the canvas (the pause menu). */
  freezeFrame(): void;
  resumeFrame(): void;
}

export interface AppOptions {
  /** Reversed float depth, for scenes that span centimetres to astronomical distances. */
  reversedDepth?: boolean;
}

/**
 * The most pixels drawn in one frame. A Retina panel at full density is four times the work of the same
 * window at one device pixel per CSS pixel, for a picture the eye can barely tell apart once the scene is
 * multisampled: past this the renderer draws fewer pixels and the browser scales them up.
 */
const MAX_PIXELS = 3.4e6;

export async function createApp(params: URLSearchParams, options: AppOptions = {}): Promise<App> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const ui = document.getElementById('ui') as HTMLElement;
  const forceWebGL = params.get('backend') === 'webgl';
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL,
    powerPreference: 'high-performance',
    reversedDepthBuffer: options.reversedDepth ?? false,
  });
  await renderer.init();
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;

  const backend: BackendName = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2';
  /* An address that pins the scale has to pin a usable one; anything else falls back to the quality setting. */
  const pinned = Number(params.get('scale'));
  const fixedScale = params.has('scale') && Number.isFinite(pinned) && pinned > 0;
  let scale = fixedScale ? pinned : QUALITY_SCALE[settings.quality];
  const listeners: Array<(w: number, h: number) => void> = [];
  const resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const full = Math.min(window.devicePixelRatio, 2) * scale;
    const budget = Math.max(0.5, Math.sqrt(MAX_PIXELS / (w * h)));
    renderer.setPixelRatio(Math.min(full, budget));
    renderer.setSize(w, h, false);
    for (const cb of listeners) cb(w, h);
  };
  window.addEventListener('resize', resize);
  /* The quality setting changes the drawing scale at once, unless the address pinned it. */
  onSettings((s) => {
    if (fixedScale || s.quality === undefined) return;
    scale = QUALITY_SCALE[s.quality];
    resize();
  });
  resize();

  let frame: ((t: number) => void) | null = null;
  let frozen = false;
  const run = (t: number): void => {
    if (frame && !frozen) frame(t);
  };

  return {
    canvas,
    ui,
    renderer,
    backend,
    params,
    onResize(cb) {
      listeners.push(cb);
      cb(window.innerWidth, window.innerHeight);
    },
    setScale(s) {
      scale = s;
      resize();
    },
    setFrame(fn) {
      frame = fn;
      frozen = false;
      renderer.setAnimationLoop(fn ? run : null);
    },
    freezeFrame() {
      frozen = true;
    },
    resumeFrame() {
      frozen = false;
    },
  };
}
