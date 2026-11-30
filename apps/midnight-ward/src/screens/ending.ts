import { IDEAS, levelInfo } from '../content';
import type { Mount } from '../app';
import { hashFor } from '../route';
import { el, sealRow, soundButtons } from './dom';

/** Where the ending sends the player: the other app on the same site (a relative link works under any path), and the code. */
export const SCARE_CUE_URL = '../scare-cue/';
export const REPO_URL = 'https://github.com/kinopi-studio/haunt-kit';

/**
 * The last page, after Night IV: the five ideas the player can now spot in any spec, each with the seals earned for its night,
 * and the way on: Scare Cue, which runs the same kit on a real haunted house, and the code. It is for a player who has cleared
 * Night IV; anyone else is sent to the level select, where every night is open.
 */
export const mountEnding: Mount = (root, services, go) => {
  const doc = root.ownerDocument;
  const { progress } = services;
  if (!progress.isCleared('night4')) {
    go({ screen: 'nights' });
    return { destroy() {} };
  }
  services.sfx.scene('title');
  services.sfx.chime();
  const page = el(doc, 'main', 'ending-screen');
  const bar = el(doc, 'header', 'screen-bar');
  const back = el(doc, 'a', 'ink back', '\u2039 The nights');
  back.setAttribute('href', hashFor({ screen: 'nights' }));
  const mute = soundButtons(doc, services);
  const tools = el(doc, 'div', 'bar-tools');
  tools.append(...mute.buttons);
  bar.append(back, tools);

  const stage = el(doc, 'section', 'ending-stage');
  const intro = el(doc, 'div', 'ending-intro');
  intro.append(
    el(doc, 'p', 'kicker', 'The last page'),
    el(doc, 'h2', '', 'Dawn, and the nights after'),
    el(doc, 'p', 'ending-sub', 'Five nights, five things you can now see in any spec, however long, and however sure of itself.'),
  );
  const actions = el(doc, 'div', 'ending-actions');
  const scare = el(doc, 'a', 'btn primary big', 'Now check a real haunted house');
  scare.setAttribute('href', SCARE_CUE_URL);
  scare.dataset.link = 'scare-cue';
  const repo = el(doc, 'a', 'ink', 'Read the code on GitHub');
  repo.setAttribute('href', REPO_URL);
  repo.setAttribute('rel', 'noopener');
  repo.dataset.link = 'repository';
  actions.append(scare, repo);
  intro.append(actions);

  const list = el(doc, 'ol', 'ideas');
  const levels = new Map(services.levels.map((l) => [l.id, l]));
  IDEAS.forEach(({ id, idea, line }, index) => {
    const item = el(doc, 'li', 'idea');
    item.dataset.level = id;
    const level = levels.get(id);
    const numeral = level ? (id === 'prologue' ? 'Prologue' : `Night ${levelInfo(level).numeral}`) : id;
    const head = el(doc, 'div', 'idea-head');
    head.append(el(doc, 'span', 'idea-no', `${index + 1}`), el(doc, 'h3', '', idea), el(doc, 'span', 'idea-night', numeral));
    item.append(head, el(doc, 'p', 'idea-line', line), sealRow(doc, progress.sealsFor(id), 'small'));
    list.append(item);
  });
  stage.append(intro, list);
  page.append(bar, stage);
  root.append(page);
  return { destroy: () => mute.destroy() };
};
