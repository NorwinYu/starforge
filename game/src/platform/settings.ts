/**
 * Everything the player can change, kept in localStorage. The modules that care (input, sound, renderer)
 * read it and subscribe to changes instead of being handed values by each scene.
 */
import { DEFAULT_BINDINGS, DEFAULT_PAD_BINDINGS, keyBindings, padBindings, type Bindings } from '../engine/bindings';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['low', 'medium', 'high'];

export interface Settings {
  /** Mouse look: 1 is the tuned default. */
  sensitivity: number;
  /** Gamepad look: 1 is the tuned default. */
  padSensitivity: number;
  invertY: boolean;
  /** The pad shakes on hits and heavy events. */
  rumble: boolean;
  /** 0..1 */
  master: number;
  music: number;
  sfx: number;
  quality: Quality;
  /** Subtitles and the comm bar show their lines. */
  subtitles: boolean;
  /** A frame-rate readout in the corner. */
  showFps: boolean;
  /** Per control mode (engine/bindings.ts). */
  bindings: Bindings;
  padBindings: Bindings;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  padSensitivity: 1,
  invertY: false,
  rumble: true,
  master: 0.8,
  music: 0.8,
  sfx: 0.8,
  quality: 'high',
  subtitles: true,
  showFps: false,
  bindings: DEFAULT_BINDINGS,
  padBindings: DEFAULT_PAD_BINDINGS,
};

/** What the renderer draws at for each quality: a fraction of the device's pixels. */
export const QUALITY_SCALE: Record<Quality, number> = { low: 0.6, medium: 0.8, high: 1 };

const KEY = 'starforge.settings.v1';

function read(): Partial<Settings> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return (JSON.parse(raw) as { settings?: Partial<Settings> }).settings ?? {};
  } catch {
    /* A private window, a full disk, a hand-edited file: start again rather than fail to boot. */
  }
  return {};
}

const stored = read();
export const settings: Settings = { ...DEFAULT_SETTINGS, ...stored };

/* A save can be old, hand-edited or from another build: keep only values this build understands. */
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
const within = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

settings.quality = oneOf(settings.quality, QUALITIES, DEFAULT_SETTINGS.quality);
settings.sensitivity = within(settings.sensitivity, 0.3, 2.5, DEFAULT_SETTINGS.sensitivity);
settings.padSensitivity = within(settings.padSensitivity, 0.3, 2.5, DEFAULT_SETTINGS.padSensitivity);
settings.master = within(settings.master, 0, 1, DEFAULT_SETTINGS.master);
settings.music = within(settings.music, 0, 1, DEFAULT_SETTINGS.music);
settings.sfx = within(settings.sfx, 0, 1, DEFAULT_SETTINGS.sfx);
settings.invertY = flag(settings.invertY, DEFAULT_SETTINGS.invertY);
settings.rumble = flag(settings.rumble, DEFAULT_SETTINGS.rumble);
settings.subtitles = flag(settings.subtitles, DEFAULT_SETTINGS.subtitles);
settings.showFps = flag(settings.showFps, DEFAULT_SETTINGS.showFps);

/** Merge a saved table over the defaults, mode by mode, so a new action in a later build gets its default key. */
function mergeBindings(saved: unknown, defaults: Bindings): Bindings {
  const out: Bindings = {
    foot: { ...defaults.foot },
    vehicle: { ...defaults.vehicle },
    ship: { ...defaults.ship },
    command: { ...defaults.command },
  };
  if (saved && typeof saved === 'object') {
    for (const mode of Object.keys(out) as Array<keyof Bindings>) {
      const s = (saved as Record<string, unknown>)[mode];
      if (!s || typeof s !== 'object') continue;
      for (const id of Object.keys(out[mode])) {
        const code = (s as Record<string, unknown>)[id];
        if (typeof code === 'string' && code.length > 0) out[mode][id] = code;
      }
    }
  }
  return out;
}

settings.bindings = mergeBindings(stored.bindings, DEFAULT_BINDINGS);
/*
 * WASD pans the command view now, so the old keys of attack-move and stop (A and S) and of the super
 * weapon (Z, now stop) would fight it: a table saved with those old defaults takes the new ones.
 */
{
  const c = settings.bindings.command;
  if (c.attackMove === 'KeyA') c.attackMove = DEFAULT_BINDINGS.command.attackMove;
  if (c.stop === 'KeyS') c.stop = DEFAULT_BINDINGS.command.stop;
  if (c.superWeapon === 'KeyZ' && c.stop === 'KeyZ') c.superWeapon = DEFAULT_BINDINGS.command.superWeapon;
}
settings.padBindings = mergeBindings(stored.padBindings, DEFAULT_PAD_BINDINGS);
Object.assign(keyBindings.foot, settings.bindings.foot);
Object.assign(keyBindings.vehicle, settings.bindings.vehicle);
Object.assign(keyBindings.ship, settings.bindings.ship);
Object.assign(keyBindings.command, settings.bindings.command);
Object.assign(padBindings.foot, settings.padBindings.foot);
Object.assign(padBindings.vehicle, settings.padBindings.vehicle);
Object.assign(padBindings.ship, settings.padBindings.ship);
Object.assign(padBindings.command, settings.padBindings.command);

function write(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings }));
  } catch {
    /* Nothing to do: the session still works, it just will not be remembered. */
  }
}

type Listener = (s: Settings) => void;
const listeners: Listener[] = [];

/** Called whenever a setting changes. Returns a function that unsubscribes. */
export function onSettings(fn: Listener): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  if (settings[key] === value) return;
  settings[key] = value;
  if (key === 'bindings') {
    Object.assign(keyBindings.foot, settings.bindings.foot);
    Object.assign(keyBindings.vehicle, settings.bindings.vehicle);
    Object.assign(keyBindings.ship, settings.bindings.ship);
    Object.assign(keyBindings.command, settings.bindings.command);
  }
  if (key === 'padBindings') {
    Object.assign(padBindings.foot, settings.padBindings.foot);
    Object.assign(padBindings.vehicle, settings.padBindings.vehicle);
    Object.assign(padBindings.ship, settings.padBindings.ship);
    Object.assign(padBindings.command, settings.padBindings.command);
  }
  write();
  for (const fn of listeners) fn(settings);
}

/** What a music score plays at, and what the effects play at. */
export const musicVolume = (): number => settings.master * settings.music;
export const sfxVolume = (): number => settings.master * settings.sfx;

/** How much louder or quieter than the tuned mix a bus is right now: 1 at the default settings. */
export const musicScale = (): number => musicVolume() / (DEFAULT_SETTINGS.master * DEFAULT_SETTINGS.music);
export const sfxScale = (): number => sfxVolume() / (DEFAULT_SETTINGS.master * DEFAULT_SETTINGS.sfx);

/** The settings as they are saved, for the tests and for the console. */
export function snapshot(): Settings {
  return JSON.parse(JSON.stringify(settings)) as Settings;
}
