// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Screen } from '../src/app';
import { sealRow } from '../src/screens/dom';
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

  it('G13.1: the cue is a fade and a chevron (U14.4: not the word more) on the book, only while data-more is true, only where the book scrolls, and it does not catch the pointer', () => {
    const cue = rule('.side .book[data-more="true"]::after');
    expect(cue).toMatch(/content:\s*url\("data:image\/svg\+xml/);
    expect(cue).not.toMatch(/more /);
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

describe('G13.2: the bell is the same on every night', () => {
  const NIGHTS = ['prologue', 'night1', 'night2', 'night3', 'night4'];

  it('G13.2: Ring midnight has the same class, words and parts on all five nights, and Ask the ghost is the first button of the bar', () => {
    const seen = new Set<string>();
    for (const id of NIGHTS) {
      root.replaceChildren();
      screen?.destroy();
      open(id);
      const ring = q<HTMLButtonElement>('#ring');
      seen.add(`${ring.className}|${ring.textContent}|${ring.querySelectorAll('svg.bell-art').length}`);
      const bar = [...q('.dock-plan').children].map((b) => b.id);
      expect(bar, `${id}: Ask the ghost, Clear board, Ring midnight`).toEqual(['ask', 'clear', 'ring']);
    }
    expect([...seen], 'one button, five nights').toEqual(['bell-object|Ring midnight|1']);
  });

  it('G13.2: the button is not a `.seal`, so the rules of a row of wax seals (13 px, grid) do not reach it', () => {
    open('night3');
    const ring = q('#ring');
    expect(ring.classList.contains('seal')).toBe(false);
    // The rules of a row of seals are on `.seal .wax` (a grid of 32 px wax); none of them is a rule of `.btn`.
    expect(rule('.seals .seal')).toContain('display: grid');
    expect(css).not.toMatch(/\.btn\.seal\b/);
  });

  it('G13.2: it sets its own font, at least the size of the other buttons (the buttons take the 16 px of the page)', () => {
    const own = rule('.bell-label');
    const size = Number(/font-size:\s*(\d+(?:\.\d+)?)px/.exec(own)?.[1]);
    expect(size).toBeGreaterThanOrEqual(16);
    expect(own).toContain('white-space: nowrap');
    expect(rule('.bell-object')).toContain('font: inherit');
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

describe('G13.3: the seals of the level select', () => {
  const mount = async (): Promise<void> => {
    const { mountLevels } = await import('../src/screens/levels');
    const rig = testServices();
    rig.services.progress.earnSeals('night1', ['survive', 'clean']);
    screen = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
  };

  it('G13.3: every folio still has the three seals, each named for assistive technology with its state: "Lean seal, not earned" (U12.1: there is no caption word)', async () => {
    await mount();
    const folio = root.querySelectorAll('a.folio')[1]!;
    const seals = [...folio.querySelectorAll('.seal')];
    expect(seals.map((s) => s.querySelector('.sr-only')!.textContent)).toEqual(['Survive seal, earned', 'Lean seal, not earned', 'Clean spec seal, earned']);
    expect(seals.map((s) => s.classList.contains('earned'))).toEqual([true, false, true]);
    expect(folio.querySelector('.seal-name, .seal-mark')).toBeNull();
  });

  it('G13.3: the state is shown by the wax: earned and missed wax differ by more than colour, filled and lit, or a dashed outline', () => {
    // Earned wax is a filled blob with its relief; a seal not earned is an outline pressed in the paper: the picture differs by shape, and no gradient is used.
    expect(css).not.toMatch(/\.seal\.(earned|missed) \.wax \{[^}]*(radial-gradient|border)/);
    const seals = sealRow(document, ['survive'], '', false, 'night1');
    expect(seals.querySelector('.seal.earned .wax path[fill="#6c3f10"]')).not.toBeNull();
    expect(seals.querySelector('.seal.missed .wax path[fill="#6c3f10"]')).toBeNull();
    expect(seals.querySelector('.seal.missed .wax path[fill]:not([fill="none"])')).toBeNull();
  });

  it('G13.3: the dawn keeps its seals apart, with room', () => {
    expect(css).toMatch(/\n\.verdict \.seals \{ gap: var\(--s1\) var\(--s3\); \}/);
  });

  it('G13.3: the browser check measures the seals of the level select and fails when one touches the next', () => {
    expect(script.match(/sealsClear\(page, view\)/g)!.length).toBeGreaterThanOrEqual(2);
    expect(script).toContain('touches the seal');
  });
});
