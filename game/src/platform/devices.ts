import type { InputFrame, Mode } from '../engine/input';
import { ACTIONS, bitsFor, normalizeCode, padBindings, type ActionDef, type KeyMap } from '../engine/bindings';
import { onSettings, settings as playerSettings } from './settings';

/**
 * Ask for the mouse. A refusal (no gesture behind the request, an embedded frame) is not an error: the
 * game goes on without pointer lock, and `onRefused` says so, so that the mouse can steer the view as it
 * moves over the page.
 */
export function lockPointer(canvas: HTMLCanvasElement, onRefused?: () => void): void {
  try {
    const taken = canvas.requestPointerLock?.() as unknown;
    if (taken && typeof (taken as Promise<unknown>).catch === 'function') (taken as Promise<unknown>).catch(() => onRefused?.());
    else if (!canvas.requestPointerLock) onRefused?.();
  } catch {
    onRefused?.();
  }
}

/** What a pad's buttons and axes look like: a real Gamepad, or the stand-in the tests use. */
export interface PadLike {
  buttons: ReadonlyArray<{ pressed: boolean }>;
  axes: ReadonlyArray<number>;
}

/** One action's pad binding, read once from the table so that sampling allocates nothing. */
export interface PadAction {
  bit: number;
  /** The single button that stands for the action, or -1 when it is a chord. */
  single: number;
  /** The buttons that must all be down, or null. */
  chord: number[] | null;
}

/** The pad bindings of one mode in the form sampling wants. */
export function buildPadMap(bindings: KeyMap, actions: ActionDef[]): PadAction[] {
  return actions.map((a) => {
    const code = bindings[a.id] ?? '';
    if (code.includes('+')) return { bit: a.bit, single: -1, chord: code.split('+').map(Number) };
    return { bit: a.bit, single: Number(code), chord: null };
  });
}

/**
 * The bits a pad's buttons stand for. A chord that is satisfied swallows its own buttons, so both
 * triggers together is one action and not two.
 */
export function padBits(pad: PadLike, map: PadAction[]): number {
  let bits = 0;
  let taken = 0;
  for (const a of map) {
    if (!a.chord) continue;
    let all = true;
    for (const i of a.chord) {
      if (!pad.buttons[i]?.pressed) {
        all = false;
        break;
      }
    }
    if (!all) continue;
    bits |= a.bit;
    for (const i of a.chord) if (i >= 0 && i < 31) taken |= 1 << i;
  }
  for (const a of map) {
    if (a.chord || a.single < 0 || a.single >= 31) continue;
    if (pad.buttons[a.single]?.pressed && ((taken >> a.single) & 1) === 0) bits |= a.bit;
  }
  return bits;
}

interface RumbleActuator {
  playEffect?: (type: string, p: { duration: number; strongMagnitude: number; weakMagnitude: number }) => unknown;
}

/**
 * Shake the pad in the player's hands. Nothing happens when the setting is off, or where the browser or
 * the pad has no rumble. It is called on hits, not every frame, so reading the pads here costs nothing.
 */
export function padRumble(strong: number, weak: number, ms: number): void {
  if (!playerSettings.rumble) return;
  const pads = navigator.getGamepads?.() ?? [];
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const actuator = (pad as unknown as { vibrationActuator?: RumbleActuator }).vibrationActuator;
    const done = actuator?.playEffect?.('dual-rumble', {
      duration: ms,
      strongMagnitude: Math.min(1, Math.max(0, strong)),
      weakMagnitude: Math.min(1, Math.max(0, weak)),
    });
    if (done && typeof (done as Promise<unknown>).catch === 'function') (done as Promise<unknown>).catch(() => undefined);
    return;
  }
}

export interface DeviceSettings {
  mouseSensitivity: number;
  padYawSpeed: number;
  padPitchSpeed: number;
  invertY: boolean;
  deadZone: number;
}

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
  mouseSensitivity: 0.0022,
  padYawSpeed: 3.2,
  padPitchSpeed: 2.2,
  invertY: false,
  deadZone: 0.15,
};

/**
 * Keyboard, mouse and gamepad, folded into one InputFrame per simulation step for the active control
 * mode. A button that was pressed and released between two samples is still reported as held for one
 * step, so short taps are never lost.
 *
 * The third-person modes (foot, vehicle, ship) take the mouse for looking and ask for pointer lock on
 * the first click. Command mode keeps the pointer free for selecting, and pans the camera with the
 * arrow keys or the pad sticks.
 */
export class Devices {
  settings: DeviceSettings = { ...DEFAULT_DEVICE_SETTINGS };
  mode: Mode = 'foot';
  /** Set by the interface layer so its own keys do not reach the game. */
  enabled = true;
  /** Key codes pressed since the last sample, whatever they are bound to (interface shortcuts). */
  readonly pressedKeys: string[] = [];
  /** The pointer in CSS pixels. */
  pointerX = 0;
  pointerY = 0;
  /** Is the pointer over the picture itself, and not over a panel of the interface? */
  pointerOnCanvas = false;

  private readonly down = new Set<string>();
  private latched: string[] = [];
  /* The command view's own camera input, read once a frame (commandPan). */
  private dragDx = 0;
  private dragDy = 0;
  private lastX = 0;
  private lastY = 0;
  /** Is the pointer over the page? Leaving it must not keep the map sliding at the edge. */
  private inside = false;
  private readonly pan = { x: 0, y: 0, dragX: 0, dragY: 0 };
  private mouseDx = 0;
  private mouseDy = 0;
  /** The browser refused pointer lock (an embedded frame, a policy): the mouse then steers without it. */
  private lockRefused = false;
  private wheel = 0;
  private padMap: PadAction[] = buildPadMap(padBindings.foot, ACTIONS.foot);
  private readonly unsubscribe: () => void;

  private readonly sync = (): void => {
    this.settings.mouseSensitivity = DEFAULT_DEVICE_SETTINGS.mouseSensitivity * playerSettings.sensitivity;
    this.settings.padYawSpeed = DEFAULT_DEVICE_SETTINGS.padYawSpeed * playerSettings.padSensitivity;
    this.settings.padPitchSpeed = DEFAULT_DEVICE_SETTINGS.padPitchSpeed * playerSettings.padSensitivity;
    this.settings.invertY = playerSettings.invertY;
    this.padMap = buildPadMap(padBindings[this.mode], ACTIONS[this.mode]);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    /* Alt shows the names of the buildings; on its own it would also wake the browser's menu bar. */
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault();
    if (e.repeat) return;
    const code = normalizeCode(e.code);
    this.down.add(code);
    this.latched.push(code);
    this.pressedKeys.push(code);
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(normalizeCode(e.code));
  };
  private readonly onMouseDown = (e: MouseEvent): void => {
    /* The middle button drags the map; the browser would start its own scrolling with it otherwise. */
    if (e.button === 1) e.preventDefault();
    const code = 'Mouse' + e.button;
    if (this.mode !== 'command' && document.pointerLockElement !== this.canvas) {
      /* The first click asks for the mouse; where the browser will not give it, the click still counts. */
      lockPointer(this.canvas, this.onLockRefused);
      if (!this.lockRefused) return;
    }
    this.down.add(code);
    this.latched.push(code);
  };
  private readonly onMouseUp = (e: MouseEvent): void => {
    this.down.delete('Mouse' + e.button);
  };
  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.inside && this.mode === 'command' && this.down.has('Mouse1')) {
      this.dragDx += e.clientX - this.lastX;
      this.dragDy += e.clientY - this.lastY;
    }
    this.inside = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
    this.pointerOnCanvas = e.target === this.canvas;
    /* Without the lock the mouse still steers once the browser has refused it, so the view is never dead. */
    if (document.pointerLockElement !== this.canvas && !(this.lockRefused && this.mode !== 'command')) return;
    this.mouseDx += e.movementX;
    this.mouseDy += e.movementY;
  };
  private readonly onWheel = (e: WheelEvent): void => {
    if (e.deltaY !== 0) this.wheel += Math.sign(e.deltaY);
  };
  private readonly onLockRefused = (): void => {
    this.lockRefused = true;
  };
  private readonly onLockChange = (): void => {
    if (document.pointerLockElement === this.canvas) this.lockRefused = false;
  };
  private readonly onBlur = (): void => {
    this.down.clear();
    this.latched = [];
    this.inside = false;
  };
  /* The size of the page, kept from the resize events: reading it in the frame could force a layout. */
  private pageW = window.innerWidth;
  private pageH = window.innerHeight;
  private readonly onResize = (): void => {
    this.pageW = window.innerWidth;
    this.pageH = window.innerHeight;
  };
  private readonly onMouseOut = (e: MouseEvent): void => {
    if (e.relatedTarget === null) {
      this.inside = false;
      this.pointerOnCanvas = false;
    }
  };
  private readonly onContextMenu = (e: Event): void => e.preventDefault();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.sync();
    this.unsubscribe = onSettings(this.sync);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mouseout', this.onMouseOut);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockerror', this.onLockRefused);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  /** Switch control mode; the action tables and the pad map follow. */
  setMode(mode: Mode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.latched = [];
    this.padMap = buildPadMap(padBindings[mode], ACTIONS[mode]);
    if (mode === 'command' && document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  isKeyDown(code: string): boolean {
    return this.down.has(normalizeCode(code));
  }

  /** The action bits of the keys that are down right now, in the current mode. */
  heldBits(): number {
    let bits = 0;
    for (const code of this.down) bits |= bitsFor(this.mode, code);
    return bits;
  }

  /** Collect input for one simulation step. */
  sample(dt: number): InputFrame {
    const mode = this.mode;
    let bits = 0;
    for (const code of this.down) bits |= bitsFor(mode, code);
    for (const code of this.latched) bits |= bitsFor(mode, code);
    this.latched = [];

    const s = this.settings;
    let moveX = 0;
    let moveY = 0;
    /* WASD steers in the third-person modes; the command view pans once a frame instead (commandPan). */
    if (mode !== 'command') {
      if (this.down.has('KeyD')) moveX += 1;
      if (this.down.has('KeyA')) moveX -= 1;
      if (this.down.has('KeyW')) moveY += 1;
      if (this.down.has('KeyS')) moveY -= 1;
    }

    let lookX = this.mouseDx * s.mouseSensitivity;
    let lookY = this.mouseDy * s.mouseSensitivity * (s.invertY ? -1 : 1);
    this.mouseDx = 0;
    this.mouseDy = 0;
    /* The command view's wheel is left for the frame to take (takeWheel). */
    const wheel = mode === 'command' ? 0 : Math.max(-4, Math.min(4, this.wheel));
    if (mode !== 'command') this.wheel = 0;

    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const ax = (i: number): number => {
        const v = pad.axes[i] ?? 0;
        return Math.abs(v) < s.deadZone ? 0 : (v - Math.sign(v) * s.deadZone) / (1 - s.deadZone);
      };
      moveX += ax(0);
      moveY -= ax(1);
      if (mode === 'command') {
        /* The right stick pans as well, and never turns the camera. */
        moveX += ax(2);
        moveY -= ax(3);
      } else {
        lookX += ax(2) * s.padYawSpeed * dt;
        lookY += ax(3) * s.padPitchSpeed * dt * (s.invertY ? -1 : 1);
      }
      bits |= padBits(pad, this.padMap);
      break;
    }

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }
    this.pressedKeys.length = 0;
    if (!this.enabled) return { moveX: 0, moveY: 0, lookX: 0, lookY: 0, wheel: 0, buttons: 0, mode };
    return { moveX, moveY, lookX, lookY, wheel, buttons: bits, mode };
  }

  dispose(): void {
    this.unsubscribe();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mouseout', this.onMouseOut);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockerror', this.onLockRefused);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }

  /**
   * How the command camera should slide this frame: `x` right and `y` forward from the arrows, from WASD
   * (each letter only while no command action holds it), and from the pointer resting at the edge of the
   * window; `dragX` and `dragY` are the pixels the mouse moved with the middle button held since the
   * last call. Read by the frame, so the map moves in a tactical pause too.
   */
  commandPan(): { x: number; y: number; dragX: number; dragY: number } {
    const p = this.pan;
    p.x = 0;
    p.y = 0;
    const free = (code: string): boolean => this.down.has(code) && bitsFor('command', code) === 0;
    if (this.down.has('ArrowRight') || free('KeyD')) p.x += 1;
    if (this.down.has('ArrowLeft') || free('KeyA')) p.x -= 1;
    if (this.down.has('ArrowUp') || free('KeyW')) p.y += 1;
    if (this.down.has('ArrowDown') || free('KeyS')) p.y -= 1;
    if (this.enabled && this.inside && !this.pointerLocked && !this.down.has('Mouse1')) {
      const w = this.pageW;
      const h = this.pageH;
      if (this.pointerX <= EDGE_PAN) p.x -= 1;
      else if (this.pointerX >= w - 1 - EDGE_PAN) p.x += 1;
      if (this.pointerY <= EDGE_PAN) p.y += 1;
      else if (this.pointerY >= h - 1 - EDGE_PAN) p.y -= 1;
    }
    p.x = Math.max(-1, Math.min(1, p.x));
    p.y = Math.max(-1, Math.min(1, p.y));
    p.dragX = this.dragDx;
    p.dragY = this.dragDy;
    this.dragDx = 0;
    this.dragDy = 0;
    if (!this.enabled) {
      p.x = 0;
      p.y = 0;
      p.dragX = 0;
      p.dragY = 0;
    }
    return p;
  }

  /** The wheel turned since the last call, in notches; the command view zooms with it once a frame. */
  takeWheel(): number {
    const w = Math.max(-4, Math.min(4, this.wheel));
    this.wheel = 0;
    return this.enabled ? w : 0;
  }
}

/** How close to the edge of the window the pointer has to rest for the map to slide, in CSS pixels. */
const EDGE_PAN = 6;
