import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ET, Materials, PLASTER, paintBackWall, paintCurtain, paintPlaster, paintWallpaperTile, plasterVariant } from '../src/render/materials';
import { hash2, mulberry32, seedOf } from '../src/render/rng';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

/** Gradients are stub objects; compare calls by value only. */
const plain = (calls: Call[]): Call[] => calls.map((c) => c.map((a) => (typeof a === 'object' && a !== null ? '[object]' : a)) as Call);
const count = (calls: Call[], name: string): number => calls.filter((c) => c[0] === name).length;

describe('the seeded generator', () => {
  it('A1.7: the same seed gives the same numbers, and another seed gives others', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const run = (r: () => number) => Array.from({ length: 20 }, r);
    expect(run(a)).toEqual(run(b));
    expect(run(mulberry32(42))).not.toEqual(run(c));
    for (const n of run(mulberry32(7))) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('A1.7: hash2 depends only on its arguments, and seedOf on its name', () => {
    expect(hash2(3, 4, 5)).toBe(hash2(3, 4, 5));
    expect(hash2(3, 4, 5)).not.toBe(hash2(4, 3, 5));
    expect(seedOf('back-wall')).toBe(seedOf('back-wall'));
    expect(seedOf('back-wall')).not.toBe(seedOf('floor'));
  });

  it('A1.7: nothing under render/ calls Math.random or reads the clock', () => {
    const dir = join(import.meta.dirname, '../src/render');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const text = readFileSync(join(dir, file), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(text, file).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
    }
  });
});

describe('material painters', () => {
  it('A1.7: a painter draws the same picture twice: equal calls for equal input', () => {
    const paint = (f: (ctx: CanvasRenderingContext2D) => void) => {
      const a = fakeContext();
      const b = fakeContext();
      f(a.ctx);
      f(b.ctx);
      expect(plain(a.calls)).toEqual(plain(b.calls));
      expect(a.calls.length).toBeGreaterThan(20);
    };
    paint((ctx) => paintWallpaperTile(ctx, ET));
    paint((ctx) => paintPlaster(ctx, PLASTER.w, PLASTER.h, 2));
    paint((ctx) => paintBackWall(ctx, { w: 9, windowCol: 5, wallpaper: fakeSurface() }));
    paint((ctx) => paintCurtain(ctx, -1));
  });

  it('A1.7: each static material is painted once into an offscreen surface and handed out again', () => {
    const made: unknown[] = [];
    const m = new Materials(() => {
      const s = fakeSurface();
      made.push(s);
      return s;
    });
    const first = m.backWall(9, 5);
    const painted = m.painted;
    expect(m.backWall(9, 5)).toBe(first);
    expect(m.plaster(1)).toBe(m.plaster(1));
    expect(m.plaster(1)).toBe(m.plaster(1 + PLASTER.variants));
    expect(m.curtain(-1)).not.toBe(m.curtain(1));
    const after = m.painted;
    m.backWall(9, 5);
    m.curtain(1);
    m.plaster(1);
    expect(m.painted).toBe(after);
    expect(after).toBeGreaterThan(painted - 1);
    expect(made.length).toBe(m.painted);
  });

  it('A1.1: the back wall is wallpaper, panelling and a skirting: wallpaper tiles repeat across it, with panels, a rail, stains and cracks', () => {
    const { ctx, calls } = fakeContext();
    paintBackWall(ctx, { w: 9, windowCol: 5, wallpaper: fakeSurface() });
    // Wallpaper tiles cover the whole width, row after row.
    const tiles = calls.filter((c) => c[0] === 'drawImage');
    expect(tiles.length).toBeGreaterThanOrEqual(9 * 2);
    expect(Math.max(...tiles.map((c) => c[2] as number))).toBe(8 * ET);
    // Two panels per tile, framed and bevelled.
    expect(count(calls, 'fillRect')).toBeGreaterThan(9 * 2 * 4);
    // Three stains (radial gradients) and cracks (strokes of jagged lines).
    expect(calls.filter((c) => c[0] === 'createRadialGradient').length).toBeGreaterThanOrEqual(3);
    expect(count(calls, 'lineTo')).toBeGreaterThan(12);
  });

  it('A1.1: the damask is a repeating pattern: motifs in the middle and at the corners, so that the tile joins itself', () => {
    const { ctx, calls } = fakeContext();
    paintWallpaperTile(ctx, ET);
    const translates = calls.filter((c) => c[0] === 'translate').map((c) => [c[1], c[2]]);
    for (const corner of [[0, 0], [ET, 0], [0, ET], [ET, ET], [ET / 2, ET / 2]]) expect(translates).toContainEqual(corner);
    expect(count(calls, 'bezierCurveTo')).toBeGreaterThanOrEqual(5 * 8);
  });

  it('A1.1: no part of the back wall is one flat colour: it uses gradients and more than six different fills', () => {
    const { ctx, calls } = fakeContext();
    paintBackWall(ctx, { w: 9, windowCol: 5, wallpaper: fakeSurface() });
    const fills = new Set(calls.filter((c) => c[0] === 'set:fillStyle' && typeof c[1] === 'string').map((c) => c[1]));
    expect(fills.size).toBeGreaterThan(6);
    expect(count(calls, 'createLinearGradient')).toBeGreaterThan(3);
  });

  it('A1.2: plaster has cracks, and the look of a wall tile depends only on its tile', () => {
    const { ctx, calls } = fakeContext();
    paintPlaster(ctx, PLASTER.w, PLASTER.h, 1);
    expect(count(calls, 'lineTo')).toBeGreaterThanOrEqual(6);
    expect(plasterVariant(0, 3)).toBe(plasterVariant(0, 3));
    const variants = new Set<number>();
    for (let x = 0; x < 9; x++) for (let y = 1; y < 7; y++) variants.add(plasterVariant(x, y));
    expect(variants.size).toBeGreaterThan(1);
    for (const v of variants) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(PLASTER.variants);
    }
    const one = fakeContext();
    const two = fakeContext();
    paintPlaster(one.ctx, PLASTER.w, PLASTER.h, 1);
    paintPlaster(two.ctx, PLASTER.w, PLASTER.h, 2);
    expect(plain(one.calls)).not.toEqual(plain(two.calls));
  });
});
