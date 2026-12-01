// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brush, penArrow, penLoop, seedOf } from '../src/screens/hand';
import { pageAction } from '../src/screens/dom';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

type P = [number, number];
/** The points of a loop path (`M` then `Q` and a final `L`), the end points of every quadratic piece. */
const outline = (d: string): P[] => {
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const pts: P[] = [[nums[0]!, nums[1]!]];
  let i = 2;
  while (i + 3 < nums.length) {
    pts.push([nums[i + 2]!, nums[i + 3]!]);
    i += 4;
  }
  pts.push([nums[nums.length - 2]!, nums[nums.length - 1]!]);
  return pts;
};
/** How many times the line crosses itself (segments that are not neighbours and meet). */
function crossings(pts: readonly P[]): number {
  const ccw = (a: P, b: P, c: P): number => (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0]);
  let n = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = i + 2; j < pts.length - 1; j++) {
      const [a, b, c, d] = [pts[i]!, pts[i + 1]!, pts[j]!, pts[j + 1]!];
      if (ccw(a, c, d) * ccw(b, c, d) < 0 && ccw(a, b, c) * ccw(a, b, d) < 0) n++;
    }
  }
  return n;
}

describe('parchment: quill marks', () => {
  it('PM5.1: the underline of a page action is a quill stroke of at most 5 px: thick at the start, a point at the end', () => {
    const action = pageAction(document, 'button', 'Go to Night I', '');
    const svg = action.querySelector('svg.stroke')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 160 5');
    const d = svg.querySelector('path')!.getAttribute('d')!;
    const ys = (d.match(/-?\d*\.?\d+ -?\d*\.?\d+/g) ?? []).map((p) => p.split(' ').map(Number) as P);
    for (const [, y] of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(5);
    }
    // Thickness at x: the span between the top and the bottom edge.
    const half = ys.length / 2;
    const top = ys.slice(0, half);
    const bottom = ys.slice(half).reverse();
    const thick = (i: number): number => bottom[i]![1] - top[i]![1];
    expect(thick(0)).toBeGreaterThan(thick(top.length - 1) * 4);
    expect(thick(0)).toBeLessThanOrEqual(5);
    expect(thick(top.length - 1)).toBeLessThan(0.5);
    expect(rules().find((r) => r.selector === '.page-action .stroke')!.body).toMatch(/height: 5px/);
    // The old marker: brush of 10 high is gone from the builder.
    expect(readFileSync(join(import.meta.dirname, '../src/screens/dom.ts'), 'utf8')).not.toMatch(/brush\(seedOf\(text\), 160, 10/);
    expect(brush(3, 160, 5, 0.06)).toBe(brush(3, 160, 5, 0.06));
  });

  it('PM5.2: the pen circle is one thin loop that crosses itself once, from a seed, for a circle, a bell and a wide line of words', () => {
    for (const [w, h, shape] of [[60, 60, 2], [81, 94, 2], [300, 60, 4], [360, 76, 8]] as const) {
      for (let seed = 1; seed <= 30; seed++) {
        const d = penLoop(seed, w, h, shape);
        expect(penLoop(seed, w, h, shape)).toBe(d);
        const n = crossings(outline(d));
        expect(n, `seed ${seed} ${w}x${h}`).toBe(1);
      }
    }
  });

  it('PM5.2: the loop is drawn in the ink of the surface, 2.2 px thick, with no under-stroke, no ring of shadow and no white double outline', () => {
    const guide = rules().filter((r) => /guide/.test(r.selector));
    for (const { selector, body } of guide) {
      expect(body, selector).not.toMatch(/box-shadow|text-shadow|drop-shadow|#fff\b|#ffffff|border:/);
    }
    const source = readFileSync(join(import.meta.dirname, '../src/screens/spotlight.ts'), 'utf8');
    expect(source).toContain('stroke-width="2.2"');
    expect(source).not.toMatch(/class="under"|penCircle|stroke-width="\[7/);
    expect(css).toMatch(/\.guide-aim \.pen \{ stroke: var\(--guide-ink\)/);
    // Chalk on the desk is pale, ink on paper is dark.
    expect(css).toContain('--guide-ink: #e9dfc4');
    expect(css).toContain('--guide-ink: var(--ink-paper)');
  });

  it('PM5.2: never two loops one over the other: while the guide draws its circle the coach\u2019s ring on the same thing is not drawn', () => {
    expect(css).toContain('body:has(.guide:not([hidden]) [data-guide-aim]:not([hidden])) .pulse::before { display: none; }');
  });

  it('PM5.3: the arrow is a thin quill stroke: at most 3 px at the tail, a point at the head, no outline, and it can be made shorter', () => {
    for (const length of [72, 56, 40, 28]) {
      const { shaft, head, tip, line } = penArrow(seedOf('x'), length);
      expect(shaft).toMatch(/^M.*Z$/);
      expect(head.match(/M/g)).toHaveLength(2);
      const ys = (shaft.match(/-?\d*\.?\d+ -?\d*\.?\d+/g) ?? []).map((p) => p.split(' ').map(Number) as P);
      // The tail is the first point of the left edge and the last of the right edge: they are at most 3 px apart.
      const tail = Math.hypot(ys[0]![0] - ys[ys.length - 1]![0], ys[0]![1] - ys[ys.length - 1]![1]);
      expect(tail, `length ${length}`).toBeLessThanOrEqual(3);
      const point = Math.hypot(ys[ys.length / 2 - 1]![0] - ys[ys.length / 2]![0], ys[ys.length / 2 - 1]![1] - ys[ys.length / 2]![1]);
      expect(point, `length ${length}`).toBeLessThan(0.7);
      expect(tip.y).toBeLessThanOrEqual(length);
      expect(tip.y).toBeGreaterThan(length * 0.8);
      expect(line).toHaveLength(24);
    }
    expect(penArrow(5, 72)).toEqual(penArrow(5, 72));
    expect(penArrow(5, 40).tip.y).toBeLessThan(penArrow(5, 72).tip.y);
    const body = rules().find((r) => r.selector === '.guide-arrow .shaft')!.body;
    expect(body).toMatch(/fill: var\(--guide-ink\); stroke: none/);
    expect(rules().find((r) => r.selector === '.guide-arrow .head-ink')!.body).toMatch(/stroke-width: 1\.8/);
  });
});
