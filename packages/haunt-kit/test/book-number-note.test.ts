// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { SpecBook, bookModel } from '../src/index';
import type { BookView, LineRow } from '../src/index';

const view = (withExtras: boolean): BookView => ({
  actors: [
    {
      id: 'a',
      title: 'Actor A',
      lines: [
        { id: 1, text: 'THE a SHALL stay.', origin: 'spec', ...(withExtras ? { number: 14, note: 'Line 14 never takes effect.' } : {}) },
        { id: 2, text: 'WHEN x, THE a SHALL go.', origin: 'spec', ...(withExtras ? { number: 120 } : {}) },
      ],
    },
  ],
  marks: new Map([[1, 'shadowed']]),
});

let root: HTMLElement;
beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById('root')!;
});

describe('the spec book: number and note', () => {
  it('L8.3: a line that gives a number shows it in place of its position, in the model, the margin and the accessible label', () => {
    const rows = bookModel(view(true)).actors[0]!.rows as LineRow[];
    expect(rows.map((r) => r.number)).toEqual([14, 120]);
    expect(rows[0]!.label).toBe('Line 14, true, but a line above ran first');
    const book = new SpecBook(root);
    book.update(view(true));
    expect([...root.querySelectorAll('.hk-ln')].map((n) => n.textContent)).toEqual(['14', '120']);
  });

  it('L8.3: a line that gives a note shows it under the line, changes it on update, and removes it when the note goes', () => {
    const book = new SpecBook(root);
    book.update(view(true));
    const finds = [...root.querySelectorAll('.hk-find')];
    expect(finds.map((f) => f.textContent)).toEqual(['Line 14 never takes effect.']);
    expect(finds[0]!.closest('li')!.dataset.line).toBe('1');
    const next = view(true);
    next.actors[0]!.lines[0]!.note = 'Changed.';
    book.update(next);
    expect(root.querySelector('.hk-find')).toBe(finds[0]);
    expect(root.querySelector('.hk-find')!.textContent).toBe('Changed.');
    book.update(view(false));
    expect(root.querySelector('.hk-find')).toBeNull();
  });

  it('L8.3: without a number or a note the book is as it was: positions in the margin, no note element, an empty note in the model', () => {
    const rows = bookModel(view(false)).actors[0]!.rows as LineRow[];
    expect(rows.map((r) => [r.number, r.note, r.label])).toEqual([
      [1, '', 'Line 1, true, but a line above ran first'],
      [2, '', 'Line 2, not read yet'],
    ]);
    const book = new SpecBook(root);
    book.update(view(false));
    expect([...root.querySelectorAll('.hk-ln')].map((n) => n.textContent)).toEqual(['1', '2']);
    expect(root.querySelector('.hk-find')).toBeNull();
  });
});
