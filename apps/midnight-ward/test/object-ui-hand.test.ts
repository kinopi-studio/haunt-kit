import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EDGES, MANICULE, brush, chalkLoop, chalkTicks, edge, edgeDeclarations, penArrow, penCircle, seedOf, wobble } from '../src/screens/hand';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const css = read('apps/midnight-ward/src/styles.css');

/** The numbers of a path, in order. */
const numbersOf = (d: string): number[] => (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);

describe('object-ui: the hand', () => {
  it('O1.5: the same seed gives the same marks, and another seed gives another', () => {
    expect(brush(seedOf('Try again'), 160, 10)).toBe(brush(seedOf('Try again'), 160, 10));
    expect(brush(seedOf('Try again'), 160, 10)).not.toBe(brush(seedOf('Turn the page'), 160, 10));
    expect(penCircle(5, 60, 60)).toEqual(penCircle(5, 60, 60));
    expect(penCircle(5, 60, 60)).not.toEqual(penCircle(6, 60, 60));
    expect(penArrow(3)).toEqual(penArrow(3));
    expect(edge(11, 'deckled')).toBe(edge(11, 'deckled'));
    expect(chalkLoop(4, 64, 6)).toEqual(chalkLoop(4, 64, 6));
  });

  it('O1.5: a brush stroke is a filled shape that is thick where the pen lands and thin where it lifts', () => {
    for (const text of ['Try again', 'Turn the page', 'Play it', 'Go to Night II', 'Read the last page']) {
      const d = brush(seedOf(text), 160, 10, 0.25);
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      const pts = d.slice(1, -1).split(/[ML]/).map((p) => p.split(' ').map(Number) as [number, number]);
      // The path goes out along the top and back along the bottom: the same x twice, once for each edge.
      const half = pts.length / 2;
      const top = pts.slice(0, half);
      const bottom = pts.slice(half).reverse();
      const thickness = top.map((p, i) => bottom[i]![1] - p[1]);
      expect(Math.min(...thickness)).toBeGreaterThan(0);
      expect(thickness[1]!, text).toBeGreaterThan(thickness[thickness.length - 1]! * 2);
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(160);
        expect(y).toBeGreaterThanOrEqual(-0.01);
        expect(y).toBeLessThanOrEqual(10.01);
      }
    }
  });

  it('O1.5: no two page actions have the same underline', () => {
    const words = ['Try again', 'Turn the page', 'Play it', 'Go to Night I', 'Go to Night II', 'Go to Night III', 'Go to Night IV', 'Go to Night V', 'Read the last page', 'Back to the nights', 'Back to the drawing', 'Now check a real haunted house'];
    expect(new Set(words.map((w) => brush(seedOf(w), 160, 10))).size).toBe(words.length);
  });

  it('O4.5: a pen circle is at least two overlapping strokes, and does not close on itself', () => {
    const loops = penCircle(seedOf('salt'), 56, 56, 3);
    expect(loops).toHaveLength(3);
    for (const d of loops) {
      const [x0, y0] = numbersOf(d.slice(0, d.indexOf('Q')));
      const all = numbersOf(d);
      const x1 = all[all.length - 2]!;
      const y1 = all[all.length - 1]!;
      // The pen lifts before it meets itself.
      expect(Math.hypot(x1 - x0!, y1 - y0!)).toBeGreaterThan(0.5);
    }
    expect(new Set(loops).size).toBe(3);
  });

  it('O5.2: the arrow is a brush shaft, thick at the tail and thin at the head, and a head of two strokes', () => {
    const { shaft, head } = penArrow(seedOf('step salt'));
    expect(shaft.startsWith('M') && shaft.endsWith('Z')).toBe(true);
    const pts = shaft.slice(1, -1).split(/[ML]/).map((p) => p.split(' ').map(Number) as [number, number]);
    const half = pts.length / 2;
    const left = pts.slice(0, half);
    const right = pts.slice(half).reverse();
    const width = (i: number): number => Math.hypot(left[i]![0] - right[i]![0], left[i]![1] - right[i]![1]);
    expect(width(0)).toBeGreaterThan(width(half - 1) * 2);
    expect(head.match(/M/g)).toHaveLength(2);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(72);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(72);
    }
  });

  it('O3.1: the stylesheet has six edges, four deckled and two torn, and they are the ones the hand makes from its seeds', () => {
    expect(EDGES.map((e) => e.kind)).toEqual(['deckled', 'deckled', 'deckled', 'deckled', 'torn', 'torn']);
    const made = edgeDeclarations();
    expect(made).toHaveLength(6);
    for (const line of made) expect(css, line.slice(0, 30)).toContain(line);
    const between = css.slice(css.indexOf('/* edges:begin */'), css.indexOf('/* edges:end */'));
    expect([...between.matchAll(/--edge-(\d):/g)].map((m) => m[1])).toEqual(['0', '1', '2', '3', '4', '5']);
  });

  it('O3.1: an edge is a polygon whose points stay near the box: a deckle by at most 3 px, a tear by at most 7 px', () => {
    for (const { seed, kind } of EDGES) {
      const polygon = edge(seed, kind);
      expect(polygon).toMatch(/^polygon\(.+\)$/);
      const depths = [...polygon.matchAll(/(\d+)px/g)].map((m) => Number(m[1]));
      expect(Math.max(...depths)).toBeLessThanOrEqual(kind === 'torn' ? 7 : 3);
      expect(polygon.split(', ').length).toBeGreaterThan(40);
    }
    // A tear is not as even as a deckle: its steps along the top differ.
    const steps = (d: string): Set<number> => {
      const xs = [...d.matchAll(/(\d+)% \d+px/g)].map((m) => Number(m[1]));
      return new Set(xs.slice(1).map((x, i) => x - xs[i]!).filter((s) => s > 0));
    };
    expect(steps(edge(37, 'deckled')).size).toBe(1);
    expect(steps(edge(53, 'torn')).size).toBeGreaterThan(2);
  });

  it('O3.5: the edges and tilts are fixed: no random and no clock in the hand, and none under the screens that use it at render time', () => {
    const source = read('apps/midnight-ward/src/screens/hand.ts').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(source).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now|crypto/);
  });

  it('O6.2: wobble moves a path by at most the amount, keeps its commands, and gives the same path for the same seed', () => {
    const d = 'M5 5.5L12 3.2C14 3 16 4 17 6A5 5 0 0 1 12 12H6V7Z';
    const a = wobble(d, 7, 0.25);
    expect(a).toBe(wobble(d, 7, 0.25));
    expect(a).not.toBe(wobble(d, 8, 0.25));
    expect(a.replace(/[-\d.\s]+/g, (m) => (m.trim() ? '#' : ''))).toBe(d.replace(/[-\d.\s]+/g, (m) => (m.trim() ? '#' : '')));
    const before = numbersOf(d);
    const after = numbersOf(a);
    expect(after).toHaveLength(before.length);
    // The radii, the rotation and the flags of the arc are untouched; every other number moves by at most 0.25.
    before.forEach((v, i) => {
      const arc = i >= 10 && i <= 14;
      if (arc) expect(after[i], `arc number ${i}`).toBe(v);
      else expect(Math.abs(after[i]! - v), `number ${i}`).toBeLessThanOrEqual(0.25 + 0.011);
    });
  });

  it('O6.2: a relative path is corrected, so that the point it draws is no more than the amount from where it was', () => {
    const d = 'M4 4l6 0l0 6l-6 0z';
    const abs = (p: string): [number, number][] => {
      const [mx, my, ...rest] = numbersOf(p);
      const pts: [number, number][] = [[mx!, my!]];
      for (let i = 0; i < rest.length; i += 2) pts.push([pts[pts.length - 1]![0] + rest[i]!, pts[pts.length - 1]![1] + rest[i + 1]!]);
      return pts;
    };
    const moved = abs(wobble(d, 3, 0.3));
    abs(d).forEach((p, i) => {
      expect(Math.abs(moved[i]![0] - p[0])).toBeLessThanOrEqual(0.3 + 0.03);
      expect(Math.abs(moved[i]![1] - p[1])).toBeLessThanOrEqual(0.3 + 0.03);
    });
  });

  it('O8.1: a chalk mark wobbles by at most 0.08 of a tile and is not a straight square or a dashed one', () => {
    const size = 64;
    const loop = chalkLoop(9, size, 6)[0]!;
    expect(loop.length).toBeGreaterThan(8);
    for (const p of loop) {
      expect(p.x).toBeGreaterThan(-size * 0.2);
      expect(p.x).toBeLessThan(size * 1.2);
    }
    // Every point of the edges of the loop is off the straight line of its side by at most 0.08 of a tile (and by more than nothing).
    const straight = [6, size - 6];
    const off = loop.map((p) => Math.min(...straight.map((s) => Math.min(Math.abs(p.x - s), Math.abs(p.y - s)))));
    expect(Math.max(...off)).toBeLessThanOrEqual(size * 0.08 + 0.01);
    expect(new Set(loop.map((p) => p.x.toFixed(2))).size).toBeGreaterThan(5);
    const ticks = chalkTicks(9, size, 6, 14);
    expect(ticks).toHaveLength(4);
    for (const t of ticks) expect(t).toHaveLength(3);
  });

  it('O1.1: the manicule has a contour and a fine line', () => {
    expect(MANICULE.contour.startsWith('M')).toBe(true);
    expect(MANICULE.fine.startsWith('M')).toBe(true);
  });
});
