import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARROW_LENGTHS, placeArrow, routeArrow } from '../src/screens/spotlight';
import type { Box, ArrowPlan } from '../src/screens/spotlight';

const view = { width: 1280, height: 720 };
const half = { w: 120, h: 24 };
const aim = { x: 640, y: 360 };
const script = readFileSync(join(import.meta.dirname, '../../../scripts/screenshots.mjs'), 'utf8');

/** A box that covers the whole of the arrow's path on `side`, at full length. */
const blocking = (side: 'above' | 'below' | 'left' | 'right', length: number): Box => {
  const plan = placeArrow(11, aim, half, side, length);
  const xs = plan.path.map((p) => p.x);
  const ys = plan.path.map((p) => p.y);
  return { left: Math.min(...xs) - 1, top: Math.min(...ys) - 1, right: Math.max(...xs) + 1, bottom: Math.max(...ys) + 1 };
};
const crosses = (plan: ArrowPlan, boxes: readonly Box[]): boolean => [...plan.path, ...plan.head].some((p) => boxes.some((b) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom));

describe('parchment: the arrow goes through empty space', () => {
  it('PM5.4: with nothing in the way the arrow takes the preferred side at full length, and the side of the default is above (below near the top of the window)', () => {
    expect(routeArrow(11, aim, half, undefined, view, [])).toMatchObject({ side: 'above', length: 72 });
    expect(routeArrow(11, aim, half, 'below', view, [])).toMatchObject({ side: 'below', length: 72 });
    expect(routeArrow(11, { x: 640, y: 40 }, half, undefined, view, [])!.side).toBe('below');
  });

  it('PM5.4: a side with text in the way is skipped, and the next free side is taken, in the order above, below, right, left', () => {
    expect(routeArrow(11, aim, half, undefined, view, [blocking('above', 72), blocking('above', 56), blocking('above', 40), blocking('above', 28)])!.side).toBe('below');
    const wall = (side: 'above' | 'below' | 'left' | 'right'): Box[] => ARROW_LENGTHS.map((l) => blocking(side, l));
    expect(routeArrow(11, aim, half, undefined, view, [...wall('above'), ...wall('below')])!.side).toBe('right');
    expect(routeArrow(11, aim, half, undefined, view, [...wall('above'), ...wall('below'), ...wall('right')])!.side).toBe('left');
  });

  it('PM5.4: a free side at full length is preferred to a stub on the preferred side: the arrow is shortened only when no side is free at the longer length', () => {
    const text: Box = { left: 500, top: 360 - half.h - 5 - 50, right: 780, bottom: 360 - half.h - 5 - 40 };
    // Above is blocked at 72, but below is free at 72: below is taken.
    const other = routeArrow(11, aim, half, undefined, view, [text])!;
    expect(other).toMatchObject({ side: 'below', length: 72 });
    expect(crosses(other, [text])).toBe(false);
    // With the other three sides blocked at every length, above is shortened until it clears the text.
    const wall = (side: 'below' | 'left' | 'right'): Box[] => ARROW_LENGTHS.map((l) => blocking(side, l));
    const shortened = routeArrow(11, aim, half, undefined, view, [text, ...wall('below'), ...wall('left'), ...wall('right')])!;
    expect(shortened.side).toBe('above');
    expect(shortened.length).toBeLessThan(72);
    expect(crosses(shortened, [text])).toBe(false);
  });

  it('PM5.4: when no side is free the arrow is not drawn at all (null), and the pen circle alone points', () => {
    const everything: Box = { left: 0, top: 0, right: view.width, bottom: view.height };
    const around: Box[] = [{ ...everything, bottom: aim.y - half.h - 1 }, { ...everything, top: aim.y + half.h + 1 }, { ...everything, right: aim.x - half.w - 1 }, { ...everything, left: aim.x + half.w + 1 }];
    expect(routeArrow(11, aim, half, undefined, view, around)).toBeNull();
  });

  it('PM5.4: an arrow never leaves the window: near an edge the side that would leave it is skipped', () => {
    const corner = routeArrow(11, { x: 30, y: 30 }, { w: 28, h: 28 }, 'above', view, []);
    expect(corner).not.toBeNull();
    expect(corner!.path.every((p) => p.x >= 4 && p.y >= 4)).toBe(true);
    const narrow = routeArrow(11, { x: 180, y: 600 }, { w: 170, h: 24 }, 'right', { width: 375, height: 812 }, []);
    expect(narrow!.side).not.toBe('right');
    expect(narrow!.path.every((p) => p.x <= 375 - 4)).toBe(true);
  });

  it('PM5.4: whatever the boxes, the arrow that is returned crosses none of them (a property over many random layouts)', () => {
    let seed = 12345;
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let round = 0; round < 300; round++) {
      const boxes: Box[] = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => {
        const left = rnd() * view.width;
        const top = rnd() * view.height;
        return { left, top, right: left + 20 + rnd() * 300, bottom: top + 10 + rnd() * 30 };
      });
      const where = { x: 100 + rnd() * 1000, y: 60 + rnd() * 600 };
      const plan = routeArrow(round, where, { w: 20 + rnd() * 100, h: 20 + rnd() * 30 }, undefined, view, boxes);
      if (plan) expect(crosses(plan, boxes), `round ${round}`).toBe(false);
    }
  });

  it('PM5.4: the arrow is turned for its side: it is drawn pointing down, so above is not turned, below is 180, left -90 and right 90', () => {
    expect(['above', 'below', 'left', 'right'].map((s) => placeArrow(1, aim, half, s as 'above', 72).turn)).toEqual([0, 180, -90, 90]);
    // The tip is at the same distance from the circle on every side.
    expect(placeArrow(1, aim, half, 'left', 72).tip).toEqual({ x: 640 - 120 - 5, y: 360 });
    expect(placeArrow(1, aim, half, 'below', 40).tip).toEqual({ x: 640, y: 360 + 24 + 5 });
  });

  it('PM5.5: the screenshot script checks at the three sizes that no point of the arrow\u2019s path lies on any visible line of text, not only the target\u2019s', () => {
    expect(script).toContain('async function guideStaysOffTheWords');
    expect(script).toMatch(/all: lineBoxes\(document\.body\)/);
    expect(script).toMatch(/const crossed = m\.arrow\.filter\(\(p\) => m\.all\.some/);
    expect(script).toContain('the arrow (from the ${m.side}) crosses text');
    expect(script).toContain("{ name: '375x812'");
    expect(script).toContain("{ name: '1280x720'");
    expect(script).toContain("{ name: '1920x1080'");
    // The check runs at every step of the guide, in the first-night run of every size.
    expect(script).toMatch(/await guideStaysOffTheWords\(page, label, view\);/);
  });
});
