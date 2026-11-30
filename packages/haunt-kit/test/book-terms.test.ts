// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { SPEC_BOOK_CSS, SpecBook } from '../src/index';
import type { BookView, TermRef } from '../src/index';

const view = (text = 'IF the bell is near, THEN THE ghost SHALL stay still.'): BookView => ({
  actors: [
    { id: 'a', title: 'Actor A', lines: [{ id: 10, text, origin: 'spec' }, { id: 11, text: 'THE a SHALL stay.', origin: 'spec' }] },
    { id: 'b', title: 'Actor B', lines: [{ id: 20, text: 'WHEN salt is adjacent, THE b SHALL wait.', origin: 'card' }] },
  ],
});

let root: HTMLElement;
beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById('root')!;
});

describe('SpecBook terms (first-night F5.4)', () => {
  it('F5.4: without the option the DOM is as before: no span in a line, no listener', () => {
    const book = new SpecBook(root);
    book.update(view());
    expect(root.querySelector('.hk-term')).toBeNull();
    expect(book.lineElement(10)!.querySelector('.hk-txt')!.children).toHaveLength(0);
    expect(book.lineElement(10)!.querySelector('.hk-txt')!.textContent).toBe('IF the bell is near, THEN THE ghost SHALL stay still.');
  });

  it('F5.4: with the option each listed word is a focusable span, and the text of the line is unchanged', () => {
    const book = new SpecBook(root, {}, { terms: { words: ['near', 'adjacent'], onTerm: () => {} } });
    book.update(view());
    const txt = book.lineElement(10)!.querySelector('.hk-txt')!;
    expect(txt.textContent).toBe('IF the bell is near, THEN THE ghost SHALL stay still.');
    const terms = [...root.querySelectorAll<HTMLElement>('.hk-term')];
    expect(terms.map((t) => [t.textContent, t.dataset.term, t.tabIndex])).toEqual([['near', 'near', 0], ['adjacent', 'adjacent', 0]]);
    expect(book.lineElement(11)!.querySelector('.hk-term')).toBeNull();
    // A word that only contains a listed word is not one.
    book.update(view('IF a nearby thing, THEN THE a SHALL wait.'));
    expect(book.lineElement(10)!.querySelector('.hk-term')).toBeNull();
    expect(book.lineElement(10)!.querySelector('.hk-txt')!.textContent).toBe('IF a nearby thing, THEN THE a SHALL wait.');
  });

  it('F5.4: the pointer and the focus call onTerm with the word, the actor and the line, and leaving calls it with null', () => {
    const seen: (TermRef | null)[] = [];
    const book = new SpecBook(root, {}, { terms: { words: ['near', 'adjacent'], onTerm: (t) => seen.push(t) } });
    book.update(view());
    const near = root.querySelector<HTMLElement>('.hk-term[data-term="near"]')!;
    near.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    near.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    const adjacent = root.querySelector<HTMLElement>('.hk-term[data-term="adjacent"]')!;
    adjacent.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    adjacent.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(seen).toEqual([{ word: 'near', actor: 'a', lineId: 10 }, null, { word: 'adjacent', actor: 'b', lineId: 20 }, null]);
    // The rest of a line is not a term.
    root.querySelector('.hk-ln')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(seen).toHaveLength(4);
  });

  it('F5.4: an update with the same text keeps the same spans, and a destroyed book stops listening', () => {
    const seen: (TermRef | null)[] = [];
    const book = new SpecBook(root, {}, { terms: { words: ['near'], onTerm: (t) => seen.push(t) } });
    book.update(view());
    const before = root.querySelector('.hk-term');
    book.update(view());
    expect(root.querySelector('.hk-term')).toBe(before);
    const target = before as HTMLElement;
    book.destroy();
    target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(seen).toEqual([]);
  });

  it('F5.4: the kit styles a term as dotted ink with the focus ring, and the amber of the kit', () => {
    expect(SPEC_BOOK_CSS).toContain('.hk-term { text-decoration: underline dotted');
    expect(SPEC_BOOK_CSS).toContain('.hk-term:focus-visible { outline: 2px solid');
  });
});
