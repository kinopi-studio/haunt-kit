import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { GRAIN_MS, GRAIN_TILE, POST_SCALE, PostLayer, grainOffset, pulseAlpha } from '../src/render/post';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { FakeSurface } from './fixtures/fake-canvas';

const surfaces = () => {
  const made: FakeSurface[] = [];
  return { made, make: () => { const s = fakeSurface(); made.push(s); return s; } };
};

describe('the post layer', () => {
  it('A3.1: the grade is cool at the top and warm in the middle, with a vignette that goes dark at the edges', () => {
    const { make } = surfaces();
    const post = new PostLayer(make);
    post.draw(fakeContext().ctx, 800, 600, 0, false);
    const stops = (post.surface as FakeSurface).calls.filter((c) => c[0] === 'addColorStop').map((c) => String(c[2]));
    expect(stops.some((c) => /^rgba\(36, 62, 110/.test(c))).toBe(true);
    expect(stops.some((c) => /^rgba\(255, 168, 88/.test(c))).toBe(true);
    const last = stops.at(-1)!;
    expect(last).toMatch(/^rgba\(0, 0, 0, \.6\)$/);
  });

  it('A3.2: the grade and the vignette are painted once per size and copied each frame; the grain tile is painted once', () => {
    const { make } = surfaces();
    const post = new PostLayer(make);
    const main = fakeContext();
    for (let i = 0; i < 5; i++) post.draw(main.ctx, 800, 600, i * 100, false);
    expect(post.graded).toBe(1);
    expect(post.surface.width).toBe(Math.ceil(800 * POST_SCALE));
    const grainCalls = (post.grain as FakeSurface).calls.length;
    post.draw(main.ctx, 800, 600, 999, false);
    expect((post.grain as FakeSurface).calls.length).toBe(grainCalls);
    expect(grainCalls).toBeGreaterThan(3000);
    post.draw(main.ctx, 400, 300, 0, false);
    expect(post.graded).toBe(2);
    // A copy of the grade, and a few copies of the tile to cover the board.
    const copies = main.calls.filter((c) => c[0] === 'drawImage');
    expect(copies.length).toBeGreaterThan(5 * (1 + 4));
  });

  it('A3.3: the grain moves about twelve times a second, and stands still under reduced motion', () => {
    expect(GRAIN_MS).toBeGreaterThanOrEqual(70);
    expect(GRAIN_MS).toBeLessThanOrEqual(90);
    expect(grainOffset(0, false)).toEqual(grainOffset(GRAIN_MS - 1, false));
    const seen = new Set<string>();
    for (let f = 0; f < 40; f++) seen.add(JSON.stringify(grainOffset(f * GRAIN_MS, false)));
    expect(seen.size).toBeGreaterThan(30);
    for (const t of [0, 500, 99999]) expect(grainOffset(t, true)).toEqual({ x: 0, y: 0 });
    for (let f = 0; f < 40; f++) {
      const o = grainOffset(f * GRAIN_MS, false);
      expect(o.x).toBeLessThanOrEqual(0);
      expect(o.x).toBeGreaterThan(-GRAIN_TILE);
    }
  });

  it('A5.2: the red of a capture is one hump that settles on a thin edge', () => {
    const ks = Array.from({ length: 41 }, (_, i) => i / 40);
    const a = ks.map(pulseAlpha);
    const peak = Math.max(...a);
    expect(peak).toBeGreaterThan(0.4);
    expect(a.indexOf(peak)).toBeGreaterThan(8);
    expect(a.indexOf(peak)).toBeLessThan(30);
    expect(a.at(-1)).toBeCloseTo(0.2, 9);
    expect(pulseAlpha(0)).toBe(0);
    expect(pulseAlpha(5)).toBe(0.2);
  });

  it('A3.4: the labels and chips are drawn after the post layer, so that they stay crisp', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
    scene.resize(600);
    scene.setWorld(world, { animate: false });
    scene.setPhase('night', 0);
    scene.setChips(new Map([['wisp', 2]]));
    scene.setNumerals({ wisp: 'I', 'wisp-2': 'II' });
    scene.setGirlLabel('girl');
    canvas.calls.length = 0;
    scene.draw(100);
    const calls = canvas.calls;
    const texts = calls.map((c, i) => (c[0] === 'fillText' ? i : -1)).filter((i) => i >= 0);
    expect(texts.length).toBe(4);
    // The post layer's copies are the last drawImage calls: the grade, then the tiles of grain.
    const lastImage = calls.map((c, i) => (c[0] === 'drawImage' ? i : -1)).filter((i) => i >= 0).at(-1)!;
    for (const i of texts) expect(i).toBeGreaterThan(lastImage);
    // The capture pulse also comes before the text.
    scene.setPhase('caught', 200);
    calls.length = 0;
    scene.draw(1500);
    const pulse = calls.findIndex((c) => c[0] === 'addColorStop' && /140, 28, 19/.test(String(c[2])));
    expect(pulse).toBeGreaterThan(-1);
    expect(calls.findIndex((c) => c[0] === 'fillText')).toBeGreaterThan(pulse);
  });
});
