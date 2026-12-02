import { levelInfo, nightTitle } from '../content';
import { hashFor } from '../route';
import type { Mount } from '../app';
import { minimumPieces } from '../pieces';
import { encodeDrawing } from '../share';
import { SCARE_CUE_URL, SPEC_LINT_URL } from './ending';
import { challengeSeal, el, inkSeal, hintedMark, piecesBadge, sealRow, setIcon, soundButtons } from './dom';
import { GLYPH } from './glyphs';
import { PAGE_MARKS } from './icons';
import { seedOf } from './hand';
import { waxSeal } from './wax';

/** A short room with one wisp, no bell on the floor, and a blank card whose initial words wait for a bell: you must tap the word to write a rule that fires. */
export const INK_SAMPLE_CODE = encodeDrawing({
  rows: ['#########', '#.......#', '#.#####.#', '#.B...w.#', '#.#####.#', '#.......#', '#########'],
  templates: { girl: 0, wisp: 0, shade: 0, snuffer: 0 },
  items: { bell: 0, salt: 0, candle: 0 },
  cards: [],
  blanks: [0],
});

/** The level select: one folio for each night. None is locked, and a cleared night says so in words as well as in gold. */
export const mountLevels: Mount = (root, services, go) => {
  const doc = root.ownerDocument;
  services.sfx.scene('title');
  const page = el(doc, 'main', 'nights-screen');
  const bar = el(doc, 'header', 'screen-bar');
  const back = setIcon(el(doc, 'a', 'ink back'), GLYPH.back, 'Back to the title', 'down start');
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
    // The state of the night is a stamp in the corner: gold wax with a tick when cleared, an empty dashed seal when not. The words are for assistive technology.
    const stamp = el(doc, 'span', `folio-stamp${cleared ? '' : ' empty'}`);
    stamp.dataset.tip = cleared ? 'Cleared' : 'Not yet cleared';
    stamp.dataset.tipPos = 'down end';
    stamp.innerHTML = waxSeal(seedOf(`wax stamp ${level.id}`), GLYPH.tick, cleared ? 'earned' : 'blind');
    const mark = el(doc, 'span', 'folio-mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = PAGE_MARKS[level.id] ?? '';
    // The prologue's small label (`Before`) is not drawn: the page says `Prologue`. Its row stays, so that the numerals line up.
    const label = el(doc, 'span', `folio-label${level.id === 'prologue' ? ' unseen' : ''}`, level.id === 'prologue' ? 'Before' : 'Night');
    folio.append(
      stamp,
      mark,
      label,
      el(doc, 'span', info.numeral.length > 4 ? 'folio-numeral word' : 'folio-numeral', info.numeral),
      el(doc, 'span', 'folio-concept', info.concept),
      el(doc, 'span', 'folio-lesson', info.lesson),
      el(doc, 'span', 'folio-state sr-only', cleared ? 'Cleared' : 'Not yet cleared'),
    );
    // The seals of the night, the fewest pieces the solver found for it, and a ghost when the hint was used.
    const foot = el(doc, 'span', 'folio-foot');
    const fewest = el(doc, 'span', 'folio-counts');
    fewest.append(piecesBadge(doc, minimumPieces(level), 'folio-pieces'), ...(services.progress.hinted(level.id) ? [hintedMark(doc)] : []));
    foot.append(sealRow(doc, services.progress.sealsFor(level.id), '', false, level.id), fewest);
    folio.append(foot);
    item.append(folio);
    // The challenge of the night is a small seal beside the page, not inside the link of the page.
    const challenge = services.challenges.find((c) => c.challenge?.of === level.id);
    if (challenge) {
      const state = services.progress.challengeBeaten(challenge.id) ? 'earned' : services.progress.challengeOpen(level.id) ? 'open' : 'locked';
      const seal = challengeSeal(doc, state, nightTitle(level), hashFor({ screen: 'night', id: challenge.id }));
      if (state === 'locked') seal.addEventListener('click', () => seal.focus());
      item.append(seal);
    }
    // A night that has a level written in ink gets a second small seal, a quill, beside the challenge seal: it opens once the night (or the
    // challenge it is written from) is done.
    const ink = (services.inks ?? []).find((i) => i.challenge?.of === level.id || i.challenge?.of === challenge?.id);
    if (ink) {
      const base = ink.challenge!.of;
      const state = services.progress.challengeBeaten(ink.id) ? 'earned' : services.progress.challengeOpen(base) ? 'open' : 'locked';
      const need = base === level.id ? `${nightTitle(level)} is survived` : `the ${nightTitle(level)} challenge is beaten`;
      const seal = inkSeal(doc, state, need, hashFor({ screen: 'night', id: ink.id }));
      if (state === 'locked') seal.addEventListener('click', () => seal.focus());
      item.append(seal);
    }
    list.append(item);
  }
  // After the nights, a night of the player's own (level-editor E5.1), a ready blank-card sample, and the two sibling Haunt Kit tools.
  const footLink = (label: string, href: string, key: string): HTMLAnchorElement => {
    const link = el(doc, 'a', 'ink', label);
    link.setAttribute('href', href);
    link.dataset.link = key;
    return link;
  };
  const draw = footLink('Draw a night', hashFor({ screen: 'draw' }), 'draw');
  const inkSample = footLink('Write a rule in ink', hashFor({ screen: 'drawn', code: INK_SAMPLE_CODE }), 'ink-sample');
  const scare = footLink('Scare Cue', SCARE_CUE_URL, 'scare-cue');
  const lint = footLink('Spec Lint', SPEC_LINT_URL, 'spec-lint');
  const more = el(doc, 'p', 'nights-more');
  more.append(draw, inkSample, scare, lint);
  stage.append(title, sub, list);
  page.append(bar, stage, more);
  root.append(page);
  void go;
  return { destroy: () => mute.destroy() };
};
