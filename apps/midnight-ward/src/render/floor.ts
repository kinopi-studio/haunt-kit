import { project } from './camera';
import type { Camera } from './camera';
import { AMBER, ROOM, TEAL } from './theme';
import { FLOOR_T, paintAmbientOcclusion, paintFloorBoards, paintRug, paintWornPath } from './materials';
import { ctxOf, isWall, windowColumn } from './surface';
import { paintWindowTarget } from './props';
import type { MapInfo, Surface, SurfaceFactory, Tile } from './surface';

/** Pixels per tile in the floor texture. */
export const TEXTURE_TILE = FLOOR_T;
/** How many horizontal strips each tile row is cut into when the floor is projected. */
export const STRIPS_PER_ROW = 16;

export interface RangeMark {
  x: number;
  y: number;
  /** Manhattan radius in tiles. */
  r: number;
  tone: 'bell' | 'candle' | 'ghost';
}

export interface FloorInput {
  ranges: RangeMark[];
  /** The tile the coach points at. */
  coach: Tile | null;
  /** The keyboard cursor. */
  cursor: Tile | null;
  /** The tile under the pointer, and whether an item may go there. */
  hover: (Tile & { ok: boolean }) | null;
  /** Pulse of the coach tile, 0 to 1. */
  pulse: number;
}

const RANGE_TONE: Record<RangeMark['tone'], { fill: string; line: string }> = {
  bell: { fill: 'rgba(232, 184, 90, .10)', line: 'rgba(232, 184, 90, .55)' },
  candle: { fill: 'rgba(242, 165, 69, .10)', line: 'rgba(242, 165, 65, .5)' },
  ghost: { fill: 'rgba(127, 209, 199, .08)', line: 'rgba(127, 209, 199, .6)' },
};

/**
 * The painted floor, once: boards with grain and gaps, wall tiles left dark, the worn path from the window toward the
 * bed, the rug under the bed, and ambient occlusion along every wall and in every corner. The moonlight itself is
 * light, not paint: it belongs to the light layer.
 */
function drawBase(ctx: CanvasRenderingContext2D, map: MapInfo): void {
  const T = TEXTURE_TILE;
  paintFloorBoards(ctx, map);
  ctx.fillStyle = ROOM.void;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (isWall(map, x, y)) ctx.fillRect(x * T, y * T, T, T);
  const wx = windowColumn(map);
  if (!isWall(map, wx, 1)) paintWornPath(ctx, map, wx);
  if (map.bed) paintRug(ctx, map.bed);
  if (map.window) paintWindowTarget(ctx, map.window, T);
  paintAmbientOcclusion(ctx, map, (x, y) => isWall(map, x, y));
}

function diamond(ctx: CanvasRenderingContext2D, map: MapInfo, mark: RangeMark): void {
  const T = TEXTURE_TILE;
  const tone = RANGE_TONE[mark.tone];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isWall(map, x, y) || Math.abs(x - mark.x) + Math.abs(y - mark.y) > mark.r) continue;
      ctx.fillStyle = tone.fill;
      ctx.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
      ctx.strokeStyle = tone.line;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.strokeRect(x * T + 6, y * T + 6, T - 12, T - 12);
      ctx.setLineDash([]);
    }
  }
}

/**
 * The floor as two top-down textures. `surface` is the painted floor (boards, rug, ambient occlusion): it never
 * changes, so it is copied once from the cached base and then projected under the light. `marks` is what the plan puts
 * on the floor (range diamonds, the coach tile, the pointer and keyboard cursors): it is projected after the light, so
 * that the dark never hides it.
 */
export class FloorLayer {
  readonly surface: Surface;
  private readonly base: Surface;
  /** The marks of the plan, transparent where there are none. */
  readonly marks: Surface;
  private baseDrawn = false;
  private marked = false;

  constructor(
    private readonly map: MapInfo,
    make: SurfaceFactory,
  ) {
    const size = (s: Surface): Surface => {
      s.width = map.w * TEXTURE_TILE;
      s.height = map.h * TEXTURE_TILE;
      return s;
    };
    this.surface = size(make());
    this.base = size(make());
    this.marks = size(make());
  }

  /** True while the marks surface has something on it that must be projected. */
  get hasMarks(): boolean {
    return this.marked;
  }

  draw(input: FloorInput): void {
    const { map } = this;
    const T = TEXTURE_TILE;
    if (!this.baseDrawn) {
      drawBase(ctxOf(this.base), map);
      const ctx = ctxOf(this.surface);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.base as unknown as CanvasImageSource, 0, 0);
      this.baseDrawn = true;
    }

    const any = input.ranges.length > 0 || !!input.coach || !!input.hover || !!input.cursor;
    if (!any && !this.marked) return;
    const ctx = ctxOf(this.marks);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, map.w * T, map.h * T);
    this.marked = any;
    for (const mark of input.ranges) diamond(ctx, map, mark);

    if (input.coach) {
      const { x, y } = input.coach;
      ctx.fillStyle = `rgba(242, 165, 65, ${0.14 + 0.18 * input.pulse})`;
      ctx.fillRect(x * T + 4, y * T + 4, T - 8, T - 8);
      ctx.strokeStyle = `rgba(255, 205, 130, ${0.55 + 0.45 * input.pulse})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(x * T + 6, y * T + 6, T - 12, T - 12);
    }
    if (input.hover) {
      const { x, y, ok } = input.hover;
      ctx.strokeStyle = ok ? 'rgba(242, 165, 65, .85)' : 'rgba(232, 217, 181, .35)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 7]);
      ctx.strokeRect(x * T + 8, y * T + 8, T - 16, T - 16);
      ctx.setLineDash([]);
    }
    if (input.cursor) {
      const { x, y } = input.cursor;
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 3;
      ctx.strokeRect(x * T + 3, y * T + 3, T - 6, T - 6);
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1;
      ctx.strokeRect(x * T + 8, y * T + 8, T - 16, T - 16);
    }
  }
}

/**
 * Draws the floor texture on the canvas, cut into horizontal strips. Each strip is placed between the projected
 * top and bottom edges of its slice of the floor, at the scale of its depth, so the floor narrows away from the
 * camera without any per-pixel work.
 */
export function drawFloorStrips(ctx: CanvasRenderingContext2D, cam: Camera, texture: Surface, map: Pick<MapInfo, 'w' | 'h'>): void {
  const T = TEXTURE_TILE;
  const slice = T / STRIPS_PER_ROW;
  for (let i = 0; i < map.h * STRIPS_PER_ROW; i++) {
    const top = i / STRIPS_PER_ROW;
    const a = project(cam, 0, top, 0);
    const b = project(cam, map.w, top, 0);
    const c = project(cam, 0, (i + 1) / STRIPS_PER_ROW, 0);
    // A 0.75 px overlap hides the seams between strips.
    ctx.drawImage(texture as unknown as CanvasImageSource, 0, i * slice, map.w * T, slice, a.X, a.Y, b.X - a.X, c.Y - a.Y + 0.75);
  }
}
