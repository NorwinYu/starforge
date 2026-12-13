import { onSettings, settings } from '../platform/settings';

/**
 * The settings that are only a matter of how the page is dressed (docs/04 §12 界面): whether subtitles
 * are shown. This writes them to the root element; the stylesheet does the rest.
 */
function apply(): void {
  const root = document.documentElement;
  root.classList.toggle('no-subtitles', !settings.subtitles);
}

export function installAppearance(): void {
  apply();
  onSettings(apply);
}
