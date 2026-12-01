import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { penCircle } from '../src/screens/hand';
import { ARROW_GAP, placeArrow } from '../src/screens/spotlight';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const pairs = (d: string): [number, number][] => {
  const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  return Array.from({ length: n.length >> 1 }, (_, i) => [n[2 * i]!, n[2 * i + 1]!]);
};

describe('object-ui: the pen goes round a thing, not over its words', () => {
  it('O5.5: a pen loop of shape 4 or more lies outside the rectangle of the thing it surrounds, for any seed', () => {
    // A line of words 200 x 30 inside a box 260 x 60: the words sit 30 px and 15 px from the box's edge.
    for (const [shape, w, h, inner] of [[4, 260, 60, [34, 18]], [8, 360, 76, [14, 14]]] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        for (const d of penCircle(seed, w, h, 3, shape)) {
          for (const [x, y] of pairs(d)) {
            const inside = x > inner[0] && x < w - inner[0] && y > inner[1] && y < h - inner[1];
            expect(inside, `seed ${seed} shape ${shape}: (${x}, ${y})`).toBe(false);
          }
        }
      }
    }
  });

  it('O5.5: an ellipse keeps the old marks: shape 2 is the default', () => {
    expect(penCircle(9, 60, 60, 3, 2)).toEqual(penCircle(9, 60, 60));
    expect(penCircle(9, 60, 60, 3, 4)).not.toEqual(penCircle(9, 60, 60));
  });

  it('O5.5: the arrow stops ARROW_GAP from the edge of a larger circle, as it does from the centre of the standard one', () => {
    expect(placeArrow(3, { x: 100, y: 300 }, { w: 28, h: 28 }, 'above', 72).tip.y).toBe(300 - 28 - ARROW_GAP);
    expect(placeArrow(3, { x: 100, y: 300 }, { w: 28, h: 47 }, 'above', 72).tip.y).toBe(300 - 47 - ARROW_GAP);
    expect(placeArrow(3, { x: 100, y: 300 }, { w: 28, h: 47 }, 'below', 72).tip.y).toBe(300 + 47 + ARROW_GAP);
    expect(placeArrow(3, { x: 100, y: 300 }, { w: 90, h: 20 }, 'right', 72).tip.x).toBe(100 + 90 + ARROW_GAP);
  });

  it('O2.8: the bell and its label keep 8 px from the foot of the window: the desk dock leaves 12 px under the bell and the phone dock does not pull it down', () => {
    expect(css).toMatch(/\.dock-plan \.bell-object \{ margin-block: -2px 0; \}/);
    expect(css).toMatch(/\n  \.dock \{ position: static; margin: 0 -16px; padding: 2px 16px 12px; background: none; \}/);
    expect(css).toMatch(/\.dock \{ position: sticky; bottom: 0;[^}]*padding: 10px 16px calc\(10px \+ env/);
  });

  it('O2.8: the pen circle of Ring midnight goes round the bell, and the label keeps its text clear of it', () => {
    const play = readFileSync(join(import.meta.dirname, '../src/screens/play.ts'), 'utf8');
    expect(play).toMatch(/kind === 'ring'\) \{\s*const bell = this\.rectOf\(aimEl\?\.querySelector\('\.bell-art'\)/);
    expect(css).toMatch(/\.bell-label \{[^}]*margin: 0 0 8px -4px;/);
  });
});
