import { IDEAS, levelInfo } from '../content';
import type { Mount } from '../app';
import { hashFor } from '../route';
import { el, pageAction, sealRow, setIcon, soundButtons } from './dom';
import { GLYPH } from './glyphs';

/** Where the ending sends the player: the other app on the same site (a relative link works under any path), and the code. */
export const SCARE_CUE_URL = '../scare-cue/';
export const SPEC_LINT_URL = '../spec-lint/';
export const REPO_URL = 'https://github.com/kinopi-studio/haunt-kit';

/**
 * The last page, after Night V: the six ideas the player can now spot in any spec, each with the seals earned for its night,
 * and the way on: Scare Cue, which runs the same kit on a real haunted house, and the code. It is for a player who has cleared
 * Night V; anyone else is sent to the level select, where every night is open.
 */
export const mountEnding: Mount = (root, services, go) => {
  const doc = root.ownerDocument;
  const { progress } = services;
  if (!progress.isCleared('night5')) {
    go({ screen: 'nights' });
    return { destroy() {} };
  }
  services.sfx.scene('title');
  services.sfx.chime();
  const page = el(doc, 'main', 'ending-screen');
  const bar = el(doc, 'header', 'screen-bar');
  const back = setIcon(el(doc, 'a', 'ink back'), GLYPH.back, 'Back to the nights', 'down start');
  back.setAttribute('href', hashFor({ screen: 'nights' }));
  const mute = soundButtons(doc, services);
  const tools = el(doc, 'div', 'bar-tools');
  tools.append(...mute.buttons);
  bar.append(back, tools);

  const stage = el(doc, 'section', 'ending-stage');
  const intro = el(doc, 'div', 'ending-intro');
  intro.append(
    el(doc, 'h2', '', 'Dawn, and the nights after'),
    el(doc, 'p', 'ending-sub', 'Six nights, six things you can now see in any spec, however long, and however sure of itself. The last night needed all of them at once.'),
  );
  const actions = el(doc, 'div', 'ending-actions');
  const scare = pageAction(doc, 'a', 'Now check a real haunted house', 'big');
  scare.setAttribute('href', SCARE_CUE_URL);
  scare.dataset.link = 'scare-cue';
  const lint = el(doc, 'a', 'ink', 'Lint a spec of your own');
  lint.setAttribute('href', SPEC_LINT_URL);
  lint.dataset.link = 'spec-lint';
  const repo = el(doc, 'a', 'ink', 'Read the code on GitHub');
  repo.setAttribute('href', REPO_URL);
  repo.setAttribute('rel', 'noopener');
  repo.dataset.link = 'repository';
  actions.append(scare, repo);
  // The same kit reads a real requirements.md: a line of its own under the actions, so that the two actions stay one primary object and one ink link.
  const more = el(doc, 'p', 'ending-more', 'The same kit reads any Kiro requirements.md. ');
  more.append(lint);
  // And the nights can be drawn: one more ink link, in the same place (level-editor E5.2).
  const drawLink = el(doc, 'a', 'ink', 'Draw a night');
  drawLink.setAttribute('href', hashFor({ screen: 'draw' }));
  drawLink.dataset.link = 'draw';
  const draw = el(doc, 'p', 'ending-more', 'Or make a room of your own, and let the solver say how hard it is. ');
  draw.append(drawLink);
  intro.append(actions, more, draw);

  const list = el(doc, 'ol', 'ideas');
  const levels = new Map(services.levels.map((l) => [l.id, l]));
  IDEAS.forEach(({ id, idea, line }) => {
    const item = el(doc, 'li', 'idea');
    item.dataset.level = id;
    const level = levels.get(id);
    const numeral = level ? (id === 'prologue' ? 'Prologue' : `Night ${levelInfo(level).numeral}`) : id;
    const head = el(doc, 'div', 'idea-head');
    head.append(el(doc, 'h3', '', idea), el(doc, 'span', 'idea-night', numeral));
    item.append(head, el(doc, 'p', 'idea-line', line), sealRow(doc, progress.sealsFor(id), 'small', true, id));
    list.append(item);
  });
  stage.append(intro, list);
  page.append(bar, stage);
  root.append(page);
  return { destroy: () => mute.destroy() };
};
