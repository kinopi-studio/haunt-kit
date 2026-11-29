import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { makeCamera } from '../src/render/camera';
import { AMBIENT_MIN, CANDLE_REACH, LIGHT_SCALE, LightLayer, ambientFor, candleLight, flicker, lightList, moonShaft } from '../src/render/light';
import { DARKNESS, Scene, mapInfo } from '../src/render/scene';
import type { SceneEnvironment } from '../src/render/scene';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

const map = mapInfo(buildWorld(NIGHT_1));
const cam = makeCamera(map, 800, 700);
const frame = (over: Partial<Parameters<LightLayer['draw']>[2]> = {}) => ({
  darkness: DARKNESS.plan,
  dawn: 0,
  lights: lightList({ girl: { x: 4, y: 4 }, ghosts: [{ x: 1, y: 1 }], candles: [] }, 0),
  windowCol: 5,
  width: 800,
  height: 700,
  floorRows: map.h,
  ...over,
});
const ops = (calls: Call[]) => calls.filter((c) => c[0] === 'set:globalCompositeOperation').map((c) => c[1]);

describe('the light map', () => {
  it('A2.1: the light map is drawn over the scene with multiply, and is at most half the size of the board', () => {
    const layer = new LightLayer(() => fakeSurface());
    const main = fakeContext();
    layer.draw(main.ctx, cam, frame());
    expect(layer.surface.width).toBeLessThanOrEqual(800 * 0.5 + 1);
    expect(layer.surface.height).toBeLessThanOrEqual(700 * 0.5 + 1);
    expect(LIGHT_SCALE).toBeLessThanOrEqual(0.5);
    const mult = main.calls.findIndex((c) => c[0] === 'set:globalCompositeOperation' && c[1] === 'multiply');
    const copy = main.calls.findIndex((c) => c[0] === 'drawImage');
    expect(mult).toBeGreaterThanOrEqual(0);
    expect(copy).toBeGreaterThan(mult);
    // The copy is scaled up to the whole board.
    expect(main.calls[copy]!.slice(2)).toEqual([0, 0, 800, 700]);
  });

  it('A2.1: the map starts with the ambient colour, then adds light, then multiplies a falloff', () => {
    const layer = new LightLayer(() => fakeSurface());
    layer.draw(fakeContext().ctx, cam, frame());
    const calls = (layer.surface as ReturnType<typeof fakeSurface>).calls;
    expect(ops(calls)).toEqual(['source-over', 'lighter', 'multiply', 'source-over']);
    const fill = calls.findIndex((c) => c[0] === 'set:fillStyle');
    expect(String(calls[fill]![1])).toMatch(/^rgb\(/);
    expect(calls.findIndex((c) => c[0] === 'fillRect')).toBeGreaterThan(fill);
  });

  it('A2.2: it holds a warm candle pool, a cool moonlight shaft, a teal glow for each ghost, and a falloff to near black at the corners', () => {
    const layer = new LightLayer(() => fakeSurface());
    layer.draw(fakeContext().ctx, cam, frame({ lights: lightList({ girl: { x: 4, y: 4 }, ghosts: [{ x: 1, y: 1 }, { x: 6, y: 6 }], candles: [] }, 0) }));
    const stops = (layer.surface as ReturnType<typeof fakeSurface>).calls.filter((c) => c[0] === 'addColorStop').map((c) => String(c[2]));
    expect(stops.some((c) => /^rgba\(255, 214, 150/.test(c))).toBe(true);
    expect(stops.some((c) => /^rgba\(120, 165, 210/.test(c))).toBe(true);
    expect(stops.filter((c) => /^rgba\(80, 190, 180/.test(c)).length).toBeGreaterThanOrEqual(2);
    // The last stop is the corner: it multiplies by well under half.
    const corner = stops.filter((c) => /^rgb\(\d+, \d+, \d+\)$/.test(c)).at(-1)!;
    expect(Number(/rgb\((\d+)/.exec(corner)![1])).toBeLessThan(120);
    expect(moonShaft(5, 4.8)).toHaveLength(4);
  });

  it('A2.2: a room without a window has no moonlight', () => {
    const withMoon = new LightLayer(() => fakeSurface());
    const without = new LightLayer(() => fakeSurface());
    withMoon.draw(fakeContext().ctx, cam, frame());
    without.draw(fakeContext().ctx, cam, frame({ windowCol: null }));
    const gradients = (l: LightLayer) => (l.surface as ReturnType<typeof fakeSurface>).calls.filter((c) => c[0] === 'createLinearGradient').length;
    expect(gradients(withMoon)).toBe(gradients(without) + 1);
  });

  it('A2.3: the flicker is a soft function of time that is the same every time, and a constant when the time is fixed', () => {
    expect(flicker(1234, 0)).toBe(flicker(1234, 0));
    expect(flicker(1234, 0)).not.toBe(flicker(1300, 0));
    const values = Array.from({ length: 400 }, (_, i) => flicker(i * 16, 1.3));
    expect(Math.min(...values)).toBeGreaterThan(0.9);
    expect(Math.max(...values)).toBeLessThan(1.1);
    // It is soft: neighbouring frames differ by little.
    for (let i = 1; i < values.length; i++) expect(Math.abs(values[i]! - values[i - 1]!)).toBeLessThan(0.06);
    const still = [lightList({ girl: { x: 4, y: 4 }, ghosts: [], candles: [] }, 0), lightList({ girl: { x: 4, y: 4 }, ghosts: [], candles: [] }, 0)];
    expect(still[0]).toEqual(still[1]);
    const moving = lightList({ girl: { x: 4, y: 4 }, ghosts: [], candles: [] }, 500);
    expect(moving[0]!.strength).not.toBe(still[0]![0]!.strength);
  });

  it('A2.4: warm light is added with lighter over the multiplied scene, at each candle', () => {
    const layer = new LightLayer(() => fakeSurface());
    const main = fakeContext();
    layer.draw(main.ctx, cam, frame({ lights: lightList({ girl: { x: 4, y: 4 }, ghosts: [{ x: 1, y: 1 }], candles: [{ x: 2, y: 5 }] }, 0) }));
    const order = ops(main.calls);
    expect(order).toEqual(['multiply', 'lighter']);
    const afterCopy = main.calls.slice(main.calls.findIndex((c) => c[0] === 'drawImage'));
    // A bloom for the girl's flame and one for the candle item, and a small teal one for the ghost, which shines a little by itself.
    expect(afterCopy.filter((c) => c[0] === 'createRadialGradient')).toHaveLength(3);
    expect(afterCopy.filter((c) => c[0] === 'fillRect')).toHaveLength(3);
    expect(afterCopy.filter((c) => c[0] === 'addColorStop' && /^rgba\(255, 190, 110/.test(String(c[2])))).toHaveLength(2);
    expect(afterCopy.filter((c) => c[0] === 'addColorStop' && /^rgba\(120, 225, 214/.test(String(c[2])))).toHaveLength(2);
    expect(main.calls.at(-1)![0]).toBe('restore');
  });

  it('A2.5: the ambient follows the phase and never drops under its minimum', () => {
    expect(ambientFor(DARKNESS.plan)).toBeGreaterThan(ambientFor(DARKNESS.night));
    expect(ambientFor(DARKNESS.dawn)).toBeGreaterThan(ambientFor(DARKNESS.plan));
    for (const d of [0, 0.22, 0.72, 0.8, 1, 5]) expect(ambientFor(d)).toBeGreaterThanOrEqual(AMBIENT_MIN);
    expect(AMBIENT_MIN).toBeGreaterThanOrEqual(0.12);
    // In the dark of a capture the map's base colour is still lit: every channel is at least 0.12 of white.
    const layer = new LightLayer(() => fakeSurface());
    layer.draw(fakeContext().ctx, cam, frame({ darkness: DARKNESS.caught }));
    const base = (layer.surface as ReturnType<typeof fakeSurface>).calls.find((c) => c[0] === 'set:fillStyle')![1] as string;
    for (const n of base.match(/\d+/g)!) expect(Number(n) / 255).toBeGreaterThanOrEqual(0.12);
  });

  it('A2.5: the marks of the plan are drawn after the light, so that the dark does not dim them', () => {
    const world = buildWorld(NIGHT_1);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const env: SceneEnvironment = { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) };
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), env);
    scene.resize(600);
    scene.setWorld(world, { animate: false });
    scene.setMarks({ cursor: { x: 3, y: 3 } });
    canvas.calls.length = 0;
    scene.draw(100);
    const multiplyAt = canvas.calls.findIndex((c) => c[0] === 'set:globalCompositeOperation' && c[1] === 'multiply');
    // A strip is a drawImage with a source and a destination rectangle. The floor is in the cached backdrop, so on the board
    // the only strips after the light are those of the marks: one for each slice of the floor.
    const strips = (from: number, to: number) => canvas.calls.slice(from, to).filter((c) => c[0] === 'drawImage' && c.length === 10).length;
    expect(strips(multiplyAt, canvas.calls.length)).toBe(world.map.h * 16);
    // With no marks nothing is projected after the light.
    scene.setMarks({ cursor: null });
    canvas.calls.length = 0;
    scene.draw(200);
    const again = canvas.calls.findIndex((c) => c[0] === 'set:globalCompositeOperation' && c[1] === 'multiply');
    expect(strips(again, canvas.calls.length)).toBe(0);
  });

  it('A2.6: a sprite is lit by its distance to the candle: 1 at the candle, 0 at its reach, falling all the way', () => {
    expect(candleLight(0)).toBe(1);
    expect(candleLight(CANDLE_REACH)).toBe(0);
    expect(candleLight(CANDLE_REACH * 2)).toBe(0);
    let last = 1;
    for (let d = 0.25; d <= CANDLE_REACH; d += 0.25) {
      const v = candleLight(d);
      expect(v).toBeLessThanOrEqual(last);
      last = v;
    }
  });

  it('A2.7: the lights are a function of the sources and the time only: the same input in any order of frames gives the same lights', () => {
    const src = { girl: { x: 4, y: 4 }, ghosts: [{ x: 1, y: 1 }, { x: 7, y: 6 }], candles: [{ x: 2, y: 2 }] };
    const a = lightList(src, 800);
    lightList(src, 5000);
    lightList(src, 100);
    expect(lightList(src, 800)).toEqual(a);
    expect(a.map((l) => l.kind)).toEqual(['candle', 'candle', 'ghost', 'ghost']);
  });
});
