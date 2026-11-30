// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardChoice } from 'haunt-kit';
import { DRAWN_FOLIO, DRAWN_LESSON } from '../src/content';
import { addCard, emptyDrawing, paint, setItems } from '../src/drawing';
import type { Drawing, Pen } from '../src/drawing';
import { LEVELS } from '../src/levels';
import { CHALLENGES } from '../src/levels-challenges';
import { floorTiles } from '../src/plan';
import { editHash, encodeDrawing, levelFromCode } from '../src/share';
import { solveLevel } from '../src/solve';
import { mountDrawn } from '../src/screens/drawn';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';
import type { StubScene, TestServices } from './fixtures/services';
import type { LevelDef } from '../src/levels';

let root: HTMLElement;
let rig: TestServices;
let screen: Screen;
let scene: StubScene;

const put = (d: Drawing, x: number, y: number, pen: Pen): Drawing => {
  const r = paint(d, x, y, pen);
  if ('refused' in r) throw new Error(r.refused);
  return r.drawing;
};
/** A bed at the top, a wisp at the bottom, one bell and one card. */
const drawn = (): Drawing => addCard(setItems(put(put(emptyDrawing(7), 4, 1, 'bed'), 4, 5, 'wisp'), 'bell', 1), 2);

function open(code: string): void {
  rig = testServices();
  root.replaceChildren();
  screen = mountDrawn(root, rig.services, () => {}, { screen: 'drawn', code });
  scene = rig.scenes.at(-1)!;
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  window.location.hash = '';
});
afterEach(() => {
  screen?.destroy();
  vi.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];

function playChoice(level: LevelDef, choice: BoardChoice): void {
  const tiles = floorTiles(level);
  level.items.forEach((type, k) => {
    q(`[data-tool="${type}"]`).click();
    const tile = tiles[choice.tiles[k]!]!;
    scene.hitResult = { tile: { x: tile.x, y: tile.y }, item: null, actor: null };
    q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  choice.cards.forEach((place, c) => {
    if (!place) return;
    q(`[data-card="${c}"]`).click();
    q(`.hk-spec[data-actor="${place.actor}"] .hk-slot[data-at="${place.at}"]`).click();
  });
}

describe('level-editor: playing a drawn night', () => {
  it('E4.1: a drawn link opens in the play screen with the spec book, the replay, the hint and the seals, and a night can be played to its dawn', () => {
    const code = encodeDrawing(drawn());
    open(code);
    expect(qa('.hk-spec').length).toBeGreaterThanOrEqual(2);
    expect(q('#ring')).not.toBeNull();
    expect(q('.hk-replay')).not.toBeNull();
    // The hint: the ghost asks the solver.
    q('#ask').click();
    expect(q('.hint .text').textContent).toMatch(/reaches her|keeps her safe/);
    // The empty board is lost and the loss is explained.
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    expect(q('.verdict.lost')).not.toBeNull();
    expect(q('.verdict .head').textContent).toBeTruthy();
    // A setup of the solver wins, and the dawn shows the three seals.
    open(code);
    const level = levelFromCode(code);
    if (!level.ok) throw new Error('code');
    playChoice(level.level, solveLevel(level.level).firstSolution!);
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    expect(q('.verdict.won')).not.toBeNull();
    expect(qa('.verdict .seal')).toHaveLength(3);
  });

  it('E4.2: the heading carries the folio `Drawn by a player`, a line about its ghosts and a sentence, and there is no diary page, coach or guide', () => {
    open(encodeDrawing(drawn()));
    expect(q('.bar .heading .numeral').textContent).toBe(DRAWN_FOLIO);
    expect(DRAWN_FOLIO).toBe('Drawn by a player');
    expect(q('.bar .heading .concept').textContent).toBe('A wisp');
    expect(q('.lesson').textContent).toBe(DRAWN_LESSON);
    expect(root.querySelector('.journal')).toBeNull();
    expect(q('.coach').hidden || !q('.coach .text').textContent).toBe(true);
    expect(root.querySelector('.guide:not([hidden])')).toBeNull();
    const two = put(put(drawn(), 2, 3, 'shade'), 6, 3, 'wisp');
    open(encodeDrawing(two));
    expect(q('.bar .heading .concept').textContent).toBe('Two wisps and a shade');
  });

  it('E4.3: a drawn night keeps nothing: not cleared, no stored seal, no hint mark, and it is in no list of nights', () => {
    const code = encodeDrawing(drawn());
    open(code);
    q('#ask').click();
    const level = levelFromCode(code);
    if (!level.ok) throw new Error('code');
    open(code);
    q('#ask').click();
    playChoice(level.level, solveLevel(level.level).firstSolution!);
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    expect(q('.verdict.won')).not.toBeNull();
    const keys = [...rig.storage.data.keys()].filter((k) => !['mw.journal', 'mw.guide'].includes(k));
    expect(keys).toEqual([]);
    expect(rig.services.progress.cleared()).toEqual([]);
    expect(rig.services.progress.sealsFor(level.level.id)).toEqual([]);
    expect(rig.services.progress.hinted(level.level.id)).toBe(false);
    expect(rig.services.levels).toHaveLength(LEVELS.length);
    expect(rig.services.challenges).toHaveLength(CHALLENGES.length);
    expect([...rig.services.levels, ...rig.services.challenges].some((l) => l.drawn)).toBe(false);
  });

  it('E4.4: the back link and the dawn lead back to the drawing', () => {
    const code = encodeDrawing(drawn());
    open(code);
    const back = q<HTMLAnchorElement>('.bar .back');
    expect(back.getAttribute('href')).toBe(editHash(code));
    expect(back.getAttribute('aria-label')).toBe('Back to the drawing');
    const level = levelFromCode(code);
    if (!level.ok) throw new Error('code');
    playChoice(level.level, solveLevel(level.level).firstSolution!);
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    expect(q('#next').textContent).toBe('Back to the drawing');
    q('#next').click();
    expect(window.location.hash).toBe(editHash(code));
  });

  it('E4.6: a shared link opens straight into play: the first thing mounted is the play screen', () => {
    open(encodeDrawing(drawn()));
    expect(root.querySelector('.note-screen, [data-note]')).toBeNull();
    expect(root.firstElementChild!.className).toContain('play');
    expect(rig.scenes).toHaveLength(1);
  });

  it('E2.6: a code that does not decode shows a gentle note with a way on, never an error and never a blank page', () => {
    for (const code of ['', 'nonsense', 'v1.AAAA', 'v9.AAAAAAAA', '%E0%A4%A', encodeDrawing(drawn()).slice(0, -2)]) {
      expect(() => open(code), code).not.toThrow();
      const note = q('[data-note="link"]');
      expect(note.textContent).toMatch(/That link does not open a night/);
      expect(note.textContent).toMatch(/Draw a night of your own/);
      expect(note.querySelector('a[href="#/draw"]')).not.toBeNull();
      expect(note.querySelector('a[href="#/nights"]')).not.toBeNull();
      expect(root.querySelector('.play')).toBeNull();
      expect(rig.scenes).toHaveLength(0);
      screen.destroy();
    }
    open('v9.AAAAAAAA');
    expect(q('.note-text').textContent).toContain('version 9');
  });

  it('E2.7: a night over the cap is not played from a link: the note says it has too many setups and offers the editor', () => {
    let big = setItems(drawn(), 'bell', 3);
    big = addCard(addCard(addCard({ ...big, cards: [] }, 0), 1), 2);
    const code = encodeDrawing(big);
    open(code);
    const note = q('[data-note="link"]');
    expect(note.textContent).toMatch(/Too many setups for the ward to check/);
    expect(note.querySelector(`a[href="${editHash(code)}"]`)!.textContent).toBe('Open it in the editor');
    expect(root.querySelector('.play')).toBeNull();
  });
});
