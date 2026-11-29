import type { Services } from '../app';
import { SEAL_MARK } from './icons';

/** Creates an element with a class and optional text. */
export function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** The wax of the seal button, with a bell pressed into it. */
export function sealWax(doc: Document): HTMLElement {
  const wax = el(doc, 'span', 'seal-wax');
  wax.setAttribute('aria-hidden', 'true');
  wax.innerHTML = SEAL_MARK;
  return wax;
}

const SPEAKER = '<path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor"/>';
/** The speaker with waves when the sound is on, and with a cross when it is off. */
export const SOUND_ICON = {
  on: `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${SPEAKER}<path d="M13 7.2a4 4 0 0 1 0 5.6M15.2 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  off: `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${SPEAKER}<path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
} as const;

/** The words on the sound button: the state it is in now. */
export const soundText = (muted: boolean): string => (muted ? 'Sound: off' : 'Sound: on');

/**
 * The sound toggle: an icon and `Sound: on` or `Sound: off`, with `aria-pressed` true while the sound is on. Its
 * accessible name is its visible text. It unlocks the audio on the click, and follows the setting when another
 * button changes it.
 */
export function muteButton(doc: Document, services: Services): { button: HTMLButtonElement; destroy: () => void } {
  const button = el(doc, 'button', 'btn mute');
  button.type = 'button';
  const icon = el(doc, 'span', 'icon');
  icon.setAttribute('aria-hidden', 'true');
  const label = el(doc, 'span', 'label');
  button.append(icon, label);
  const render = (muted: boolean): void => {
    icon.innerHTML = muted ? SOUND_ICON.off : SOUND_ICON.on;
    icon.dataset.state = muted ? 'off' : 'on';
    label.textContent = soundText(muted);
    button.setAttribute('aria-pressed', String(!muted));
    button.classList.toggle('off', muted);
  };
  render(services.sfx.muted);
  button.addEventListener('click', () => {
    services.sfx.unlock();
    services.setMuted(!services.sfx.muted);
  });
  const stop = services.onMute(render);
  return { button, destroy: stop };
}
