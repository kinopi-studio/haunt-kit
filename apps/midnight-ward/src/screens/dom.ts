import type { Services } from '../app';
import { SEAL_IDS, SEAL_LABEL } from '../seals';
import { BELL_ART } from './bell';
import { MANICULE, brush, seedOf, wobble } from './hand';
import type { SealId } from '../seals';
import { GLYPH, pieceRow } from './glyphs';
import { SEAL_ICONS } from './icons';
import { waxSeal } from './wax';
import type { WaxState } from './wax';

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

/**
 * `Ring midnight`: a brass hand bell with its words on a small paper label (object-ui O2.1). The drawing is decoration; the name of the
 * button is the words of the label.
 */
export function bellObject(doc: Document): HTMLButtonElement {
  const button = el(doc, 'button', 'bell-object');
  button.type = 'button';
  button.innerHTML = BELL_ART;
  button.append(el(doc, 'span', 'bell-label', 'Ring midnight'));
  return button;
}

/** The pointing hand at the left of a page action: a thick contour and a thin inner line, moved a little by the hand. */
const MANICULE_SVG =
  `<svg class="manicule" viewBox="0 0 32 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="${wobble(MANICULE.contour, seedOf('manicule'), 0.2)}" stroke-width="1.7"/><path d="${wobble(MANICULE.fine, seedOf('manicule fine'), 0.15)}" stroke-width=".9"/></svg>`;

/** The hand-drawn underline of a page action: a quill stroke at most 5 px high, thick where it starts and thin where it ends, the same for the same words. */
const underline = (text: string): string =>
  `<svg class="stroke" viewBox="0 0 160 5" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="${brush(seedOf(text), 160, 5, 0.06)}" fill="currentColor"/></svg>`;

/**
 * A page action (object-ui O1): the primary action of a page written as a line of ink, with a small pointing hand at its left and a hand-drawn
 * stroke under it. It is a button, or a link for a way out of the page. Its name is its words; the hand and the stroke are decoration.
 */
export function pageAction<K extends 'button' | 'a'>(doc: Document, tag: K, text: string, className = ''): HTMLElementTagNameMap[K] {
  const action = el(doc, tag, `page-action ${className}`.trim());
  if (tag === 'button') (action as unknown as HTMLButtonElement).type = 'button';
  const written = el(doc, 'span', 'written');
  written.append(el(doc, 'span', 'words'));
  action.innerHTML = MANICULE_SVG;
  action.append(written);
  writeAction(action, text);
  return action;
}

/** Writes new words on a page action: its words and its stroke, which comes from the words. */
export function writeAction(action: HTMLElement, text: string): void {
  action.querySelector('.words')!.textContent = text;
  action.querySelector('.stroke')?.remove();
  action.querySelector('.written')!.insertAdjacentHTML('beforeend', underline(text));
}

/**
 * Makes `element` an icon-only control or status: the icon is its content, `name` is its accessible name (`aria-label`) and its caption
 * on hover and focus (`data-tip`, drawn by the stylesheet). `pos` lines the caption up (see styles.css: `down`, `start`, `end`).
 */
export function setIcon<T extends HTMLElement>(element: T, svg: string, name: string, pos = ''): T {
  element.innerHTML = svg;
  element.setAttribute('aria-label', name);
  element.dataset.tip = name;
  if (pos) element.dataset.tipPos = pos;
  return element;
}

/** What a seal is called for a reader who cannot see the wax: `Lean seal, earned`. */
export const sealName = (id: SealId, earned: boolean): string => `${SEAL_LABEL[id]} seal, ${earned ? 'earned' : 'not earned'}`;

/**
 * The three seals of a night as a row of wax and nothing else: a disc with its mark pressed in (a sunrise, a feather, a tick). An
 * earned seal is lit wax and a seal not earned is a dashed outline, so the state does not depend on colour (U11.4). The name is
 * visually hidden text (`Lean seal, earned`), and the same words are the caption on hover (U12.1). Where the row is not inside a link
 * (`focusable`), the row takes the focus and its caption says how many were earned (`2 of 3 seals`); on a folio the focus of the page does.
 */
export function sealRow(doc: Document, earned: readonly string[], className = '', focusable = false, key = ''): HTMLElement {
  const list = el(doc, 'ul', `seals ${className}`.trim());
  list.setAttribute('aria-label', 'Seals');
  list.dataset.tip = `${SEAL_IDS.filter((id) => earned.includes(id)).length} of ${SEAL_IDS.length} seals`;
  if (focusable) list.tabIndex = 0;
  for (const id of SEAL_IDS) {
    const has = earned.includes(id);
    const item = el(doc, 'li', `seal ${has ? 'earned' : 'missed'}`);
    item.dataset.seal = id;
    item.dataset.tip = sealName(id, has);
    const wax = el(doc, 'span', 'wax');
    wax.setAttribute('aria-hidden', 'true');
    // Each seal has its own blob, from its night, its kind and its place (parchment PM4.3).
    wax.innerHTML = waxSeal(seedOf(`wax ${key} ${id}`), SEAL_ICONS[id as SealId], has ? 'earned' : 'blind');
    item.append(wax, el(doc, 'span', 'sr-only', sealName(id, has)));
    list.append(item);
  }
  return list;
}

export type ChallengeState = 'locked' | 'open' | 'earned';

/** Earned is wax; open is a deep impression in the paper; locked is a faint one. */
const waxState = (state: ChallengeState): WaxState => (state === 'earned' ? 'earned' : state === 'open' ? 'open' : 'blind');

/** What a challenge seal is called, for a reader who cannot see the wax: the same words are its caption on hover and focus. */
export function challengeName(state: ChallengeState, nightName: string): string {
  return state === 'locked' ? `Challenge, locked until ${nightName} is survived` : state === 'open' ? 'Challenge, not yet beaten' : 'Challenge seal, earned';
}

/**
 * The challenge seal of a night, a small picture and no word. Locked: a dashed ring with a padlock, a picture the keyboard can reach so
 * that its caption can be read, and not a link. Open: a ring with a star, a link to the challenge. Beaten: lit wax with the star, a link.
 * The three differ in shape (dashed against solid against filled) and not only in colour.
 */
export function challengeSeal(doc: Document, state: ChallengeState, nightName: string, href: string): HTMLElement {
  const name = challengeName(state, nightName);
  const seal = el(doc, state === 'locked' ? 'span' : 'a', `challenge-seal ${state}`);
  seal.innerHTML = waxSeal(seedOf(`wax challenge ${href}`), state === 'locked' ? GLYPH.lock : GLYPH.challenge, waxState(state));
  seal.setAttribute('aria-label', name);
  seal.dataset.tip = name;
  seal.dataset.tipPos = 'end';
  if (state === 'locked') {
    seal.setAttribute('role', 'img');
    seal.tabIndex = 0;
  } else {
    seal.setAttribute('href', href);
  }
  return seal;
}

/** What the ink seal of a night is called. `base` says what opens it: `Night V is survived`, or `the Night IV challenge is beaten`. */
export function inkName(state: ChallengeState, base: string): string {
  return state === 'locked' ? `Ink, locked until ${base}` : state === 'open' ? 'Ink, not yet beaten' : 'Ink seal, earned';
}

/**
 * The ink seal of a night that has a level written in ink: the quill, beside the challenge seal and made as it is (a locked one is a picture the keyboard
 * can reach, an open and a beaten one a link), and it differs by shape in the same three ways.
 */
export function inkSeal(doc: Document, state: ChallengeState, base: string, href: string): HTMLElement {
  const name = inkName(state, base);
  const seal = el(doc, state === 'locked' ? 'span' : 'a', `ink-seal ${state}`);
  seal.innerHTML = waxSeal(seedOf(`wax ink ${href}`), state === 'locked' ? GLYPH.lock : GLYPH.quill, waxState(state));
  seal.setAttribute('aria-label', name);
  seal.dataset.tip = name;
  seal.dataset.tipPos = 'end';
  if (state === 'locked') {
    seal.setAttribute('role', 'img');
    seal.tabIndex = 0;
  } else seal.setAttribute('href', href);
  return seal;
}

/** The fewest pieces as that many small piece icons: one element named `fewest pieces: N`, with the caption `as few as N pieces`. */
export function piecesBadge(doc: Document, count: number, className = 'pieces'): HTMLElement {
  const badge = el(doc, 'span', className);
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', `fewest pieces: ${count}`);
  badge.dataset.tip = `as few as ${count} ${count === 1 ? 'piece' : 'pieces'}`;
  badge.dataset.tipPos = 'start';
  badge.innerHTML = pieceRow(count);
  return badge;
}

/** A small ghost: the ghost helped on this night. */
export function hintedMark(doc: Document, className = 'folio-hinted'): HTMLElement {
  const mark = el(doc, 'span', className);
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', 'hinted');
  mark.dataset.tip = 'hinted';
  mark.dataset.tipPos = 'start';
  mark.innerHTML = GLYPH.ghost;
  return mark;
}

/** The stroke that crosses a glyph through when its setting is off: ink on a dark halo, so that it reads on the desk and on the title picture. */
const CROSS =
  '<path class="cross-halo" d="M4 20.2 20.2 3.8" fill="none" stroke="#0d0b0a" stroke-opacity=".75" stroke-width="4.2" stroke-linecap="round"/><path class="cross" d="M4 20.2 20.2 3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const glyph = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const hand = (name: string, d: string, amount = 0.25): string => wobble(d, seedOf(`toggle ${name}`), amount);

/** The speaker, engraved: a cone with a thick contour, hatching on its shaded side and two thin waves. */
const SPEAKER =
  `<path d="${hand('speaker', 'M3.4 9.6h3.8l4.8-4.2v13.2l-4.8-4.2H3.4z')}" fill="currentColor" stroke="currentColor" stroke-width="1.6"/>` +
  `<path d="${hand('speaker hatch', 'M5.2 11.2h5M5.2 12.8h4M8.8 9.6l0 4.8')}" stroke="#1a1209" stroke-opacity=".55" stroke-width=".8" fill="none"/>`;
/** The speaker with waves while the sound is on, and the speaker crossed through in ink while it is off. */
export const SOUND_ICON = {
  on: glyph(`${SPEAKER}<path d="${hand('waves', 'M15.2 9a4.4 4.4 0 0 1 0 6M18 6.4a8.2 8.2 0 0 1 0 11.2')}" fill="none" stroke="currentColor" stroke-width="1.2"/>`),
  off: glyph(`${SPEAKER}${CROSS}`),
} as const;

/** A music note, engraved: a thick stem and beam, filled heads, a thin flag. */
const NOTE =
  `<path d="${hand('note', 'M9.2 17.4V5.6l9.2-1.8v12.2')}" fill="none" stroke="currentColor" stroke-width="1.9"/>` +
  `<path d="${hand('note beam', 'M9.2 8.6l9.2-1.8')}" fill="none" stroke="currentColor" stroke-width="1"/>` +
  `<path d="${hand('note heads', 'M9.2 17.4a2.7 2.1 -10 1 1-5.4 0 2.7 2.1 -10 0 1 5.4 0zM18.4 15.8a2.7 2.1 -10 1 1-5.4 0 2.7 2.1 -10 0 1 5.4 0z')}" fill="currentColor" stroke="currentColor" stroke-width="1"/>`;
/** A note while the music is on, and the note crossed through in ink while it is off. */
export const MUSIC_ICON = {
  on: glyph(NOTE),
  off: glyph(`${NOTE}${CROSS}`),
} as const;

/** The caption that shows on hover and focus: the state it is in now, in words. It is not the accessible name. */
export const soundText = (muted: boolean): string => (muted ? 'sound off' : 'sound on');
export const musicText = (muted: boolean): string => (muted ? 'music off' : 'music on');

interface ToggleSpec {
  /** The class that names the setting (`mute`, `music`): kept so that screens and tests can find the toggle. */
  kind: 'mute' | 'music';
  /** The accessible name. It does not change with the state; `aria-pressed` carries the state. */
  name: string;
  icons: { on: string; off: string };
  caption: (muted: boolean) => string;
  muted: () => boolean;
  click: () => void;
  subscribe: (render: (muted: boolean) => void) => () => void;
}

/**
 * A glyph toggle: no box, a small glyph in a target of at least 36 px, crossed through in ink when off, with a caption in the
 * serif on hover and focus. Its name is `Sound` or `Music` and `aria-pressed` is true while the setting is on.
 */
function glyphToggle(doc: Document, spec: ToggleSpec): { button: HTMLButtonElement; destroy: () => void } {
  const button = el(doc, 'button', `toggle ${spec.kind}`);
  button.type = 'button';
  button.setAttribute('aria-label', spec.name);
  const icon = el(doc, 'span', 'icon');
  icon.setAttribute('aria-hidden', 'true');
  const caption = el(doc, 'span', 'caption');
  caption.setAttribute('aria-hidden', 'true');
  button.append(icon, caption);
  const render = (muted: boolean): void => {
    icon.innerHTML = muted ? spec.icons.off : spec.icons.on;
    icon.dataset.state = muted ? 'off' : 'on';
    caption.textContent = spec.caption(muted);
    button.setAttribute('aria-pressed', String(!muted));
    button.classList.toggle('off', muted);
  };
  render(spec.muted());
  button.addEventListener('click', spec.click);
  return { button, destroy: spec.subscribe(render) };
}

/** The sound toggle. It unlocks the audio on the click, and follows the setting when another toggle changes it. */
export function muteButton(doc: Document, services: Services): { button: HTMLButtonElement; destroy: () => void } {
  return glyphToggle(doc, {
    kind: 'mute',
    name: 'Sound',
    icons: SOUND_ICON,
    caption: soundText,
    muted: () => services.sfx.muted,
    click: () => {
      services.sfx.unlock();
      services.setMuted(!services.sfx.muted);
    },
    subscribe: (render) => services.onMute(render),
  });
}

/** The music toggle, next to the sound toggle. It changes and remembers its setting also while the sound is off. */
export function musicButton(doc: Document, services: Services): { button: HTMLButtonElement; destroy: () => void } {
  return glyphToggle(doc, {
    kind: 'music',
    name: 'Music',
    icons: MUSIC_ICON,
    caption: musicText,
    muted: () => services.sfx.musicMuted,
    click: () => {
      services.sfx.unlock();
      services.setMusicMuted(!services.sfx.musicMuted);
    },
    subscribe: (render) => services.onMusic(render),
  });
}

/** Both toggles, side by side: Sound, then Music. */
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
