import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeNames } from '../src/content';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, PROLOGUE, buildWorld } from '../src/levels';
import { makeCamera } from '../src/render/camera';
import { FloorLayer } from '../src/render/floor';
import { GHOST_BOXES, ghostBox, drawGhost, drawShade, drawSnuffer } from '../src/render/ghosts';
import { CLOCK, drawClock, handAngle } from '../src/render/props';
import { Scene, mapInfo, usesClock } from '../src/render/scene';
import { drawCandle, drawWisp } from '../src/render/sprites';
import { AMBER } from '../src/render/theme';
import { ITEM_LABEL } from '../src/screens/icons';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

const look = { time: 0, phase: 0, highlight: false };
const record = (draw: (ctx: CanvasRenderingContext2D) => void): Call[] => {
  const { ctx, calls } = fakeContext();
  draw(ctx);
  return calls;
};
/** Every number given to a path call: the extent of a drawn outline. */
const extent = (calls: Call[]): { w: number; h: number; top: number } => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of calls) {
    if (!['moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo'].includes(c[0])) continue;
    const nums = c.slice(1) as number[];
    nums.forEach((n, i) => (i % 2 === 0 ? xs : ys).push(n));
  }
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), top: Math.min(...ys) };
};
/** Calls as text, so that two recordings compare by what was drawn and not by the gradient stubs in them. */
const text = (calls: Call[]): string => JSON.stringify(calls);
const here = import.meta.dirname;
const src = (file: string): string => readFileSync(join(here, '../src/render', file), 'utf8');

describe('the new ghosts', () => {
  it('G3.1: the shade is tall and thin: taller than a wisp and narrower, with a darker body', () => {
    const shade = record((c) => drawShade(c, look));
    const wisp = record((c) => drawWisp(c, look));
    expect(extent(shade).h).toBeGreaterThan(extent(wisp).h * 1.15);
    expect(GHOST_BOXES.shade!.head).toBeLessThan(GHOST_BOXES.wisp!.head - 0.2);
    const bodyStops = (calls: Call[]): string[] => calls.filter((c) => c[0] === 'addColorStop').map((c) => String(c[2]));
    const lum = (rgba: string): number => {
      const [r, g, b] = /rgba?\((\d+), (\d+), (\d+)/.exec(rgba)!.slice(1).map(Number) as [number, number, number];
      return (r + g + b) / 3;
    };
    const topOf = (calls: Call[]): number => lum(bodyStops(calls).find((s) => /rgba\((?:1[0-9]{2}|2[0-9]{2}), /.test(s))!);
    // The shade's lit crown is darker than the wisp's.
    expect(topOf(shade)).toBeLessThan(topOf(wisp));
  });

  it('G3.2: the snuffer is small and hunched and carries a long hook: lower than a wisp, with a brass cup and a rod', () => {
    const snuffer = record((c) => drawSnuffer(c, look));
    expect(GHOST_BOXES.snuffer!.head).toBeGreaterThan(GHOST_BOXES.wisp!.head + 0.1);
    // The rod is a stroked line much longer than the body is wide.
    const lines = snuffer.filter((c) => c[0] === 'lineTo');
    expect(lines.length).toBeGreaterThan(0);
    expect(extent(snuffer).h).toBeGreaterThan(1.0);
    expect(snuffer.some((c) => c[0] === 'set:fillStyle' && /^#f1d37e|CanvasGradient|object/.test(String(c[1])) )).toBeTruthy();
  });

  it('G3.1 / G3.2: the shade, the snuffer and the wisps have three different silhouettes', () => {
    const outlines = [drawShade, drawSnuffer, drawWisp].map((f) => JSON.stringify(record((c) => f(c, look)).filter((c) => ['moveTo', 'bezierCurveTo', 'quadraticCurveTo'].includes(c[0]))));
    expect(new Set(outlines).size).toBe(3);
    expect(ghostBox('unknown')).toBe(GHOST_BOXES.wisp);
    const boxes = Object.values(GHOST_BOXES).map((b) => b.head);
    expect(new Set(boxes).size).toBe(3);
    // drawGhost picks the drawing by kind.
    expect(text(record((c) => drawGhost(c, 'shade', look)))).toEqual(text(record((c) => drawShade(c, look))));
    expect(text(record((c) => drawGhost(c, 'snuffer', look)))).toEqual(text(record((c) => drawSnuffer(c, look))));
    expect(text(record((c) => drawGhost(c, 'wisp', look)))).toEqual(text(record((c) => drawWisp(c, look))));
  });

  it('G3.6: drawing is deterministic, and ghosts.ts and props.ts use no Math.random and no clock', () => {
    expect(text(record((c) => drawShade(c, { ...look, time: 700 })))).toEqual(text(record((c) => drawShade(c, { ...look, time: 700 }))));
    expect(text(record((c) => drawSnuffer(c, { ...look, time: 700 })))).toEqual(text(record((c) => drawSnuffer(c, { ...look, time: 700 }))));
    for (const file of ['ghosts.ts', 'props.ts']) expect(src(file), file).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
  });

  it('G3.6: a ghost at dawn fades with its alpha, and a ghost under a lit candle gets a rim', () => {
    for (const f of [drawShade, drawSnuffer]) {
      expect(record((c) => f(c, { ...look, fade: 0.5 })).some((c) => c[0] === 'set:globalAlpha' && c[1] === 0.5)).toBe(true);
      const lit = record((c) => f(c, { ...look, light: { lit: 0.9, side: 1 } }));
      expect(lit.filter((c) => c[0] === 'clip').length).toBeGreaterThan(0);
    }
  });

  it('G3.7: the shade and the snuffer have names for the spec book and the labels, and the candle has a tray name', () => {
    const names = makeNames(buildWorld(NIGHT_3).actors);
    expect(names.title('snuffer')).toBe('Snuffer');
    const shade = makeNames(buildWorld(NIGHT_2).actors);
    expect(shade.title('shade')).toBe('Shade');
    expect(ITEM_LABEL.candle).toBe('Candle');
  });
});

describe('the window, the clock and the candle', () => {
  it('G3.3: the map carries the window target of the level, and only a level with a W has one', () => {
    expect(mapInfo(buildWorld(NIGHT_2)).window).toEqual({ x: 5, y: 1 });
    for (const level of [PROLOGUE, NIGHT_1, NIGHT_3, NIGHT_4]) expect(mapInfo(buildWorld(level)).window ?? null, level.id).toBeNull();
  });

  it('G3.3: the floor paints the window target on its tile, and nothing when the map has none', () => {
    const paint = (window: { x: number; y: number } | null): Call[] => {
      const made: ReturnType<typeof fakeSurface>[] = [];
      const world = buildWorld(NIGHT_2);
      const floor = new FloorLayer({ ...mapInfo(world), window }, () => {
        const s = fakeSurface();
        made.push(s);
        return s;
      });
      floor.draw({ ranges: [], coach: null, cursor: null, hover: null, pulse: 0 });
      return made.flatMap((s) => s.calls);
    };
    const withWindow = paint({ x: 5, y: 1 }).filter((c) => c[0] === 'strokeRect');
    const without = paint(null).filter((c) => c[0] === 'strokeRect');
    expect(withWindow.length).toBe(without.length + 1);
    expect(withWindow.length).toBeGreaterThan(0);
  });

  it('G3.4: a clock hangs only in a level whose specs use the clock, and its hand is a function of the bell', () => {
    expect(LEVELS.filter((l) => usesClock(buildWorld(l))).map((l) => l.id)).toEqual(['night2', 'night4', 'night5']);
    expect(mapInfo(buildWorld(NIGHT_2)).clock).toBe(true);
    expect(mapInfo(buildWorld(NIGHT_3)).clock).toBe(false);
    expect(handAngle(0)).toBe(0);
    expect(handAngle(3)).toBeCloseTo(Math.PI / 2, 9);
    expect(handAngle(6)).toBeCloseTo(Math.PI, 9);
    expect(handAngle(12)).toBeCloseTo(Math.PI * 2, 9);
    expect(handAngle(40)).toBe(handAngle(12));
    const cam = makeCamera({ w: 9, h: 8 }, 800, 700);
    const hand = (tick: number): unknown => record((c) => drawClock(c, cam, tick, 0)).filter((c) => c[0] === 'lineTo').at(-1);
    expect(hand(3)).not.toEqual(hand(4));
    expect(hand(3)).toEqual(hand(3));
    expect(CLOCK.x).toBeLessThan(5);
  });

  it('G3.4: the scene draws the clock for Night II and not for Night I, and the hand follows the frame\u2019s bell', () => {
    const draw = (level: typeof NIGHT_1, tick: number): Call[] => {
      const world = buildWorld(level);
      world.tick = tick;
      const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
      const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => true, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
      scene.resize(600);
      scene.setWorld(world, { animate: false });
      canvas.calls.length = 0;
      scene.draw(0);
      return canvas.calls;
    };
    const transforms = (calls: Call[]): number => calls.filter((c) => c[0] === 'transform').length;
    expect(transforms(draw(NIGHT_2, 0))).toBeGreaterThan(transforms(draw(NIGHT_1, 0)));
    expect(JSON.stringify(draw(NIGHT_2, 3))).not.toEqual(JSON.stringify(draw(NIGHT_2, 4)));
  });

  it('G3.5: a lit candle draws an amber flame and no smoke; a snuffed one draws no flame and smoke, still when motion is reduced', () => {
    const lit = record((c) => drawCandle(c, true, 500));
    const out = record((c) => drawCandle(c, false, 500));
    const reduced = record((c) => drawCandle(c, false, 0));
    const amber = (calls: Call[]): boolean => calls.some((c) => c[0] === 'set:fillStyle' && c[1] === AMBER);
    const smoke = (calls: Call[]): number => calls.filter((c) => c[0] === 'arc').length;
    expect(amber(lit)).toBe(true);
    expect(amber(out)).toBe(false);
    expect(smoke(lit)).toBe(0);
    expect(smoke(out)).toBeGreaterThanOrEqual(3);
    expect(smoke(reduced)).toBeGreaterThanOrEqual(3);
    // Moving smoke differs from frame to frame; reduced smoke does not.
    expect(JSON.stringify(record((c) => drawCandle(c, false, 900)))).not.toEqual(JSON.stringify(out));
    expect(JSON.stringify(record((c) => drawCandle(c, false, 0)))).toEqual(JSON.stringify(reduced));
  });
});
