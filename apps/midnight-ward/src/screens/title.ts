import type { Mount } from '../app';
import type { Route } from '../route';
import { el, soundButtons } from './dom';

/** Where Continue goes: the first night in the list that has not been cleared, or the level select when every night has. */
export function continueRoute(levelIds: readonly string[], cleared: readonly string[]): Route {
  const next = levelIds.find((id) => !cleared.includes(id));
  return next ? { screen: 'night', id: next } : { screen: 'nights' };
}

/**
 * The title: its own picture (a bedroom at night, a girl with a candle, a ghost drifting past her window, fog over the floor)
 * with the name of the game lit by the candle. It does not show the play board. The picture is drawn by the title scene; the
 * page only gives it the window's size, and lights the title with the candle's flicker (a still glow under reduced motion).
 */
export const mountTitle: Mount = (root, services, go) => {
  const doc = root.ownerDocument;
  services.sfx.scene('title');
  const view = doc.defaultView;
  const page = el(doc, 'main', 'title');
  const canvas = el(doc, 'canvas', 'title-stage');
  canvas.setAttribute('aria-hidden', 'true');
  const card = el(doc, 'div', 'title-card');
  const heading = el(doc, 'h1', '', 'Midnight Ward');
  const tagline = el(doc, 'p', 'tagline', 'A ghost that obeys its spec.');
  // Two phrases that never break inside, so the line breaks between them and no line is left with one word.
  const blurb = el(doc, 'p', 'blurb');
  blurb.append(el(doc, 'span', 'phrase', 'Read the spec. Write the rule.'), doc.createTextNode(' '), el(doc, 'span', 'phrase', 'Survive twelve bells.'));
  // The menu is a few words in a book. There are no boxes: the strongest word is the way in, and a small flame marks the one that
  // has the pointer or the focus.
  const menu = el(doc, 'nav', 'title-actions');
  menu.setAttribute('aria-label', 'Menu');
  const list = el(doc, 'ul', 'menu');
  const item = (className: string, text: string, onClick: () => void): HTMLButtonElement => {
    const button = el(doc, 'button', `menu-item ${className}`.trim(), text);
    button.type = 'button';
    button.addEventListener('click', () => {
      services.sfx.unlock();
      services.sfx.toll();
      onClick();
    });
    const row = el(doc, 'li');
    row.append(button);
    list.append(row);
    return button;
  };
  item('primary', 'Begin', () => go({ screen: 'nights' }));
  // Once a night has been cleared, Continue goes to the first night that has not been, or to the nights when all have.
  const cont = item('', 'Continue', () => go(continueRoute(services.levels.map((l) => l.id), services.progress.cleared())));
  cont.id = 'continue';
  const hasProgress = services.progress.cleared().length > 0;
  cont.hidden = !hasProgress;
  cont.parentElement!.hidden = !hasProgress;
  item('', 'The nights', () => go({ screen: 'nights' })).id = 'the-nights';
  menu.append(list);
  const mute = soundButtons(doc, services);
  // Settings recede: two glyphs in the top right corner, away from the way in.
  const corner = el(doc, 'div', 'corner');
  corner.append(...mute.buttons);
  const credit = el(doc, 'p', 'credit', 'A Haunt Kit game');
  card.append(heading, tagline, blurb, menu);
  page.append(canvas, card, corner, credit);
  root.append(page);

  const picture = services.makeTitle(canvas);
  const fit = (): void => picture.resize(view?.innerWidth ?? 1280, view?.innerHeight ?? 720);
  fit();
  // The title is lit by the candle: its glow follows the flame, ten times a second at most.
  let last = -1;
  picture.onGlow((glow) => {
    const step = services.reduced() ? 0 : Math.round(glow * 40);
    if (step === last) return;
    last = step;
    page.style.setProperty('--glow', services.reduced() ? '1' : glow.toFixed(3));
  });
  picture.start();
  view?.addEventListener('resize', fit);

  return {
    destroy() {
      picture.stop();
      mute.destroy();
      view?.removeEventListener('resize', fit);
    },
  };
};
