import { levelInfo } from '../content';
import { hashFor } from '../route';
import type { Mount } from '../app';
import { minimumPieces } from '../pieces';
import { el, numbered, sealRow, soundButtons } from './dom';
import { PAGE_MARKS } from './icons';

/** The level select: one folio for each night. None is locked, and a cleared night says so in words as well as in gold. */
export const mountLevels: Mount = (root, services, go) => {
  const doc = root.ownerDocument;
  services.sfx.scene('title');
  const page = el(doc, 'main', 'nights-screen');
  const bar = el(doc, 'header', 'screen-bar');
  const back = el(doc, 'a', 'ink back', '\u2039 Title');
  back.setAttribute('href', hashFor({ screen: 'title' }));
  const mute = soundButtons(doc, services);
  const tools = el(doc, 'div', 'bar-tools');
  tools.append(...mute.buttons);
  bar.append(back, tools);
  // The heading, the line under it and the pages are one group, centred in the window (A10.5).
  const stage = el(doc, 'section', 'nights-stage');
  const title = el(doc, 'h2', '', 'Choose a night');
  const sub = el(doc, 'p', 'nights-sub', 'Each night shows one way a spec goes wrong. None is locked.');

  const list = el(doc, 'ol', 'folios');
  for (const level of services.levels) {
    const info = levelInfo(level);
    const cleared = services.progress.isCleared(level.id);
    const item = el(doc, 'li');
    const folio = el(doc, 'a', `folio${cleared ? ' cleared' : ''}`);
    folio.setAttribute('href', hashFor({ screen: 'night', id: level.id }));
    folio.dataset.level = level.id;
    const stamp = el(doc, 'span', 'folio-stamp', '\u2713');
    stamp.setAttribute('aria-hidden', 'true');
    const mark = el(doc, 'span', 'folio-mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = PAGE_MARKS[level.id] ?? '';
    folio.append(
      ...(cleared ? [stamp] : []),
      mark,
      el(doc, 'span', 'folio-label', level.id === 'prologue' ? 'Before' : 'Night'),
      el(doc, 'span', 'folio-numeral', info.numeral),
      el(doc, 'span', 'folio-concept', info.concept),
      el(doc, 'span', 'folio-lesson', info.lesson),
      el(doc, 'span', 'folio-state', cleared ? '\u2713 Cleared' : 'Not yet cleared'),
    );
    // The seals of the night, the fewest pieces the solver found for it, and a note when the hint was used.
    const foot = el(doc, 'span', 'folio-foot');
    const hinted = services.progress.hinted(level.id);
    foot.append(
      sealRow(doc, services.progress.sealsFor(level.id)),
      numbered(doc, 'span', 'folio-pieces', `as few as ${minimumPieces(level)} ${minimumPieces(level) === 1 ? 'piece' : 'pieces'}`),
      ...(hinted ? [el(doc, 'span', 'folio-hinted', 'hinted')] : []),
    );
    folio.append(foot);
    item.append(folio);
    list.append(item);
  }
  stage.append(title, sub, list);
  page.append(bar, stage);
  root.append(page);
  void go;
  return { destroy: () => mute.destroy() };
};
