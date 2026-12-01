// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OVER_LINE, SETUP_CAP } from '../src/analysis';
import { LIMITS, TEMPLATES, addCard, drawingOfLevel, emptyDrawing, paint, setItems } from '../src/drawing';
import type { Drawing, Pen } from '../src/drawing';
import { LEVELS } from '../src/levels';
import { cachedLevels } from '../src/pieces';
import { decodeDrawing, editHash, encodeDrawing } from '../src/share';
import { solveLevel } from '../src/solve';
import type { Route } from '../src/route';
import type { Screen } from '../src/app';
import { Router } from '../src/app';
import type { RouterHost } from '../src/app';
import { DEBOUNCE_MS, mountEditor } from '../src/screens/editor';
import { mountTitle } from '../src/screens/title';
import { testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');

let root: HTMLElement;
let rig: TestServices;
let screen: Screen;
let routes: Route[];

function open(code?: string): void {
  rig = testServices();
  routes = [];
  root.replaceChildren();
  screen = mountEditor(root, rig.services, (r) => routes.push(r), code === undefined ? { screen: 'draw' } : { screen: 'draw', code });
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  window.history.replaceState(null, '', '#/draw');
});
afterEach(() => {
  screen?.destroy();
  vi.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
/** Taps the ink word of a page and then another word in the slip it opens (a listbox made of paper, not a native select). */
const pick = (kind: string, value: string): void => {
  const word = q<HTMLButtonElement>(`[data-key="page-${kind}"]`);
  word.click();
  word.parentElement!.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!.click();
};
const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const pen = (name: Pen) => q<HTMLButtonElement>(`[data-pen="${name}"]`);
const tile = (x: number, y: number) => q<HTMLButtonElement>(`.tile[data-x="${x}"][data-y="${y}"]`);
/** Chooses a pen and clicks a tile. */
const draw = (name: Pen, x: number, y: number): void => {
  pen(name).click();
  tile(x, y).click();
};
const settle = (): void => void vi.advanceTimersByTime(DEBOUNCE_MS);

const put = (d: Drawing, x: number, y: number, p: Pen): Drawing => {
  const r = paint(d, x, y, p);
  if ('refused' in r) throw new Error(r.refused);
  return r.drawing;
};

describe('level-editor: the editor screen', () => {
  it('E1.2: a pen put on a tile draws it, put on the same piece again takes it away, the bed moves, and a refused pen says why', () => {
    open();
    draw('wall', 3, 3);
    expect(tile(3, 3).dataset.tile).toBe('#');
    tile(3, 3).click();
    expect(tile(3, 3).dataset.tile).toBe('.');
    draw('bed', 4, 1);
    draw('bed', 5, 2);
    expect(qa('.tile[data-tile="B"]')).toHaveLength(1);
    expect(tile(5, 2).dataset.tile).toBe('B');
    expect(tile(4, 1).getAttribute('aria-label')).toBe('Column 4, row 1, floor');
    expect(tile(5, 2).getAttribute('aria-label')).toBe('Column 5, row 2, her bed');
    draw('wisp', 1, 5);
    draw('shade', 2, 5);
    draw('snuffer', 3, 5);
    draw('wisp', 4, 5);
    expect(qa('.tile[data-tile="w"], .tile[data-tile="s"], .tile[data-tile="n"]')).toHaveLength(3);
    expect(q('.draw-whisper').textContent).toBe('A night has at most 3 ghosts.');
    expect(q('[role="status"]').textContent).toBe('A night has at most 3 ghosts.');
    vi.advanceTimersByTime(5000);
    expect(q('.draw-whisper').textContent).toBe('');
    draw('candle', 1, 1);
    draw('candle', 2, 1);
    draw('candle', 3, 1);
    expect(q('.draw-whisper').textContent).toBe('The room has room for 2 candles.');
    draw('floor', 1, 5);
    expect(tile(1, 5).dataset.tile).toBe('.');
    draw('window', 6, 1);
    draw('window', 7, 1);
    expect(qa('.tile[data-tile="W"]')).toHaveLength(1);
  });

  it('E1.1: the room is 7 wide and the border is not a tile; it can be made taller and shorter between 7 and 9 rows, and cleared', () => {
    open();
    expect(qa('.tile')).toHaveLength(7 * 6);
    expect(q('.room-grid').getAttribute('aria-label')).toBe('The room, 7 tiles wide and 6 tall');
    q('#taller').click();
    q('#taller').click();
    expect(qa('.tile')).toHaveLength(7 * 7);
    expect(q<HTMLButtonElement>('#taller').disabled).toBe(true);
    for (let i = 0; i < 3; i++) q('#shorter').click();
    expect(qa('.tile')).toHaveLength(7 * 5);
    expect(q<HTMLButtonElement>('#shorter').disabled).toBe(true);
    draw('wall', 2, 2);
    expect(q<HTMLButtonElement>('#clear-room').disabled).toBe(false);
    q('#clear-room').click();
    expect(qa('.tile[data-tile="#"]')).toHaveLength(0);
    expect(q<HTMLButtonElement>('#clear-room').disabled).toBe(true);
    expect(LIMITS.width - 2).toBe(7);
  });

  it('E3.1: the solver runs 250 ms after the last change, a count is shown to be on its way, and a change in the wait starts it over', () => {
    open();
    draw('bed', 4, 1);
    expect(q('.draw-count').textContent).toBe('Add a ghost: a night needs one.');
    draw('wisp', 4, 5);
    const before = cachedLevels();
    expect(q('.draw-ledger').getAttribute('aria-busy')).toBe('true');
    expect(q('.draw-count').textContent).toBe('Counting the setups');
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(true);
    vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    expect(cachedLevels()).toBe(before);
    // Another change inside the wait: the run waits again.
    draw('wall', 2, 2);
    vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    expect(cachedLevels()).toBe(before);
    expect(q('.draw-ledger').getAttribute('aria-busy')).toBe('true');
    vi.advanceTimersByTime(1);
    expect(cachedLevels()).toBe(before + 1);
    expect(q('.draw-ledger').getAttribute('aria-busy')).toBe('false');
    expect(DEBOUNCE_MS).toBe(250);
  });

  it('E3.2: the count is the solver\'s, with its figures in monospace, and the fewest pieces are piece icons with a name', () => {
    const d = drawingOfLevel(LEVELS[1]!)!;
    open(encodeDrawing(d));
    const s = solveLevel({ ...LEVELS[1]! });
    expect(q('.draw-count').textContent).toBe(`${s.solutions} of ${s.total.toLocaleString('en-US')} setups survive`);
    expect(qa('.draw-count .num').map((n) => n.textContent)).toEqual([String(s.solutions), s.total.toLocaleString('en-US'), ]);
    expect(q('.draw-fewest [role="img"]').getAttribute('aria-label')).toBe('fewest pieces: 3');
    expect(qa('.draw-fewest .piece')).toHaveLength(3);
    expect(q('[role="status"]').textContent).toContain(`${s.solutions} of`);
  });

  it('E3.3: over the cap the panel says `too many setups to count`, with a sentence, and Play it is off', () => {
    let d = put(put(emptyDrawing(7), 4, 1, 'bed'), 4, 5, 'wisp');
    d = setItems(d, 'bell', 3);
    d = addCard(addCard(addCard(d, 0), 1), 2);
    open(encodeDrawing(d));
    expect(q('.draw-count').textContent).toBe(OVER_LINE);
    expect(q('.draw-note').textContent).toContain(`More than ${SETUP_CAP.toLocaleString('en-US')}`);
    expect(q('.draw-targets').children).toHaveLength(0);
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(true);
    expect(q<HTMLButtonElement>('#share').disabled).toBe(false);
  });

  it('E3.5: each target is an ink tick and its name, or a dashed ring and a sentence, and a line says how many hold', () => {
    open(encodeDrawing(drawingOfLevel(LEVELS[2]!)!));
    const rows = qa('.target');
    expect(rows.map((r) => r.dataset.target)).toEqual(['empty', 'some', 'rate', 'cards']);
    expect(rows.every((r) => r.classList.contains('holds') && r.querySelector('.target-mark svg') !== null)).toBe(true);
    expect(rows.map((r) => r.querySelector('.target-mark')!.getAttribute('aria-label'))).toEqual(['holds', 'holds', 'holds', 'holds']);
    expect(rows.map((r) => r.querySelector('.target-text')!.textContent)).toEqual(['The empty board loses', 'At least 2 setups survive', 'Under 15% survive', 'Every card is used']);
    expect(q('.draw-summary').textContent).toBe('All four targets hold: this night is tuned.');
    // A night in which the wisp is shut away: the empty board survives, and so does every setup.
    let shut = put(put(emptyDrawing(7), 2, 1, 'bed'), 7, 5, 'wisp');
    shut = put(put(shut, 6, 5, 'wall'), 7, 4, 'wall');
    open(encodeDrawing(shut));
    const missed = qa('.target.missed');
    expect(missed.map((r) => r.dataset.target)).toEqual(['empty', 'some', 'rate']);
    expect(missed[1]!.querySelector('.target-text')!.textContent).toBe('Only 1 setup survives, it should be at least 2.');
    expect(missed[2]!.querySelector('.target-text')!.textContent).toBe('100.0% of the setups survive, it should be under 15%.');
    expect(missed[0]!.querySelector('svg')).toBeNull();
    expect(q('.draw-count').textContent).toBe('1 of 1 setups survives');
    expect(q('.draw-summary').textContent).toBe('1 of 4 targets hold.');
  });

  it('E3.7: an incomplete drawing says what is missing and runs no solver; Play it is on only for a counted one', () => {
    open();
    const before = cachedLevels();
    expect(q('.draw-count').textContent).toBe('Draw her bed first.');
    draw('bed', 4, 1);
    expect(q('.draw-count').textContent).toBe('Add a ghost: a night needs one.');
    vi.advanceTimersByTime(1000);
    expect(cachedLevels()).toBe(before);
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(true);
    expect(q<HTMLButtonElement>('#share').disabled).toBe(true);
    draw('wisp', 4, 5);
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(true);
    settle();
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(false);
    expect(q<HTMLButtonElement>('#share').disabled).toBe(false);
    // The girl's page that leaves needs the window.
    pick('girl', '1');
    expect(q('.draw-count').textContent).toBe('Her page leaves for the window: draw the window.');
    expect(q('.page-pick[data-kind="girl"] .page-note').textContent).toBe('Draw the window she walks to.');
  });

  it('E4.1: Play it opens the drawn night at #/drawn/<code>', () => {
    open();
    draw('bed', 4, 1);
    draw('wisp', 4, 5);
    q('#play-it').click();
    expect(routes).toEqual([]);
    settle();
    q('#play-it').click();
    expect(routes).toHaveLength(1);
    const route = routes[0]!;
    expect(route.screen).toBe('drawn');
    expect(route.screen === 'drawn' && decodeDrawing(route.code).ok).toBe(true);
  });

  it('E4.5: Share shows the link in a field that can be selected, copies it, says so, and puts the drawing in the address bar', async () => {
    const written: string[] = [];
    Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => (written.push(t), Promise.resolve()) } });
    open();
    draw('bed', 4, 1);
    draw('wisp', 4, 5);
    settle();
    const code = encodeDrawing(put(put(emptyDrawing(8), 4, 1, 'bed'), 4, 5, 'wisp'));
    q('#share').click();
    await vi.advanceTimersByTimeAsync(0);
    const field = q<HTMLInputElement>('.draw-link-field');
    expect(q('.draw-link').hidden).toBe(false);
    expect(field.readOnly).toBe(true);
    expect(field.value).toMatch(new RegExp(`#/drawn/${code.replace('.', '\\.')}$`));
    expect(written).toEqual([field.value]);
    expect(q('.draw-whisper').textContent).toBe('Link copied.');
    expect(window.location.hash).toBe(editHash(code));
    // Without a clipboard the field is the way.
    Object.defineProperty(window.navigator, 'clipboard', { configurable: true, value: undefined });
    q('#share').click();
    expect(q('.draw-whisper').textContent).toBe('The link is in the field: select it and copy.');
  });

  it('E5.4: #/draw opens a room with nothing but its walls; #/draw/<code> opens that drawing and counts it at once; a broken code opens a fresh room with a note', () => {
    open();
    expect(qa('.tile').every((t) => t.dataset.tile === '.')).toBe(true);
    const d = drawingOfLevel(LEVELS[4]!)!;
    open(encodeDrawing(d));
    expect(qa('.tile[data-tile="B"]')).toHaveLength(1);
    expect(qa('.tile')).toHaveLength(7 * 7);
    expect(q('.draw-count').textContent).toMatch(/setups survive/);
    expect(q<HTMLButtonElement>('#play-it').disabled).toBe(false);
    expect(qa('.page-pick').map((r) => r.dataset.kind)).toEqual(['girl', 'wisp']);
    expect(q<HTMLButtonElement>('[data-key="page-wisp"]').value).toBe('2');
    expect(q('.page-pick[data-kind="wisp"] .page-lines').children).toHaveLength(TEMPLATES.wisp[2]!.lines.length);
    open('v1.garbage');
    expect(q('.draw-whisper').textContent).toMatch(/^That link could not be read\. .* Here is a fresh room\.$/);
    expect(qa('.tile').every((t) => t.dataset.tile === '.')).toBe(true);
    open('');
    expect(q('.draw-whisper').textContent).toMatch(/could not be read/);
  });

  it('E1.3: a page is chosen for the girl and for each kind of ghost in the room, and ghosts of one kind share it', () => {
    open();
    expect(qa('.page-pick').map((r) => r.dataset.kind)).toEqual(['girl']);
    expect(q('.draw-pieces').textContent).toContain('Place a ghost in the room to choose its page.');
    draw('wisp', 2, 2);
    draw('wisp', 5, 2);
    draw('shade', 3, 4);
    expect(qa('.page-pick').map((r) => r.dataset.kind)).toEqual(['girl', 'wisp', 'shade']);
    expect(q('.page-pick[data-kind="wisp"] .page-kind').textContent).toContain('The wisps');
    expect(q('.page-pick[data-kind="wisp"] .page-note').textContent).toBe('All wisps read this page.');
    expect(qa('[data-key="page-wisp"] ~ [role="option"], [data-key="page-wisp"] ~ .hk-slip [role="option"]').map((o) => o.textContent)).toEqual(TEMPLATES.wisp.map((t) => t.name));
    pick('wisp', '3');
    expect(q('.page-pick[data-kind="wisp"] .page-lines').textContent).toContain('WHEN the clock has struck 3, THE wisp SHALL move toward the girl.');
    // A page of a kind with no ghost is gone with its last ghost.
    draw('floor', 3, 4);
    expect(qa('.page-pick').map((r) => r.dataset.kind)).toEqual(['girl', 'wisp']);
    expect(q<HTMLButtonElement>('[data-key="page-wisp"]').value).toBe('3');
  });

  it('E1.4: the player chooses how many bells, salt and candles with small controls: three in all, each at most three', () => {
    open();
    const item = (type: string, by: 'more' | 'less') => q<HTMLButtonElement>(`[data-key="item-${type}-${by}"]`);
    item('bell', 'more').click();
    item('bell', 'more').click();
    item('salt', 'more').click();
    expect(q('.draw-item[data-item="bell"]').getAttribute('aria-label')).toBe('2 bells');
    expect(q('.draw-item[data-item="salt"]').getAttribute('aria-label')).toBe('1 salt');
    expect(q('.draw-item[data-item="candle"]').getAttribute('aria-label')).toBe('no candles');
    expect(item('candle', 'more').disabled).toBe(true);
    item('bell', 'less').click();
    expect(item('candle', 'more').disabled).toBe(false);
  });

  it('E1.5: the player chooses cards from the five of the nights: three in all, the same card twice, and one taken away again', () => {
    open();
    const card = (i: number) => q<HTMLButtonElement>(`.draw-card-row .card[data-card="${i}"]`);
    card(0).click();
    card(0).click();
    card(2).click();
    expect(card(3).disabled).toBe(true);
    expect(card(0).getAttribute('aria-pressed')).toBe('true');
    expect(card(0).querySelector('.tag svg')).not.toBeNull();
    expect(q('[data-key="card-less-0"]').getAttribute('aria-label')).toMatch(/^Take away the card IF the bell is near/);
    q('[data-key="card-less-0"]').click();
    expect(card(3).disabled).toBe(false);
    expect(qa('.draw-card-row')).toHaveLength(5);
  });

  it('E6.4: the room is one tab stop, the arrow keys move over its tiles, Enter places the pen, and a tile names its place', () => {
    open();
    const stops = () => qa('.tile').filter((t) => t.tabIndex === 0);
    expect(stops()).toHaveLength(1);
    const start = stops()[0]!;
    start.focus();
    start.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const next = stops()[0]!;
    expect(stops()).toHaveLength(1);
    expect(Number(next.dataset.x)).toBe(Number(start.dataset.x) + 1);
    expect(document.activeElement).toBe(next);
    for (let i = 0; i < 12; i++) next.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(Number(stops()[0]!.dataset.y)).toBe(1);
    stops()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(Number(stops()[0]!.dataset.x)).toBe(1);
    stops()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(Number(stops()[0]!.dataset.x)).toBe(7);
    // The pens are buttons in reading order, one in hand.
    expect(qa('.pen').map((p) => p.getAttribute('aria-label'))).toEqual(['Wall', 'Floor', 'Bed', 'Window', 'Lit candle', 'Wisp', 'Shade', 'Snuffer']);
    expect(qa('.pen').filter((p) => p.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    pen('bed').click();
    expect(q('[role="status"]').textContent).toBe('Bed in hand.');
    stops()[0]!.click();
    expect(qa('.tile[data-tile="B"]')).toHaveLength(1);
  });

  it('E6.2: every icon-only control has an accessible name and a caption, and the screen is in the serif with no key: value label', () => {
    open();
    draw('wisp', 3, 3);
    const icons = qa('button.ink, button.pen, a.back');
    expect(icons.length).toBeGreaterThan(10);
    for (const b of icons) {
      expect((b.getAttribute('aria-label') ?? '').length, b.outerHTML.slice(0, 80)).toBeGreaterThan(0);
      expect(b.dataset.tip, b.getAttribute('aria-label')!).toBe(b.getAttribute('aria-label'));
      expect(b.querySelector('svg'), b.getAttribute('aria-label')!).not.toBeNull();
    }
    expect(qa('.tile svg, .pen svg, .ink svg').every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(true);
    // Visible words: no `key: value`, no `·`, no uppercase eyebrow.
    const visible = root.textContent ?? '';
    expect(visible).not.toMatch(/[A-Za-z]+: [A-Za-z0-9]/);
    expect(visible).not.toContain('\u00b7');
    // The primary object is Play it, and the only box button of the screen.
    expect(qa('.page-action').map((b) => b.textContent)).toEqual(['Play it']);
    expect(qa('.btn')).toHaveLength(0);
    expect(qa('.toggle')).toHaveLength(2);
  });

  it('E6.1: the editor styles keep to the Interface rules: ink for the secondary actions, numbers alone in monospace, no motion of their own', () => {
    open();
    const block = css.slice(css.indexOf('/* The editor (level-editor)'));
    expect(block).not.toMatch(/font-family:\s*var\(--font-mono\)/);
    expect(block).not.toMatch(/text-transform:\s*uppercase/);
    expect(block).not.toMatch(/letter-spacing/);
    expect(block).not.toMatch(/animation:/);
    expect(block).not.toMatch(/transition:/);
    expect(block).toMatch(/\.tile \{[^}]*min-width|\.tile \{ min-width: 44px/);
    expect(block).toContain('@media (max-width: 860px)');
    // Under reduced motion the one thing that moves, a pressed tile, stands still (the calm block is the one at the end of the sheet's rules).
    expect(css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))).toContain('.tile:active { transform: none; }');
    // The room scrolls inside its own box.
    expect(block).toMatch(/\.room-scroll \{[^}]*overflow: auto/);
    // The tools sit in the sticky dock on a phone: the dock is sticky below the desktop layout.
    expect(css).toMatch(/\.dock \{ position: sticky; bottom: 0/);
    expect(block).toMatch(/\.draw-dock \{ grid-area: dock; position: static/);
    expect(root.querySelector('.draw > .dock .pen')).not.toBeNull();
  });

  it('E6.5: under reduced motion nothing in the editor moves: it has no animation and no transition, and a pressed tile stands still', () => {
    const block = css.slice(css.indexOf('/* The editor (level-editor)'));
    expect(block).not.toMatch(/animation|transition|@keyframes/);
    expect(css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'))).toContain('.tile:active { transform: none; }');
  });

  it('E3.9: the editor keeps one drawn night in the cache of the solver, and nothing when it is closed', () => {
    open();
    const before = cachedLevels();
    draw('bed', 4, 1);
    draw('wisp', 4, 5);
    settle();
    expect(cachedLevels()).toBe(before + 1);
    draw('wall', 2, 2);
    settle();
    expect(cachedLevels()).toBe(before + 1);
    screen.destroy();
    expect(cachedLevels()).toBe(before);
  });

  it('E6.6: what the editor does reaches assistive technology through one polite live region', () => {
    open();
    const live = q('[role="status"]');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(qa('[aria-live]')).toHaveLength(1);
    draw('bed', 4, 1);
    draw('wisp', 4, 5);
    settle();
    expect(live.textContent).toMatch(/surviv.*targets hold/);
  });

  it('E4.5: the hash that the editor writes is not a new page: the router keeps the screen, and a hash that is not its own mounts the screen again', () => {
    let hash = '#/draw';
    const listeners: (() => void)[] = [];
    const host: RouterHost = {
      getHash: () => hash,
      setHash: (h) => {
        hash = h;
        listeners.forEach((l) => l());
      },
      onChange: (l) => (listeners.push(l), () => void 0),
    };
    rig = testServices();
    root.replaceChildren();
    const router = new Router(root, rig.services, { title: mountTitle, nights: mountTitle, night: mountTitle, ending: mountTitle, draw: mountEditor }, host);
    router.start();
    const grid = q('.room-grid');
    draw('bed', 4, 1);
    draw('wisp', 4, 5);
    settle();
    const code = encodeDrawing(put(put(emptyDrawing(8), 4, 1, 'bed'), 4, 5, 'wisp'));
    host.setHash(editHash(code));
    expect(q('.room-grid')).toBe(grid);
    expect(qa('.tile[data-tile="B"]')).toHaveLength(1);
    // Another code is another page: the editor opens it.
    host.setHash(editHash(encodeDrawing(put(put(emptyDrawing(7), 2, 1, 'bed'), 4, 4, 'shade'))));
    expect(q('.room-grid')).not.toBe(grid);
    expect(qa('.tile[data-tile="s"]')).toHaveLength(1);
    router.destroy();
  });
});
