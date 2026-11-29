// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Screen } from '../src/app';
import { MORE_SLACK, mountPlay } from '../src/screens/play';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const script = readFileSync(join(import.meta.dirname, '../../../scripts/screenshots.mjs'), 'utf8');

let root: HTMLElement;
let screen: Screen | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = undefined;
  vi.useRealTimers();
});
const open = (id: string): void => {
  screen = mountPlay(root, testServices().services, () => {}, { screen: 'night', id });
};
const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
/** The declarations of the first rule with exactly this selector (it may be indented, inside a media block). */
const rule = (selector: string): string => {
  const at = css.search(new RegExp(`(^|\\n)\\s*${selector.replace(/[.[\]"=():+*]/g, '\\$&')} \\{`));
  expect(at, selector).toBeGreaterThan(-1);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
};

describe('G13.1: the spec book says when pages lie below its edge', () => {
  /** A box with the given geometry: happy-dom has no layout, so the numbers a browser would give are set here. */
  function geometry(book: HTMLElement, scrollHeight: number, clientHeight: number, scrollTop: number): void {
    for (const [name, value] of [['scrollHeight', scrollHeight], ['clientHeight', clientHeight], ['scrollTop', scrollTop]] as const) {
      Object.defineProperty(book, name, { configurable: true, writable: true, value });
    }
  }

  it('G13.1: data-more is true while the book has more than the slack below its edge, and false once it is scrolled to the end', () => {
    open('night2');
    const book = q('.book');
    geometry(book, 369, 298, 0);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more).toBe('true');
    geometry(book, 369, 298, 40);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more, '29 px still below').toBe('true');
    geometry(book, 369, 298, 369 - 298);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more, 'at the end of the book the cue is gone, so the last line is not under it').toBe('false');
  });

  it('G13.1: a book that fits shows no cue, and a rounding error is not a page', () => {
    open('night2');
    const book = q('.book');
    geometry(book, 298, 298, 0);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more).toBe('false');
    geometry(book, 298 + MORE_SLACK, 298, 0);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more).toBe('false');
    geometry(book, 298 + MORE_SLACK + 1, 298, 0);
    book.dispatchEvent(new Event('scroll'));
    expect(book.dataset.more).toBe('true');
  });

  it('G13.1: it is worked out when the pages change (a card placed), when the window changes and on mount, so a book that starts too tall has the cue at once', () => {
    open('night2');
    const book = q('.book');
    expect(book.dataset.more, 'set on mount').toBeDefined();
    geometry(book, 400, 300, 0);
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="girl"] .hk-slot[data-at="0"]').click();
    expect(book.dataset.more, 'after the pages changed').toBe('true');
    geometry(book, 300, 300, 0);
    window.dispatchEvent(new Event('resize'));
    expect(book.dataset.more, 'after a resize').toBe('false');
  });

  it('G13.1: the cue is a fade and the word more on the book, only while data-more is true, only where the book scrolls, and it does not catch the pointer', () => {
    const cue = rule('.side .book[data-more="true"]::after');
    expect(cue).toMatch(/content:\s*"more /);
    expect(cue).toContain('linear-gradient');
    expect(cue).toMatch(/position:\s*sticky;\s*bottom:\s*0/);
    expect(cue).toContain('pointer-events: none');
    // The book scrolls inside its column only on a wide screen, and the cue is in the same block of rules.
    const wide = css.indexOf('@media (max-width: 900px)');
    expect(css.indexOf('.side .book[data-more="true"]::after')).toBeGreaterThan(css.indexOf('.side .book { flex: 1 1 0; min-height: 0; overflow-y: auto'));
    expect(wide).toBeGreaterThan(-1);
    expect(rule('.side .book')).toContain('overflow-y: auto');
  });

  it('G13.1: the browser check scrolls the book of the Night II dawn to its end and fails unless the last line is inside it and the cue is gone', () => {
    expect(script).toContain('bookReachable');
    expect(script).toMatch(/bookReachable\(page, 'dawn with seals', view\)/);
  });
});
