import './styles.css';
import { Router, createServices } from './app';
import { installButtonClicks, installGestureUnlock } from './audio';
import type { RouterHost } from './app';
import { mountEnding } from './screens/ending';
import { mountLevels } from './screens/levels';
import { mountPlay } from './screens/play';
import { mountTitle } from './screens/title';

const root = document.getElementById('app');
if (root) {
  const services = createServices();

  // Browsers only let a page make sound after the player has used it: any click, tap or key press unlocks it.
  installGestureUnlock(document, services.sfx);
  installButtonClicks(document, services.sfx);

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
  new Router(root, services, { title: mountTitle, nights: mountLevels, night: mountPlay, ending: mountEnding }, host).start();
}
