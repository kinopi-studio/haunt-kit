import type { Services } from '../app';
import { SEAL_IDS, SEAL_LABEL } from '../seals';
import type { SealId } from '../seals';
import { SEAL_ICONS, SEAL_MARK } from './icons';

/** Creates an element with a class and optional text. */
export function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Appends `text` to `parent`, with each figure (`10`, `1,599`) in a `.num` span (the monospace of the numbers). `textContent` stays the sentence. */
export function appendNumbered(parent: HTMLElement, text: string): HTMLElement {
  const doc = parent.ownerDocument;
  text.split(/(\d[\d,]*)/).forEach((part, i) => {
    if (part === '') return;
    if (i % 2 === 1) parent.append(el(doc, 'span', 'num', part));
    else parent.append(doc.createTextNode(part));
  });
  return parent;
}

/** An element with `text`, its figures in `.num` spans. */
export function numbered<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className: string, text: string): HTMLElementTagNameMap[K] {
  return appendNumbered(el(doc, tag, className), text) as HTMLElementTagNameMap[K];
}

/** The wax of the seal button, with a bell pressed into it. */
export function sealWax(doc: Document): HTMLElement {
  const wax = el(doc, 'span', 'seal-wax');
  wax.setAttribute('aria-hidden', 'true');
  wax.innerHTML = SEAL_MARK;
  return wax;
}

/**
 * The three seals of a night as a row of wax: each is a disc with its mark, its name in words and a text mark (`\u2713` when
 * earned, `\u2013` when not), so that nothing depends on colour. Earned wax is lit, a seal not earned is an outline.
 */
export function sealRow(doc: Document, earned: readonly string[], className = ''): HTMLElement {
  const list = el(doc, 'ul', `seals ${className}`.trim());
  list.setAttribute('aria-label', 'Seals');
  for (const id of SEAL_IDS) {
    const has = earned.includes(id);
    const item = el(doc, 'li', `seal ${has ? 'earned' : 'missed'}`);
    item.dataset.seal = id;
    const wax = el(doc, 'span', 'wax');
    wax.setAttribute('aria-hidden', 'true');
    wax.innerHTML = SEAL_ICONS[id as SealId];
    const name = el(doc, 'span', 'seal-name', SEAL_LABEL[id]);
    const mark = el(doc, 'span', 'seal-mark', has ? '\u2713' : '\u2013');
    mark.setAttribute('aria-hidden', 'true');
    const words = el(doc, 'span', 'sr-only', has ? ' earned' : ' not earned');
    item.append(wax, name, mark, words);
    list.append(item);
  }
  return list;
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

const NOTE = '<path d="M7 14.5V4.5l8-1.5v10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><ellipse cx="5.2" cy="14.6" rx="2.2" ry="1.7" fill="currentColor"/><ellipse cx="13.2" cy="13.2" rx="2.2" ry="1.7" fill="currentColor"/>';
/** A note when the music is on, and a note with a cross when it is off. */
export const MUSIC_ICON = {
  on: `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${NOTE}</svg>`,
  off: `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${NOTE}<path d="M3 17L17 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
} as const;

/** The words on the music button: the state it is in now. */
export const musicText = (muted: boolean): string => (muted ? 'Music: off' : 'Music: on');

/**
 * The music toggle, next to the sound toggle: an icon and `Music: on` or `Music: off`, with `aria-pressed` true while the
 * music is on. It changes and remembers its setting also while the sound is off.
 */
export function musicButton(doc: Document, services: Services): { button: HTMLButtonElement; destroy: () => void } {
  const button = el(doc, 'button', 'btn music');
  button.type = 'button';
  const icon = el(doc, 'span', 'icon');
  icon.setAttribute('aria-hidden', 'true');
  const label = el(doc, 'span', 'label');
  button.append(icon, label);
  const render = (muted: boolean): void => {
    icon.innerHTML = muted ? MUSIC_ICON.off : MUSIC_ICON.on;
    icon.dataset.state = muted ? 'off' : 'on';
    label.textContent = musicText(muted);
    button.setAttribute('aria-pressed', String(!muted));
    button.classList.toggle('off', muted);
  };
  render(services.sfx.musicMuted);
  button.addEventListener('click', () => {
    services.sfx.unlock();
    services.setMusicMuted(!services.sfx.musicMuted);
  });
  const stop = services.onMusic(render);
  return { button, destroy: stop };
}

/** Both sound buttons, side by side: Sound, then Music. */
export function soundButtons(doc: Document, services: Services): { buttons: HTMLButtonElement[]; destroy: () => void } {
  const sound = muteButton(doc, services);
  const music = musicButton(doc, services);
  return {
    buttons: [sound.button, music.button],
    destroy() {
      sound.destroy();
      music.destroy();
    },
  };
}
