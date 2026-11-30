import { describe, expect, it } from 'vitest';
import { NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, PROLOGUE, buildWorld } from '../src/levels';
import { makeCamera, project } from '../src/render/camera';
import { FloorLayer } from '../src/render/floor';
import { WALL_THICKNESS, interiorSlab } from '../src/render/geometry';
import { Materials } from '../src/render/materials';
import { mapInfo } from '../src/render/scene';
import { drawWallBlock, drawWallRims, slab, wallBlocks } from '../src/render/walls';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';

const prologue = mapInfo(buildWorld(PROLOGUE));
const cam = makeCamera(prologue, 800, 700);
const materials = () => new Materials(() => fakeSurface());

describe('first-night: the wall', () => {
  it('F6.1: an interior wall of the Prologue is a slab as thick as the outer walls, centred on its tile', () => {
    // The Prologue's wall is the column x = 4: tiles (4, 1) and (4, 2) above the gap and (4, 4) and (4, 5) below it.
    for (const y of [1, 2, 4, 5]) {
      const s = interiorSlab(prologue, 4, y)!;
      expect(s).not.toBeNull();
      expect(s.x1 - s.x0).toBeCloseTo(WALL_THICKNESS, 9);
      expect((s.x0 + s.x1) / 2).toBeCloseTo(4.5, 9);
      expect([s.y0, s.y1]).toEqual([y, y + 1]);
      expect(slab(prologue, 4, y)).toEqual(s);
    }
    // The outer walls are as thick as that, on the side that faces the floor.
    const left = slab(prologue, 0, 3);
    expect(left.x1 - left.x0).toBeCloseTo(WALL_THICKNESS, 9);
  });

  it('F6.1: the outer walls, a pillar and the old callers without a wall set are drawn as before', () => {
    expect(interiorSlab(prologue, 0, 3)).toBeNull();
    expect(interiorSlab(prologue, 4, 3)).toBeNull();
    const pillar = { w: 5, h: 5, walls: new Set([2 * 5 + 2]) };
    expect(interiorSlab(pillar, 2, 2)).toBeNull();
    expect(slab({ w: 9, h: 7 }, 4, 2)).toEqual({ x0: 4, x1: 5, y0: 2, y1: 3 });
    for (const level of [NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4]) {
      const map = mapInfo(buildWorld(level));
      for (const b of wallBlocks(map)) expect(interiorSlab(map, b.x, b.y)).toBeNull();
    }
  });

  it('F6.1: a horizontal run of wall is a slab in y', () => {
    const rows = { w: 7, h: 7, walls: new Set([3 * 7 + 2, 3 * 7 + 3, 3 * 7 + 4]) };
    const s = interiorSlab(rows, 3, 3)!;
    expect(s.y1 - s.y0).toBeCloseTo(WALL_THICKNESS, 9);
    expect([s.x0, s.x1]).toEqual([3, 4]);
  });

  it('F6.1: the top of a slab is the outer walls\u2019 cap, its end face is plaster, and its top edges are lit', () => {
    const { ctx, calls } = fakeContext();
    const blocks = wallBlocks(prologue);
    const end = blocks.find((b) => b.x === 4 && b.y === 2)!;
    drawWallBlock(ctx, cam, prologue, end, materials());
    // The south end of the north part faces the gap: a plaster face is drawn there, and it is as wide as the slab, not as a tile.
    expect(calls.some((c) => c[0] === 'drawImage')).toBe(true);
    const south = project(cam, 4 + (1 - WALL_THICKNESS) / 2, 3, 0);
    const south2 = project(cam, 4 + 1 - (1 - WALL_THICKNESS) / 2, 3, 0);
    const bottom = calls.filter((c) => c[0] === 'moveTo' || c[0] === 'lineTo').map((c) => c.slice(1) as [number, number]);
    expect(bottom.some(([x, y]) => Math.abs(x - south.X) < 0.01 && Math.abs(y - south.Y) < 0.01)).toBe(true);
    expect(bottom.some(([x, y]) => Math.abs(x - south2.X) < 0.01 && Math.abs(y - south2.Y) < 0.01)).toBe(true);
    const rims = fakeContext();
    drawWallRims(rims.ctx, cam, prologue, [end]);
    // Both long edges of the slab and its south edge catch the light.
    expect(rims.calls.filter((c) => c[0] === 'stroke').length).toBeGreaterThanOrEqual(3);
  });

  it('F6.2: the floor under an interior wall is not painted black, and the opening is shaded at the ends of the wall', () => {
    const surfaces: ReturnType<typeof fakeSurface>[] = [];
    const layer = new FloorLayer(prologue, () => {
      const s = fakeSurface();
      surfaces.push(s);
      return s;
    });
    layer.draw({ ranges: [], coach: null, cursor: null, hover: null, pulse: 0 });
    const all = surfaces.flatMap((s) => s.calls);
    const T = surfaces[0]!.width / prologue.w;
    const voids = all.filter((c) => c[0] === 'fillRect' && c[3] === T && c[4] === T);
    // Outer wall tiles are black, the five tiles of the wall column are not.
    expect(voids.some((c) => c[1] === 4 * T && c[2] === 1 * T)).toBe(false);
    expect(voids.some((c) => c[1] === 0 && c[2] === 0)).toBe(true);
    // Two radial shades, one at each end of the wall that faces the gap.
    expect(all.filter((c) => c[0] === 'createRadialGradient').length).toBeGreaterThanOrEqual(2);
  });

  it('F6.3: movement and the solver still see whole wall tiles', () => {
    expect(prologue.walls.has(1 * prologue.w + 4)).toBe(true);
    expect(prologue.walls.has(3 * prologue.w + 4)).toBe(false);
  });
});
