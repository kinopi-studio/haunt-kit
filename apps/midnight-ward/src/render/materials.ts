import { WALL_BACK, WALL_SIDE } from './geometry';
import { hash2, mulberry32, seedOf } from './rng';
import { ctxOf } from './surface';
import type { MapInfo, Surface, SurfaceFactory } from './surface';

// Painters for the surfaces of the room. Each one paints a flat picture (an elevation of a wall, the floor seen from
// above) with a seeded generator, so that two runs paint the same room. `Materials` paints each picture once into an
// offscreen surface and hands out the same surface afterwards.

/** Pixels per tile in the wall pictures. */
export const ET = 128;
/** Pixels per tile in the floor picture. */
export const FLOOR_T = 128;

/** The colours of the room. They are tints of the palette, desaturated so that light can do the work. */
export const TONES = {
  paper: [112, 122, 112],
  paperLight: [134, 144, 130],
  paperDark: [84, 94, 88],
  walnut: [70, 49, 34],
  walnutLight: [102, 74, 50],
  walnutDark: [38, 26, 18],
  plaster: [124, 112, 96],
  plasterDark: [78, 68, 58],
  board: [[92, 64, 42], [84, 58, 38], [100, 70, 46], [78, 54, 36], [96, 67, 44]],
  velvet: [112, 78, 46],
  velvetDark: [62, 40, 26],
  rug: [92, 64, 44],
  brass: [200, 156, 76],
} as const;

type Tone = readonly number[];
const rgb = (c: Tone, a = 1): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const mix = (c: Tone, k: number): Tone => [Math.min(255, c[0]! * k), Math.min(255, c[1]! * k), Math.min(255, c[2]! * k)];

/** A jagged line from (x, y) that wanders toward (dx, dy): the shape of a crack. */
export function crackPoints(rand: () => number, x: number, y: number, dx: number, dy: number, steps: number): { x: number; y: number }[] {
  const points = [{ x, y }];
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    px += (dx / steps) * (0.6 + rand() * 0.8) + (rand() - 0.5) * Math.abs(dy) * 0.28;
    py += (dy / steps) * (0.6 + rand() * 0.8) + (rand() - 0.5) * Math.abs(dx) * 0.28;
    points.push({ x: px, y: py });
  }
  return points;
}

/** Draws a crack: a dark line with a pale line beside it, and a short branch. */
export function paintCrack(ctx: CanvasRenderingContext2D, rand: () => number, points: { x: number; y: number }[], weight: number): void {
  const line = (offset: number, style: string): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = weight;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + offset, p.y + offset) : ctx.lineTo(p.x + offset, p.y + offset)));
    ctx.stroke();
  };
  line(1, 'rgba(255, 245, 220, .16)');
  line(0, 'rgba(14, 10, 8, .62)');
  const at = points[Math.floor(points.length / 2)]!;
  const end = points.at(-1)!;
  const branch = crackPoints(rand, at.x, at.y, (end.x - at.x) * 0.6 + (rand() - 0.5) * 18, (end.y - at.y) * 0.5, 3);
  ctx.strokeStyle = 'rgba(14, 10, 8, .5)';
  ctx.lineWidth = weight * 0.7;
  ctx.beginPath();
  branch.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
}

/** A damp stain: a soft dark blot with a darker rim and, optionally, drips running down from it. */
export function paintStain(ctx: CanvasRenderingContext2D, rand: () => number, x: number, y: number, r: number, drips: boolean): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(40, 28, 16, .26)');
  g.addColorStop(0.7, 'rgba(40, 28, 16, .16)');
  g.addColorStop(0.9, 'rgba(30, 20, 10, .24)');
  g.addColorStop(1, 'rgba(30, 20, 10, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * (0.7 + rand() * 0.3), rand() * 0.6, 0, Math.PI * 2);
  ctx.fill();
  if (!drips) return;
  ctx.strokeStyle = 'rgba(40, 28, 16, .2)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const dx = x + (rand() - 0.5) * r * 1.2;
    ctx.beginPath();
    ctx.moveTo(dx, y + r * 0.3);
    ctx.lineTo(dx + (rand() - 0.5) * 3, y + r * (0.9 + rand() * 1.1));
    ctx.stroke();
  }
}

/** One mirrored leaf of the damask, drawn at (cx, cy). */
function damaskMotif(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, fill: string, edge: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  for (const flip of [1, -1]) {
    ctx.save();
    ctx.scale(flip, 1);
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.bezierCurveTo(7, -26, 14, -19, 10, -11);
    ctx.bezierCurveTo(19, -13, 27, -5, 21, 3);
    ctx.bezierCurveTo(15, 1, 11, 4, 13, 11);
    ctx.bezierCurveTo(8, 8, 4, 11, 0, 22);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1 / s;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4, 0);
  ctx.lineTo(0, 6);
  ctx.lineTo(-4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The faded damask: one tile that repeats in both directions, with the motif dropped by half a tile in every other column. */
export function paintWallpaperTile(ctx: CanvasRenderingContext2D, size: number): void {
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, rgb(TONES.paper));
  grad.addColorStop(0.5, rgb(mix(TONES.paper, 1.04)));
  grad.addColorStop(1, rgb(TONES.paper));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  // Faint stripes, as in a printed paper.
  ctx.fillStyle = 'rgba(0, 0, 0, .035)';
  for (let x = 0; x < size; x += 16) ctx.fillRect(x, 0, 2, size);
  const fill = rgb(TONES.paperLight, 0.42);
  const edge = rgb(TONES.paperDark, 0.7);
  const s = size / 128;
  for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]] as const) damaskMotif(ctx, x * size, y * size, 0.95 * s, fill, edge);
  // Small buds between the motifs.
  ctx.fillStyle = rgb(TONES.paperDark, 0.5);
  for (const [x, y] of [[0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]] as const) {
    ctx.beginPath();
    ctx.arc(x * size, y * size, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface BackWallPlan {
  /** Tiles across. */
  w: number;
  /** The column of the window, or `null` for none. */
  windowCol: number | null;
  wallpaper: Surface;
}

/** The z of the window sill and of its top, in tiles. */
export const WINDOW = { x0: 0.12, x1: 0.88, sill: 0.72, top: 1.44, rod: 1.55 } as const;
/** Heights of the skirting board, the top of the wainscot and the dado rail, in tiles. */
export const BACK = { skirting: 0.16, wainscot: 0.56, dado: 0.64 } as const;

/**
 * The south face of the back wall as a flat picture `w * ET` wide and `WALL_BACK * ET` tall: skirting, panelled
 * wainscot, a dado rail, damask above, stains, cracks, the window with its sill and the curtain rod. Curtains are
 * separate pictures so that they can stir.
 */
export function paintBackWall(ctx: CanvasRenderingContext2D, plan: BackWallPlan): void {
  const rand = mulberry32(seedOf('back-wall'));
  const W = plan.w * ET;
  const H = WALL_BACK * ET;
  const py = (z: number): number => (WALL_BACK - z) * ET;

  // Wallpaper, from the top to the dado rail.
  for (let y = 0; y < py(BACK.dado) + ET; y += ET) {
    for (let x = 0; x < W; x += ET) ctx.drawImage(plan.wallpaper as unknown as CanvasImageSource, x, y);
  }
  // A cornice at the top and a soft fade of the paper toward the top, where the damp gets in.
  const fade = ctx.createLinearGradient(0, 0, 0, py(BACK.dado));
  fade.addColorStop(0, 'rgba(20, 16, 10, .28)');
  fade.addColorStop(0.45, 'rgba(20, 16, 10, 0)');
  fade.addColorStop(1, 'rgba(20, 16, 10, .12)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, py(BACK.dado));
  ctx.fillStyle = rgb(TONES.walnutLight, 0.9);
  ctx.fillRect(0, 0, W, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, .35)';
  ctx.fillRect(0, 5, W, 3);

  // Wainscot: dark panelling in framed panels.
  ctx.fillStyle = rgb(TONES.walnut);
  ctx.fillRect(0, py(BACK.wainscot), W, py(BACK.skirting) - py(BACK.wainscot));
  const panelTop = py(BACK.wainscot) + 7;
  const panelBottom = py(BACK.skirting) - 6;
  for (let col = 0; col < plan.w * 2; col++) {
    const x = col * (ET / 2) + 6;
    const pw = ET / 2 - 12;
    ctx.fillStyle = rgb(mix(TONES.walnut, 0.82));
    ctx.fillRect(x, panelTop, pw, panelBottom - panelTop);
    // Bevel: lit along the top and left, dark along the bottom and right.
    ctx.fillStyle = rgb(TONES.walnutLight, 0.55);
    ctx.fillRect(x, panelTop, pw, 2);
    ctx.fillRect(x, panelTop, 2, panelBottom - panelTop);
    ctx.fillStyle = 'rgba(0, 0, 0, .45)';
    ctx.fillRect(x, panelBottom - 2, pw, 2);
    ctx.fillRect(x + pw - 2, panelTop, 2, panelBottom - panelTop);
    // Grain.
    ctx.strokeStyle = 'rgba(0, 0, 0, .16)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      const gx = x + 8 + rand() * (pw - 16);
      ctx.beginPath();
      ctx.moveTo(gx, panelTop + 3);
      ctx.bezierCurveTo(gx + (rand() - 0.5) * 6, panelTop + 20, gx + (rand() - 0.5) * 6, panelBottom - 20, gx + (rand() - 0.5) * 3, panelBottom - 3);
      ctx.stroke();
    }
  }
  // The dado rail, with a lit top and a shadow under it.
  ctx.fillStyle = rgb(TONES.walnutLight);
  ctx.fillRect(0, py(BACK.dado), W, py(BACK.wainscot) - py(BACK.dado));
  ctx.fillStyle = 'rgba(255, 235, 200, .28)';
  ctx.fillRect(0, py(BACK.dado), W, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, .5)';
  ctx.fillRect(0, py(BACK.wainscot), W, 3);
  // The skirting board.
  ctx.fillStyle = rgb(mix(TONES.walnut, 0.7));
  ctx.fillRect(0, py(BACK.skirting), W, py(0) - py(BACK.skirting));
  ctx.fillStyle = 'rgba(255, 235, 200, .2)';
  ctx.fillRect(0, py(BACK.skirting), W, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, .55)';
  ctx.fillRect(0, py(0) - 3, W, 3);

  // Stains and cracks. Their places are fixed by the seed.
  paintStain(ctx, rand, W * 0.16, py(1.42), 34, true);
  paintStain(ctx, rand, W * 0.84, py(1.1), 28, true);
  paintStain(ctx, rand, W * 0.55, py(0.9), 22, false);
  for (const [fx, fz, dx, dy] of [[0.12, 1.68, 12, 90], [0.7, 1.68, -14, 80], [0.42, 0.62, 8, 34]] as const) {
    paintCrack(ctx, rand, crackPoints(rand, W * fx, py(fz), dx, dy, 7), 1.4);
  }

  if (plan.windowCol !== null) paintWindow(ctx, plan.windowCol);

  // The corners of the room: the back wall darkens where it meets the side walls.
  const reach = 0.32 * ET;
  const left = ctx.createLinearGradient(0, 0, reach, 0);
  left.addColorStop(0, 'rgba(0, 0, 0, .5)');
  left.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, reach, H);
  const right = ctx.createLinearGradient(W, 0, W - reach, 0);
  right.addColorStop(0, 'rgba(0, 0, 0, .5)');
  right.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = right;
  ctx.fillRect(W - reach, 0, reach, H);
}

/** The window: a dark reveal, a pane with a cold sky and a moon, a frame with mullions, a sill, and the curtain rod. */
function paintWindow(ctx: CanvasRenderingContext2D, col: number): void {
  const py = (z: number): number => (WALL_BACK - z) * ET;
  const x0 = (col + WINDOW.x0) * ET;
  const x1 = (col + WINDOW.x1) * ET;
  const y0 = py(WINDOW.top);
  const y1 = py(WINDOW.sill);
  // Reveal.
  ctx.fillStyle = 'rgba(8, 6, 4, .75)';
  ctx.fillRect(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10);
  // Sky and moon.
  const sky = ctx.createLinearGradient(0, y0, 0, y1);
  sky.addColorStop(0, 'rgb(74, 108, 128)');
  sky.addColorStop(0.6, 'rgb(46, 74, 94)');
  sky.addColorStop(1, 'rgb(28, 44, 60)');
  ctx.fillStyle = sky;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  const mx = x0 + (x1 - x0) * 0.68;
  const my = y0 + (y1 - y0) * 0.3;
  const moon = ctx.createRadialGradient(mx, my, 0, mx, my, 26);
  moon.addColorStop(0, 'rgba(236, 244, 240, .95)');
  moon.addColorStop(0.3, 'rgba(200, 228, 226, .5)');
  moon.addColorStop(1, 'rgba(160, 210, 210, 0)');
  ctx.fillStyle = moon;
  ctx.fillRect(mx - 26, my - 26, 52, 52);
  // Bare branches against the sky.
  ctx.strokeStyle = 'rgba(8, 10, 12, .8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y1 - 8);
  ctx.bezierCurveTo(x0 + 24, y1 - 30, x0 + 30, y1 - 50, x0 + 58, y1 - 62);
  ctx.moveTo(x0 + 28, y1 - 36);
  ctx.lineTo(x0 + 22, y1 - 58);
  ctx.moveTo(x0 + 42, y1 - 48);
  ctx.lineTo(x0 + 62, y1 - 44);
  ctx.stroke();
  // Frame and mullions.
  ctx.strokeStyle = rgb(mix(TONES.walnut, 0.7));
  ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo((x0 + x1) / 2, y0);
  ctx.lineTo((x0 + x1) / 2, y1);
  ctx.moveTo(x0, (y0 + y1) / 2);
  ctx.lineTo(x1, (y0 + y1) / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 235, 200, .22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
  // Sill.
  ctx.fillStyle = rgb(TONES.walnutLight);
  ctx.fillRect(x0 - 10, y1 + 2, x1 - x0 + 20, 8);
  ctx.fillStyle = 'rgba(0, 0, 0, .5)';
  ctx.fillRect(x0 - 10, y1 + 10, x1 - x0 + 20, 3);
  // The curtain rod, with a finial at each end.
  const rodY = py(WINDOW.rod);
  ctx.fillStyle = rgb(TONES.brass, 0.9);
  ctx.fillRect((col - 0.3) * ET, rodY - 2, 1.6 * ET, 4);
  for (const x of [(col - 0.3) * ET, (col + 1.3) * ET]) {
    ctx.beginPath();
    ctx.arc(x, rodY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Width and height of a curtain picture, in pixels. */
export const CURTAIN = { w: Math.round(0.42 * ET), h: Math.round((WINDOW.rod - 0.6) * ET) } as const;

/** A curtain of velvet in vertical folds, gathered at the top and ending in a wavy hem. `side` is -1 for the left one, 1 for the right. */
export function paintCurtain(ctx: CanvasRenderingContext2D, side: -1 | 1): void {
  const { w, h } = CURTAIN;
  const folds = 6;
  for (let i = 0; i < folds; i++) {
    const x = (i * w) / folds;
    const g = ctx.createLinearGradient(x, 0, x + w / folds, 0);
    g.addColorStop(0, rgb(mix(TONES.velvet, 0.62)));
    g.addColorStop(0.45, rgb(mix(TONES.velvet, 1.12)));
    g.addColorStop(1, rgb(mix(TONES.velvet, 0.62)));
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w / folds + 0.5, h);
  }
  // Pulled back toward the outside: a tie at the middle and a shadow where it hangs from.
  const tie = ctx.createLinearGradient(0, 0, 0, h);
  tie.addColorStop(0, 'rgba(0, 0, 0, .45)');
  tie.addColorStop(0.18, 'rgba(0, 0, 0, 0)');
  tie.addColorStop(1, 'rgba(0, 0, 0, .3)');
  ctx.fillStyle = tie;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = rgb(TONES.brass, 0.85);
  ctx.fillRect(0, h * 0.5, w, 3);
  // The inner edge is darker, as the curtain curves away from the window.
  const edge = ctx.createLinearGradient(side === -1 ? w : 0, 0, side === -1 ? w - 14 : 14, 0);
  edge.addColorStop(0, 'rgba(0, 0, 0, .4)');
  edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edge;
  ctx.fillRect(side === -1 ? w - 14 : 0, 0, 14, h);
  // Wavy hem.
  ctx.fillStyle = 'rgba(0, 0, 0, .35)';
  ctx.fillRect(0, h - 3, w, 3);
}

/** A plaster wall face `w` by `h` pixels: mottled, with a damp worn band at the bottom and cracks. `seed` picks one of a few looks. */
export function paintPlaster(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const rand = mulberry32(seed * 7919 + 17);
  ctx.fillStyle = rgb(TONES.plaster);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(255, 240, 215, .05)' : 'rgba(30, 20, 10, .07)';
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 8 + rand() * 26, 5 + rand() * 14, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30, 20, 10, .16)';
  for (let i = 0; i < 70; i++) ctx.fillRect(rand() * w, rand() * h, 1.3, 1.3);
  // Worn lower band: darker where feet and furniture have rubbed and the damp rises.
  const band = ctx.createLinearGradient(0, h * 0.55, 0, h);
  band.addColorStop(0, 'rgba(40, 28, 16, 0)');
  band.addColorStop(1, 'rgba(40, 28, 16, .42)');
  ctx.fillStyle = band;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);
  ctx.fillStyle = 'rgba(255, 240, 215, .1)';
  ctx.fillRect(0, h * 0.78, w, 1);
  const cracks = 1 + (seed % 2);
  for (let i = 0; i < cracks; i++) {
    paintCrack(ctx, rand, crackPoints(rand, w * (0.15 + rand() * 0.7), rand() * h * 0.25, (rand() - 0.5) * 30, h * (0.5 + rand() * 0.4), 6), 1.3);
  }
  if (seed % 3 === 0) paintStain(ctx, rand, w * (0.2 + rand() * 0.6), h * 0.3, 20, true);
}

/** A section of the floor's edge, as a dark core seen from the side: the front ledge. */
export function paintLedge(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const rand = mulberry32(seed * 104729 + 3);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgb(mix(TONES.walnut, 0.9)));
  g.addColorStop(0.4, rgb(mix(TONES.walnut, 0.5)));
  g.addColorStop(1, 'rgb(14, 10, 8)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // The cut end of the joists and the plaster between them.
  ctx.fillStyle = 'rgba(0, 0, 0, .35)';
  for (let x = 6; x < w; x += 26 + rand() * 6) ctx.fillRect(x, h * 0.2, 12, h * 0.7);
  ctx.strokeStyle = 'rgba(255, 235, 200, .08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const y = h * (0.25 + i * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 4, w * 0.6, y + (rand() - 0.5) * 4, w, y);
    ctx.stroke();
  }
}

// ---- the floor ----

/** Board columns in a tile. The boards run north to south, so that their edges meet at the vanishing point of the camera. */
export const BOARDS_PER_TILE = 6;

/**
 * Boards over the whole map: each column is its own run of boards of different lengths, so that the ends are staggered
 * from column to column. A board has its own tone, grain lines, now and then a knot, a dark gap on its left edge and a
 * dark joint at its end.
 */
export function paintFloorBoards(ctx: CanvasRenderingContext2D, map: Pick<MapInfo, 'w' | 'h'>): void {
  const T = FLOOR_T;
  const bw = T / BOARDS_PER_TILE;
  const columns = map.w * BOARDS_PER_TILE;
  const H = map.h * T;
  ctx.fillStyle = 'rgb(8, 6, 4)';
  ctx.fillRect(0, 0, map.w * T, H);
  for (let gx = 0; gx < columns; gx++) {
    const rand = mulberry32(seedOf(`board-${gx}`));
    const x = gx * bw;
    let y = -rand() * T * 2;
    while (y < H) {
      const len = T * (1.3 + rand() * 1.9);
      const tone = TONES.board[Math.floor(rand() * TONES.board.length)]!;
      const k = 0.88 + rand() * 0.24;
      const top = Math.max(0, y);
      const bottom = Math.min(H, y + len);
      if (bottom > top) {
        ctx.fillStyle = rgb(mix(tone, k));
        ctx.fillRect(x, top, bw, bottom - top);
        // A light edge on the right and a dark gap on the left give each board its own shape.
        ctx.fillStyle = 'rgba(255, 225, 180, .07)';
        ctx.fillRect(x + bw - 3, top, 1.5, bottom - top);
        // Grain: thin, slightly wavy lines along the board.
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          const gxp = x + 3 + rand() * (bw - 6);
          ctx.strokeStyle = rand() > 0.4 ? 'rgba(20, 12, 6, .22)' : 'rgba(255, 225, 180, .08)';
          ctx.beginPath();
          ctx.moveTo(gxp, top);
          const sway = (rand() - 0.5) * 5;
          ctx.bezierCurveTo(gxp + sway, top + (bottom - top) * 0.3, gxp - sway, top + (bottom - top) * 0.7, gxp + sway * 0.4, bottom);
          ctx.stroke();
        }
        if (rand() > 0.82) {
          const ky = top + rand() * (bottom - top);
          ctx.fillStyle = 'rgba(20, 12, 6, .38)';
          ctx.beginPath();
          ctx.ellipse(x + bw / 2, ky, 2.6, 4.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 12, 6, .2)';
          ctx.beginPath();
          ctx.ellipse(x + bw / 2, ky, 4.5, 8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // The gap on the left, and the joint at the top end of the board.
        ctx.fillStyle = 'rgba(4, 3, 2, .8)';
        ctx.fillRect(x, top, 1.6, bottom - top);
        if (y >= 0) {
          ctx.fillRect(x, top, bw, 2);
          ctx.fillStyle = 'rgba(255, 225, 180, .1)';
          ctx.fillRect(x + 1.6, top + 2, bw - 1.6, 1);
        }
      }
      y += len;
    }
  }
}

/** Where the worn path goes: from under the window toward the bed, as a gentle curve in tile units. */
export function pathOf(map: Pick<MapInfo, 'w' | 'h' | 'bed'>, windowCol: number): { from: { x: number; y: number }; via: { x: number; y: number }; to: { x: number; y: number } } {
  const from = { x: windowCol + 0.5, y: 1.1 };
  const to = map.bed ? { x: map.bed.x + 0.5, y: map.bed.y + 1.1 } : { x: map.w / 2, y: map.h / 2 };
  return { from, via: { x: (from.x + to.x) / 2 + (to.x < from.x ? -0.7 : 0.7), y: (from.y + to.y) / 2 }, to };
}

/** A path of paler, scuffed boards, feathered at the edges, with scuff marks along it. */
export function paintWornPath(ctx: CanvasRenderingContext2D, map: Pick<MapInfo, 'w' | 'h' | 'bed'>, windowCol: number): void {
  const T = FLOOR_T;
  const { from, via, to } = pathOf(map, windowCol);
  const rand = mulberry32(seedOf('worn-path'));
  ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    ctx.strokeStyle = `rgba(236, 206, 160, ${0.04 + k * 0.012})`;
    ctx.lineWidth = (0.95 - k * 0.16) * T;
    ctx.beginPath();
    ctx.moveTo(from.x * T, from.y * T);
    ctx.quadraticCurveTo(via.x * T, via.y * T, to.x * T, to.y * T);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const at = (u: number): { x: number; y: number } => ({
    x: ((1 - u) * (1 - u) * from.x + 2 * (1 - u) * u * via.x + u * u * to.x) * T,
    y: ((1 - u) * (1 - u) * from.y + 2 * (1 - u) * u * via.y + u * u * to.y) * T,
  });
  for (let i = 0; i < 46; i++) {
    const p = at(rand());
    const x = p.x + (rand() - 0.5) * 0.7 * T;
    const y = p.y + (rand() - 0.5) * 0.3 * T;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(250, 232, 196, .14)' : 'rgba(10, 6, 2, .18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 3, y + 5 + rand() * 12);
    ctx.stroke();
  }
}

/** The rug under the bed: a border, a field with a diamond pattern, fringe at both ends. It reaches toward the camera. */
export function paintRug(ctx: CanvasRenderingContext2D, bed: { x: number; y: number }): void {
  const T = FLOOR_T;
  const w = T * 2.1;
  const h = T * 1.7;
  const x = (bed.x + 0.5) * T - w / 2;
  const y = (bed.y + 0.5) * T - h * 0.34;
  ctx.fillStyle = 'rgba(0, 0, 0, .35)';
  ctx.fillRect(x + 4, y + 5, w, h);
  // Fringe.
  ctx.strokeStyle = 'rgba(214, 190, 140, .6)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 28; i++) {
    const fx = x + (i * w) / 28;
    ctx.beginPath();
    ctx.moveTo(fx, y);
    ctx.lineTo(fx + (i % 2 ? 1.5 : -1.5), y - 7);
    ctx.moveTo(fx, y + h);
    ctx.lineTo(fx + (i % 2 ? -1.5 : 1.5), y + h + 7);
    ctx.stroke();
  }
  ctx.fillStyle = rgb(mix(TONES.rug, 0.6));
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = rgb(TONES.rug);
  ctx.fillRect(x + 9, y + 9, w - 18, h - 18);
  ctx.strokeStyle = rgb(TONES.brass, 0.7);
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 14, y + 14, w - 28, h - 28);
  ctx.strokeStyle = rgb(TONES.brass, 0.35);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 20, y + 20, w - 40, h - 40);
  // A row of diamonds down the middle.
  const cx = x + w / 2;
  const cy = y + h / 2;
  for (let i = -2; i <= 2; i++) {
    const dx = cx + i * 42;
    const r = i === 0 ? 26 : 15;
    ctx.fillStyle = i === 0 ? rgb(mix(TONES.rug, 0.62)) : rgb(mix(TONES.rug, 0.78));
    ctx.beginPath();
    ctx.moveTo(dx, cy - r);
    ctx.lineTo(dx + r, cy);
    ctx.lineTo(dx, cy + r);
    ctx.lineTo(dx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgb(TONES.brass, 0.6);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Wear.
  const worn = ctx.createRadialGradient(cx, cy + h * 0.2, 4, cx, cy + h * 0.2, w * 0.5);
  worn.addColorStop(0, 'rgba(236, 206, 160, .12)');
  worn.addColorStop(1, 'rgba(236, 206, 160, 0)');
  ctx.fillStyle = worn;
  ctx.fillRect(x, y, w, h);
}

/**
 * Ambient occlusion: a soft dark gradient on every floor tile along each wall edge, and a darker, round one in each
 * inner corner (a floor tile whose two walls meet).
 */
export function paintAmbientOcclusion(ctx: CanvasRenderingContext2D, map: MapInfo, isWallAt: (x: number, y: number) => boolean): void {
  const T = FLOOR_T;
  const depth = T * 0.34;
  const strong = 'rgba(0, 0, 0, .62)';
  const none = 'rgba(0, 0, 0, 0)';
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (isWallAt(x, y)) continue;
      const px = x * T;
      const py = y * T;
      const edge = (wall: boolean, x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
        if (!wall) return;
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, strong);
        g.addColorStop(1, none);
        ctx.fillStyle = g;
        ctx.fillRect(rx, ry, rw, rh);
      };
      edge(isWallAt(x, y - 1), px, py, px, py + depth * 1.35, px, py, T, depth * 1.35);
      edge(isWallAt(x, y + 1), px, py + T, px, py + T - depth, px, py + T - depth, T, depth);
      edge(isWallAt(x - 1, y), px, py, px + depth, py, px, py, depth, T);
      edge(isWallAt(x + 1, y), px + T, py, px + T - depth, py, px + T - depth, py, depth, T);
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        if (!isWallAt(x + dx, y + dy) || isWallAt(x + dx, y) || isWallAt(x, y + dy)) continue;
        const cx = px + (dx < 0 ? 0 : T);
        const cy = py + (dy < 0 ? 0 : T);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, depth * 1.4);
        g.addColorStop(0, 'rgba(0, 0, 0, .55)');
        g.addColorStop(1, none);
        ctx.fillStyle = g;
        ctx.fillRect(dx < 0 ? px : px + T - depth * 1.4, dy < 0 ? py : py + T - depth * 1.4, depth * 1.4, depth * 1.4);
      }
    }
  }
}

/** Plaster variants and the ledge section have the proportions of the wall faces they are drawn on. */
export const PLASTER = { w: ET, h: Math.round(WALL_SIDE * ET), variants: 4 } as const;
export const LEDGE = { w: ET * 2, h: 40 } as const;

/** Paints each picture of the room once and hands out the same surface afterwards. */
export class Materials {
  private readonly cache = new Map<string, Surface>();
  /** How many pictures were painted. A frame after the first adds none. */
  painted = 0;

  constructor(private readonly make: SurfaceFactory) {}

  private picture(key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): Surface {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const surface = this.make();
    surface.width = Math.max(1, Math.round(w));
    surface.height = Math.max(1, Math.round(h));
    paint(ctxOf(surface));
    this.cache.set(key, surface);
    this.painted++;
    return surface;
  }

  wallpaper(): Surface {
    return this.picture('wallpaper', ET, ET, (ctx) => paintWallpaperTile(ctx, ET));
  }

  backWall(w: number, windowCol: number | null): Surface {
    return this.picture(`back-${w}-${windowCol}`, w * ET, WALL_BACK * ET, (ctx) => paintBackWall(ctx, { w, windowCol, wallpaper: this.wallpaper() }));
  }

  curtain(side: -1 | 1): Surface {
    return this.picture(`curtain-${side}`, CURTAIN.w, CURTAIN.h, (ctx) => paintCurtain(ctx, side));
  }

  plaster(variant: number): Surface {
    const v = ((variant % PLASTER.variants) + PLASTER.variants) % PLASTER.variants;
    return this.picture(`plaster-${v}`, PLASTER.w, PLASTER.h, (ctx) => paintPlaster(ctx, PLASTER.w, PLASTER.h, v + 1));
  }

  ledge(variant: number): Surface {
    const v = ((variant % 2) + 2) % 2;
    return this.picture(`ledge-${v}`, LEDGE.w, LEDGE.h, (ctx) => paintLedge(ctx, LEDGE.w, LEDGE.h, v + 1));
  }
}

/** The plaster variant of a wall tile: a function of the tile only. */
export const plasterVariant = (x: number, y: number): number => Math.floor(hash2(x, y, 5) * PLASTER.variants);
