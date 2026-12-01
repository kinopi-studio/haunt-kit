import { project } from './camera';
import { chalkLoop } from './chalk';
import type { Pt } from './chalk';
import { hash2 } from './rng';
import { interiorSlab } from './geometry';
import type { SlabRect } from './geometry';
import type { Trail } from '../intent';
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
  /** The footprints of the ghosts (F4). Left out, there are none. */
  trails?: readonly Trail[];
  /** The tiles an item may go to (F5.1), and the one that glows strongest (F2.4). Left out, there are none. */
  glow?: readonly Tile[];
  strong?: Tile | null;
}

/** The ink of a footprint: the ghost's teal, faint. The bar that ends a blocked trail is parchment. */
const PRINT = 'rgba(127, 209, 199, ';
const BAR = 'rgba(232, 217, 181, .6)';

/**
 * Draws the footprints of the ghosts on the marks texture (F4.1, F4.3). A print is two small ovals, one foot ahead of the other, turned
 * along the step and fainter by a fifth for each step along the trail. A blocked trail ends with a short bar across its last print.
 */
export function drawTrails(ctx: CanvasRenderingContext2D, trails: readonly Trail[], T: number): void {
  for (const trail of trails) {
    trail.prints.forEach((p, i) => {
      const cx = (p.x + 0.5) * T;
      const cy = (p.y + 0.5) * T;
      const along = Math.atan2(p.dy, p.dx);
      ctx.fillStyle = `${PRINT}${Math.max(0.28, 0.62 - 0.12 * i).toFixed(2)})`;
      for (const side of [-1, 1] as const) {
        // The left foot is ahead on even prints and the right foot on odd ones.
        const ahead = (side === (i % 2 === 0 ? -1 : 1) ? 1 : -1) * T * 0.09;
        const fx = cx + Math.cos(along) * ahead - Math.sin(along) * side * T * 0.1;
        const fy = cy + Math.sin(along) * ahead + Math.cos(along) * side * T * 0.1;
        ctx.beginPath();
        ctx.ellipse(fx, fy, T * 0.13, T * 0.075, along, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const last = trail.prints.at(-1);
    if (trail.blocked && last) {
      const cx = (last.x + 0.5) * T + last.dx * T * 0.36;
      const cy = (last.y + 0.5) * T + last.dy * T * 0.36;
      ctx.strokeStyle = BAR;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - last.dy * T * 0.22, cy + last.dx * T * 0.22);
      ctx.lineTo(cx + last.dy * T * 0.22, cy - last.dx * T * 0.22);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
}

/** A seed for the mark of a tile: the same tile, and the same kind of mark, always gets the same wobble. */
const seedAt = (x: number, y: number, kind: number): number => (hash2(x, y, kind) * 4294967296) >>> 0;

/** Strokes a polyline by hand: quadratic curves from midpoint to midpoint, so that the line bends and does not run in straight sides. */
function strokeLine(ctx: CanvasRenderingContext2D, pts: readonly Pt[], ox: number, oy: number): void {
  ctx.beginPath();
  ctx.moveTo(ox + pts[0]!.x, oy + pts[0]!.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    ctx.quadraticCurveTo(ox + p.x, oy + p.y, ox + (p.x + q.x) / 2, oy + (p.y + q.y) / 2);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(ox + last.x, oy + last.y);
  ctx.stroke();
}

/** A tile marked with a rough loop of chalk or ink (a loop does not close and does not run straight). `loops` of them lie one inside another. */
function chalkSquare(ctx: CanvasRenderingContext2D, tile: Tile, T: number, kind: number, color: string, width: number, inset: number, loops = 1): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let l = 0; l < loops; l++) strokeLine(ctx, chalkLoop(seedAt(tile.x, tile.y, kind + l), T, inset + l * T * 0.06)[0]!, tile.x * T, tile.y * T);
}

/** The ink of the marks on the floor: a pale chalk, so that the dark of the room never hides it. */
const CHALK = (alpha: number): string => `rgba(243, 230, 196, ${alpha.toFixed(2)})`;

/**
 * A tile an item may go to (F5.1): a rough loop of chalk in the tile. The strongest tile has two loops and a heavier line, and breathes
 * with `pulse` (the line is heavier, not brighter in a halo). The marks are made from the tile, so they do not move from frame to frame.
 */
export function drawGlow(ctx: CanvasRenderingContext2D, glow: readonly Tile[], strong: Tile | null, pulse: number, T: number): void {
  for (const tile of glow) {
    if (strong && strong.x === tile.x && strong.y === tile.y) continue;
    chalkSquare(ctx, tile, T, 11, CHALK(0.5), 2, T * 0.2);
  }
  if (strong) chalkSquare(ctx, strong, T, 31, CHALK(0.92), 4 + 1.5 * pulse, T * 0.12, 2);
}

const RANGE_TONE: Record<RangeMark['tone'], { line: string }> = {
  bell: { line: 'rgba(232, 184, 90, .6)' },
  candle: { line: 'rgba(242, 165, 65, .55)' },
  ghost: { line: 'rgba(127, 209, 199, .65)' },
};

/**
 * The painted floor, once: boards with grain and gaps, wall tiles left dark, the worn path from the window toward the
 * bed, the rug under the bed, and ambient occlusion along every wall and in every corner. The moonlight itself is
 * light, not paint: it belongs to the light layer.
 */
/**
 * The shade a slab of an interior wall throws on the floor on each side of it, and a darker one past its ends, where the way through
 * is. The tile of such a wall is floor with a slab standing on it, so no black is painted over it (F6.1, F6.2).
 */
function paintSlabShadow(ctx: CanvasRenderingContext2D, map: MapInfo, slab: SlabRect, T: number): void {
  const depth = T * 0.3;
  const vertical = slab.y1 - slab.y0 > slab.x1 - slab.x0;
  const near = (x: number, y: number): boolean => isWall(map, Math.floor(x), Math.floor(y));
  const side = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0, 0, 0, .6)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  const { x0, x1, y0, y1 } = { x0: slab.x0 * T, x1: slab.x1 * T, y0: slab.y0 * T, y1: slab.y1 * T };
  // Past an end of the wall (not into the next block of it) lies the opening: a soft shade round the end, so that it reads as a gap.
  const end = (cx: number, cy: number): void => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, depth * 2.6);
    g.addColorStop(0, 'rgba(0, 0, 0, .55)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - depth * 2.6, cy - depth * 2.6, depth * 5.2, depth * 5.2);
  };
  if (vertical) {
    side(x0, 0, x0 - depth, 0, x0 - depth, y0, depth, y1 - y0);
    side(x1, 0, x1 + depth, 0, x1, y0, depth, y1 - y0);
    if (!near(slab.x0, slab.y0 - 0.5)) end((x0 + x1) / 2, y0);
    if (!near(slab.x0, slab.y1 + 0.5)) end((x0 + x1) / 2, y1);
  } else {
    side(0, y0, 0, y0 - depth, x0, y0 - depth, x1 - x0, depth);
    side(0, y1, 0, y1 + depth, x0, y1, x1 - x0, depth);
    if (!near(slab.x0 - 0.5, slab.y0)) end(x0, (y0 + y1) / 2);
    if (!near(slab.x1 + 0.5, slab.y0)) end(x1, (y0 + y1) / 2);
  }
}

function drawBase(ctx: CanvasRenderingContext2D, map: MapInfo): void {
  const T = TEXTURE_TILE;
  paintFloorBoards(ctx, map);
  ctx.fillStyle = ROOM.void;
  const slabs: SlabRect[] = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (!isWall(map, x, y)) continue;
      const slab = interiorSlab(map, x, y);
      if (slab) slabs.push(slab);
      else ctx.fillRect(x * T, y * T, T, T);
    }
  }
  const wx = windowColumn(map);
  if (!isWall(map, wx, 1)) paintWornPath(ctx, map, wx);
  if (map.bed) paintRug(ctx, map.bed);
  if (map.window) paintWindowTarget(ctx, map.window, T);
  // The tile of an interior slab is floor: only the outer walls and the pillars shade the tiles beside them.
  paintAmbientOcclusion(ctx, map, (x, y) => isWall(map, x, y) && interiorSlab(map, x, y) === null);
  for (const slab of slabs) paintSlabShadow(ctx, map, slab, T);
}

function diamond(ctx: CanvasRenderingContext2D, map: MapInfo, mark: RangeMark): void {
  const T = TEXTURE_TILE;
  const tone = RANGE_TONE[mark.tone];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isWall(map, x, y) || Math.abs(x - mark.x) + Math.abs(y - mark.y) > mark.r) continue;
      // One rough loop of ink in each tile of the range, in the tone of what it reaches from; no fill and no dash.
      chalkSquare(ctx, { x, y }, T, 5, tone.line, 1.8, T * 0.16);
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

    const trails = input.trails ?? [];
    const any = input.ranges.length > 0 || !!input.coach || !!input.hover || !!input.cursor || trails.some((t) => t.prints.length > 0) || (input.glow?.length ?? 0) > 0 || !!input.strong;
    if (!any && !this.marked) return;
    const ctx = ctxOf(this.marks);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, map.w * T, map.h * T);
    this.marked = any;
    for (const mark of input.ranges) diamond(ctx, map, mark);
    drawGlow(ctx, input.glow ?? [], input.strong ?? null, input.pulse, T);
    drawTrails(ctx, trails, T);

    if (input.coach) {
      // The tile the coach points at: two loops, heavier than the rest, in a warm ink.
      chalkSquare(ctx, input.coach, T, 51, `rgba(255, 214, 150, ${(0.7 + 0.3 * input.pulse).toFixed(2)})`, 4.5, T * 0.1, 2);
    }
    if (input.hover) {
      const { x, y, ok } = input.hover;
      chalkSquare(ctx, { x, y }, T, 71, ok ? 'rgba(255, 214, 150, .9)' : 'rgba(232, 217, 181, .4)', 3, T * 0.12);
    }
    if (input.cursor) {
      // The keyboard cursor: a loop of teal and a thinner loop of amber inside it, as before, but by hand.
      chalkSquare(ctx, input.cursor, T, 91, TEAL, 3, T * 0.05);
      chalkSquare(ctx, input.cursor, T, 93, AMBER, 1.2, T * 0.13);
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
