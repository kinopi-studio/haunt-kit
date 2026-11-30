import { project } from './camera';
import type { Camera, Projected } from './camera';
import { WALL_BACK, WALL_THICKNESS, interiorSlab, wallHeight } from './geometry';
import { CURTAIN, ET, LEDGE, Materials, PLASTER, WINDOW, plasterVariant } from './materials';
import { isWall } from './surface';
import type { MapInfo } from './surface';

/** A wall block as the depth sort sees it. */
export interface WallBlock {
  x: number;
  y: number;
  height: number;
  /** Depth key: the y of its front edge, a little less for blocks farther from the middle, so that outer blocks come first. */
  key: number;
}

/** Every wall block of a map with its height and depth key. */
export function wallBlocks(map: MapInfo, cx = map.w / 2): WallBlock[] {
  const blocks: WallBlock[] = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (!map.walls.has(y * map.w + x)) continue;
      blocks.push({ x, y, height: wallHeight(map.h, y), key: y + 1 - Math.abs(x + 0.5 - cx) * 0.001 });
    }
  }
  return blocks;
}

type P = Pick<Projected, 'X' | 'Y'>;

/**
 * The floor area a block covers, in tiles. A wall on the edge of the map is a thin slab (`WALL_THICKNESS`) against the
 * floor: its outer side, the one that faces out of the map, is pulled in. Inner walls and the corners where walls meet keep their tile.
 */
export function slab(map: Pick<MapInfo, 'w' | 'h'> & Partial<Pick<MapInfo, 'walls'>>, x: number, y: number): { x0: number; x1: number; y0: number; y1: number } {
  const inner = map.walls ? interiorSlab({ w: map.w, h: map.h, walls: map.walls }, x, y) : null;
  if (inner) return inner;
  const cut = 1 - WALL_THICKNESS;
  return {
    x0: x + (x === 0 ? cut : 0),
    x1: x + 1 - (x === map.w - 1 ? cut : 0),
    y0: y + (y === 0 ? cut : 0),
    y1: y + 1 - (y === map.h - 1 ? cut : 0),
  };
}

function fillQuad(ctx: CanvasRenderingContext2D, points: P[], fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0]!.X, points[0]!.Y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i]!.X, points[i]!.Y);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws a picture on a face. The face is a quad on screen: `tl`, `tr` and `bl` are the screen points of the picture's
 * top-left, top-right and bottom-left corners. A face is under two tiles wide, so one affine transform is exact enough;
 * the picture is clipped to the quad so that it never sticks out.
 */
function pictureOnFace(ctx: CanvasRenderingContext2D, picture: CanvasImageSource, size: { w: number; h: number }, quad: P[], tl: P, tr: P, bl: P): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(quad[0]!.X, quad[0]!.Y);
  for (let i = 1; i < quad.length; i++) ctx.lineTo(quad[i]!.X, quad[i]!.Y);
  ctx.closePath();
  ctx.clip();
  ctx.transform((tr.X - tl.X) / size.w, (tr.Y - tl.Y) / size.w, (bl.X - tl.X) / size.h, (bl.Y - tl.Y) / size.h, tl.X, tl.Y);
  ctx.drawImage(picture, 0, 0, size.w, size.h);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, a: P, b: P, style: string, width: number): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.X, a.Y);
  ctx.lineTo(b.X, b.Y);
  ctx.stroke();
}

/** Flat colours under the pictures, so that a face is never empty while a picture is not ready. */
const BASE = { side: 'rgb(86, 76, 64)', plaster: 'rgb(124, 112, 96)', cap: 'rgb(122, 100, 76)', ledge: 'rgb(34, 24, 17)', ledgeTop: 'rgb(98, 74, 52)' } as const;

/**
 * Draws one block of a wall: the faces the camera sees, and the top. The south face of the back wall is not drawn
 * here, it is one picture for the whole wall (`drawBackWall`). A side face is cracked plaster with a worn lower band;
 * the front wall is the ledge, the cut edge of the floor, dark inside, with a thin lit line along its top.
 */
export function drawWallBlock(ctx: CanvasRenderingContext2D, cam: Camera, map: MapInfo, block: WallBlock, materials: Materials): void {
  const { x, y, height: h } = block;
  const { x0, x1, y0, y1 } = slab(map, x, y);
  const p = (px: number, py: number, pz: number): Projected => project(cam, px, py, pz);
  const plaster = materials.plaster(plasterVariant(x, y)) as unknown as CanvasImageSource;
  const size = { w: PLASTER.w, h: PLASTER.h };

  const sideFace = (wx: number): void => {
    const quad = [p(wx, y0, 0), p(wx, y1, 0), p(wx, y1, h), p(wx, y0, h)];
    fillQuad(ctx, quad, BASE.side);
    pictureOnFace(ctx, plaster, size, quad, p(wx, y0, h), p(wx, y1, h), p(wx, y0, 0));
    // The face turns away from the light: a shade over it, a lit edge at the top and a dark one where it meets the floor.
    fillQuad(ctx, quad, 'rgba(6, 8, 14, .28)');
    line(ctx, quad[3]!, quad[2]!, 'rgba(255, 235, 200, .14)', 1);
    line(ctx, quad[0]!, quad[1]!, 'rgba(0, 0, 0, .55)', 2);
  };
  if (cam.cx > x1 && !isWall(map, x + 1, y)) sideFace(x1);
  if (cam.cx < x0 && !isWall(map, x - 1, y)) sideFace(x0);

  const southOpen = !isWall(map, x, y + 1) || y === map.h - 1;
  const ledge = y === map.h - 1;
  if (southOpen && y !== 0) {
    const quad = [p(x0, y1, 0), p(x1, y1, 0), p(x1, y1, h), p(x0, y1, h)];
    if (ledge) {
      fillQuad(ctx, quad, BASE.ledge);
      pictureOnFace(ctx, materials.ledge(x) as unknown as CanvasImageSource, { w: LEDGE.w, h: LEDGE.h }, quad, p(x0, y1, h), p(x1, y1, h), p(x0, y1, 0));
    } else {
      fillQuad(ctx, quad, BASE.plaster);
      pictureOnFace(ctx, plaster, size, quad, p(x0, y1, h), p(x1, y1, h), p(x0, y1, 0));
      line(ctx, quad[3]!, quad[2]!, 'rgba(255, 235, 200, .14)', 1);
      line(ctx, quad[0]!, quad[1]!, 'rgba(0, 0, 0, .55)', 2);
    }
  }

  const top = [p(x0, y0, h), p(x1, y0, h), p(x1, y1, h), p(x0, y1, h)];
  fillQuad(ctx, top, ledge ? BASE.ledgeTop : BASE.cap);
  if (southOpen) {
    // The lit edge: the top edge of the cut catches the light.
    line(ctx, top[3]!, top[2]!, ledge ? 'rgba(255, 226, 170, .8)' : 'rgba(255, 226, 170, .32)', ledge ? 2 : 1);
  }
  if (ledge) {
    const g = ctx.createLinearGradient(top[0]!.X, top[0]!.Y, top[3]!.X, top[3]!.Y);
    g.addColorStop(0, 'rgba(0, 0, 0, .4)');
    g.addColorStop(1, 'rgba(255, 220, 160, .06)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top[0]!.X, top[0]!.Y);
    for (const q of top.slice(1)) ctx.lineTo(q.X, q.Y);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * The light on the top edges of the walls: the moon along the tops of the back wall and the side walls, a warm line along
 * the front of the ledge. It is drawn after the light, so that the shape of the room is never lost in its dark.
 */
export function drawWallRims(ctx: CanvasRenderingContext2D, cam: Camera, map: MapInfo, blocks: WallBlock[]): void {
  ctx.lineCap = 'round';
  for (const b of blocks) {
    const { x0, x1, y0, y1 } = slab(map, b.x, b.y);
    const p = (x: number, y: number): Projected => project(cam, x, y, b.height);
    const ledge = b.y === map.h - 1;
    if (!isWall(map, b.x, b.y + 1) || ledge) {
      line(ctx, p(x0, y1), p(x1, y1), ledge ? 'rgba(255, 214, 150, .75)' : 'rgba(170, 200, 232, .42)', ledge ? 2 : 1.5);
    }
    // An interior slab is lit along both long edges of its top, so that it reads as a wall with a thickness.
    if (interiorSlab(map, b.x, b.y)) {
      if (y1 - y0 > x1 - x0) {
        line(ctx, p(x0, y0), p(x0, y1), 'rgba(170, 200, 232, .3)', 1.5);
        line(ctx, p(x1, y0), p(x1, y1), 'rgba(170, 200, 232, .3)', 1.5);
      } else {
        line(ctx, p(x0, y0), p(x1, y0), 'rgba(170, 200, 232, .3)', 1.5);
      }
    }
    if (cam.cx > x1 && !isWall(map, b.x + 1, b.y)) line(ctx, p(x1, y0), p(x1, y1), 'rgba(170, 200, 232, .36)', 1.5);
    if (cam.cx < x0 && !isWall(map, b.x - 1, b.y)) line(ctx, p(x0, y0), p(x0, y1), 'rgba(170, 200, 232, .36)', 1.5);
  }
  ctx.lineCap = 'butt';
}

/** How many strips the back wall is cut into, per tile of height. */
export const WALL_STRIPS_PER_TILE = 24;

/**
 * The south face of the back wall as one picture, projected in horizontal strips like the floor. A strip is a slice of
 * the picture at one height, drawn at the width its depth gives it, so that the face is a true trapezoid.
 */
export function drawBackWall(ctx: CanvasRenderingContext2D, cam: Camera, map: Pick<MapInfo, 'w'>, picture: CanvasImageSource): void {
  const n = Math.ceil(WALL_BACK * WALL_STRIPS_PER_TILE);
  const slice = (WALL_BACK * ET) / n;
  // The wall is a slab: its face runs between the inner faces of the two side walls.
  const from = 1 - WALL_THICKNESS;
  const to = map.w - from;
  for (let i = 0; i < n; i++) {
    const z0 = WALL_BACK * (1 - i / n);
    const z1 = WALL_BACK * (1 - (i + 1) / n);
    const a = project(cam, from, 1, z0);
    const b = project(cam, to, 1, z0);
    const c = project(cam, from, 1, z1);
    ctx.drawImage(picture, from * ET, i * slice, (to - from) * ET, slice, a.X, a.Y, b.X - a.X, c.Y - a.Y + 0.75);
  }
}

/**
 * The curtains on both sides of the window. Each is drawn in rows; the lower a row, the more it sways, so the hem
 * moves most. `sway` is in tiles (about 0.01). With no sway the curtains hang still.
 */
export function drawCurtains(ctx: CanvasRenderingContext2D, cam: Camera, windowCol: number, materials: Materials, sway: number): void {
  const rows = 12;
  const top = WINDOW.rod;
  const height = CURTAIN.h / ET;
  for (const side of [-1, 1] as const) {
    const picture = materials.curtain(side) as unknown as CanvasImageSource;
    const x0 = side === -1 ? windowCol - 0.3 : windowCol + 0.88;
    const width = CURTAIN.w / ET;
    for (let r = 0; r < rows; r++) {
      const k = r / rows;
      const shift = sway * Math.pow(k, 1.4) * side;
      const z0 = top - (r / rows) * height;
      const z1 = top - ((r + 1) / rows) * height;
      const a = project(cam, x0 + shift, 1, z0);
      const b = project(cam, x0 + width + shift, 1, z0);
      const c = project(cam, x0 + shift, 1, z1);
      ctx.drawImage(picture, 0, (r * CURTAIN.h) / rows, CURTAIN.w, CURTAIN.h / rows, a.X, a.Y, b.X - a.X, c.Y - a.Y + 0.6);
    }
  }
}
