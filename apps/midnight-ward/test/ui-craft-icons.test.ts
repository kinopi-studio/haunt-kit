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
import { GLYPH, STROKE, glyph, pieceRow, pips, tallyMarks } from '../src/screens/glyphs';
import { ICONS, SEAL_ICONS, SEAL_MARK } from '../src/screens/icons';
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

  it('U11.1: every icon is inline SVG in currentColor with the one line weight, round ends and joins, on a 24 unit grid', () => {
    expect(Object.keys(drawn).length).toBeGreaterThanOrEqual(20);
    for (const [name, svg] of Object.entries(drawn)) {
      expect(svg, name).toMatch(/^<svg viewBox="0 0 24 24"/);
      expect(svg, name).toContain('stroke="currentColor"');
      expect(svg, name).toContain(`stroke-width="${STROKE}"`);
      expect(svg, name).toContain('stroke-linecap="round"');
      expect(svg, name).toContain('stroke-linejoin="round"');
      expect(svg, name).toContain('fill="none"');
      // Only one weight in the whole set: no other stroke-width inside an icon.
      expect([...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => m[1]), name).toEqual([String(STROKE)]);
    }
    expect(glyph('<path d="M0 0"/>')).toContain(`stroke-width="${STROKE}"`);
  });

  it('U11.1: the pips and the tally marks draw a 1.5 px line, which is what the set shows at 20 px', () => {
    expect(STROKE * (20 / 24)).toBeCloseTo(1.5, 5);
    for (const svg of [pips(3, 1), tallyMarks(7)]) expect([...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => m[1]).every((w) => w === '1.5')).toBe(true);
  });

  it('U11.1: no emoji, no icon font and no image file stands in for an icon anywhere in the screens', () => {
    const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    for (const file of ['glyphs.ts', 'icons.ts', 'dom.ts', 'play.ts', 'levels.ts', 'ending.ts', 'title.ts']) {
      const text = read(`apps/midnight-ward/src/screens/${file}`);
      expect(text.replace(/\u2713|\u2717|\u25D0|\u2039|\u203A|\u00D7|\u00AB|\u00BB/g, ''), file).not.toMatch(emoji);
      expect(text, file).not.toMatch(/\.(png|jpe?g|gif|webp|svg|woff2?)['"`]/);
    }
    expect(css).not.toMatch(/font-family:[^;]*(icon|awesome|material|symbols)/i);
    for (const svg of [...Object.values(ICONS), SEAL_MARK]) expect(svg).toContain('<svg');
  });

  it('U11.2: every icon is decoration: aria-hidden, and not a tab stop', () => {
    for (const [name, svg] of Object.entries(drawn)) {
      expect(svg, name).toContain('aria-hidden="true"');
      expect(svg, name).toContain('focusable="false"');
    }
    for (const svg of [pips(3, 1), tallyMarks(7), pieceRow(2)]) expect(svg).toContain('aria-hidden="true"');
  });

  it('U11.4: pips differ by shape, not only by colour: a solid circle is there, an outline is not', () => {
    const svg = pips(4, 3);
    expect(svg.match(/fill="currentColor"/g)).toHaveLength(3);
    expect(svg.match(/fill="none"/g)).toHaveLength(1);
    expect(pips(0, 0)).not.toContain('NaN');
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
    expect(shared).toContain('background: var(--paper-noise), var(--paper)');
    expect(shared).toMatch(/opacity: 0/);
    expect(css).toContain('[data-tip]:hover::after, [data-tip]:focus-visible::after');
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
    rig.services.progress.markCleared('night4');
    screen = mountEnding(host, rig.services, () => {}, { screen: 'ending' });
    const rows = [...host.querySelectorAll<HTMLElement>('.idea .seals')];
    expect(rows).toHaveLength(5);
    for (const row of rows) expect(row.getAttribute('tabindex')).toBe('0');
    expect(css).toMatch(/\.folio:focus-visible, \.seals:focus-visible \{ outline: 2px solid var\(--amber\)/);
  });

  it('U12.2: a night cleared is a stamped wax tick and a night not cleared an empty dashed seal, and the words Cleared and Not yet cleared are in the page', () => {
    nights((r) => r.services.progress.markCleared('night1'));
    const stamps = [...host.querySelectorAll<HTMLElement>('.folio-stamp')];
    expect(stamps.map((s) => s.classList.contains('empty'))).toEqual([true, false, true, true, true]);
    expect(stamps[1]!.querySelector('svg')).not.toBeNull();
    expect(stamps[0]!.querySelector('svg')).toBeNull();
    expect(rule('.folio-stamp.empty')).toMatch(/border: 2px dashed/);
    expect([...host.querySelectorAll('.folio-state')].map((s) => s.textContent)).toEqual(['Not yet cleared', 'Cleared', 'Not yet cleared', 'Not yet cleared', 'Not yet cleared']);
    for (const state of host.querySelectorAll('.folio-state')) expect(state.classList.contains('sr-only')).toBe(true);
  });

  it('U12.2: the small label Before of the prologue is not drawn, and its row stays so that the numerals line up', () => {
    nights();
    const labels = [...host.querySelectorAll<HTMLElement>('.folio-label')];
    expect(labels.map((l) => l.classList.contains('unseen'))).toEqual([true, false, false, false, false]);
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
    rig.services.progress.markCleared('night4');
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
    rig.services.progress.markCleared('night4');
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
    expect(host.querySelector('.clock')!.firstElementChild!.classList.contains('pips')).toBe(true);
    expect(rule('.pip svg')).toContain('fill: none');
    expect(rule('.pip.on svg')).toContain('fill: var(--amber)');
  });

  it('U13.3: the state is a picture and hidden text: a pencil while planning, nothing but the bells during the night', () => {
    play();
    const icon = host.querySelector<HTMLElement>('.clock-icon')!;
    const state = host.querySelector('.clock-state')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.classList.contains('plan')).toBe(true);
    expect(icon.querySelector('svg')).not.toBeNull();
    expect(icon.dataset.tip).toBe('Planning');
    expect(state.textContent).toBe('Planning');
    expect(state.classList.contains('sr-only')).toBe(true);
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(1500);
    expect(state.textContent).toMatch(/^Bell \d of 12$/);
    expect(icon.classList.contains('night')).toBe(true);
    expect(icon.innerHTML).toBe('');
    expect(icon.dataset.tip).toBeUndefined();
  });

  it('U13.3: when she is caught the clock shows the ghost, crosses through the bell she was caught at, and says Caught at bell N in hidden text', () => {
    play();
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const icon = host.querySelector<HTMLElement>('.clock-icon')!;
    expect(icon.classList.contains('lost')).toBe(true);
    expect(icon.dataset.tip).toMatch(/^Caught at bell \d+$/);
    expect(host.querySelector('.clock-state')!.textContent).toBe(icon.dataset.tip);
    const struck = [...host.querySelectorAll('.pip.struck')];
    expect(struck).toHaveLength(1);
    expect(struck[0]!.classList.contains('on')).toBe(true);
    expect(rule('.pip.struck::after')).toContain('transform: rotate(38deg)');
  });

  it('U13.3: at dawn the clock shows the sunrise and says Dawn in hidden text', () => {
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
  });

  it('U13.4: an item is its picture and pips and no word: its name says what and how many, and it differs by shape when placed', () => {
    const { scene } = play();
    const bell = host.querySelector<HTMLButtonElement>('[data-tool="bell"]')!;
    expect(bell.textContent).toBe('');
    expect(bell.getAttribute('aria-label')).toBe('Bell, 1 left');
    expect(bell.dataset.tip).toBe('Bell');
    expect(bell.querySelector('.count')!.getAttribute('aria-hidden')).toBe('true');
    expect(bell.querySelectorAll('.count circle.on')).toHaveLength(1);
    expect(bell.querySelectorAll('.count circle.off')).toHaveLength(0);
    bell.click();
    scene.hitResult = { tile: { x: 4, y: 3 }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const after = host.querySelector<HTMLButtonElement>('[data-tool="bell"]')!;
    expect(after.getAttribute('aria-label')).toBe('Bell, 0 left');
    expect(after.disabled).toBe(true);
    expect(after.querySelectorAll('.count circle.on')).toHaveLength(0);
    expect(after.querySelectorAll('.count circle.off')).toHaveLength(1);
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

  it('U13.5: a card in a spec carries a tick named in a spec, and the line of words under the tray is a card-to-line picture that goes once a card is in hand', () => {
    play();
    const note = (): HTMLElement | null => host.querySelector('.tray-note');
    expect(note()!.getAttribute('role')).toBe('img');
    expect(note()!.getAttribute('aria-label')).toBe('tap a card, then choose a line');
    expect(note()!.dataset.tip).toBe('tap a card, then choose a line');
    expect(note()!.textContent).toBe('');
    host.querySelector<HTMLButtonElement>('.card')!.click();
    expect(note()).toBeNull();
    host.querySelector<HTMLButtonElement>('.hk-slot')!.click();
    expect(note()).not.toBeNull();
    const used = host.querySelector('.card.used .tag')!;
    expect(used.getAttribute('aria-label')).toBe('in a spec');
    expect(used.querySelector('svg')).not.toBeNull();
    // With every card placed there is nothing left to explain.
    host.querySelectorAll<HTMLButtonElement>('.card:not(.used)')[0]!.click();
    host.querySelectorAll<HTMLButtonElement>('.hk-slot')[1]!.click();
    expect(note()).toBeNull();
  });
});
