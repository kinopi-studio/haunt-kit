import type { Mount } from '../app';
import { SETUP_CAP } from '../analysis';
import { setupBudget } from '../pieces';
import { editHash, levelFromCode } from '../share';
import { el, setIcon, soundButtons } from './dom';
import { GLYPH } from './glyphs';
import { mountLevel } from './play';

/** A page with one slip on it: what a link that cannot be opened says, and one or two ways on. Never an error screen, never a blank page. */
function note(root: HTMLElement, services: Parameters<Mount>[1], title: string, sentence: string, ways: { href: string; text: string }[]): { destroy(): void } {
  const doc = root.ownerDocument;
  services.sfx.scene('title');
  const page = el(doc, 'main', 'note-screen');
  const bar = el(doc, 'header', 'screen-bar');
  const back = setIcon(el(doc, 'a', 'ink back'), GLYPH.back, 'Back to the title', 'down start');
  back.setAttribute('href', '#/');
  const mute = soundButtons(doc, services);
  const tools = el(doc, 'div', 'bar-tools');
  tools.append(...mute.buttons);
  bar.append(back, tools);
  const slip = el(doc, 'section', 'note slip');
  slip.setAttribute('role', 'status');
  slip.dataset.note = 'link';
  const actions = el(doc, 'p', 'note-ways');
  for (const way of ways) {
    const link = el(doc, 'a', 'ink', way.text);
    link.setAttribute('href', way.href);
    actions.append(link);
  }
  slip.append(el(doc, 'h2', '', title), el(doc, 'p', 'note-text', sentence), actions);
  page.append(bar, slip);
  root.append(page);
  return { destroy: () => mute.destroy() };
}

/**
 * `#/drawn/<code>`: a night that someone drew, opened straight into the play screen. A code that cannot be read, and a night with more setups
 * than the editor will count (the play screen asks the solver for hints and for the dawn), show a gentle note instead (E2.6, E2.7).
 */
export const mountDrawn: Mount = (root, services, _go, route) => {
  const code = route.screen === 'drawn' ? route.code : '';
  const opened = levelFromCode(code);
  if (!opened.ok) {
    return note(root, services, 'That link does not open a night', `${opened.reason} Whoever sent it may have copied only part of it.`, [
      { href: '#/draw', text: 'Draw a night of your own' },
      { href: '#/nights', text: 'The nights' },
    ]);
  }
  if (setupBudget(opened.level, SETUP_CAP).over) {
    return note(root, services, 'Too many setups for the ward to check', 'This night has more ways to place its pieces than the ward can read through, so it cannot give hints or say why she was lost.', [
      { href: editHash(code), text: 'Open it in the editor' },
      { href: '#/nights', text: 'The nights' },
    ]);
  }
  return mountLevel(root, services, opened.level);
};

/** The sentence a drawing that cannot be opened in the editor gets: shown over a fresh room, by the editor. */
export const brokenLinkNote = (reason: string): string => `That link could not be read. ${reason} Here is a fresh room.`;
