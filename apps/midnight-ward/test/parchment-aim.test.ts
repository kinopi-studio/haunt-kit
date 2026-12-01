import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ellipseAround } from '../src/screens/spotlight';
import type { Box, Ellipse } from '../src/screens/spotlight';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

/** The semi-axes and the centre of the loop that `penLoop` draws in the box of an ellipse (its radius is half the box less 3). */
const axes = (e: Ellipse): { a: number; b: number } => ({ a: e.width / 2 - 3, b: e.height / 2 - 3 });
const holds = (e: Ellipse, p: { x: number; y: number }): boolean => {
  const { a, b } = axes(e);
  return ((p.x - e.x) / a) ** 2 + ((p.y - e.y) / b) ** 2 <= 1;
};
const corners = (b: Box): { x: number; y: number }[] => [b.left, b.right].flatMap((x) => [b.top, b.bottom].map((y) => ({ x, y })));

// The measures of the Prologue's Wisp page at 1280x720 and 375x812 (the line, the page, the title above the line), as the browser reports them.
const WIDE = { line: { left: 868, top: 262, right: 1135, bottom: 281 }, paper: { left: 831, top: 212, right: 1258, bottom: 317 }, title: { left: 845, top: 221, right: 883, bottom: 244 } };
const NARROW = { line: { left: 51, top: 649, right: 305, bottom: 691 }, paper: { left: 12, top: 589, right: 363, bottom: 728 }, title: { left: 28, top: 604, right: 70, bottom: 629 } };

describe('parchment: the pen goes round the line it points at', () => {
  for (const [name, m] of [['1280x720', WIDE], ['375x812', NARROW]] as const) {
    it(`PM5.6: at ${name} the ellipse holds the whole line, lies on the paper and touches no other words`, () => {
      const e = ellipseAround(m.line, m.paper, [m.title]);
      expect(e).not.toBeNull();
      const { a, b } = axes(e!);
      // The centre of the line is inside, and so is each corner of its box.
      expect(holds(e!, { x: (m.line.left + m.line.right) / 2, y: (m.line.top + m.line.bottom) / 2 })).toBe(true);
      for (const c of corners(m.line)) expect(holds(e!, c), `corner ${c.x},${c.y}`).toBe(true);
      expect(e!.x - a).toBeGreaterThan(m.paper.left);
      expect(e!.x + a).toBeLessThan(m.paper.right);
      expect(e!.y - b).toBeGreaterThan(m.paper.top);
      expect(e!.y + b).toBeLessThan(m.paper.bottom);
      for (let k = 0; k < 360; k++) {
        const p = { x: e!.x + a * Math.cos((k * Math.PI) / 180), y: e!.y + b * Math.sin((k * Math.PI) / 180) };
        expect(p.x > m.title.left && p.x < m.title.right && p.y > m.title.top && p.y < m.title.bottom, `stroke on the title at ${k} deg`).toBe(false);
      }
    });
  }

  it('PM5.6: a paper too low or a title in the way gives no ellipse, and the caller goes round the line with a rounded rectangle', () => {
    expect(ellipseAround(WIDE.line, { ...WIDE.paper, bottom: 290 }, [])).toBeNull();
    expect(ellipseAround(WIDE.line, { ...WIDE.paper, left: 860, right: 1140 }, [])).toBeNull();
    expect(ellipseAround(WIDE.line, WIDE.paper, [{ left: 900, top: 230, right: 1000, bottom: 330 }])).toBeNull();
  });

  it('PM5.6: an open line is circled by its caret and ink line (a box 110 px wide after the caret), and the first-night aim for a page is its line, not the title row', () => {
    const slot = ellipseAround({ left: 849, top: 399, right: 996, bottom: 417 }, { left: 831, top: 357, right: 1258, bottom: 497 }, []);
    expect(slot).not.toBeNull();
    expect(slot!.x).toBeGreaterThan(849);
    expect(slot!.x).toBeLessThan(996);
    const play = read('apps/midnight-ward/src/screens/play.ts');
    expect(play).toContain("step.aim?.kind === 'page'");
    expect(play).toContain("aimEl?.querySelector('.hk-line')");
    expect(play).toContain("step.aim?.kind === 'slot'");
    expect(play).toContain('this.slotInk(aimEl)');
    expect(play).not.toContain('aimRect.width - 40, y: aimRect.top + 26');
    expect(read('apps/midnight-ward/src/styles.css')).toMatch(/\.hk-spec\[data-aimed\] \{ padding-bottom: \d+px; \}/);
  });

  it('PM5.7: the screenshot script checks that the circle contains the centre of its target\u2019s text box and stays on the paper of its page', () => {
    const script = read('scripts/screenshots.mjs');
    expect(script).toContain('the pen circle does not contain the centre of the text it points at');
    expect(script).toContain('the pen circle leaves the paper of its page');
    for (const step of ["step0 === 'spec'", "step0 === 'ink'", "step0 === 'cards-slots'", "step0.startsWith('slot-')"]) expect(script, step).toContain(step);
    expect(script).toContain('the text box of what step ${m.step} points at was not found');
  });
});
