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

describe('G13.2: the wax-seal button is the same on every night', () => {
  const NIGHTS = ['prologue', 'night1', 'night2', 'night3', 'night4'];

  it('G13.2: Ring midnight has the same class, words and parts on all five nights, and Ask the ghost is the first button of the bar', () => {
    const seen = new Set<string>();
    for (const id of NIGHTS) {
      root.replaceChildren();
      screen?.destroy();
      open(id);
      const ring = q<HTMLButtonElement>('#ring');
      seen.add(`${ring.className}|${ring.textContent}|${ring.querySelectorAll('.seal-wax').length}`);
      const bar = [...q('.dock-plan').children].map((b) => b.id);
      expect(bar, `${id}: Ask the ghost, Clear board, Ring midnight`).toEqual(['ask', 'clear', 'ring']);
    }
    expect([...seen], 'one button, five nights').toEqual(['btn primary ring-seal|Ring midnight|1']);
  });

  it('G13.2: the button is not a `.seal`, so the rules of a row of wax seals (13 px, grid) do not reach it', () => {
    open('night3');
    const ring = q('#ring');
    expect(ring.classList.contains('seal')).toBe(false);
    const seal = rule('.seal');
    expect(seal).toContain('font-size: 13px');
    expect(css).not.toMatch(/\.btn\.seal\b/);
  });

  it('G13.2: it sets its own font, at least the size of the other buttons (the buttons take the 16 px of the page)', () => {
    const own = rule('.btn.ring-seal');
    const size = Number(/font-size:\s*(\d+(?:\.\d+)?)px/.exec(own)?.[1]);
    expect(size).toBeGreaterThanOrEqual(16);
    expect(own).toContain('white-space: nowrap');
    expect(rule('.btn')).toContain('font: inherit');
  });

  it('G13.2: Ask the ghost sits at the left of the bar, apart from the two buttons that act on the board', () => {
    expect(rule('.dock-plan .ask')).toContain('margin: 0 auto 0 -6px');
    expect(rule('.dock-plan, .dock-night')).toContain('justify-content: flex-end');
  });

  it('G13.2: the browser check measures Ring midnight on every night and fails when its box or font differs', () => {
    expect(script).toContain('ringSameOnEveryNight');
    expect(script.match(/ringSameOnEveryNight\(page,/g)!.length).toBeGreaterThanOrEqual(2);
  });
});

describe('G13.3: the seal captions of the level select', () => {
  const mount = async (): Promise<void> => {
    const { mountLevels } = await import('../src/screens/levels');
    const rig = testServices();
    rig.services.progress.earnSeals('night1', ['survive', 'clean']);
    screen = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
  };

  it('G13.3: every folio still has the three seals with their names, and the state as text for assistive technology: "earned" or "not earned", and the tick', async () => {
    await mount();
    const folio = root.querySelectorAll('a.folio')[1]!;
    const seals = [...folio.querySelectorAll('.seal')];
    expect(seals.map((s) => s.querySelector('.seal-name')!.textContent)).toEqual(['Survive', 'Lean', 'Clean spec']);
    expect(seals.map((s) => s.querySelector('.sr-only')!.textContent)).toEqual([' earned', ' not earned', ' earned']);
    expect(seals.map((s) => s.querySelector('.seal-mark')!.textContent)).toEqual(['\u2713', '\u2013', '\u2713']);
    expect(seals.map((s) => s.classList.contains('earned'))).toEqual([true, false, true]);
    // The tick is not part of what a reader announces (the words are), so a caption and a mark are never read twice.
    for (const seal of seals) expect(seal.querySelector('.seal-mark')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('G13.3: in a folio the state is shown by the wax and the name is under it: the visible tick is off and the wax is not beside the name', () => {
    expect(rule('.folio .seal .seal-mark')).toContain('display: none');
    expect(css).toMatch(/\n\.folio \.seal \{ grid-template-columns: auto; justify-items: center;/);
    expect(rule('.folio .seal .wax')).toContain('grid-row: auto');
    // Earned and missed wax differ by more than colour: filled and lit, or a dashed outline.
    expect(rule('.seal.missed .wax')).toContain('dashed');
    expect(rule('.seal.earned .wax')).toContain('radial-gradient');
  });

  it('G13.3: the dawn keeps its tick beside the name, with room (the rule that hides it is for the folio only)', () => {
    expect(css).not.toMatch(/\n\.seal \.seal-mark \{[^}]*display:\s*none/);
    expect(css).toMatch(/\n\.verdict \.seals \{ gap: var\(--s1\) var\(--s3\); \}/);
  });

  it('G13.3: the browser check measures the captions of the level select and fails when one touches its tick or the next seal', () => {
    expect(script.match(/sealCaptionsClear\(page, view\)/g)!.length).toBeGreaterThanOrEqual(2);
    expect(script).toContain('runs into its tick');
  });
});
