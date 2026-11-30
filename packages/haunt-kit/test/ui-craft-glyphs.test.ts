// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { ReplayBar, SPEC_BOOK_CSS, SpecBook } from '../src/index';
import type { BookView, ReplayGlyphs } from '../src/index';

// The markup of the bar and of a page of the book as they were before the glyph options existed (and as Scare Cue still shows them).
const DEFAULT_REPLAY =
  '<div class="hk-replay" role="group" aria-label="Replay" tabindex="0"><button class="hk-start" type="button" aria-label="Go to the start" disabled="">\u00AB</button><button class="hk-back" type="button" aria-label="Step back" disabled="">\u2039</button><button class="hk-play" type="button" disabled="">Play</button><button class="hk-step" type="button" aria-label="Step forward" disabled="">\u203A</button><button class="hk-end" type="button" aria-label="Go to the end" disabled="">\u00BB</button><input class="hk-scrub" type="range" min="0" step="1" aria-label="Scrub through the replay" max="0" disabled=""><span class="hk-position" role="status">Bell 0 of 0</span><button class="hk-speed" type="button" aria-label="Speed" aria-pressed="false">\u00D71</button></div>';
const DEFAULT_BOOK =
  '<article class="hk-spec" data-actor="a" style="--hk-tension: 0;"><h3 class="hk-head"><span class="hk-title">A</span><span class="hk-badge">its spec</span></h3><ol class="hk-lines"><li class="hk-slot-row"><button class="hk-slot" type="button" data-actor="a" data-at="0">Insert at line 1</button></li><li data-line="1" data-actor="a" class="hk-line hk-origin-card hk-mark-idle hk-ever" data-idx="0" data-mark="idle" style="--hk-delay: 0.00s;"><span class="hk-ln">1</span><span class="hk-txt">IF x</span><span class="hk-tally">\u00D73</span><span class="hk-glyph" aria-hidden="true"></span><span class="hk-sr"></span><button class="hk-rm" type="button" data-line="1" data-actor="a" aria-label="Remove the card on line 1">\u00D7</button></li><li class="hk-slot-row"><button class="hk-slot" type="button" data-actor="a" data-at="1">Insert at line 2</button></li></ol><ul class="hk-notes"></ul></article>';

const view: BookView = {
  actors: [{ id: 'a', title: 'A', badge: 'its spec', lines: [{ id: 1, text: 'IF x', origin: 'card' }] }],
  slots: true,
  removable: true,
  tally: new Map([[1, 3]]),
};
const svg = (name: string): string => `<svg data-g="${name}"></svg>`;
const glyphs: ReplayGlyphs = { start: svg('start'), back: svg('back'), play: svg('play'), pause: svg('pause'), replay: svg('replay'), step: svg('step'), end: svg('end') };

const makeBar = (options = {}): { root: HTMLElement; bar: ReplayBar } => {
  const root = document.createElement('div');
  document.body.append(root);
  return { root, bar: new ReplayBar(root, { tickWord: 'Bell', ...options }) };
};
const makeBook = (options?: ConstructorParameters<typeof SpecBook>[2]): HTMLElement => {
  const root = document.createElement('div');
  document.body.append(root);
  new SpecBook(root, {}, options).update(view);
  return root;
};

describe('ui-craft: the kit takes icons from an app, and without them nothing changes', () => {
  it('U14.1: without the glyph options the replay bar and the spec book are the markup they were before (text buttons, the tally as text)', () => {
    expect(makeBar().root.outerHTML).toBe(DEFAULT_REPLAY);
    expect(makeBook().innerHTML).toBe(DEFAULT_BOOK);
    expect(makeBook({}).innerHTML).toBe(DEFAULT_BOOK);
    expect(makeBook({ glyphs: {} }).innerHTML).toBe(DEFAULT_BOOK);
  });

  it('U14.1: the kit draws the icon it is given and adds no style for the caption: the shared styles do not change, the app styles data-tip', () => {
    const { root } = makeBar({ glyphs });
    expect(root.querySelector('.hk-start')!.innerHTML).toBe(glyphs.start);
    expect(SPEC_BOOK_CSS).not.toContain('data-tip');
  });

  it('U14.2: with glyphs the controls are icon buttons that keep their words as the name and the caption', () => {
    const { root, bar } = makeBar({ glyphs });
    const text = (selector: string): string | null => root.querySelector(selector)!.textContent;
    for (const selector of ['.hk-start', '.hk-back', '.hk-play', '.hk-step', '.hk-end']) expect(text(selector), selector).toBe('');
    const named = (selector: string): [string | null, string | undefined] => [root.querySelector(selector)!.getAttribute('aria-label'), (root.querySelector(selector) as HTMLElement).dataset.tip];
    expect(named('.hk-start')).toEqual(['Go to the start', 'Go to the start']);
    expect(named('.hk-back')).toEqual(['Step back', 'Step back']);
    expect(named('.hk-step')).toEqual(['Step forward', 'Step forward']);
    expect(named('.hk-end')).toEqual(['Go to the end', 'Go to the end']);
    expect(named('.hk-play')).toEqual(['Play', 'Play']);
    expect(root.querySelector('.hk-start svg')!.getAttribute('data-g')).toBe('start');
    expect(root.querySelector('.hk-play svg')!.getAttribute('data-g')).toBe('play');
    bar.reset(12);
    bar.dispatch({ type: 'play' });
    expect(named('.hk-play')).toEqual(['Pause', 'Pause']);
    expect(root.querySelector('.hk-play svg')!.getAttribute('data-g')).toBe('pause');
    bar.dispatch({ type: 'end' });
    expect(named('.hk-play')).toEqual(['Replay', 'Replay']);
    expect(root.querySelector('.hk-play svg')!.getAttribute('data-g')).toBe('replay');
  });

  it('U14.2: with glyphs the position stays as visually hidden status text, and the speed stays the number', () => {
    const { root, bar } = makeBar({ glyphs });
    bar.reset(12);
    bar.dispatch({ type: 'seek', to: 4 });
    const position = root.querySelector('.hk-position')!;
    expect(position.textContent).toBe('Bell 4 of 12');
    expect(position.classList.contains('hk-sr')).toBe(true);
    expect(position.getAttribute('role')).toBe('status');
    expect(root.querySelector('.hk-speed')!.textContent).toBe('\u00D71');
    bar.setSpeed(2);
    expect(root.querySelector('.hk-speed')!.textContent).toBe('\u00D72');
  });

  it('U14.2: the icon buttons still act: the same actions, the same keys', () => {
    const { root, bar } = makeBar({ glyphs });
    bar.reset(5);
    root.querySelector<HTMLElement>('.hk-step')!.click();
    root.querySelector<HTMLElement>('.hk-step')!.click();
    expect(bar.state.cursor).toBe(2);
    root.querySelector<HTMLElement>('.hk-back')!.click();
    expect(bar.state.cursor).toBe(1);
    root.querySelector<HTMLElement>('.hk-end')!.click();
    expect(bar.state.cursor).toBe(5);
    root.querySelector<HTMLElement>('.hk-start')!.click();
    expect(bar.state.cursor).toBe(0);
    root.querySelector<HTMLElement>('.hk-play')!.click();
    expect(bar.state.playing).toBe(true);
    bar.destroy();
  });

  it('U14.3: with glyphs the open line is a plus named Insert at line 2, the remove control a cross, and the tally marks named fired 3 times', () => {
    const root = makeBook({ glyphs: { slot: svg('plus'), remove: svg('cross'), tally: (n) => `<svg data-g="tally-${n}"></svg>` } });
    const slots = [...root.querySelectorAll<HTMLElement>('.hk-slot')];
    expect(slots.map((s) => s.textContent)).toEqual(['', '']);
    expect(slots.map((s) => s.getAttribute('aria-label'))).toEqual(['Insert at line 1', 'Insert at line 2']);
    expect(slots.map((s) => s.dataset.tip)).toEqual(['Insert at line 1', 'Insert at line 2']);
    expect(slots[0]!.querySelector('svg')!.getAttribute('data-g')).toBe('plus');
    const remove = root.querySelector<HTMLElement>('.hk-rm')!;
    expect(remove.textContent).toBe('');
    expect(remove.getAttribute('aria-label')).toBe('Remove the card on line 1');
    expect(remove.dataset.tip).toBe('Remove the card on line 1');
    expect(remove.querySelector('svg')!.getAttribute('data-g')).toBe('cross');
    const tally = root.querySelector<HTMLElement>('.hk-tally')!;
    expect(tally.textContent).toBe('');
    expect(tally.getAttribute('role')).toBe('img');
    expect(tally.getAttribute('aria-label')).toBe('fired 3 times');
    expect(tally.querySelector('svg')!.getAttribute('data-g')).toBe('tally-3');
  });

  it('U14.3: the tally is redrawn only when the count changes, says time for one, and is empty again at 0', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const book = new SpecBook(root, {}, { glyphs: { tally: (n) => `<svg data-g="tally-${n}"></svg>` } });
    const at = (n: number): HTMLElement => {
      book.update({ ...view, tally: new Map([[1, n]]) });
      return root.querySelector<HTMLElement>('.hk-tally')!;
    };
    expect(at(1).getAttribute('aria-label')).toBe('fired 1 time');
    const drawn = at(1).firstElementChild;
    expect(at(1).firstElementChild).toBe(drawn);
    expect(at(2).getAttribute('aria-label')).toBe('fired 2 times');
    const zero = at(0);
    expect(zero.hasAttribute('aria-label')).toBe(false);
    expect(zero.hasAttribute('role')).toBe(false);
    expect(zero.innerHTML).toBe('');
  });

  it('U14.3: a click on an icon slot and an icon remove control still reaches the handlers', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const calls: string[] = [];
    const book = new SpecBook(root, { onSlot: (actor, at) => calls.push(`slot ${actor} ${at}`), onRemove: (id) => calls.push(`remove ${id}`) }, { glyphs: { slot: svg('plus'), remove: svg('cross') } });
    book.update(view);
    root.querySelectorAll<SVGElement>('.hk-slot svg')[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    root.querySelector<SVGElement>('.hk-rm svg')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(calls).toEqual(['slot a 1', 'remove 1']);
  });
});
