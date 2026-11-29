import { describe, expect, it } from 'vitest';
import { NIGHT_1, buildWorld } from '../src/levels';
import { makeCamera, project } from '../src/render/camera';
import { WALL_BACK, WALL_THICKNESS } from '../src/render/geometry';
import { CURTAIN, ET, Materials, WINDOW, paintBackWall, plasterVariant } from '../src/render/materials';
import { mapInfo } from '../src/render/scene';
import { WALL_STRIPS_PER_TILE, drawBackWall, drawCurtains, drawWallBlock, wallBlocks } from '../src/render/walls';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';

const map = mapInfo(buildWorld(NIGHT_1));
const cam = makeCamera(map, 800, 700);
const materials = () => new Materials(() => fakeSurface());

describe('the back wall', () => {
  it('A1.1: the back wall is drawn in strips, each as wide as the wall is at its height, so its face is a trapezoid', () => {
    const { ctx, calls } = fakeContext();
    drawBackWall(ctx, cam, map, fakeSurface() as unknown as CanvasImageSource);
    const strips = calls.filter((c) => c[0] === 'drawImage') as unknown as [string, unknown, number, number, number, number, number, number, number, number][];
    expect(strips).toHaveLength(Math.ceil(WALL_BACK * WALL_STRIPS_PER_TILE));
    let lastWidth = Infinity;
    let lastY = -Infinity;
    strips.forEach((c, i) => {
      const z = WALL_BACK * (1 - i / strips.length);
      const left = project(cam, 1 - WALL_THICKNESS, 1, z);
      const right = project(cam, map.w - 1 + WALL_THICKNESS, 1, z);
      expect(c[6]).toBeCloseTo(left.X, 6);
      expect(c[8]).toBeCloseTo(right.X - left.X, 6);
      expect(c[7]).toBeCloseTo(left.Y, 6);
      // From the top of the wall down, a strip is narrower than the one above it, and lower on the screen.
      expect(c[8]).toBeLessThan(lastWidth);
      expect(c[7]).toBeGreaterThan(lastY);
      lastWidth = c[8];
      lastY = c[7];
      expect(c[2]).toBeCloseTo((1 - WALL_THICKNESS) * ET, 6);
      expect(c[4]).toBeCloseTo((map.w - 2 + 2 * WALL_THICKNESS) * ET, 6);
    });
  });

  it('A1.3: the window has a frame, a pane with a cold gradient and a moon, a sill and a curtain rod, and only where there is a window', () => {
    const withWindow = fakeContext();
    paintBackWall(withWindow.ctx, { w: 9, windowCol: 5, wallpaper: fakeSurface() });
    const without = fakeContext();
    paintBackWall(without.ctx, { w: 9, windowCol: null, wallpaper: fakeSurface() });
    const strokeRects = (calls: typeof withWindow.calls) => calls.filter((c) => c[0] === 'strokeRect');
    expect(strokeRects(withWindow.calls).length).toBe(strokeRects(without.calls).length + 2);
    // The frame sits on the window's column.
    const frame = strokeRects(withWindow.calls).at(-2)!;
    expect(frame[1] as number).toBeCloseTo((5 + WINDOW.x0) * ET, 6);
    const cold = withWindow.calls.filter((c) => c[0] === 'addColorStop' && /rgb\(74, 108, 128\)/.test(String(c[2])));
    expect(cold).toHaveLength(1);
    expect(without.calls.filter((c) => c[0] === 'addColorStop' && /rgb\(74, 108, 128\)/.test(String(c[2])))).toHaveLength(0);
    expect(withWindow.calls.filter((c) => c[0] === 'arc').length).toBeGreaterThan(without.calls.filter((c) => c[0] === 'arc').length);
  });

  it('A1.3: curtains hang on both sides of the window, and the lower rows sway more than the upper ones', () => {
    const m = materials();
    const rows = (sway: number) => {
      const { ctx, calls } = fakeContext();
      drawCurtains(ctx, cam, 5, m, sway);
      return calls.filter((c) => c[0] === 'drawImage').map((c) => c[6] as number);
    };
    const still = rows(0);
    const moving = rows(0.02);
    expect(still).toHaveLength(24);
    // Left curtain: the top row does not move, the hem does.
    expect(moving[0]).toBeCloseTo(still[0]!, 6);
    expect(Math.abs(moving[11]! - still[11]!)).toBeGreaterThan(Math.abs(moving[1]! - still[1]!));
    // The curtains stand on either side of the window, not over its glass.
    const window0 = project(cam, 5 + WINDOW.x0, 1, 1).X;
    const window1 = project(cam, 5 + WINDOW.x1, 1, 1).X;
    expect(still[0]!).toBeLessThan(window0);
    expect(still[12]!).toBeGreaterThan(window1 - 8);
    expect(CURTAIN.w).toBeGreaterThan(0);
  });
});

describe('side walls and the ledge', () => {
  it('A1.2: a side wall is plaster, and the plaster it shows is the one its tile picks, in every frame', () => {
    const m = materials();
    const block = wallBlocks(map).find((b) => b.x === 0 && b.y === 3)!;
    const picture = () => {
      const { ctx, calls } = fakeContext();
      drawWallBlock(ctx, cam, map, block, m);
      return calls.find((c) => c[0] === 'drawImage')![1];
    };
    expect(picture()).toBe(m.plaster(plasterVariant(0, 3)));
    expect(picture()).toBe(picture());
    const others = wallBlocks(map).filter((b) => b.y > 0 && b.y < map.h - 1 && b.x === 0).map((b) => plasterVariant(b.x, b.y));
    expect(new Set(others).size).toBeGreaterThan(1);
  });

  it('A1.2: the plaster is clipped to the face and drawn through one affine transform that is not the whole canvas transform', () => {
    const { ctx, calls } = fakeContext();
    drawWallBlock(ctx, cam, map, wallBlocks(map).find((b) => b.x === 0 && b.y === 3)!, materials());
    const order = calls.map((c) => c[0]);
    expect(order.indexOf('save')).toBeLessThan(order.indexOf('clip'));
    expect(order.indexOf('clip')).toBeLessThan(order.indexOf('transform'));
    expect(order.indexOf('transform')).toBeLessThan(order.indexOf('drawImage'));
    expect(order.indexOf('drawImage')).toBeLessThan(order.indexOf('restore'));
    expect(order).not.toContain('setTransform');
  });

  it('A1.5: the front ledge is a dark section with a lit top edge', () => {
    const { ctx, calls } = fakeContext();
    const ledge = wallBlocks(map).find((b) => b.y === map.h - 1 && b.x === 3)!;
    drawWallBlock(ctx, cam, map, ledge, materials());
    const fills = calls.filter((c) => c[0] === 'set:fillStyle').map((c) => String(c[1]));
    // A dark face and a lighter top.
    const channel = (s: string) => Number(/rgb\((\d+)/.exec(s)?.[1] ?? 255);
    expect(channel(fills[0]!)).toBeLessThan(50);
    expect(channel(fills.find((f) => /rgb\(98/.test(f))!)).toBeGreaterThan(channel(fills[0]!));
    // The lit edge is a stroke of warm light, two pixels wide, drawn along the front of the top.
    const strokes = calls.map((c, i) => (c[0] === 'set:strokeStyle' && /255, 226, 170, \.8/.test(String(c[1])) ? i : -1)).filter((i) => i >= 0);
    expect(strokes).toHaveLength(1);
    expect(calls[strokes[0]! + 1]).toEqual(['set:lineWidth', 2]);
    // The cut edge is a picture of the section: its core is darker than its top.
    expect(calls.filter((c) => c[0] === 'drawImage')).toHaveLength(1);
  });
});
