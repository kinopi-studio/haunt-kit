import { describe, expect, it } from 'vitest';
import { LEVELS, NIGHT_1, PROLOGUE, buildWorld } from '../src/levels';
import { FloorLayer } from '../src/render/floor';
import { BOARDS_PER_TILE, FLOOR_T, paintAmbientOcclusion, paintFloorBoards, paintRug, paintWornPath, pathOf } from '../src/render/materials';
import { mapInfo } from '../src/render/scene';
import { isWall } from '../src/render/surface';
import { windowColumn } from '../src/render/surface';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import type { FakeSurface } from './fixtures/fake-canvas';

const map = (level: (typeof LEVELS)[number]) => mapInfo(buildWorld(level));
const count = (calls: { 0: string }[], name: string): number => calls.filter((c) => c[0] === name).length;

describe('the floor boards', () => {
  it('A1.4: the floor is boards with grain and a dark gap between them', () => {
    const m = map(NIGHT_1);
    const { ctx, calls } = fakeContext();
    paintFloorBoards(ctx, m);
    // Grain lines are wavy curves, at least three on a board.
    expect(count(calls, 'bezierCurveTo')).toBeGreaterThan(m.w * BOARDS_PER_TILE * 3);
    // The gap on the left of each board: a dark strip, 1.6 px wide.
    const gaps = calls.filter((c) => c[0] === 'fillRect' && c[3] === 1.6);
    expect(gaps.length).toBeGreaterThanOrEqual(m.w * BOARDS_PER_TILE);
    // Boards are of several tones.
    const tones = new Set(calls.filter((c) => c[0] === 'set:fillStyle' && /^rgba\([\d.]+, [\d.]+, [\d.]+, 1\)$/.test(String(c[1]))).map((c) => c[1]));
    expect(tones.size).toBeGreaterThan(3);
  });

  it('A1.4: the ends of the boards are staggered from column to column', () => {
    const m = map(NIGHT_1);
    const { ctx, calls } = fakeContext();
    paintFloorBoards(ctx, m);
    const bw = FLOOR_T / BOARDS_PER_TILE;
    // A joint is a 2 px dark strip across a board.
    const joints = calls.filter((c) => c[0] === 'fillRect' && c[4] === 2 && Math.abs((c[3] as number) - bw) < 1e-9);
    expect(joints.length).toBeGreaterThan(m.w * BOARDS_PER_TILE);
    const ys = new Set(joints.map((c) => Math.round(c[2] as number)));
    expect(ys.size).toBeGreaterThan(joints.length / 2);
    // The joints of two neighbouring columns do not line up.
    const column = (gx: number) => new Set(joints.filter((c) => Math.round((c[1] as number) / bw) === gx).map((c) => Math.round(c[2] as number)));
    const [a, b] = [column(3), column(4)];
    expect([...a].filter((y) => b.has(y))).toHaveLength(0);
  });

  it('A1.4: a worn path of paler, scuffed boards runs from under the window toward the bed', () => {
    const m = map(NIGHT_1);
    const route = pathOf(m, windowColumn(m));
    expect(route.from.x).toBeCloseTo(windowColumn(m) + 0.5, 6);
    expect(route.to.x).toBeCloseTo(m.bed!.x + 0.5, 6);
    expect(route.to.y).toBeGreaterThan(route.from.y);
    const { ctx, calls } = fakeContext();
    paintWornPath(ctx, m, windowColumn(m));
    const wide = calls.filter((c) => c[0] === 'set:lineWidth' && (c[1] as number) > FLOOR_T * 0.4);
    expect(wide.length).toBeGreaterThanOrEqual(4);
    expect(count(calls, 'quadraticCurveTo')).toBeGreaterThanOrEqual(5);
    expect(calls.filter((c) => c[0] === 'set:strokeStyle' && /250, 232, 196/.test(String(c[1]))).length).toBeGreaterThan(5);
  });

  it('A1.4: a rug lies under the bed, centred on its tile, with a fringe and a border', () => {
    const { ctx, calls } = fakeContext();
    paintRug(ctx, { x: 4, y: 4 });
    const rects = calls.filter((c) => c[0] === 'fillRect') as unknown as [string, number, number, number, number][];
    const shadow = rects[0]!;
    const centre = shadow[1] - 4 + shadow[3] / 2;
    expect(centre).toBeCloseTo(4.5 * FLOOR_T, 6);
    expect(count(calls, 'strokeRect')).toBeGreaterThanOrEqual(2);
    expect(count(calls, 'lineTo')).toBeGreaterThan(40);
  });

  it('A1.4: the rug is painted on levels that have a bed, and not on a map without one', () => {
    const made: FakeSurface[] = [];
    const base = (bed: boolean) => {
      made.length = 0;
      const info = { ...map(PROLOGUE), bed: bed ? map(PROLOGUE).bed : null };
      const floor = new FloorLayer(info, () => {
        const s = fakeSurface();
        made.push(s);
        return s;
      });
      floor.draw({ darkness: 0.2, dawn: 0, time: 0, lights: [], blooms: [], ranges: [], coach: null, cursor: null, hover: null, sleeper: null, pulse: 0 });
      return made[1]!.calls.filter((c) => c[0] === 'set:strokeStyle' && c[1] === 'rgba(214, 190, 140, .6)').length;
    };
    expect(base(true)).toBeGreaterThan(0);
    expect(base(false)).toBe(0);
    for (const level of LEVELS) expect(map(level).bed, level.id).not.toBeNull();
  });
});

describe('ambient occlusion', () => {
  it('A1.6: every floor edge that touches a wall gets a gradient, and every inner corner a round one', () => {
    for (const level of LEVELS) {
      const m = map(level);
      const { ctx, calls } = fakeContext();
      paintAmbientOcclusion(ctx, m, (x, y) => isWall(m, x, y));
      let edges = 0;
      let corners = 0;
      for (let y = 0; y < m.h; y++) {
        for (let x = 0; x < m.w; x++) {
          if (isWall(m, x, y)) continue;
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) if (isWall(m, x + dx, y + dy)) edges++;
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
            if (isWall(m, x + dx, y) && isWall(m, x, y + dy)) corners++;
          }
        }
      }
      expect(edges, level.id).toBeGreaterThan(20);
      expect(count(calls, 'createLinearGradient'), level.id).toBe(edges);
      expect(count(calls, 'createRadialGradient'), level.id).toBe(corners);
      expect(corners, level.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('A1.6: the base, with its occlusion, is painted once and the later frames only copy it', () => {
    const m = map(NIGHT_1);
    const made: FakeSurface[] = [];
    const floor = new FloorLayer(m, () => {
      const s = fakeSurface();
      made.push(s);
      return s;
    });
    const input = { darkness: 0.2, dawn: 0, time: 0, lights: [], blooms: [], ranges: [], coach: null, cursor: null, hover: null, sleeper: null, pulse: 0 };
    floor.draw(input);
    const painted = made[1]!.calls.length;
    floor.draw({ ...input, time: 900 });
    floor.draw({ ...input, time: 1800 });
    expect(made[1]!.calls.length).toBe(painted);
    expect(made[1]!.calls.filter((c) => c[0] === 'createRadialGradient').length).toBeGreaterThan(3);
  });
});
