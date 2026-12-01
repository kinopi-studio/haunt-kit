// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { InkChoice, SpecBook } from '../src/index';

const OPTIONS = [
  { value: 'a', label: 'the first' },
  { value: 'b', label: 'the second' },
  { value: 'c', label: 'the third' },
];

let seen: string[];
let choice: InkChoice;
const key = (target: Element, name: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
};

beforeEach(() => {
  document.body.innerHTML = '<p id="p"></p>';
  seen = [];
  choice = new InkChoice(document, { label: 'Condition', options: OPTIONS, value: 'a', field: 'cond', onChange: (v) => seen.push(v) });
  document.getElementById('p')!.append(choice.element);
});

describe('parchment-everywhere: an ink word is a listbox made of paper', () => {
  it('PE4.3: the word is a button with the accessible name of its field, a popup of type listbox, and the words of its value', () => {
    const b = choice.button;
    expect(b.tagName).toBe('BUTTON');
    expect(b.getAttribute('aria-label')).toBe('Condition');
    expect(b.getAttribute('aria-haspopup')).toBe('listbox');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(b.textContent).toBe('the first');
    expect(b.dataset.field).toBe('cond');
    expect(choice.list.getAttribute('role')).toBe('listbox');
    expect(choice.list.getAttribute('aria-label')).toBe('Condition');
    expect(choice.list.hidden).toBe(true);
    expect(document.querySelectorAll('select')).toHaveLength(0);
  });

  it('PE4.3: opening shows options with role option and aria-selected on the chosen one; a tap on another word chooses it, closes the slip and calls onChange once', () => {
    choice.button.click();
    expect(choice.button.getAttribute('aria-expanded')).toBe('true');
    const options = [...choice.list.querySelectorAll('[role="option"]')];
    expect(options.map((o) => o.textContent)).toEqual(OPTIONS.map((o) => o.label));
    expect(options.map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    (options[2] as HTMLElement).click();
    expect(seen).toEqual(['c']);
    expect(choice.value).toBe('c');
    expect(choice.button.textContent).toBe('the third');
    expect(choice.button.getAttribute('aria-expanded')).toBe('false');
    expect(choice.list.hidden).toBe(true);
    choice.button.click();
    (choice.list.querySelectorAll('[role="option"]')[2] as HTMLElement).click();
    expect(seen).toEqual(['c']);
  });

  it('PE4.3: the keyboard opens it with the arrows, moves with the arrows, Home and End, chooses with Enter or Space, and Escape closes it and keeps the word', () => {
    key(choice.button, 'ArrowDown');
    expect(choice.isOpen).toBe(true);
    const active = (): string | null => choice.list.getAttribute('aria-activedescendant');
    const idOf = (i: number): string => choice.list.children[i]!.id;
    expect(active()).toBe(idOf(0));
    key(choice.list, 'ArrowDown');
    expect(active()).toBe(idOf(1));
    key(choice.list, 'End');
    expect(active()).toBe(idOf(2));
    key(choice.list, 'ArrowDown');
    expect(active()).toBe(idOf(2));
    key(choice.list, 'Home');
    expect(active()).toBe(idOf(0));
    key(choice.list, 'ArrowUp');
    expect(active()).toBe(idOf(0));
    key(choice.list, 'ArrowDown');
    key(choice.list, 'Enter');
    expect(seen).toEqual(['b']);
    expect(choice.isOpen).toBe(false);
    key(choice.button, 'ArrowUp');
    key(choice.list, 'End');
    key(choice.list, ' ');
    expect(seen).toEqual(['b', 'c']);
    key(choice.button, 'ArrowDown');
    key(choice.list, 'Home');
    key(choice.list, 'Escape');
    expect(choice.isOpen).toBe(false);
    expect(choice.value).toBe('c');
    expect(seen).toEqual(['b', 'c']);
    expect(document.activeElement).toBe(choice.button);
  });

  it('PE4.3: Tab leaves the slip, a press outside closes it, and a disabled word does not open', () => {
    choice.button.click();
    key(choice.list, 'Tab');
    expect(choice.isOpen).toBe(false);
    choice.button.click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(choice.isOpen).toBe(false);
    choice.disabled = true;
    choice.open();
    expect(choice.isOpen).toBe(false);
    expect(choice.button.disabled).toBe(true);
  });

  it('PE4.3: setting the value or the options from the app changes the word without calling onChange, and an unknown value is ignored', () => {
    choice.value = 'b';
    expect(choice.button.textContent).toBe('the second');
    choice.value = 'zzz';
    expect(choice.value).toBe('b');
    choice.setOptions([{ value: 'x', label: 'only' }]);
    expect(choice.value).toBe('x');
    expect(choice.button.textContent).toBe('only');
    expect(seen).toEqual([]);
  });
});

describe('parchment-everywhere: the book gives a page a subtitle and slots only where asked', () => {
  it('PE4.9: a page with a subtitle draws it in the heading after the title; a page without one has no subtitle element', () => {
    document.body.innerHTML = '<div id="b"></div>';
    const book = new SpecBook(document.getElementById('b')!);
    book.update({
      actors: [
        { id: 'p', title: 'The prop', subtitle: 'its spec', lines: [{ id: 1, text: 'THE prop SHALL do it.', origin: 'spec' }] },
        { id: 'q', title: 'Other', lines: [{ id: 2, text: 'THE other SHALL do it.', origin: 'spec' }] },
      ],
    });
    const pages = document.querySelectorAll('.hk-spec');
    expect(pages[0]!.querySelector('.hk-head')!.textContent).toBe('The propits spec');
    expect(pages[0]!.querySelector('.hk-subtitle')!.textContent).toBe('its spec');
    expect(pages[1]!.querySelector('.hk-subtitle')).toBeNull();
  });

  it('PE4.4: with slotActors only the named page has insertion slots, one before every line and one after the last', () => {
    document.body.innerHTML = '<div id="b"></div>';
    const book = new SpecBook(document.getElementById('b')!);
    book.update({
      slots: true,
      slotActors: ['p'],
      actors: [
        { id: 'p', title: 'The prop', lines: [{ id: 1, text: 'one', origin: 'spec' }, { id: 2, text: 'two', origin: 'spec' }] },
        { id: 'q', title: 'Other', lines: [{ id: 3, text: 'three', origin: 'spec' }] },
      ],
    });
    const slots = (id: string): string[] => [...document.querySelectorAll<HTMLElement>(`[data-actor="${id}"] .hk-slot`)].map((s) => s.textContent ?? '');
    expect(slots('p')).toEqual(['Insert at line 1', 'Insert at line 2', 'Insert at line 3']);
    expect(slots('q')).toEqual([]);
  });
});
