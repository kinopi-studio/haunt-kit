// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Screen } from '../src/app';
import { DESKTOP_QUERY, mountPlay } from '../src/screens/play';
import { testServices } from './fixtures/services';
import type { StubScene, TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');

/** The text of the rules inside `@media <query> { ... }`. */
function media(query: string): string {
  const start = css.indexOf(`@media ${query}`);
  expect(start, query).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  throw new Error('unclosed media block');
}
const desktop = media('(min-width: 861px)');
const stacked = media('(max-width: 860px)');
/** The declarations of the first rule with this selector inside a block of CSS. */
const rule = (block: string, selector: string): string => {
  const at = block.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThan(-1);
  return block.slice(block.indexOf('{', at) + 1, block.indexOf('}', at));
};

let root: HTMLElement;
let rig: TestServices;
let screen: Screen;
let scene: StubScene;

function open(id = 'night1'): void {
  rig = testServices();
  root.replaceChildren();
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
  scene = rig.scenes.at(-1)!;
}
const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the play screen on a desktop window', () => {
  it('P1.1: from 861 px the screen is as tall as the window, 600 px at the least, and the page does not scroll', () => {
    const play = rule(desktop, '.play');
    expect(play).toMatch(/height: 100dvh/);
    expect(play).toMatch(/min-height: 600px/);
    expect(play).toMatch(/overflow: hidden/);
    expect(play).toMatch(/display: flex;\s*flex-direction: column/);
    // The stage takes what is left, and may shrink under its content.
    const stage = rule(desktop, '.stage');
    expect(stage).toMatch(/flex: 1 1 0/);
    expect(stage).toMatch(/min-height: 0/);
    expect(DESKTOP_QUERY).toBe('(min-width: 861px)');
  });

  it('P1.1: the dock is a row of the page, not a floating bar, and the night keeps its replay bar in it', () => {
    expect(rule(desktop, '.dock')).toMatch(/position: static/);
    open();
    q('#ring').click();
    expect(q('.dock').dataset.phase).toBe('night');
    expect(q('.dock .hk-replay')).not.toBeNull();
    expect(q('.dock #clear')).not.toBeNull();
  });

  it('P1.2: the board, the tray, the cards and every spec page are in the page, and the buttons are in the dock', () => {
    open();
    expect(q('canvas#room')).not.toBeNull();
    expect(root.querySelectorAll('.tray .tool').length).toBe(1);
    expect(root.querySelectorAll('.tray .card').length).toBe(2);
    expect(root.querySelectorAll('.hk-spec').length).toBe(3);
    expect(q('.dock #clear').textContent).toBe('Clear board');
    expect(q('.dock #ring').textContent).toBe('Ring midnight');
  });

  it('P1.3: the screen gives the scene the height of its box on desktop, and only the width when stacked', () => {
    const box = () => q('.board-slot');
    const size = (w: number, h: number) => {
      Object.defineProperty(box(), 'clientWidth', { configurable: true, value: w });
      Object.defineProperty(box(), 'clientHeight', { configurable: true, value: h });
      window.dispatchEvent(new Event('resize'));
    };
    const resizes = () => scene.calls.filter((c) => c[0] === 'resize').map((c) => c.slice(1));
    const asked: string[] = [];
    window.matchMedia = ((query: string) => {
      asked.push(query);
      return { matches: wide, media: query, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList;
    }) as typeof window.matchMedia;
    let wide = true;
    open();
    size(700, 494);
    expect(resizes().at(-1)).toEqual([700, 480]);
    expect(asked.at(-1)).toBe(DESKTOP_QUERY);
    wide = false;
    size(343, 330);
    expect(resizes().at(-1)).toEqual([343]);
    // A box with no height yet (not laid out) is not given a height of 0.
    wide = true;
    size(700, 0);
    expect(resizes().at(-1)).toEqual([700]);
  });

  it('P1.4: the lesson is one line and the tutorial is one row of at most two lines', () => {
    const lesson = rule(desktop, '.lesson');
    expect(lesson).toMatch(/white-space: nowrap/);
    expect(lesson).toMatch(/text-overflow: ellipsis/);
    expect(rule(desktop, '.coach .text')).toMatch(/-webkit-line-clamp: 2/);
    expect(rule(desktop, '.coach')).toMatch(/grid-template-columns: auto minmax\(0, 1fr\) auto/);
    expect(rule(desktop, '.coach .row')).toMatch(/display: contents/);
    open();
    // The tag, the text and Hide tutorial are the three parts of the one row.
    const coach = q('.coach');
    expect([...coach.querySelectorAll('.tag, .text, #coach-hide')].map((e) => e.className || e.id)).toEqual(['tag', 'skip', 'text']);
    expect(q('.lesson').getAttribute('title')).toBe(q('.lesson').textContent);
  });

  it('P1.5: the side column holds the tray, then the outcome, then the spec pages, in that order (G6.1: the ghost\u2019s hint, hidden until asked, stands above the tray)', () => {
    open();
    const side = q('.stage > .side');
    expect([...side.children].map((c) => c.className.split(' ')[0])).toEqual(['hint', 'tray', 'verdict', 'book']);
    expect(q<HTMLElement>('.side > .hint').hidden).toBe(true);
    expect([...q('.stage').children].map((c) => c.className)).toEqual(['room', 'side']);
    // The board's column holds the clock and the board, and nothing else.
    expect([...q('.room').children].map((c) => c.className)).toEqual(['clock', 'board-slot']);
    expect(q('.side .book .hk-spec')).not.toBeNull();
  });

  it('P1.5: only the pages scroll, and only when they are taller than the space left', () => {
    const book = rule(desktop, '.side .book');
    expect(book).toMatch(/flex: 1 1 0/);
    expect(book).toMatch(/min-height: 0/);
    expect(book).toMatch(/overflow-y: auto/);
    expect(rule(desktop, '.side')).toMatch(/flex-direction: column/);
    // The pages sit at the top of the column: they do not stretch to fill it.
    expect(book).toMatch(/align-content: start/);
  });
});

describe('the play screen in a stacked layout', () => {
  it('P1.6: at 860 px and below it is one column, in the order board, tray, outcome, spec pages, with the dock at the bottom', () => {
    expect(stacked).toContain('.stage { grid-template-columns: minmax(0, 1fr);');
    expect(css).toMatch(/\.dock \{[^}]*position: sticky;[^}]*bottom: 0/);
    expect(rule(css, '.side')).toMatch(/display: grid/);
    open();
    const order = [...root.querySelectorAll('.clock, canvas#room, .tray, .verdict, .book')].map((e) => (e.tagName === 'CANVAS' ? 'board' : e.className.split(' ')[0]));
    expect(order).toEqual(['clock', 'board', 'tray', 'verdict', 'book']);
  });

  it('P1.6: nothing of the desktop shell applies below 861 px, and the page never scrolls sideways', () => {
    // The shell, the clamps and the hidden tray all live in the min-width block, so a phone does not get them.
    const outside = css.replace(desktop, '');
    expect(outside).not.toMatch(/height: 100dvh;\s*min-height: 600px/);
    expect(outside).not.toContain('-webkit-line-clamp');
    expect(outside).not.toMatch(/data-phase="night"\] \.tray/);
    expect(css).toMatch(/body \{[^}]*overflow-x: hidden/);
    expect(rule(css, '.canvas-box canvas')).toMatch(/max-width: 100%/);
  });
});
