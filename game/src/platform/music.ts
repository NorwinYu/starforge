import { musicScale, onSettings } from './settings';

/**
 * Tie a music bus to the player's volume settings (shell/settings.ts). `base` is the gain of the tuned
 * mix; at the default settings the bus is left exactly as it was mixed. Returns a function that drops
 * the subscription; an offline render (the checks) has nothing to subscribe for.
 */
export function musicBus(gain: GainNode, base: number, live: boolean): () => void {
  const apply = (): void => {
    gain.gain.value = base * musicScale();
  };
  apply();
  return live ? onSettings(apply) : () => {};
}
