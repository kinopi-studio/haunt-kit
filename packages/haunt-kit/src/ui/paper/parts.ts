import { h } from '../dom';
import { MANICULE, seedOf, wobble } from './quill';
import { waxSeal } from './wax';

/** The pointing hand of a manuscript: a thick contour and a thin inner line, moved a little by the hand. Markup of an `<svg class="hk-manicule">`. */
export function manicule(): string {
  return (
    `<svg class="hk-manicule" viewBox="0 0 32 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${wobble(MANICULE.contour, seedOf('manicule'), 0.2)}" stroke-width="1.7"/><path d="${wobble(MANICULE.fine, seedOf('manicule fine'), 0.15)}" stroke-width=".9"/></svg>`
  );
}

/**
 * The one primary action of a screen (parchment-everywhere PE4.6): a real button that holds a poured wax seal with an emblem pressed into it, and the action's
 * words on a small label of paper beside it. The seal is decoration; the button's name is its words. Style it with the paper theme (`hk-stamp`).
 */
export function stampButton(doc: Document, text: string, emblem: string, className = ''): HTMLButtonElement {
  const button = h(doc, 'button', `hk-stamp ${className}`.trim());
  button.type = 'button';
  const seal = h(doc, 'span', 'hk-stamp-seal');
  seal.setAttribute('aria-hidden', 'true');
  seal.innerHTML = waxSeal(seedOf(`stamp ${text}`), emblem, 'earned');
  button.append(seal, h(doc, 'span', 'hk-stamp-label', text));
  return button;
}

/** A small round seal of wax with an emblem, as an inline `<span>` for a ledger entry that is good (`earned`) or not yet (`blind`). */
export function sealMark(doc: Document, key: string, emblem: string, state: 'earned' | 'blind' = 'earned'): HTMLSpanElement {
  const span = h(doc, 'span', 'hk-seal');
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = waxSeal(seedOf(`seal ${key}`), emblem, state);
  return span;
}
