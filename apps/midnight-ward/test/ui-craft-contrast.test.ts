import { describe, expect, it } from 'vitest';
import { colour, css, darkestPaper, hex, over, ratio, variable } from './fixtures/colour';
import type { Rgba } from './fixtures/colour';

/** The colour a rule sets with `color:`, read from the stylesheet. */
const colorOf = (selector: string): Rgba => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const m = /[^-]color: (#[0-9a-f]{6}|rgba?\([^)]+\)|var\(--[a-z-]+\))/.exec(css.slice(at, css.indexOf('}', at)));
  expect(m, `${selector} sets a colour`).not.toBeNull();
  const named = /^var\((--[a-z-]+)\)$/.exec(m![1]!);
  return colour(named ? variable(named[1]!) : m![1]!);
};

// The lightest places the chrome sits on. The desk: the lightest plank under the lamp. The title: the wall of the picture, lit more than it is.
const desk = over(colour('rgba(242, 165, 65, .15)'), hex('#1a1109'));
const title = hex('#3a424d');
const lightestPaper = over([255, 252, 235, 0.55], colour(variable('--paper-hi')));
const darkPaper = darkestPaper();

const fade = (ink: Rgba, opacity: number, ground: Rgba): Rgba => over([ink[0], ink[1], ink[2], opacity], ground);

describe('ui-craft: contrast (WCAG AA)', () => {
  it('U8.3: ink on the desk is at least 4.5 to 1: headings, quiet ink, teal ink, the caption of a toggle', () => {
    const pairs: [string, Rgba][] = [
      ['--ink-bright', colour(variable('--ink-bright'))],
      ['--ink-quiet', colour(variable('--ink-quiet'))],
      ['--ink-teal', colour(variable('--ink-teal'))],
      ['--parchment', colour(variable('--parchment'))],
      ['the clock', colorOf('.clock')],
      ['the concept', colorOf('.bar .concept')],
      ['the position of the replay', colorOf('.dock .hk-position')],
    ];
    for (const [name, ink] of pairs) expect(ratio(ink, desk), name).toBeGreaterThanOrEqual(4.5);
  });

  it('U8.3: the caption of a toggle (parchment on its dark chip over the lightest ground) is at least 4.5 to 1', () => {
    const chip = over(colour('rgba(13, 11, 10, .92)'), title);
    expect(ratio(colorOf('.toggle .caption'), chip)).toBeGreaterThanOrEqual(4.5);
  });

  it('U3.6: the glyph of a toggle, at rest and when off, is at least 3 to 1 on the desk and on the title picture, with its resting opacity', () => {
    const at = css.indexOf('\n.toggle {');
    const opacity = Number(/opacity: ([\d.]+)/.exec(css.slice(at, css.indexOf('}', at)))![1]);
    for (const [name, ink] of [['on', colorOf('.toggle')], ['off', colorOf('.toggle.off')]] as const) {
      for (const [where, ground] of [['desk', desk], ['title', title]] as const) {
        expect(ratio(fade(ink, opacity, ground), ground), `${name} on the ${where}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('U8.3: the words of the title are at least 4.5 to 1 on the lightest part of the picture', () => {
    for (const selector of ['.menu-item', '.menu-item.primary', '.blurb', '.tagline', '.credit']) {
      expect(ratio(colorOf(selector), title), selector).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('U8.3: ink on paper is at least 4.5 to 1 on the lightest and the darkest paper: rule text, labels, notes, the hint, the headlines, the folio words', () => {
    const inks: [string, Rgba][] = [
      ['--ink-paper', colour(variable('--ink-paper'))],
      ['--ink-label', colour(variable('--ink-label'))],
      ['--ink-teal-paper', colour(variable('--ink-teal-paper'))],
      ['--mk-gold', colour(variable('--mk-gold'))],
      ['--ink-blood-paper', colour(variable('--ink-blood-paper'))],
      ['the page badge note', colorOf('.play .hk-note-hint')],
      ['the slot', colorOf('.play .hk-slot')],
      ['a note', colorOf('.play .hk-note')],
      ['the remove cross', colorOf('.play .hk-rm')],
      ['the folio concept', colorOf('.folio-concept')],
      ['the folio hint', colorOf('.folio-hinted')],
    ];
    for (const [name, ink] of inks) {
      for (const [where, paper] of [['lightest', lightestPaper], ['darkest', darkPaper]] as const) {
        expect(ratio(ink, paper), `${name} on the ${where} paper`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('U8.3: the cross that folds the slip away is at least 3 to 1 on the darkest paper', () => {
    expect(ratio(colorOf('.coach .fold'), darkPaper)).toBeGreaterThanOrEqual(3);
  });

  it('U8.4: the new inks are tints of the palette (parchment, amber, teal, ink), not new hues', () => {
    for (const name of ['--ink-bright', '--ink-quiet', '--ink-teal', '--ink-teal-paper']) {
      const [r, g, b] = colour(variable(name));
      // Warm parchment tints have r >= g >= b; the two teal inks have g >= b and b >= r.
      const warm = r >= g && g >= b;
      const teal = g >= b && b >= r;
      expect(warm || teal, `${name} is a tint of parchment or of teal`).toBe(true);
    }
  });
});
