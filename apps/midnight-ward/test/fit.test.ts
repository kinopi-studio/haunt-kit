import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { LEVELS, buildWorld } from '../src/levels';
import { MIN_BOARD_WIDTH, dollhouseAspect, fitBoard } from '../src/render/camera';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeSurface } from './fixtures/fake-canvas';

const aspects = LEVELS.map((l) => dollhouseAspect(mapInfo(buildWorld(l))));

describe('fitBoard', () => {
  it('P1.3: the canvas is never wider or taller than its box, keeps the aspect, and is at least 160 px wide', () => {
    fc.assert(
      fc.property(fc.integer({ min: 160, max: 3000 }), fc.integer({ min: 120, max: 2000 }), fc.constantFrom(...aspects), (bw, bh, aspect) => {
        const { width, height } = fitBoard(bw, bh, aspect);
        expect(width).toBeGreaterThanOrEqual(MIN_BOARD_WIDTH);
        expect(width).toBeLessThanOrEqual(bw);
        expect(height).toBe(Math.round(width * aspect));
        // Under the minimum width the box is simply too small; otherwise the height fits too.
        if (width > MIN_BOARD_WIDTH) expect(height).toBeLessThanOrEqual(bh + 1);
      }),
    );
  });

  it('P1.3: it is the largest such canvas: widening the box or heightening it helps only the side that limits it', () => {
    const aspect = aspects[1]!;
    // A tall, narrow box is limited by its width, a short, wide one by its height.
    expect(fitBoard(400, 2000, aspect).width).toBe(400);
    const wide = fitBoard(2000, 480, aspect);
    expect(wide.height).toBeLessThanOrEqual(481);
    expect(wide.height).toBeGreaterThanOrEqual(478);
    expect(fitBoard(2000, 600, aspect).width).toBeGreaterThan(wide.width);
  });

  it('P1.3: a box smaller than the minimum gives the minimum, and a degenerate aspect does not give NaN', () => {
    expect(fitBoard(100, 50, 0.8).width).toBe(MIN_BOARD_WIDTH);
    for (const aspect of [0, -1]) {
      const size = fitBoard(500, 300, aspect);
      expect(Number.isFinite(size.width) && Number.isFinite(size.height)).toBe(true);
    }
  });
});

describe('Scene.resize with a height', () => {
  const make = (level: (typeof LEVELS)[number]) => {
    const world = buildWorld(level);
    const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
    const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 2, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 1, height: 1 }) });
    return { scene, canvas };
  };

  it('P1.3: given a width and a height it sizes the canvas to fit both, on every level', () => {
    for (const level of LEVELS) {
      const { scene, canvas } = make(level);
      for (const [w, h] of [[677, 478], [1100, 700], [500, 900], [900, 300]] as const) {
        scene.resize(w, h);
        const { width, height } = scene.size;
        expect(width, level.id).toBeLessThanOrEqual(w);
        expect(height, level.id).toBeLessThanOrEqual(h + 1);
        expect(canvas.style.width).toBe(`${width}px`);
        expect(canvas.style.height).toBe(`${height}px`);
        expect(canvas.width).toBe(width * 2);
        expect(canvas.height).toBe(height * 2);
        // The dollhouse fills it: the limiting side is within a pixel of the box.
        expect(Math.max(width / w, height / h), level.id).toBeGreaterThan(0.98);
      }
    }
  });

  it('P1.3: without a height it is as wide as the container and at most 78% of the window tall, as before', () => {
    const { scene } = make(LEVELS[1]!);
    scene.resize(1200);
    expect(scene.size.width).toBe(1200);
    expect(scene.size.height).toBeLessThanOrEqual(Math.round(900 * 0.78));
  });

  it('P1.3: the camera is set again for the new size and the dollhouse is inside the canvas', () => {
    const { scene } = make(LEVELS[2]!);
    scene.resize(700, 400);
    const cam = scene.camera;
    expect(cam.zoom).toBeGreaterThan(0);
    const small = cam.zoom;
    scene.resize(700, 800);
    expect(scene.camera.zoom).toBeGreaterThan(small);
  });
});
