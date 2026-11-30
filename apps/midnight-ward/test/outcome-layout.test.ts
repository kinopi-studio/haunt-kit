// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Screen } from '../src/app';
import { mountPlay } from '../src/screens/play';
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

describe('the night and its outcome beside the book', () => {
  const lose = (): void => {
    open();
    q('#ring').click();
    vi.advanceTimersByTime(20000);
  };

  it('P3.1: while a night is shown the board, the replay bar and the spec pages are all in the page, and the page is in the night phase', () => {
    open();
    q('#ring').click();
    expect(q('.play').dataset.phase).toBe('night');
    expect(q('canvas#room')).not.toBeNull();
    expect(q('.dock .hk-replay')).not.toBeNull();
    expect(root.querySelectorAll('.side .book .hk-spec').length).toBe(3);
    vi.advanceTimersByTime(20000);
    expect(q('.play').dataset.phase).toBe('night');
    expect(root.querySelectorAll('.side .book .hk-spec').length).toBe(3);
    expect(q('.dock .hk-replay')).not.toBeNull();
  });

  it('P3.2: the outcome stands in the side column, above the spec pages, with its headline, its sentences and its button', () => {
    lose();
    const verdict = q('.side > .verdict');
    expect(verdict.classList.contains('lost')).toBe(true);
    expect(verdict.querySelector('.head')!.textContent).toBe('She is gone.');
    expect(verdict.querySelectorAll('p').length).toBeGreaterThan(2);
    expect(verdict.querySelector('#retry')).not.toBeNull();
    const side = [...q('.side').children];
    expect(side.indexOf(verdict)).toBeLessThan(side.indexOf(q('.side > .book')));
  });

  it('P3.2: the page is not scrolled to the outcome when it is in the window', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    lose();
    const verdictCalls = scroll.mock.contexts.filter((c) => (c as HTMLElement).classList?.contains('verdict'));
    expect(verdictCalls).toHaveLength(0);
  });

  it('P3.2: on a small screen, where the outcome is out of sight, the page still scrolls to it', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('verdict') ? ({ top: 1500, bottom: 1800, left: 0, right: 300, width: 300, height: 300, x: 0, y: 1500, toJSON() {} } as DOMRect) : ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} } as DOMRect);
    });
    lose();
    expect(scroll.mock.contexts.some((c) => (c as HTMLElement).classList?.contains('verdict'))).toBe(true);
    rect.mockRestore();
  });

  it('P3.3: the tray is hidden while a night is shown on desktop, and only there', () => {
    expect(rule(desktop, '.play[data-phase="night"] .tray')).toMatch(/display: none/);
    expect(css.replace(desktop, '')).not.toContain('[data-phase="night"] .tray');
  });

  it('P3.3: back to planning brings the tray back with the plan as it was', () => {
    open();
    q('[data-tool="bell"]').click();
    scene.hitResult = { tile: { x: 4, y: 3 }, item: null, actor: null };
    q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const before = [...root.querySelectorAll('.tray > *')].map((e) => e.getAttribute('aria-label') ?? e.textContent);
    expect(before.join()).toContain('0 left');
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    q('#back-to-plan').click();
    expect(q('.play').dataset.phase).toBe('plan');
    expect([...root.querySelectorAll('.tray > *')].map((e) => e.getAttribute('aria-label') ?? e.textContent)).toEqual(before);
    expect(q('.verdict').childElementCount).toBe(0);
  });

  it('P3.4: an outcome that is too tall scrolls inside its own box, and the board and the pages keep their place', () => {
    const verdict = rule(desktop, '.verdict');
    expect(verdict).toMatch(/max-height: \d+%/);
    expect(verdict).toMatch(/overflow-y: auto/);
    expect(verdict).toMatch(/min-height: 0/);
    // The pages, the board and the tray never grow because of it: they are flex items that keep their own size.
    expect(rule(desktop, '.side > *')).toMatch(/flex: none/);
    expect(rule(desktop, '.room .board-slot')).toMatch(/flex: 1 1 0/);
    expect(rule(desktop, '.room .board-slot')).toMatch(/min-height: 0/);
  });
});
