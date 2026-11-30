// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLYPH, STROKE, glyph, pieceRow, pips, tallyMarks } from '../src/screens/glyphs';
import { ICONS, SEAL_ICONS, SEAL_MARK } from '../src/screens/icons';
import { musicButton, muteButton } from '../src/screens/dom';
import { testServices } from './fixtures/services';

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
