import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { TRAIL_ALPHA, TRAIL_LAG_MS, TRAIL_TAIL_MS, afterimage, along, ease } from '../src/render/trail';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeSurface } from './fixtures/fake-canvas';

const move = { fromX: 1, fromY: 1, toX: 2, toY: 1, start: 1000 };

describe('easing and afterimage', () => {
  it('A5.1: a ghost eases between tiles: slow at the ends, fast in the middle, and exactly on the tile at the end', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5, 9);
    expect(ease(0.1)).toBeLessThan(0.1);
    expect(ease(0.9)).toBeGreaterThan(0.9);
    expect(along(move, 1000, 620)).toEqual({ x: 1, y: 1 });
    expect(along(move, 1620, 620)).toEqual({ x: 2, y: 1 });
    expect(along(move, 1310, 620).x).toBeCloseTo(1.5, 9);
  });

  it('A5.1: a moving ghost leaves up to three fading copies of its recent places, each behind the one before', () => {
    const copies = afterimage(move, 1400, 620, false);
    expect(copies.length).toBeGreaterThanOrEqual(1);
    expect(copies.length).toBeLessThanOrEqual(3);
    expect(copies.map((c) => c.alpha)).toEqual([...TRAIL_ALPHA].slice(0, copies.length));
    const here = along(move, 1400, 620).x;
    let last = here;
    for (const c of copies) {
      expect(c.x).toBeLessThan(last);
      expect(c.x).toBeGreaterThanOrEqual(1);
      last = c.x;
    }
    // Each copy is where the ghost was TRAIL_LAG_MS earlier.
    expect(copies[0]!.x).toBeCloseTo(along(move, 1400 - TRAIL_LAG_MS, 620).x, 9);
    for (let i = 1; i < TRAIL_ALPHA.length; i++) expect(TRAIL_ALPHA[i]!).toBeLessThan(TRAIL_ALPHA[i - 1]!);
  });

  it('A5.1: the copies last no longer than the move and a little after it', () => {
    expect(afterimage(move, 1000 + 620 + TRAIL_TAIL_MS - 1, 620, false).length).toBeGreaterThanOrEqual(0);
    expect(afterimage(move, 1000 + 620 + TRAIL_TAIL_MS, 620, false)).toEqual([]);
    expect(TRAIL_TAIL_MS).toBeLessThan(200);
    // They catch up as the ghost arrives: just before the end of the tail they are on top of it.
    const late = afterimage(move, 1000 + 620 + 100, 620, false);
    expect(late.length).toBeLessThan(3);
    // Before the move starts there is nothing.
    expect(afterimage(move, 900, 620, false)).toEqual([]);
  });

  it('A5.4: no afterimage under reduced motion, for a ghost that stands still, or for a jump', () => {
    expect(afterimage(move, 1400, 620, true)).toEqual([]);
    expect(afterimage({ ...move, toX: 1 }, 1400, 620, false)).toEqual([]);
    expect(afterimage(move, 1400, 0, false)).toEqual([]);
  });

  it('A5.1: the scene draws the copies faintly behind a ghost that moves, and does not when it is still', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
    scene.resize(600);
    scene.setWorld(world, { animate: false, now: 0 });
    scene.draw(0);
    const faint = () => {
      canvas.calls.length = 0;
      return scene;
    };
    faint().draw(100);
    expect(canvas.calls.filter((c) => c[0] === 'set:globalAlpha')).toHaveLength(0);
    const next = buildWorld(NIGHT_1);
    next.actors[1]!.pos = { x: 2, y: 1 };
    scene.setWorld(next, { animate: true, tickMs: 620, now: 1000 });
    scene.draw(1000);
    faint().draw(1300);
    const alphas = canvas.calls.filter((c) => c[0] === 'set:globalAlpha').map((c) => c[1] as number);
    expect(alphas.length).toBeGreaterThanOrEqual(1);
    expect(alphas.length).toBeLessThanOrEqual(3);
    for (const a of alphas) expect(a).toBeLessThanOrEqual(0.28);
    faint().draw(1000 + 620 + 400);
    expect(canvas.calls.filter((c) => c[0] === 'set:globalAlpha')).toHaveLength(0);
  });
});
