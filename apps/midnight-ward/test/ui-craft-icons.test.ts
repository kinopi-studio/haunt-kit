// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS, NIGHT_1, NIGHT_3 } from '../src/levels';
import { levelSetups, minimumPieces, planOfSetup } from '../src/pieces';
import type { Plan } from '../src/plan';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { FINE, GLYPH, HATCH, STROKE, candles, glyph, pieceRow, tallyMarks, ticks } from '../src/screens/glyphs';
import { ICONS, SEAL_ICONS } from '../src/screens/icons';
import { musicButton, muteButton } from '../src/screens/dom';
import { testServices } from './fixtures/services';
import type { Screen } from '../src/app';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const css = read('apps/midnight-ward/src/styles.css');
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('ui-craft icons: one set, one weight', () => {
  const drawn = { ...GLYPH, ...SEAL_ICONS } as Record<string, string>;

  it('U11.1: every icon is inline SVG in currentColor, round-ended, on a 24 unit grid, and engraved: a thick contour and thinner lines (object-ui O6.1)', () => {
    expect(Object.keys(drawn).length).toBeGreaterThanOrEqual(20);
    for (const [name, svg] of Object.entries(drawn)) {
      expect(svg, name).toMatch(/^<svg viewBox="0 0 24 24"/);
      expect(svg, name).toContain('stroke="currentColor"');
      expect(svg, name).toContain('stroke-linecap="round"');
      expect(svg, name).toContain('stroke-linejoin="round"');
      expect(svg, name).toContain('fill="none"');
      // The contour is the thick line, and every icon has at least one thinner line: the set is not one even weight.
      const widths = [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
      expect(widths, name).toContain(STROKE);
      expect(Math.min(...widths), name).toBeLessThan(STROKE);
    }
    expect(STROKE).toBeGreaterThan(FINE);
    expect(FINE).toBeGreaterThan(HATCH);
    expect(glyph('<path d="M0 0"/>')).toContain(`stroke-width="${STROKE}"`);
  });

  it('U11.1: the pips are tiny candles and tally strokes, and the tally marks draw a thick stroke and a thin slash', () => {
    for (const svg of [candles(3, 1), ticks(2, 1), tallyMarks(7)]) expect(svg).toContain('stroke-width');
    const tally = [...tallyMarks(7).matchAll(/stroke-width="([\d.]+)"/g)].map((m) => m[1]);
    expect(new Set(tally).size).toBeGreaterThanOrEqual(2);
  });

  it('U11.1: no emoji, no icon font and no image file stands in for an icon anywhere in the screens', () => {
    const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    for (const file of ['glyphs.ts', 'icons.ts', 'dom.ts', 'play.ts', 'levels.ts', 'ending.ts', 'title.ts']) {
      const text = read(`apps/midnight-ward/src/screens/${file}`);
      expect(text.replace(/\u2713|\u2717|\u25D0|\u2039|\u203A|\u00D7|\u00AB|\u00BB/g, ''), file).not.toMatch(emoji);
      expect(text, file).not.toMatch(/\.(png|jpe?g|gif|webp|svg|woff2?)['"`]/);
    }
    expect(css).not.toMatch(/font-family:[^;]*(icon|awesome|material|symbols)/i);
    for (const svg of Object.values(ICONS)) expect(svg).toContain('<svg');
  });

  it('U11.2: every icon is decoration: aria-hidden, and not a tab stop', () => {
    for (const [name, svg] of Object.entries(drawn)) {
      expect(svg, name).toContain('aria-hidden="true"');
      expect(svg, name).toContain('focusable="false"');
    }
    for (const svg of [candles(3, 1), ticks(2, 1), tallyMarks(7), pieceRow(2)]) expect(svg).toContain('aria-hidden="true"');
  });

  it('U11.4: the hints are candles that differ by shape, not only by colour: a lit one has a flame and a filled body, an unlit one a bare stub', () => {
    const svg = candles(4, 3);
    expect(svg.match(/class="pip-mark on"/g)).toHaveLength(3);
    expect(svg.match(/class="pip-mark off"/g)).toHaveLength(1);
    expect(svg.match(/fill="currentColor"/g)).toHaveLength(6);
    // The svg itself is fill="none", and so is the body of the one unlit candle.
    expect(svg.match(/fill="none"/g)).toHaveLength(2);
    expect(candles(0, 0)).not.toContain('NaN');
  });

  it('U11.4: the pieces left in the tray are tally strokes: a solid stroke is a piece left, an outline struck through a piece placed', () => {
    const svg = ticks(3, 2);
    expect(svg.match(/class="pip-mark on"/g)).toHaveLength(2);
    expect(svg.match(/class="pip-mark off"/g)).toHaveLength(1);
    expect(svg.match(/fill="currentColor"/g)).toHaveLength(2);
    expect(svg.match(/<g class="pip-mark off"><path[^>]*\/><path/g)).toHaveLength(1);
    expect(ticks(0, 0)).not.toContain('NaN');
  });

  it('U11.4: tally marks are four strokes and a slash for five, and nothing for none', () => {
    expect(tallyMarks(0)).toBe('');
    expect(tallyMarks(3).match(/<path/g)).toHaveLength(3);
    expect(tallyMarks(5).match(/<path/g)).toHaveLength(5);
    expect(tallyMarks(12).match(/<path/g)).toHaveLength(12);
  });
});

describe('ui-craft icons: the caption', () => {
  it('U11.3: the caption is drawn from data-tip, so it is not part of the accessible name, and it is out of the layout', () => {
    const caption = rule('[data-tip]::after');
    expect(caption).toContain('content: attr(data-tip)');
    expect(rule('.toggle .caption, [data-tip]::after')).toMatch(/position: absolute/);
    expect(rule('.toggle .caption, [data-tip]::after')).toMatch(/pointer-events: none/);
  });

  it('U11.3: the caption is italic serif, ink on paper, and shows on hover and on keyboard focus only', () => {
    const shared = rule('.toggle .caption, [data-tip]::after');
    expect(shared).toContain('font-family: var(--font-rule)');
    expect(shared).toMatch(/font-style: italic/);
    expect(shared).toContain('color: var(--ink-paper)');
    expect(shared).toContain('background: var(--parch-wide-4)');
    expect(shared).toMatch(/opacity: 0/);
    expect(css).toContain('[data-tip]:focus-visible::after, .toggle:focus-visible .caption');
    expect(css).toContain('@media (hover: hover) { [data-tip]:hover::after');
  });

  it('U11.3: the caption can be put under a control, or lined up with its left or right edge, so that it stays inside the window', () => {
    for (const pos of ['down', 'start', 'end']) expect(css, pos).toContain(`[data-tip][data-tip-pos~="${pos}"]::after`);
  });

  it('U11.3: its fade is off under reduced motion', () => {
    const calm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).toContain('[data-tip]::after { transition: none; }');
  });

  it('U11.3: the captions of the toggles are the same paper caption, and their names do not change', () => {
    const rig = testServices();
    const sound = muteButton(document, rig.services).button;
    const music = musicButton(document, rig.services).button;
    for (const [button, name] of [[sound, 'Sound'], [music, 'Music']] as const) {
      expect(button.getAttribute('aria-label')).toBe(name);
      expect(button.querySelector('.caption')!.getAttribute('aria-hidden')).toBe('true');
    }
    expect(sound.querySelector('.caption')!.textContent).toBe('sound on');
  });
});

/** Puts a plan on the board of the play screen in `host` by tapping, the way a player does. */
function applyPlan(host: HTMLElement, plan: Plan, scene: { hitResult: unknown }): void {
  for (const piece of plan.items) {
    host.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
    scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  for (const [actor, list] of Object.entries(plan.lists)) {
    list.forEach((entry, at) => {
      if (entry.t !== 'card') return;
      host.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
      host.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
    });
  }
}

describe('ui-craft icons: seals, stamps, pieces and hints without words', () => {
  let host: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });
  const nights = (setup?: (p: ReturnType<typeof testServices>) => void) => {
    const rig = testServices();
    setup?.(rig);
    screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
    return rig;
  };

  it('U12.1: a seal is wax and a mark with no caption word: its text is the hidden name, such as Lean seal, earned', () => {
    nights((r) => r.services.progress.earnSeals('night1', ['survive', 'clean']));
    const folio = host.querySelectorAll('a.folio')[1]!;
    const seals = [...folio.querySelectorAll<HTMLElement>('.seal')];
    expect(seals.map((s) => s.textContent)).toEqual(['Survive seal, earned', 'Lean seal, not earned', 'Clean spec seal, earned']);
    expect(seals.map((s) => s.dataset.tip)).toEqual(['Survive seal, earned', 'Lean seal, not earned', 'Clean spec seal, earned']);
    for (const seal of seals) {
      expect(seal.querySelector('.wax')!.getAttribute('aria-hidden')).toBe('true');
      expect(seal.querySelector('.wax svg')).not.toBeNull();
      expect(seal.querySelector('.sr-only')).not.toBeNull();
    }
    expect(folio.querySelector('.seals')!.getAttribute('data-tip')).toBe('2 of 3 seals');
  });

  it('U12.1: the caption shows on hover, and on focus of the page (a folio) or of the row (the dawn and the ending, where the row is not inside a link)', () => {
    expect(css).toContain('.seals .seal[data-tip]::after, .seals[data-tip]::after { left: 0; translate: 0 0; }');
    expect(css).toContain('.folio:focus-visible .seals[data-tip]::after, .seals[data-tip]:focus-visible::after { opacity: 1; transform: none; }');
    nights();
    expect(host.querySelector('.folio .seals')!.hasAttribute('tabindex')).toBe(false);
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    screen = mountEnding(host, rig.services, () => {}, { screen: 'ending' });
    const rows = [...host.querySelectorAll<HTMLElement>('.idea .seals')];
    expect(rows).toHaveLength(6);
    for (const row of rows) expect(row.getAttribute('tabindex')).toBe('0');
    expect(css).toMatch(/\.folio:focus-visible, \.seals:focus-visible \{ outline: 2px solid var\(--amber\)/);
  });

  it('U12.2: a night cleared is a stamped wax tick and a night not cleared an empty dashed seal, and the words Cleared and Not yet cleared are in the page', () => {
    nights((r) => r.services.progress.markCleared('night1'));
    const stamps = [...host.querySelectorAll<HTMLElement>('.folio-stamp')];
    expect(stamps.map((s) => s.classList.contains('empty'))).toEqual([true, false, true, true, true, true]);
    expect(stamps[1]!.querySelector('svg.wax-art path[fill="#7a4a14"]')).not.toBeNull();
    expect(stamps[0]!.querySelector('svg.wax-art')).not.toBeNull();
    expect(stamps[0]!.querySelector('path[fill="#7a4a14"]')).toBeNull();
    expect(rule('.folio-stamp.empty')).not.toMatch(/border/);
    expect([...host.querySelectorAll('.folio-state')].map((s) => s.textContent)).toEqual(['Not yet cleared', 'Cleared', 'Not yet cleared', 'Not yet cleared', 'Not yet cleared', 'Not yet cleared']);
    for (const state of host.querySelectorAll('.folio-state')) expect(state.classList.contains('sr-only')).toBe(true);
  });

  it('U12.2: the small label Before of the prologue is not drawn, and its row stays so that the numerals line up', () => {
    nights();
    const labels = [...host.querySelectorAll<HTMLElement>('.folio-label')];
    expect(labels.map((l) => l.classList.contains('unseen'))).toEqual([true, false, false, false, false, false]);
    expect(labels[1]!.textContent).toBe('Night');
    expect(rule('.folio-label.unseen')).toContain('visibility: hidden');
  });

  it('U12.3: the fewest pieces are that many small piece icons in one element named fewest pieces: N, with the caption as few as N pieces', () => {
    nights();
    const rows = [...host.querySelectorAll<HTMLElement>('.folio-pieces')];
    expect(rows).toHaveLength(LEVELS.length);
    rows.forEach((row, i) => {
      const n = minimumPieces(LEVELS[i]!);
      expect(row.getAttribute('role')).toBe('img');
      expect(row.getAttribute('aria-label')).toBe(`fewest pieces: ${n}`);
      expect(row.dataset.tip).toBe(`as few as ${n} ${n === 1 ? 'piece' : 'pieces'}`);
      expect(row.querySelectorAll('.piece svg')).toHaveLength(n);
      expect(row.textContent).toBe('');
    });
  });

  it('U12.4: a night that was hinted shows a small ghost named hinted, with the caption hinted, and the others show none', () => {
    nights((r) => r.services.progress.markHinted('night2'));
    const ghosts = [...host.querySelectorAll<HTMLElement>('.folio-hinted')];
    expect(ghosts).toHaveLength(1);
    expect(ghosts[0]!.closest('a')!.getAttribute('href')).toBe('#/night/night2');
    expect(ghosts[0]!.getAttribute('aria-label')).toBe('hinted');
    expect(ghosts[0]!.dataset.tip).toBe('hinted');
    expect(ghosts[0]!.querySelector('svg')).not.toBeNull();
    expect(ghosts[0]!.textContent).toBe('');
  });

  it('U12.5: in the dawn the reason a seal was missed stays a sentence, led by the dashed seal, with the words Lean seal missed. for assistive technology', () => {
    vi.useFakeTimers();
    const rig = testServices();
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: 'night3' });
    const scene = rig.scenes.at(-1)!;
    const minimum = minimumPieces(NIGHT_3);
    const setup = levelSetups(NIGHT_3).setups.find((s) => s.pieces > minimum)!;
    const plan = planOfSetup(NIGHT_3, setup);
    applyPlan(host, plan, scene);
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const missed = [...host.querySelectorAll<HTMLElement>('.verdict .seal-missed')];
    expect(missed.length).toBeGreaterThan(0);
    for (const line of missed) {
      expect(line.querySelector('.seal-word svg')).not.toBeNull();
      expect(line.querySelector('.sr-only')!.textContent).toMatch(/ seal missed\. $/);
      expect(line.querySelector('.seal-word')!.textContent).toBe('');
      expect(line.textContent!.length).toBeGreaterThan(30);
    }
    expect(missed.map((l) => l.dataset.seal)).toContain('lean');
    const pieces = host.querySelector('.verdict .pieces')!;
    expect(pieces.getAttribute('aria-label')).toBe(`fewest pieces: ${minimum}`);
    expect(pieces.querySelectorAll('.piece')).toHaveLength(minimum);
    expect(host.querySelector('.verdict .seals')!.getAttribute('tabindex')).toBe('0');
  });

  it('U12.6: the ending shows no number before an idea, and its seals have no caption words', () => {
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    rig.services.progress.earnSeals('night4', ['survive']);
    screen = mountEnding(host, rig.services, () => {}, { screen: 'ending' });
    expect(host.querySelector('.idea-no')).toBeNull();
    const head = host.querySelector('.idea-head')!;
    expect([...head.children].map((c) => c.tagName)).toEqual(['H3', 'SPAN']);
    expect(head.querySelector('.idea-night')!.textContent).toBe('Prologue');
    const last = host.querySelector('.idea[data-level="night4"]')!;
    expect([...last.querySelectorAll('.seal')].map((s) => s.textContent)).toEqual(['Survive seal, earned', 'Lean seal, not earned', 'Clean spec seal, not earned']);
    expect(css).not.toMatch(/\.idea-no/);
  });
});

describe('ui-craft icons: the bar, the clock, the tray and the cards', () => {
  let host: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });
  const play = (id = 'night1') => {
    const rig = testServices();
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
    return { rig, scene: rig.scenes.at(-1)! };
  };

  it('U13.1: the back links are an arrow and no word, named Back to the title and Back to the nights, with a caption under them', () => {
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    const cases: [string, ReturnType<typeof mountLevels>, string][] = [];
    for (const [mount, route, name, href] of [
      [mountLevels, { screen: 'nights' }, 'Back to the title', '#/'],
      [mountEnding, { screen: 'ending' }, 'Back to the nights', '#/nights'],
      [mountPlay, { screen: 'night', id: 'night1' }, 'Back to the nights', '#/nights'],
    ] as const) {
      document.body.innerHTML = '<div id="app"></div>';
      host = document.getElementById('app')!;
      const instance = mount(host, rig.services, () => {}, route as never);
      cases.push([name, instance, href]);
      const back = host.querySelector<HTMLAnchorElement>('a.back')!;
      expect(back.textContent, name).toBe('');
      expect(back.querySelector('svg'), name).not.toBeNull();
      expect(back.getAttribute('aria-label'), name).toBe(name);
      expect(back.dataset.tip, name).toBe(name);
      expect(back.dataset.tipPos, name).toBe('down start');
      expect(back.getAttribute('href'), name).toBe(href);
      expect(back.className, name).toBe('ink back');
    }
    for (const [, instance] of cases) instance.destroy();
  });

  it('U13.2: the tutorial slip folds away with a cross and comes back with the slip icon, each named in words', () => {
    play();
    const fold = host.querySelector<HTMLButtonElement>('#coach-hide')!;
    const show = host.querySelector<HTMLButtonElement>('#coach-toggle')!;
    expect(fold.getAttribute('aria-label')).toBe('Fold away the tutorial');
    expect(fold.dataset.tip).toBe('Fold away the tutorial');
    expect(show.getAttribute('aria-label')).toBe('Show tutorial');
    expect(show.dataset.tip).toBe('Show tutorial');
    expect(fold.title).toBe('');
    for (const button of [fold, show]) {
      expect(button.textContent).toBe('');
      expect(button.querySelector('svg')).not.toBeNull();
    }
  });

  it('U13.3: the clock has no word Bell before its twelve bells; a bell that has rung is solid and one that has not is an outline', () => {
    play();
    expect(host.querySelector('.clock-label')).toBeNull();
    expect(host.querySelectorAll('.clock .pip')).toHaveLength(12);
    // The goal line (F1.1) is written before the bells; it is a sentence, not a caption on the track (`Bell`).
    expect([...host.querySelector('.clock')!.children].slice(0, 2).map((e) => e.className)).toEqual(['goal', 'pips']);
    expect(rule('.pip svg')).toContain('fill: none');
    expect(rule('.pip.on svg')).toContain('fill: var(--amber)');
  });

  it('U13.3: the state is hidden text, and a picture only where it adds something: no icon while planning or during the night', () => {
    play();
    const icon = host.querySelector<HTMLElement>('.clock-icon')!;
    const state = host.querySelector('.clock-state')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.innerHTML).toBe('');
    expect(state.textContent).toBe('Planning');
    expect(state.classList.contains('sr-only')).toBe(true);
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(1500);
    expect(state.textContent).toMatch(/^Bell \d of 12$/);
    expect(icon.innerHTML).toBe('');
    expect(icon.dataset.tip).toBeUndefined();
  });

  it('U13.3: when she is caught the bell she was caught at is crossed through and carries the caption Caught at bell N, and the words are hidden text', () => {
    play();
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const state = host.querySelector('.clock-state')!;
    expect(state.textContent).toMatch(/^Caught at bell \d+$/);
    const struck = [...host.querySelectorAll<HTMLElement>('.pip.struck')];
    expect(struck).toHaveLength(1);
    expect(struck[0]!.classList.contains('on')).toBe(true);
    expect(struck[0]!.dataset.tip).toBe(state.textContent);
    expect(host.querySelectorAll('.pip[data-tip]')).toHaveLength(1);
    expect(host.querySelector('.clock-icon')!.innerHTML).toBe('');
    expect(rule('.pip.struck::after')).toContain('transform: rotate(38deg)');
  });

  it('U13.3: at dawn the sunrise ends the track, with the caption Dawn, and says Dawn in hidden text', () => {
    const { scene } = play();
    const setup = levelSetups(NIGHT_1).setups[0]!;
    applyPlan(host, planOfSetup(NIGHT_1, setup), scene);
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const icon = host.querySelector<HTMLElement>('.clock-icon')!;
    expect(icon.classList.contains('won')).toBe(true);
    expect(icon.dataset.tip).toBe('Dawn');
    expect(host.querySelector('.clock-state')!.textContent).toBe('Dawn');
    expect(host.querySelector('.pip.struck')).toBeNull();
    expect(icon.querySelector('svg')).not.toBeNull();
    expect(host.querySelectorAll('.pip[data-tip]')).toHaveLength(0);
  });

  it('U13.4: an item is its picture and pips and no word: its name says what and how many, and it differs by shape when placed', () => {
    const { scene } = play();
    const bell = host.querySelector<HTMLButtonElement>('[data-tool="bell"]')!;
    expect(bell.textContent).toBe('');
    expect(bell.getAttribute('aria-label')).toBe('Bell, 1 left');
    expect(bell.dataset.tip).toBe('Bell, 1 left');
    expect(bell.querySelector('.count')!.getAttribute('aria-hidden')).toBe('true');
    expect(bell.querySelectorAll('.count .pip-mark.on')).toHaveLength(1);
    expect(bell.querySelectorAll('.count .pip-mark.off')).toHaveLength(0);
    bell.click();
    scene.hitResult = { tile: { x: 4, y: 3 }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const after = host.querySelector<HTMLButtonElement>('[data-tool="bell"]')!;
    expect(after.getAttribute('aria-label')).toBe('Bell, 0 left');
    expect(after.disabled).toBe(true);
    expect(after.querySelectorAll('.count .pip-mark.on')).toHaveLength(0);
    expect(after.querySelectorAll('.count .pip-mark.off')).toHaveLength(1);
  });

  it('U13.4: the other items are named the same way', () => {
    play('prologue');
    expect(host.querySelector('[data-tool="salt"]')!.getAttribute('aria-label')).toBe('Salt, 1 left');
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    play('night3');
    expect(host.querySelector('[data-tool="candle"]')!.getAttribute('aria-label')).toBe('Candle, 1 left');
  });

  it('U13.5: a card in a spec carries a tick named in a spec, and the line of words under the tray is gone: it is said once to assistive technology', () => {
    play();
    expect(host.querySelector('.tray-note')).toBeNull();
    const how = host.querySelector<HTMLElement>('#how-to-place')!;
    expect(how.classList.contains('sr-only')).toBe(true);
    expect(how.textContent).toBe('tap a card, then choose a line');
    for (const card of host.querySelectorAll('.card')) expect(card.getAttribute('aria-describedby')).toBe('how-to-place');
    host.querySelector<HTMLButtonElement>('.card')!.click();
    host.querySelector<HTMLButtonElement>('.hk-slot')!.click();
    const used = host.querySelector('.card.used .tag')!;
    expect(used.getAttribute('aria-label')).toBe('in a spec');
    expect(used.querySelector('svg')).not.toBeNull();
    expect(used.textContent).toBe('');
    // A level with no card has nothing to explain.
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    play('prologue');
    expect(host.querySelector('#how-to-place')).toBeNull();
  });
});

describe('ui-craft icons: the dock, the hint, the replay bar, the book, the diary and the dawn', () => {
  let host: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });
  const play = (id = 'night1', options: { journal?: boolean } = {}) => {
    const rig = testServices(options);
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
    return { rig, scene: rig.scenes.at(-1)! };
  };

  it('U13.6: Clear board is a broom and Back to planning a pencil, each named in words with a caption, and each still does what it did', () => {
    const { scene } = play();
    const clear = host.querySelector<HTMLButtonElement>('#clear')!;
    const back = host.querySelector<HTMLButtonElement>('#back-to-plan')!;
    for (const [button, name] of [[clear, 'Clear board'], [back, 'Back to planning']] as const) {
      expect(button.textContent).toBe('');
      expect(button.querySelector('svg')).not.toBeNull();
      expect(button.getAttribute('aria-label')).toBe(name);
      expect(button.dataset.tip).toBe(name);
    }
    host.querySelector<HTMLElement>('[data-tool="bell"]')!.click();
    scene.hitResult = { tile: { x: 4, y: 3 }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.querySelector('[data-tool="bell"]')!.getAttribute('aria-label')).toBe('Bell, 0 left');
    clear.click();
    expect(host.querySelector('[data-tool="bell"]')!.getAttribute('aria-label')).toBe('Bell, 1 left');
  });

  it('U13.6: Ask the ghost is the ghost with a question and three pips for the hints given, named in words in every state', () => {
    play('night2');
    const ask = host.querySelector<HTMLButtonElement>('#ask')!;
    expect(ask.textContent).toBe('');
    expect(ask.getAttribute('aria-label')).toBe('Ask the ghost');
    expect(ask.querySelectorAll('.pip-mark.on')).toHaveLength(0);
    expect(ask.querySelectorAll('.pip-mark.off')).toHaveLength(3);
    ask.click();
    expect(ask.getAttribute('aria-label')).toBe('Ask the ghost again, 1 of 3 hints given');
    expect(ask.dataset.tip).toBe(ask.getAttribute('aria-label'));
    expect(ask.querySelectorAll('.pip-mark.on')).toHaveLength(1);
    ask.click();
    ask.click();
    expect(ask.getAttribute('aria-label')).toBe('No more hints');
    expect(ask.disabled).toBe(true);
    expect(ask.querySelectorAll('.pip-mark.on')).toHaveLength(3);
  });

  it('U13.6: Ring midnight keeps its words: they are on the paper label of the brass bell, so the bell is not read as the bell item of the tray', () => {
    play();
    const ring = host.querySelector('#ring')!;
    expect(ring.textContent).toBe('Ring midnight');
    expect(ring.className).toBe('bell-object');
    expect(ring.querySelector('.bell-label')!.textContent).toBe('Ring midnight');
    expect(ring.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('U13.7: the heading of a hint is the ghost and a pip for each hint given, named Hint 2 of 3, and the hint\'s own words stay', () => {
    play('night2');
    host.querySelector<HTMLElement>('#ask')!.click();
    host.querySelector<HTMLElement>('#ask')!.click();
    const tag = host.querySelector('.hint .tag')!;
    expect(tag.getAttribute('role')).toBe('img');
    expect(tag.getAttribute('aria-label')).toBe('Hint 2 of 3');
    expect(tag.textContent).toBe('');
    expect(tag.querySelectorAll('.pip-mark.on')).toHaveLength(2);
    expect(tag.querySelectorAll('.pip-mark.off')).toHaveLength(1);
    expect(host.querySelector('.hint .text')!.textContent!.length).toBeGreaterThan(20);
  });

  it('U13.8: the dawn flash over the board is a large sunrise and no word, and it is still hidden from assistive technology', () => {
    play();
    const dawn = host.querySelector('.dawn-card')!;
    expect(dawn.textContent).toBe('');
    expect(dawn.querySelector('svg')).not.toBeNull();
    expect(dawn.getAttribute('aria-hidden')).toBe('true');
    expect(css).toMatch(/\.dawn-card svg \* \{ vector-effect: non-scaling-stroke; stroke-width: 3px; \}/);
  });

  it('U14.2: the replay controls of Midnight Ward are icons named Go to the start, Step back, Play, Pause, Replay, Step forward and Go to the end', () => {
    play();
    host.querySelector<HTMLElement>('#ring')!.click();
    const names = (): (string | null)[] => ['.hk-start', '.hk-back', '.hk-play', '.hk-step', '.hk-end'].map((s) => host.querySelector(s)!.getAttribute('aria-label'));
    expect(names()).toEqual(['Go to the start', 'Step back', 'Pause', 'Step forward', 'Go to the end']);
    for (const s of ['.hk-start', '.hk-back', '.hk-play', '.hk-step', '.hk-end']) {
      expect(host.querySelector(s)!.textContent, s).toBe('');
      expect(host.querySelector(`${s} svg`), s).not.toBeNull();
      expect((host.querySelector(s) as HTMLElement).dataset.tip, s).toBe(host.querySelector(s)!.getAttribute('aria-label'));
    }
    host.querySelector<HTMLElement>('.hk-play')!.click();
    expect(host.querySelector('.hk-play')!.getAttribute('aria-label')).toBe('Play');
    vi.advanceTimersByTime(30000);
    host.querySelector<HTMLElement>('.hk-end')!.click();
    expect(host.querySelector('.hk-play')!.getAttribute('aria-label')).toBe('Replay');
  });

  it('U14.2: the position is read and not drawn, and the speed is the number', () => {
    play();
    host.querySelector<HTMLElement>('#ring')!.click();
    const position = host.querySelector('.hk-position')!;
    expect(position.textContent).toMatch(/^Bell \d+ of \d+$/);
    expect(position.classList.contains('hk-sr')).toBe(true);
    expect(host.querySelector('.hk-speed')!.textContent).toBe('\u00D71');
    expect(rule('.dock .hk-replay .hk-speed')).toContain('font-family: var(--font-mono)');
    expect(css).not.toContain('.dock .hk-position');
  });

  it('U14.3: the open line of a spec page is an ink caret with `insert here` (F5.2), the remove control of a card a cross, and the page badge is read and not drawn', () => {
    play();
    host.querySelector<HTMLElement>('.card')!.click();
    const slots = [...host.querySelectorAll<HTMLElement>('.hk-slot')];
    expect(slots.length).toBeGreaterThan(2);
    for (const slot of slots) {
      expect(slot.textContent).toBe('insert here');
      expect(slot.querySelector('svg')).not.toBeNull();
      expect(slot.getAttribute('aria-label')).toMatch(/^Insert at line \d+$/);
    }
    slots[0]!.click();
    const remove = host.querySelector<HTMLElement>('.hk-rm')!;
    expect(remove.textContent).toBe('');
    expect(remove.querySelector('svg')).not.toBeNull();
    expect(remove.getAttribute('aria-label')).toMatch(/^Remove the card on line \d+$/);
    expect(remove.dataset.tip).toBe(remove.getAttribute('aria-label'));
    const badge = host.querySelector('.hk-spec .hk-badge')!;
    expect(badge.textContent).toBe('her spec');
    expect(css).toMatch(/\.play \.hk-badge \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\)/);
  });

  it('U14.3: a line that fired shows tally marks named fired N times, and none before it fires', () => {
    play();
    expect(host.querySelector('.hk-tally')!.getAttribute('aria-label')).toBeNull();
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(700 * 3);
    const fired = [...host.querySelectorAll<HTMLElement>('.hk-tally')].filter((t) => t.hasAttribute('aria-label'));
    expect(fired.length).toBeGreaterThan(0);
    for (const tally of fired) {
      expect(tally.textContent).toBe('');
      expect(tally.getAttribute('aria-label')).toMatch(/^fired \d+ times?$/);
      expect(tally.querySelector('svg.tally-row')).not.toBeNull();
    }
  });

  it('U14.4: the cue that the book has more pages is a chevron and no word', () => {
    const at = css.indexOf('.side .book[data-more="true"]::after {');
    expect(at).toBeGreaterThan(-1);
    const cue = css.slice(at, css.indexOf('}', at));
    expect(cue).toMatch(/content: url\("data:image\/svg\+xml/);
    expect(cue).toContain("stroke-width='1.8'");
    expect(cue.slice(cue.indexOf('content:'), cue.indexOf(';', cue.indexOf('content:')))).not.toMatch(/more/);
  });

  it('U15.1: the Skip of the diary is a cross named Skip with a caption, and it turns the page as before', () => {
    play('night1', { journal: true });
    const skip = host.querySelector<HTMLButtonElement>('.journal-skip')!;
    expect(skip.textContent).toBe('');
    expect(skip.querySelector('svg')).not.toBeNull();
    expect(skip.getAttribute('aria-label')).toBe('Skip');
    expect(skip.dataset.tip).toBe('Skip');
    expect(host.querySelector('.journal-turn')!.textContent).toBe('Turn the page');
    expect(host.querySelector('.journal-label')!.textContent).toBe('Her diary, Night I');
    skip.click();
    expect(host.querySelector('.journal')).toBeNull();
  });
});

// ---- U16.1: what stays a word, and what must not come back ----

/** The words a reader can see: text nodes that are not hidden (`aria-hidden`, `hidden`, visually hidden text, the page badge, a hidden label). */
function visibleWords(root: Element, apart = ''): string[] {
  const hiddenBy = `[aria-hidden="true"], [hidden], .sr-only, .hk-sr, .hk-badge, .unseen${apart ? `, ${apart}` : ''}`;
  const words: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const text = node.textContent!.replace(/\s+/g, ' ').trim();
      if (text && !node.parentElement!.closest(hiddenBy)) words.push(text);
    } else for (const child of node.childNodes) walk(child);
  };
  walk(root);
  return words;
}

/** Labels that an icon says now. A visible text that is exactly one of them, or has the shape of one, has come back. */
const REMOVED_EXACT = [
  'Survive', 'Lean', 'Clean spec', 'Cleared', 'Not yet cleared', '\u2713 Cleared', 'Before', 'hinted', 'Bell', 'Planning', 'Dawn', 'Skip',
  'Show tutorial', 'Clear board', 'Back to planning', 'Ask the ghost', 'No more hints', 'Replay', 'Play', 'Pause', 'Nights', 'Title', 'her spec', 'its spec',
  'in a spec', 'more', 'tap a card, then choose a line', 'now choose a line', '\u00D7', '\u00AB', '\u2039', '\u203A', '\u00BB', '\u2039 Title', '\u2039 Nights', '\u2039 The nights',
];
const REMOVED_SHAPE = [/^\d+ left$/, /^as few as \d/, /^Bell \d+ of \d+$/, /^\u00D7\d+$/, /^Hint \d of 3$/, /^Caught at bell/, /^(Survive|Lean|Clean spec) missed/, /^Insert at line/, /^Ask the ghost again/, /^fewest pieces/];

describe('ui-craft icons: a label that a picture says does not come back', () => {
  let host: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });

  const check = (name: string, extra: string[] = []): string[] => {
    // The speed of the replay (`×1`) is a number, one of the words that stay (U1.1); it is checked apart.
    const words = visibleWords(host, '.hk-speed');
    for (const word of words) {
      expect(REMOVED_EXACT.filter((w) => !extra.includes(w)), `${name}: "${word}" is a label an icon says`).not.toContain(word);
      for (const shape of REMOVED_SHAPE) expect(word, `${name}: "${word}" is a label an icon says`).not.toMatch(shape);
    }
    return words;
  };
  const progress = (rig: ReturnType<typeof testServices>): void => {
    for (const id of ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']) rig.services.progress.markCleared(id);
    rig.services.progress.earnSeals('night1', ['survive', 'clean']);
    rig.services.progress.markHinted('night2');
  };
  const open = (id: string, rig = testServices()) => {
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
    return { rig, scene: rig.scenes.at(-1)! };
  };

  it('U16.1: the title keeps its menu, its tagline, its blurb and its credit as words', () => {
    const rig = testServices();
    progress(rig);
    screen = mountTitle(host, rig.services, () => {}, { screen: 'title' });
    const words = visibleWords(host);
    for (const kept of ['Midnight Ward', 'A ghost that obeys its spec.', 'Begin', 'Continue', 'The nights', 'A Haunt Kit game']) expect(words, kept).toContain(kept);
    // Only the menu word `The nights` is allowed here: it is a way in, not a back link.
    check('title', ['The nights']);
  });

  it('U16.1: the level select keeps its heading, the names and the lessons, and says its seals, states, pieces and hints without a word', () => {
    const rig = testServices();
    progress(rig);
    screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
    const words = check('level select');
    for (const kept of ['Choose a night', 'Prologue', 'Night', 'Rule order', 'Boundaries', 'Side effects']) expect(words, kept).toContain(kept);
    expect(words.filter((w) => w === 'Before')).toHaveLength(0);
  });

  it('U16.1: the play screen while planning keeps the name of the night, its lesson, the rule text, the tutorial and Ring midnight', () => {
    open('night1');
    const words = check('planning');
    for (const kept of ['Night I', 'Rule order', 'Ring midnight']) expect(words, kept).toContain(kept);
    expect(words.some((w) => /^IF the bell is near, THEN THE ghost SHALL stay still\.$/.test(w))).toBe(true);
    expect(words.some((w) => /Both wisps always move toward the girl/.test(w))).toBe(true);
    expect(words.some((w) => /^The girl$|^Wisp I$/.test(w))).toBe(true);
  });

  it('U16.1: the hint keeps its words, and the replay, the loss and the dawn keep their explanations and their primary actions', () => {
    const { scene } = open('night2');
    host.querySelector<HTMLElement>('#ask')!.click();
    expect(check('hint').some((w) => w.length > 25 && !/SHALL/.test(w))).toBe(true);
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    open('night1');
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(1500);
    check('replay');
    vi.advanceTimersByTime(20000);
    const loss = check('loss');
    expect(loss).toContain('She is gone.');
    expect(loss).toContain('Try again');
    expect(loss.some((w) => /^Bell \d+\. /.test(w))).toBe(true);
    void scene;
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    const won = open('night3');
    const minimum = minimumPieces(NIGHT_3);
    applyPlan(host, planOfSetup(NIGHT_3, levelSetups(NIGHT_3).setups.find((s) => s.pieces > minimum)!), won.scene);
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const dawn = check('dawn');
    expect(dawn).toContain('Dawn. She is still asleep.');
    expect(dawn.some((w) => /possible setups survive this night/.test(w))).toBe(true);
    // The reason a seal was missed stays a sentence (U12.5).
    expect(dawn.some((w) => /^You used \d+ pieces; \d+ is possible\.$/.test(w))).toBe(true);
    expect(dawn.some((w) => /^Go to |^Read the last page$/.test(w))).toBe(true);
  });

  it('U16.1: the diary keeps its title, its lines and Turn the page, and the ending keeps its heading, its ideas and its two ways on', () => {
    const rig = testServices({ journal: true });
    open('night3', rig);
    const diary = check('diary');
    for (const kept of ['Her diary, Night III', 'Turn the page']) expect(diary, kept).toContain(kept);
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
    const end = testServices();
    progress(end);
    screen = mountEnding(host, end.services, () => {}, { screen: 'ending' });
    const words = check('ending');
    for (const kept of ['Dawn, and the nights after', 'Now check a real haunted house', 'Read the code on GitHub', 'Prologue']) expect(words, kept).toContain(kept);
    expect(words.filter((w) => /^\d$/.test(w))).toEqual([]);
  });

  it('U16.1: every label that stays is listed in the design with the reason, and every label that went is listed with its icon', () => {
    const design = read('.kiro/specs/ui-craft/design.md');
    const audit = design.slice(design.indexOf('### Label audit'));
    for (const removed of ['Survive', 'Cleared', 'as few as 3 pieces', 'hinted', 'Show tutorial', 'Ask the ghost', 'Bell 1 left', 'Planning', 'Skip']) expect(audit, removed).toContain(removed);
    for (const kept of ['Ring midnight', 'Try again', 'Go to Night III', 'Turn the page', 'Now check a real haunted house', 'Her diary, Night III', 'Begin']) expect(audit, kept).toContain(kept);
    expect(audit.match(/\| R[:|]/g)?.length ?? 0).toBeGreaterThan(10);
    expect(audit.match(/\| K[:|]/g)?.length ?? 0).toBeGreaterThan(8);
  });
});

describe('ui-craft icons: the evidence', () => {
  it('U16.2: the design records three looks at the screenshots with the two questions, and what each found and fixed', () => {
    const design = read('.kiro/specs/ui-craft/design.md');
    const review = design.slice(design.indexOf('### Screenshot review'));
    expect(review).toContain('is any text label still saying what an icon already says');
    expect(review).toContain('is any icon unclear without its caption');
    for (const pass of ['Pass 1', 'Pass 2', 'Pass 3']) expect(review, pass).toContain(`**${pass}.**`);
    expect(review).toContain('Fixed');
  });

  it('U16.2: the screenshots of Midnight Ward exist at the three sizes, the manifest was made on a clean tree with no problem, and the checks that guard the fit are in the script', () => {
    const manifest = JSON.parse(read('docs/screenshots/manifest.json')) as { dirty: boolean; problems: number; files: string[]; viewports: string[] };
    expect(manifest.viewports).toEqual(['1920x1080', '1280x720', '375x812']);
    expect([manifest.dirty, manifest.problems]).toEqual([false, 0]);
    for (const size of manifest.viewports) {
      for (const name of ['night1-plan', 'night1-replay', 'night1-loss', 'journal-night3', 'ending']) expect(manifest.files, `${name} ${size}`).toContain(`midnight-ward-${name}-${size}.png`);
    }
    for (const size of ['1920x1080', '1280x720']) {
      for (const name of ['title', 'nights', 'nights-progress', 'night1-win', 'night2-dawn', 'night2-hint', 'night3-plan']) expect(manifest.files, `${name} ${size}`).toContain(`midnight-ward-${name}-${size}.png`);
    }
    const script = read('scripts/screenshots.mjs');
    for (const check of ['sealsClear', 'mustBeVisible', 'noPageScroll', 'frameHugsCanvas', 'folio-stamp', 'width: 375, height: 812', 'width: 1280, height: 720', 'width: 1920, height: 1080']) expect(script, check).toContain(check);
  });
});
