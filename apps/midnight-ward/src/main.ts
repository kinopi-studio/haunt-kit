import './styles.css';
import { Router, createServices } from './app';
import { installButtonClicks, installGestureUnlock } from './audio';
import type { RouterHost } from './app';
import { mountDrawn } from './screens/drawn';
import { mountEditor } from './screens/editor';
import { mountEnding } from './screens/ending';
import { mountLevels } from './screens/levels';
import { mountPlay } from './screens/play';
import { installParchment } from './screens/parchment';
import { installTips } from './screens/tips';
import { mountTitle } from './screens/title';

const root = document.getElementById('app');
if (root) {
  const services = createServices();

  // Browsers only let a page make sound after the player has used it: any click, tap or key press unlocks it.
  installGestureUnlock(document, services.sfx);
  installButtonClicks(document, services.sfx);
  installTips(document);
  // The pictures of the paper are painted one at a time after the first frame; until each is in, the stylesheet's fallback shows.
  void installParchment(document);

  // The board's tags are drawn on a canvas, which does not ask for a web font by itself: ask for the small caps now so that the first frame has them.
  void document.fonts?.load('12px "IM Fell English SC"').catch(() => {});

  const host: RouterHost = {
    getHash: () => location.hash,
    setHash: (hash) => {
      location.hash = hash;
    },
    onChange: (listener) => {
      addEventListener('hashchange', listener);
      return () => removeEventListener('hashchange', listener);
    },
  };
  new Router(root, services, { title: mountTitle, nights: mountLevels, night: mountPlay, ending: mountEnding, drawn: mountDrawn, draw: mountEditor }, host).start();
}
