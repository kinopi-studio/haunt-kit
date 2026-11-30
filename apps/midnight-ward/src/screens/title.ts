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
  const kicker = el(doc, 'p', 'kicker', 'A Haunt Kit game');
  const heading = el(doc, 'h1', '', 'Midnight Ward');
  const tagline = el(doc, 'p', 'tagline', 'A ghost that obeys its spec.');
  const blurb = el(doc, 'p', 'blurb', 'Read the spec. Write the rule. Survive twelve bells.');
  const actions = el(doc, 'div', 'title-actions');
  const begin = el(doc, 'button', 'btn primary big', 'Begin');
  begin.type = 'button';
  begin.addEventListener('click', () => {
    services.sfx.unlock();
    services.sfx.toll();
    go({ screen: 'nights' });
  });
  // Once a night has been cleared, Continue goes to the first night that has not been, or to the nights when all have.
  const cont = el(doc, 'button', 'btn big', 'Continue');
  cont.type = 'button';
  cont.id = 'continue';
  cont.hidden = services.progress.cleared().length === 0;
  cont.addEventListener('click', () => {
    services.sfx.unlock();
    services.sfx.toll();
    go(continueRoute(services.levels.map((l) => l.id), services.progress.cleared()));
  });
  const mute = soundButtons(doc, services);
  actions.append(begin, cont);
  // Settings recede: two glyphs in the top right corner, away from the way in.
  const corner = el(doc, 'div', 'corner');
  corner.append(...mute.buttons);
  card.append(kicker, heading, tagline, blurb, actions);
  page.append(canvas, card, corner);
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
