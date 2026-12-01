// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULE_TICKS, replayRule } from 'haunt-kit';
import { tagOutline } from '../src/render/labels';
import { TAG_INK, drawChip } from '../src/render/sprites';
import type { Screen } from '../src/app';
import { mountEditor } from '../src/screens/editor';
import { mountPlay } from '../src/screens/play';
import { colour, css, over, paintedExtremes, ratio, variable } from './fixtures/colour';
import { fakeContext, strayStrokes, tagBoxes } from './fixtures/fake-canvas';
import { testServices } from './fixtures/services';

const sheet = css.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (): { selector: string; body: string }[] => [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
/** The declarations of every rule whose selector is exactly `selector`, joined. */
const rule = (selector: string): string => rules().filter((r) => r.selector === selector).map((r) => r.body).join(' ');
const root = join(import.meta.dirname, '../../..');

let host: HTMLElement;
let screen: Screen | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  host = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = undefined;
  vi.useRealTimers();
});

describe('parchment-everywhere: the replay on the page', () => {
  it('PE2.1: the line that ran is a warm ink wash with iron-gall text, a soft light behind it and a quill mark in the margin; it is no dark bar and its text is not amber', () => {
    const lit = rule('.play .hk-mark-lit');
    expect(lit).toContain('--hl: var(--mk-lit-bg)');
    expect(lit).toContain('color: var(--mk-lit)');
    expect(lit).not.toMatch(/13, 11, 10|amber|#f2a541/i);
    expect(rule('.play .hk-mark-lit .hk-ln, .play .hk-mark-lit .hk-tally')).toContain('var(--mk-lit)');
    expect(rule('.play .hk-mark-lit .hk-txt::before')).toMatch(/var\(--mk-lit-glow\)/);
    const tick = rule('.play .hk-mark-lit::after');
    expect(tick).toContain('var(--ink-paper)');
    expect(tick).toContain('mask: var(--ink-line)');
    // The ink reads on the wash even over the darkest painted pixel of the parchment.
    const wash = over(colour(variable('--mk-lit-bg')), paintedExtremes().darkest);
    expect(ratio(colour(variable('--mk-lit')), wash)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colour(variable('--ink-paper')), wash)).toBeGreaterThanOrEqual(4.5);
  });

  it('PE2.2: the other marks keep their wash, their text glyph and their accessible name, and the lit line differs from them by its quill mark and its glyph, not by colour alone', () => {
    for (const mark of ['shadowed', 'gold', 'ash', 'struck']) expect(sheet, mark).toContain(`.play .hk-mark-${mark} { color: var(--mk-`);
    screen = mountPlay(host, testServices().services, () => {}, { screen: 'night', id: 'night1' });
    host.querySelector<HTMLElement>('#ring')!.click();
    const lit = host.querySelector<HTMLElement>('.hk-mark-lit')!;
    expect(lit.querySelector('.hk-glyph')!.textContent).toBe('\u2713');
    expect(lit.querySelector('.hk-sr')!.textContent).toBe('ran');
    const other = [...host.querySelectorAll<HTMLElement>('.hk-line')].find((l) => l.dataset.mark === 'false' || l.dataset.mark === 'idle');
    if (other) expect(other.classList.contains('hk-mark-lit')).toBe(false);
  });

  it('PE2.3: the scrubber is a brass rule engraved with twelve ticks and a wax thumb, with no orange underline, and it is still a native range input with its label, its values and its keyboard', () => {
    const bar = rule('.dock .hk-scrub');
    expect(bar).toContain('var(--replay-ticks)');
    expect(bar).toContain('var(--replay-bar)');
    expect(sheet).not.toMatch(/\.hk-play::before/);
    expect(rule('.dock .hk-replay button::before')).not.toMatch(/amber/);
    for (const selector of ['.dock .hk-scrub::-webkit-slider-thumb', '.dock .hk-scrub::-moz-range-thumb']) {
      expect(rule(selector), selector).toContain('var(--wax-thumb)');
      expect(rule(selector), selector).toMatch(/border-radius: 50% 50% 50% 50% \/ 36% 36% 64% 64%/);
    }
    const ticks = replayRule(1).ticks;
    expect([...ticks.matchAll(/class="tick"/g)]).toHaveLength(RULE_TICKS);
    expect(RULE_TICKS).toBe(12);
    expect(variable('--replay-ticks')).toContain('data:image/svg+xml');
    screen = mountPlay(host, testServices().services, () => {}, { screen: 'night', id: 'night1' });
    host.querySelector<HTMLElement>('#ring')!.click();
    const range = host.querySelector<HTMLInputElement>('input.hk-scrub')!;
    expect(range.type).toBe('range');
    expect(range.getAttribute('aria-label')).toBe('Scrub through the replay');
    expect([range.min, range.max, Number(range.value) > 0]).toEqual(['0', '5', true]);
    range.value = '4';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(host.querySelector('.hk-position')!.textContent).toBe('Bell 4 of 5');
    const bar2 = host.querySelector<HTMLElement>('.hk-replay')!;
    bar2.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(host.querySelector('.hk-position')!.textContent).toBe('Bell 3 of 5');
  });

  it('PE2.4: the replay controls are engraved glyphs of 20 px with their names, and their motion is off under reduced motion', () => {
    screen = mountPlay(host, testServices().services, () => {}, { screen: 'night', id: 'night1' });
    host.querySelector<HTMLElement>('#ring')!.click();
    for (const [selector, name] of [['.hk-start', 'Go to the start'], ['.hk-back', 'Step back'], ['.hk-step', 'Step forward'], ['.hk-end', 'Go to the end']] as const) {
      const b = host.querySelector(selector)!;
      expect(b.getAttribute('aria-label'), selector).toBe(name);
      expect(b.querySelector('svg .contour'), selector).not.toBeNull();
    }
    expect(host.querySelector('.hk-play svg .contour')).not.toBeNull();
    expect(rule('.dock .hk-replay button svg')).toMatch(/width: 20px; height: 20px/);
    expect(sheet).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.dock \.hk-replay button::before \{ transition: none; \}/);
  });

  it('PE2.5: a board tag is a tiny parchment tag with a wavy edge, a thread through a hole and iron-gall ink: no gradient and no rounded rectangle', () => {
    const { ctx, calls } = fakeContext();
    drawChip(ctx, { text: 'L1', X: 100, Y: 80, size: 11, tone: 'line' });
    expect(calls.some((c) => c[0] === 'createLinearGradient' || c[0] === 'createRadialGradient')).toBe(false);
    expect(calls.some((c) => c[0] === 'roundRect')).toBe(false);
    expect(tagBoxes(calls)).toHaveLength(1);
    expect(calls.filter((c) => c[0] === 'quadraticCurveTo').length).toBeGreaterThanOrEqual(8);
    expect(calls.some((c) => c[0] === 'bezierCurveTo')).toBe(true);
    expect(strayStrokes(calls)).toEqual([]);
    expect(calls.filter((c) => c[0] === 'set:fillStyle').map((c) => c[1])).toContain(TAG_INK);
    expect(TAG_INK).toBe('#2a2118');
    const a = tagOutline(7, 40, 16);
    expect(tagOutline(7, 40, 16)).toEqual(a);
    expect(tagOutline(8, 40, 16)).not.toEqual(a);
    for (const p of a) {
      expect(p.x).toBeGreaterThanOrEqual(-1.2);
      expect(p.x).toBeLessThanOrEqual(41.2);
      expect(p.y).toBeGreaterThanOrEqual(-1.2);
      expect(p.y).toBeLessThanOrEqual(17.2);
    }
    expect(a.some((p) => p.x % 1 !== 0 || p.y % 1 !== 0)).toBe(true);
  });
});

describe('parchment-everywhere: the editor', () => {
  it('PE3.1: the room frame has no diagonal stripes: a dark wooden border with plain corners', () => {
    const plan = rule('.room-plan');
    expect(plan).not.toMatch(/wall-hatch|gradient|45deg|135deg/);
    expect(plan).toMatch(/background: #2b1d12/);
    expect(plan).toContain('inset 0 0 0 1px #6b4a2c');
  });

  it('PE3.2: the counter has an ink plus and an ink minus named add one and remove one, 36 px, operable from the keyboard', () => {
    screen = mountEditor(host, testServices().services, () => {}, { screen: 'draw' });
    const more = host.querySelector<HTMLButtonElement>('[data-key="item-bell-more"]')!;
    const less = host.querySelector<HTMLButtonElement>('[data-key="item-bell-less"]')!;
    expect(more.getAttribute('aria-label')).toBe('Add one bell');
    expect(less.getAttribute('aria-label')).toBe('Remove one bell');
    expect(more.tagName + less.tagName).toBe('BUTTONBUTTON');
    // A plus has two strokes that cross (a horizontal and a vertical one in one contour); a minus has one stroke.
    const contour = (b: HTMLElement): string => b.querySelector('.contour path')!.getAttribute('d')!;
    expect(contour(more)).toMatch(/v[\d.-]+.*h[\d.-]+|M[\d. -]+v[\d.-]+M[\d. -]+h/);
    expect((contour(more).match(/[Mm]/g) ?? []).length).toBe(2);
    expect((contour(less).match(/[Mm]/g) ?? []).length).toBe(1);
    expect(sheet).toMatch(/\.ink \{[^}]*min-height: 36px; min-width: 36px/);
    more.click();
    expect(host.querySelector('[data-key="item-bell-less"]')!.hasAttribute('disabled')).toBe(false);
  });

  it('PE3.3: the tool row sits on a strip of parchment, and the pens keep their names and their pressed circle', () => {
    const strip = rule('.draw-dock .dock-inner');
    expect(strip).toMatch(/background: var\(--parch-wide-2\)/);
    expect(strip).not.toMatch(/gradient/);
    screen = mountEditor(host, testServices().services, () => {}, { screen: 'draw' });
    const pens = [...host.querySelectorAll<HTMLButtonElement>('.draw-dock .pen')];
    expect(pens.length).toBeGreaterThanOrEqual(6);
    for (const pen of pens) expect(pen.getAttribute('aria-label'), pen.dataset.pen).toBeTruthy();
    expect(pens.filter((p) => p.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    expect(readFileSync(join(root, 'apps/midnight-ward/src/styles.css'), 'utf8')).toContain('.draw-dock .tool[aria-pressed="true"]::before');
  });
});
