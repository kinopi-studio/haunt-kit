import { PITCH, project } from './camera';
import type { Camera } from './camera';
import { tagOutline } from './labels';
import { seedOf } from './rng';
import { AMBER, FONT_LABEL, FONT_MONO, INK, PARCHMENT, ROOM } from './theme';

// Sprites are drawn upright in tile units: the origin is the middle of the feet, x runs east and y runs up the
// screen as negative numbers. `upright` places one on the floor, with a contact shadow under it.

/** Where on its tile a sprite stands: a little south of the middle, so it reads as standing on the tile. */
export const FOOT_OFFSET = 0.62;

/** How a candle lights a sprite: how much (0 to 1, `candleLight`) and from which side (-1 the candle is to the west, 1 to the east). */
export interface Lit {
  lit: number;
  side: -1 | 1;
}

export interface UprightOptions {
  /** Radius of the contact shadow in tiles. */
  shadow: number;
  /** Opacity of the contact shadow. */
  shadowAlpha: number;
  /** Floats this far above the floor, in tiles (ghosts hover). */
  lift?: number;
  /** The candle's light on this sprite. A sprite near a candle has a lighter, shorter shadow, and one far from it a darker, longer one that falls away from the candle. */
  light?: Lit;
}

/** The opacity and the stretch of a contact shadow under a candle's light. Without a light the shadow is as given. */
export function shadowFor(alpha: number, light?: Lit): { alpha: number; stretch: number; shift: number } {
  if (!light) return { alpha, stretch: 1, shift: 0 };
  return { alpha: alpha * (0.6 + 0.7 * (1 - light.lit)), stretch: 1 + 0.35 * (1 - light.lit), shift: -light.side * 0.18 * (0.3 + 0.7 * light.lit) };
}

/**
 * Draws a sprite standing on tile position (x, y), which may be fractional while it glides. First an ellipse on
 * the floor, flattened by the camera pitch, then the sprite itself, scaled to the depth of its feet.
 */
export function upright(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, options: UprightOptions, draw: () => void): void {
  const floor = project(cam, x + 0.5, y + FOOT_OFFSET, 0);
  if (options.shadow > 0 && options.shadowAlpha > 0) {
    const rx = floor.scale * options.shadow;
    const shadow = shadowFor(options.shadowAlpha, options.light);
    ctx.fillStyle = `rgba(0, 0, 0, ${shadow.alpha})`;
    ctx.beginPath();
    ctx.ellipse(floor.X + shadow.shift * floor.scale, floor.Y, rx * shadow.stretch, rx * Math.sin(PITCH) * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const feet = project(cam, x + 0.5, y + FOOT_OFFSET, options.lift ?? 0);
  ctx.save();
  ctx.translate(feet.X, feet.Y);
  ctx.scale(feet.scale, feet.scale);
  draw();
  ctx.restore();
}

/**
 * A warm rim on the side of a shape that faces the candle. `shape` draws the path of the shape (it must not fill it);
 * the rim is a gradient that is warm at the candle's side and clear toward the other, clipped to the shape, with a strength
 * that follows how lit the sprite is. A sprite that the candle does not reach gets none.
 */
export function rim(ctx: CanvasRenderingContext2D, light: Lit | undefined, bounds: { x0: number; x1: number; y0: number; y1: number }, shape: () => void): void {
  if (!light || light.lit <= 0.02) return;
  ctx.save();
  ctx.beginPath();
  shape();
  ctx.clip();
  const from = light.side === 1 ? bounds.x1 : bounds.x0;
  const to = light.side === 1 ? bounds.x0 + (bounds.x1 - bounds.x0) * 0.35 : bounds.x1 - (bounds.x1 - bounds.x0) * 0.35;
  const g = ctx.createLinearGradient(from, 0, to, 0);
  g.addColorStop(0, `rgba(255, 196, 120, ${0.62 * light.lit})`);
  g.addColorStop(1, 'rgba(255, 196, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(bounds.x0, bounds.y0, bounds.x1 - bounds.x0, bounds.y1 - bounds.y0);
  ctx.restore();
}

export type Silhouette = 'hood' | 'tatter';

export interface GhostLook {
  /** Milliseconds, for the hem and the trail. Fixed at 0 when motion is reduced. */
  time: number;
  /** Phase offset so that two ghosts do not move together. */
  phase: number;
  /** A ghost that the player is looking at gets a brighter outline. */
  highlight: boolean;
  /** The outline: a hooded teardrop, or a taller, tattered shape. Default `hood`. */
  kind?: Silhouette;
  /** 0 to 1: how far the mouth is open (a capture). */
  open?: number;
  /** 0 to 1: how much of the ghost is left (it dissolves at dawn). Default 1. */
  fade?: number;
  /** The candle's light on it, for the warm rim. */
  light?: Lit;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/**
 * Which outline a ghost has. It follows the numeral (`I` is hooded, `II` is tattered, `III` hooded again), or, with no
 * numeral, the number in its id (`wisp-2`), so that the same ghost always has the same outline.
 */
export function silhouetteOf(numeral: string, id = ''): Silhouette {
  const index = numeral ? ROMAN.indexOf(numeral) : Number(/-(\d+)$/.exec(id)?.[1] ?? 1) - 1;
  return index > 0 && index % 2 === 1 ? 'tatter' : 'hood';
}

/** Where a ghost's body starts at the top and how tall it is: the tattered one is taller. */
export const GHOST_TOP = { hood: -0.88, tatter: -0.98 } as const;

/** The path of a ghost's body: a crown, shoulders and a hem of tails that ripple with `t`. */
function ghostBody(ctx: CanvasRenderingContext2D, kind: Silhouette, t: number): void {
  if (kind === 'hood') {
    const half = 0.33;
    ctx.moveTo(0, GHOST_TOP.hood);
    ctx.bezierCurveTo(0.2, -0.88, 0.34, -0.74, 0.33, -0.52);
    ctx.bezierCurveTo(0.33, -0.34, 0.37, -0.2, 0.34, -0.14);
    const tails = 3;
    for (let i = 0; i < tails; i++) {
      const x1 = half - ((i + 0.5) / tails) * half * 2;
      const x2 = half - ((i + 1) / tails) * half * 2;
      const wave = Math.sin(t + i * 1.7) * 0.03;
      ctx.quadraticCurveTo(x1 + 0.03, -0.01 + wave, x2, -0.14 + wave * 0.4);
    }
    ctx.bezierCurveTo(-0.37, -0.2, -0.33, -0.34, -0.33, -0.52);
    ctx.bezierCurveTo(-0.34, -0.74, -0.2, -0.88, 0, GHOST_TOP.hood);
    return;
  }
  // The tattered one leans, is narrower, has a pointed crown and five uneven tails.
  ctx.moveTo(-0.04, GHOST_TOP.tatter);
  ctx.bezierCurveTo(0.1, -0.9, 0.22, -0.74, 0.25, -0.52);
  ctx.bezierCurveTo(0.27, -0.36, 0.3, -0.24, 0.27, -0.16);
  const tails = [0.1, 0.2, 0.04, 0.24, 0.08];
  for (let i = 0; i < tails.length; i++) {
    const x1 = 0.27 - ((i + 0.5) / tails.length) * 0.54;
    const x2 = 0.27 - ((i + 1) / tails.length) * 0.54;
    const wave = Math.sin(t * 1.3 + i * 2.1) * 0.035;
    ctx.quadraticCurveTo(x1 + 0.02, -0.16 + tails[i]! + wave, x2, -0.16 + wave * 0.3);
  }
  ctx.bezierCurveTo(-0.3, -0.28, -0.3, -0.4, -0.27, -0.54);
  ctx.bezierCurveTo(-0.22, -0.76, -0.14, -0.9, -0.04, GHOST_TOP.tatter);
}

/**
 * A wisp: a translucent body that is bright at the top and almost clear at the hem, a hem that ripples, hollow eyes with
 * a faint light in them, a faint wisp trailing below it and a halo. The hooded one (Wisp I) is a rounded teardrop with
 * three tails; the tattered one (Wisp II) is taller and narrower, leans, and has five uneven tails and trailing arms.
 */
export function drawWisp(ctx: CanvasRenderingContext2D, look: GhostLook): void {
  const kind = look.kind ?? 'hood';
  const t = look.time / 160 + look.phase;
  const top = GHOST_TOP[kind];
  const fade = look.fade ?? 1;
  ctx.save();
  if (fade < 1) ctx.globalAlpha = fade;

  const halo = ctx.createRadialGradient(0, -0.45, 0, 0, -0.45, 0.85);
  halo.addColorStop(0, 'rgba(127, 209, 199, .3)');
  halo.addColorStop(1, 'rgba(127, 209, 199, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-0.95, -1.3, 1.9, 1.7);

  // The trail: a faint wisp of itself that hangs below the hem and drifts.
  const drift = Math.sin(t * 0.8) * 0.05;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(127, 209, 199, ${0.11 - i * 0.03})`;
    ctx.beginPath();
    ctx.ellipse(-0.05 * (i + 1) + drift * (i + 1), 0.06 + i * 0.1, 0.17 - i * 0.04, 0.05 - i * 0.008, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (kind === 'tatter') {
    // Two arms that trail, drawn behind the body.
    ctx.strokeStyle = 'rgba(160, 232, 222, .32)';
    ctx.lineWidth = 0.018;
    ctx.beginPath();
    ctx.moveTo(0.22, -0.5);
    ctx.bezierCurveTo(0.4, -0.42 + drift, 0.42, -0.26, 0.36, -0.1 + drift);
    ctx.moveTo(-0.24, -0.52);
    ctx.bezierCurveTo(-0.42, -0.42, -0.4, -0.24 - drift, -0.34, -0.08);
    ctx.stroke();
  }

  const body = ctx.createLinearGradient(0, top, 0, 0);
  body.addColorStop(0, 'rgba(222, 252, 247, .9)');
  body.addColorStop(0.45, 'rgba(160, 228, 218, .74)');
  body.addColorStop(1, 'rgba(110, 202, 192, .24)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ghostBody(ctx, kind, t);
  ctx.closePath();
  ctx.fill();
  rim(ctx, look.light, { x0: -0.37, x1: 0.37, y0: top, y1: 0 }, () => ghostBody(ctx, kind, t));
  ctx.strokeStyle = look.highlight ? AMBER : 'rgba(127, 209, 199, .62)';
  ctx.lineWidth = look.highlight ? 0.035 : 0.018;
  ctx.stroke();

  // The hood's opening: a darker, hollow face under the crown.
  if (kind === 'hood') {
    const hollow = ctx.createRadialGradient(0, -0.52, 0.02, 0, -0.52, 0.24);
    hollow.addColorStop(0, 'rgba(10, 30, 34, .5)');
    hollow.addColorStop(1, 'rgba(10, 30, 34, 0)');
    ctx.fillStyle = hollow;
    ctx.fillRect(-0.26, -0.78, 0.52, 0.5);
  }

  // Hollow eyes: dark openings with a thin lit rim and a faint glow inside.
  const eyeY = kind === 'hood' ? -0.55 : -0.6;
  const lean = kind === 'tatter' ? -0.03 : 0;
  for (const side of [-1, 1] as const) {
    const ex = lean + side * (kind === 'hood' ? 0.1 : 0.085);
    ctx.fillStyle = 'rgba(8, 20, 24, .94)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 0.042, kind === 'hood' ? 0.07 : 0.08, side * (kind === 'tatter' ? 0.28 : 0), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 255, 248, .55)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 0.025, 0.012, 0.016, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 255, 250, .45)';
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 0.046, kind === 'hood' ? 0.074 : 0.084, side * (kind === 'tatter' ? 0.28 : 0), 0, Math.PI * 2);
    ctx.stroke();
  }
  // A mouth: a small hollow that opens wide when it catches her.
  const open = Math.min(1, Math.max(0, look.open ?? 0));
  ctx.fillStyle = 'rgba(8, 20, 24, .9)';
  ctx.beginPath();
  ctx.ellipse(lean, eyeY + 0.17 + open * 0.05, 0.026 + open * 0.05, 0.034 + open * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Where the girl's candle flame is, relative to her feet, in tiles. The light and the scene aim her glow and her thread here. */
export const GIRL_FLAME = { x: 0.27, y: -0.9 } as const;

/** The bed and the girl in it are drawn this much larger than a tile unit, so that she is the first thing the eye finds. */
export const BED_SCALE = 1.22;

/** How tall the iron headboard and footboard are, in tiles. */
export const BED = { head: -1.1, foot: -0.4, half: 0.42 } as const;

const IRON = 'rgb(34, 29, 27)';
const IRON_LIT = 'rgba(255, 228, 180, .3)';

/** A flame's size and lean as a function of time: a sum of sines, constant when the time is fixed. */
function flameShape(time: number): { grow: number; lean: number } {
  return { grow: 1 + 0.1 * Math.sin(time / 55) + 0.07 * Math.sin(time / 23 + 1.3) + 0.05 * Math.sin(time / 131), lean: 0.012 * Math.sin(time / 97) };
}

/** The headboard of the iron bed and its pillow: drawn before the girl, so that she sits in front of them. */
export function drawBedBack(ctx: CanvasRenderingContext2D, light?: Lit): void {
  const { head, half } = BED;
  const base = -0.3;
  // The headboard: two posts with finials, a curved top rail, a lower rail and bars between.
  ctx.strokeStyle = IRON;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.018;
  for (let i = -3; i <= 3; i++) {
    const x = (i / 3) * (half - 0.03);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, head + 0.08 + Math.abs(i) * 0.012);
    ctx.stroke();
  }
  ctx.lineWidth = 0.04;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * half, base + 0.04);
    ctx.lineTo(side * half, head + 0.04);
    ctx.stroke();
  }
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.moveTo(-half, head + 0.09);
  ctx.quadraticCurveTo(0, head - 0.05, half, head + 0.09);
  ctx.moveTo(-half, base - 0.04);
  ctx.lineTo(half, base - 0.04);
  ctx.stroke();
  ctx.fillStyle = IRON;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * half, head + 0.02, 0.034, 0.034, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
  // A lit edge on the posts, from the candle.
  ctx.strokeStyle = IRON_LIT;
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  const lit = light?.side === -1 ? -1 : 1;
  ctx.moveTo(lit * half - 0.012, head + 0.06);
  ctx.lineTo(lit * half - 0.012, base);
  ctx.stroke();
  // The pillow, plump, with a crease and a shadow under it.
  ctx.fillStyle = 'rgba(0, 0, 0, .28)';
  ctx.beginPath();
  ctx.ellipse(0, -0.5, 0.31, 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  const pillow = ctx.createLinearGradient(0, -0.78, 0, -0.5);
  pillow.addColorStop(0, '#efe6cc');
  pillow.addColorStop(1, '#cfc2a0');
  ctx.fillStyle = pillow;
  ctx.beginPath();
  ctx.roundRect(-0.3, -0.78, 0.6, 0.27, 0.1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 50, 30, .3)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.2, -0.64);
  ctx.quadraticCurveTo(0, -0.6, 0.2, -0.64);
  ctx.stroke();
}

/** The blanket and the footboard: drawn after the girl, so that she sits in the bed and not on it. */
export function drawBedFront(ctx: CanvasRenderingContext2D, light?: Lit): void {
  const { foot, half } = BED;
  // The sheet turned down over the blanket, then the blanket in folds down to the foot.
  const blanket = ctx.createLinearGradient(0, -0.52, 0, -0.04);
  blanket.addColorStop(0, ROOM.blanket);
  blanket.addColorStop(1, '#5f4a30');
  ctx.fillStyle = blanket;
  ctx.beginPath();
  ctx.moveTo(-half + 0.03, -0.5);
  ctx.quadraticCurveTo(0, -0.54, half - 0.03, -0.5);
  ctx.lineTo(half + 0.02, -0.08);
  ctx.quadraticCurveTo(0, -0.02, -half - 0.02, -0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ROOM.sheet;
  ctx.beginPath();
  ctx.moveTo(-half + 0.03, -0.5);
  ctx.quadraticCurveTo(0, -0.54, half - 0.03, -0.5);
  ctx.lineTo(half - 0.025, -0.4);
  ctx.quadraticCurveTo(0, -0.44, -half + 0.025, -0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 20, 10, .3)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  for (const x of [-0.26, -0.12, 0.05, 0.22]) {
    ctx.moveTo(x, -0.38);
    ctx.quadraticCurveTo(x + 0.03, -0.24, x - 0.01, -0.08);
  }
  ctx.stroke();
  rim(ctx, light, { x0: -half, x1: half, y0: -0.54, y1: -0.02 }, () => ctx.rect(-half, -0.54, half * 2, 0.52));
  // The footboard: two short posts and a rail with bars.
  ctx.strokeStyle = IRON;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.04;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * half, 0.01);
    ctx.lineTo(side * half, foot);
    ctx.stroke();
  }
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.moveTo(-half, foot + 0.04);
  ctx.lineTo(half, foot + 0.04);
  ctx.moveTo(-half, -0.07);
  ctx.lineTo(half, -0.07);
  ctx.stroke();
  ctx.lineWidth = 0.018;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo((i / 3.4) * half, -0.07);
    ctx.lineTo((i / 3.4) * half, foot + 0.04);
    ctx.stroke();
  }
  ctx.fillStyle = IRON;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * half, foot - 0.01, 0.03, 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
}

/**
 * The girl: a child in a long cream nightgown with long dark hair, sitting up in her iron bed (`pose` 'bed') with a candle
 * in her raised hand, or standing (`pose` 'stand'). She is the tallest thing on the board: her head is well above a ghost's
 * crown. A warm glow surrounds the flame; the flame itself flickers with `time`. `breath` (0 to 1) lifts her shoulders a little.
 */
export function drawGirl(ctx: CanvasRenderingContext2D, breath: number, pose: 'bed' | 'stand' = 'bed', time = 0): void {
  const rise = breath * 0.012;
  const flame = flameShape(time);
  // The glow of the candle around her, warm and soft.
  const glow = ctx.createRadialGradient(GIRL_FLAME.x, GIRL_FLAME.y, 0, GIRL_FLAME.x, GIRL_FLAME.y, 0.75);
  glow.addColorStop(0, `rgba(242, 165, 65, ${0.4 * flame.grow})`);
  glow.addColorStop(0.5, 'rgba(242, 165, 65, .12)');
  glow.addColorStop(1, 'rgba(242, 165, 65, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-0.6, -1.7, 1.5, 1.6);

  // Hair at the back: long, past the shoulders, parted in the middle.
  ctx.fillStyle = ROOM.hair;
  ctx.beginPath();
  ctx.moveTo(-0.16, -1.2);
  ctx.quadraticCurveTo(-0.27, -0.9, -0.22, -0.56);
  ctx.lineTo(0.22, -0.56);
  ctx.quadraticCurveTo(0.27, -0.9, 0.16, -1.2);
  ctx.closePath();
  ctx.fill();

  // The gown: narrow shoulders, a bodice, long sleeves. In bed it ends under the blanket; standing it falls to the floor.
  const gown = ctx.createLinearGradient(-0.2, 0, 0.2, 0);
  gown.addColorStop(0, '#d2c8ac');
  gown.addColorStop(0.55, ROOM.gown);
  gown.addColorStop(1, '#ede4cc');
  ctx.fillStyle = gown;
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.99 - rise);
  ctx.quadraticCurveTo(0, -1.04 - rise, 0.12, -0.99 - rise);
  ctx.lineTo(0.17, pose === 'bed' ? -0.46 : -0.5);
  if (pose === 'stand') {
    ctx.lineTo(0.27, -0.03);
    ctx.quadraticCurveTo(0.13, 0.03, 0, -0.01);
    ctx.quadraticCurveTo(-0.13, 0.03, -0.27, -0.03);
    ctx.lineTo(-0.17, -0.5);
  } else {
    ctx.lineTo(-0.17, -0.46);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60, 40, 20, .5)';
  ctx.lineWidth = 0.018;
  ctx.stroke();
  // Folds and a collar.
  ctx.strokeStyle = 'rgba(60, 40, 20, .22)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.05, -0.9);
  ctx.lineTo(-0.08, -0.5);
  ctx.moveTo(0.05, -0.9);
  ctx.lineTo(0.09, -0.5);
  ctx.moveTo(-0.07, -0.98);
  ctx.quadraticCurveTo(0, -0.92, 0.07, -0.98);
  ctx.stroke();

  // The left arm rests on the blanket. The right arm is raised, bent, and holds the candle out.
  ctx.lineCap = 'round';
  ctx.strokeStyle = ROOM.gown;
  ctx.lineWidth = 0.062;
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.94);
  ctx.quadraticCurveTo(-0.22, -0.74, -0.19, -0.56);
  ctx.moveTo(0.12, -0.94);
  ctx.quadraticCurveTo(0.24, -0.86, GIRL_FLAME.x - 0.02, -0.74);
  ctx.stroke();
  ctx.strokeStyle = ROOM.skin;
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  ctx.moveTo(-0.19, -0.58);
  ctx.lineTo(-0.185, -0.55);
  ctx.moveTo(GIRL_FLAME.x - 0.03, -0.77);
  ctx.lineTo(GIRL_FLAME.x - 0.01, -0.72);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // The candle: a holder with a ring, a wax stub with a drip, and a flame with a core.
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(GIRL_FLAME.x - 0.065, -0.73, 0.13, 0.022);
  ctx.fillStyle = ROOM.wax;
  ctx.fillRect(GIRL_FLAME.x - 0.025, -0.86, 0.05, 0.13);
  ctx.fillStyle = 'rgba(0, 0, 0, .15)';
  ctx.fillRect(GIRL_FLAME.x + 0.008, -0.86, 0.017, 0.13);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.ellipse(GIRL_FLAME.x + flame.lean, GIRL_FLAME.y + 0.02, 0.034, 0.068 * flame.grow, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff2c8';
  ctx.beginPath();
  ctx.ellipse(GIRL_FLAME.x + flame.lean, GIRL_FLAME.y + 0.035, 0.014, 0.034 * flame.grow, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 220, 140, .2)';
  ctx.beginPath();
  ctx.ellipse(GIRL_FLAME.x, GIRL_FLAME.y, 0.07, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();

  // The head: a pale face under a fringe, with two small eyes and a mouth; the hair falls to both sides.
  ctx.fillStyle = ROOM.skin;
  ctx.beginPath();
  ctx.arc(0, -1.15, 0.125, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ROOM.hair;
  ctx.beginPath();
  ctx.arc(0, -1.19, 0.15, Math.PI * 0.96, Math.PI * 2.04);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-0.045, -1.14, 0.014, 0, Math.PI * 2);
  ctx.arc(0.045, -1.14, 0.014, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80, 40, 30, .6)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.025, -1.085);
  ctx.quadraticCurveTo(0, -1.07, 0.025, -1.085);
  ctx.stroke();

  if (pose === 'stand') {
    ctx.fillStyle = ROOM.skin;
    ctx.fillRect(-0.09, -0.02, 0.06, 0.04);
    ctx.fillRect(0.03, -0.02, 0.06, 0.04);
  }
}

/** A mound of salt on a small dish, with grains spilled around it. It is white, with a shaded side, and a few grains catch the light. */
export function drawSalt(ctx: CanvasRenderingContext2D, light?: Lit): void {
  // The dish: a shallow ellipse with a rim.
  ctx.fillStyle = '#6e6252';
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.36, 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a8c76';
  ctx.beginPath();
  ctx.ellipse(0, -0.012, 0.33, 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  const mound = (): void => {
    ctx.moveTo(-0.28, -0.01);
    ctx.quadraticCurveTo(-0.16, -0.05, -0.1, -0.19);
    ctx.quadraticCurveTo(0, -0.34, 0.1, -0.19);
    ctx.quadraticCurveTo(0.16, -0.05, 0.28, -0.01);
    ctx.quadraticCurveTo(0, 0.05, -0.28, -0.01);
  };
  const body = ctx.createLinearGradient(-0.28, 0, 0.28, 0);
  body.addColorStop(0, '#f4f0e6');
  body.addColorStop(1, '#bdb6a4');
  ctx.fillStyle = body;
  ctx.beginPath();
  mound();
  ctx.fill();
  ctx.fillStyle = 'rgba(40, 30, 20, .14)';
  ctx.beginPath();
  ctx.moveTo(0.02, -0.3);
  ctx.quadraticCurveTo(0.14, -0.08, 0.28, -0.01);
  ctx.quadraticCurveTo(0.12, 0.02, 0.02, -0.02);
  ctx.fill();
  rim(ctx, light, { x0: -0.3, x1: 0.3, y0: -0.34, y1: 0.05 }, mound);
  ctx.fillStyle = ROOM.salt;
  for (const [x, y] of [[-0.34, 0.04], [0.35, 0.05], [-0.2, 0.09], [0.22, 0.1], [0.0, 0.11], [0.12, 0.08]] as const) ctx.fillRect(x, y, 0.022, 0.022);
  ctx.fillStyle = 'rgba(255, 255, 255, .8)';
  ctx.fillRect(-0.06, -0.24, 0.016, 0.016);
  ctx.fillRect(0.04, -0.15, 0.012, 0.012);
}

/**
 * A brass hand bell hung in a small wooden stand: a turned wooden handle with a ring at the top, a flared brass body with
 * a lip, a shine, and a clapper that swings the other way. The bell swings a little with time.
 */
export function drawBell(ctx: CanvasRenderingContext2D, time: number, light?: Lit): void {
  const swing = Math.sin(time / 300) * 0.06;
  // The stand: two turned posts with feet, a crossbar.
  ctx.strokeStyle = ROOM.wood;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-0.2, 0);
  ctx.lineTo(-0.2, -0.58);
  ctx.moveTo(0.2, 0);
  ctx.lineTo(0.2, -0.58);
  ctx.stroke();
  ctx.lineWidth = 0.032;
  ctx.beginPath();
  ctx.moveTo(-0.22, -0.58);
  ctx.lineTo(0.22, -0.58);
  ctx.stroke();
  ctx.fillStyle = ROOM.wood;
  for (const x of [-0.2, 0.2]) {
    ctx.beginPath();
    ctx.ellipse(x, -0.01, 0.055, 0.022, 0, 0, Math.PI * 2);
    ctx.ellipse(x, -0.59, 0.026, 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.save();
  ctx.translate(0, -0.58);
  ctx.rotate(swing);
  // The handle: a wooden grip with a ring.
  ctx.strokeStyle = ROOM.brassDark;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.ellipse(0, 0.02, 0.025, 0.035, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ROOM.wood;
  ctx.beginPath();
  ctx.roundRect(-0.022, 0.05, 0.044, 0.1, 0.02);
  ctx.fill();
  const bellBody = (): void => {
    ctx.moveTo(-0.045, 0.15);
    ctx.bezierCurveTo(-0.14, 0.17, -0.12, 0.3, -0.19, 0.4);
    ctx.quadraticCurveTo(0, 0.44, 0.19, 0.4);
    ctx.bezierCurveTo(0.12, 0.3, 0.14, 0.17, 0.045, 0.15);
    ctx.closePath();
  };
  const brass = ctx.createLinearGradient(-0.19, 0, 0.19, 0);
  brass.addColorStop(0, ROOM.brassDark);
  brass.addColorStop(0.35, ROOM.brass);
  brass.addColorStop(0.55, '#f6dc8e');
  brass.addColorStop(1, ROOM.brassDark);
  ctx.fillStyle = brass;
  ctx.beginPath();
  bellBody();
  ctx.fill();
  rim(ctx, light, { x0: -0.2, x1: 0.2, y0: 0.15, y1: 0.44 }, bellBody);
  ctx.strokeStyle = 'rgba(90, 60, 10, .5)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.15, 0.36);
  ctx.quadraticCurveTo(0, 0.4, 0.15, 0.36);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 250, 220, .4)';
  ctx.fillRect(-0.075, 0.2, 0.022, 0.12);
  // The clapper hangs below the lip and swings against the bell.
  ctx.fillStyle = ROOM.brassDark;
  ctx.beginPath();
  ctx.ellipse(-swing * 1.6, 0.46, 0.032, 0.032, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A candle in a brass holder with a ring handle: a wax stub with drips, a flame with a core, or a thread of smoke when it is out. */
export function drawCandle(ctx: CanvasRenderingContext2D, lit: boolean, time: number, light?: Lit): void {
  // The saucer and the ring handle.
  ctx.fillStyle = ROOM.brassDark;
  ctx.beginPath();
  ctx.ellipse(0, -0.01, 0.2, 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ROOM.brass;
  ctx.beginPath();
  ctx.ellipse(0, -0.03, 0.17, 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ROOM.brassDark;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.ellipse(0.22, -0.04, 0.05, 0.045, 0, 0, Math.PI * 2);
  ctx.stroke();
  const wax = ctx.createLinearGradient(-0.07, 0, 0.07, 0);
  wax.addColorStop(0, '#d8cba6');
  wax.addColorStop(0.5, ROOM.wax);
  wax.addColorStop(1, '#c4b78f');
  ctx.fillStyle = wax;
  ctx.fillRect(-0.07, -0.46, 0.14, 0.42);
  rim(ctx, light, { x0: -0.07, x1: 0.07, y0: -0.46, y1: -0.04 }, () => ctx.rect(-0.07, -0.46, 0.14, 0.42));
  ctx.fillStyle = ROOM.wax;
  ctx.beginPath();
  ctx.ellipse(0, -0.46, 0.07, 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  // Drips.
  ctx.fillStyle = '#e9dfc0';
  ctx.beginPath();
  ctx.ellipse(-0.05, -0.36, 0.014, 0.05, 0, 0, Math.PI * 2);
  ctx.ellipse(0.04, -0.3, 0.012, 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(0, -0.47);
  ctx.lineTo(0, -0.51);
  ctx.stroke();
  if (lit) {
    const flick = Math.sin(time / 90) * 0.02;
    ctx.fillStyle = 'rgba(255, 210, 120, .22)';
    ctx.beginPath();
    ctx.ellipse(0, -0.58, 0.09, 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(0, -0.58 + flick, 0.04, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff2c8';
    ctx.beginPath();
    ctx.ellipse(0, -0.56 + flick, 0.018, 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Snuffed: a charred wick with a last red point, and smoke. The smoke is a thread that sways and puffs that rise and
    // thin out; they are a function of `time`, so at time 0 (reduced motion) the same curl stands still.
    ctx.fillStyle = '#1a140e';
    ctx.fillRect(-0.008, -0.52, 0.016, 0.06);
    ctx.fillStyle = 'rgba(190, 70, 30, .55)';
    ctx.beginPath();
    ctx.arc(0, -0.525, 0.012, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 214, 220, .5)';
    ctx.lineWidth = 0.022;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const px = Math.sin(time / 380 + i * 0.9) * (0.012 + i * 0.008);
      const py = -0.54 - i * 0.075;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
    for (let i = 0; i < 3; i++) {
      const rise = (time / 1400 + i / 3) % 1;
      const k = time === 0 ? (i + 0.5) / 3 : rise;
      ctx.fillStyle = `rgba(206, 206, 214, ${0.26 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(k * 5 + i) * 0.05, -0.56 - k * 0.55, 0.035 + k * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export interface Chip {
  text: string;
  /**
   * A word written before the figure in the same tag (a ghost's numeral before its line number, `II` `L1`). It is set in the serif
   * and `text` in the monospace, so that a tag never carries a word in the monospace face.
   */
  lead?: string;
  /** Centre in canvas pixels. */
  X: number;
  /** Bottom edge in canvas pixels. */
  Y: number;
  /** Font size in pixels. */
  size: number;
  /**
   * Every chip is a small paper tag with ink on it and no outline. `line` tags carry a line number in the monospace (a number),
   * on warm paper; `girl` is the same on parchment; `numeral` tags carry the roman numeral of a ghost, and `name` tags the word
   * `girl` under the girl: words, so they are set in IM Fell English small caps. The numeral's paper is pale teal.
   */
  tone: 'line' | 'girl' | 'numeral' | 'name';
  /** 0 to 1: how much of the chip shows. A ghost's chips fade with it at dawn (A10.2). Default 1. */
  alpha?: number;
}

/** The ink of a tag: the paper ink of the interface (`--ink-paper`), 4.5:1 and better on each of the papers. */
export const TAG_INK = '#2a2118';
const TAG_PAPER = { line: '#f0c987', girl: PARCHMENT, numeral: '#bfe0d8', name: PARCHMENT } as const;

/** The face and size of the words of a tag (small caps of IM Fell English; never under 12 px, so that it reads at 375 px) and of its figures (the monospace). */
export function tagFonts(size: number): { word: string; figure: string } {
  return { word: `${Math.max(12, Math.round(size * 1.1 * 10) / 10)}px ${FONT_LABEL}`, figure: `500 ${Math.max(10, size)}px ${FONT_MONO}` };
}

/** The width and height of a chip, in pixels, and where its two runs start. */
export function chipSize(ctx: CanvasRenderingContext2D, text: string, size: number, tone: Chip['tone'] = 'line', lead?: string): { w: number; h: number } {
  const fonts = tagFonts(size);
  const word = tone === 'name' || tone === 'numeral';
  ctx.font = word ? fonts.word : fonts.figure;
  const body = ctx.measureText(text).width;
  let before = 0;
  if (lead) {
    ctx.font = fonts.word;
    before = ctx.measureText(lead).width + size * 0.4;
  }
  const font = word ? Math.max(12, size * 1.1) : Math.max(10, size);
  return { w: body + before + size * 0.9, h: Math.max(size * 1.45, font * 1.4) };
}

/** A small paper tag with a word or a figure in ink, drawn in screen space after the sprites so that nothing hides it. */
export function drawChip(ctx: CanvasRenderingContext2D, chip: Chip): void {
  const alpha = chip.alpha ?? 1;
  if (alpha <= 0.01) return;
  const { w, h } = chipSize(ctx, chip.text, chip.size, chip.tone, chip.lead);
  const fonts = tagFonts(chip.size);
  const word = chip.tone === 'name' || chip.tone === 'numeral';
  const x = chip.X - w / 2;
  const y = chip.Y - h;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  // Parchment: a soft shadow lifts it off the room; the edge is a little wavy (seeded by its words) and darkens inward like a handled edge; no outline and no gradient.
  const outline = tagOutline(seedOf(`${chip.tone} ${chip.lead ?? ''} ${chip.text}`), w, h);
  const wavy = (): void => {
    ctx.beginPath();
    const at = (i: number): { x: number; y: number } => outline[i % outline.length]!;
    const mid = (i: number): { x: number; y: number } => ({ x: x + (at(i).x + at(i + 1).x) / 2, y: y + (at(i).y + at(i + 1).y) / 2 });
    const start = mid(outline.length - 1);
    ctx.moveTo(start.x, start.y);
    for (let i = 0; i < outline.length; i++) ctx.quadraticCurveTo(x + at(i).x, y + at(i).y, mid(i).x, mid(i).y);
    ctx.closePath();
  };
  ctx.shadowColor = 'rgba(0, 0, 0, .55)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = TAG_PAPER[chip.tone];
  wavy();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.save();
  wavy();
  ctx.clip();
  ctx.strokeStyle = 'rgba(112, 72, 30, .55)';
  ctx.lineWidth = 3;
  wavy();
  ctx.stroke();
  ctx.restore();
  // The thread: a hole near the top left corner and a loop of linen thread through it, tied in a small knot.
  const hx = x + Math.min(6, w * 0.16);
  const hy = y + Math.min(5, h * 0.3);
  ctx.fillStyle = '#3a2814';
  ctx.beginPath();
  ctx.arc(hx, hy, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 196, 150, .95)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.bezierCurveTo(hx - 3, hy - 9, hx - 11, hy - 8, hx - 9, hy - 1);
  ctx.moveTo(hx, hy);
  ctx.quadraticCurveTo(hx + 3, hy - 8, hx + 9, hy - 6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(214, 196, 150, .95)';
  ctx.beginPath();
  ctx.arc(hx - 9, hy - 0.5, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TAG_INK;
  ctx.textBaseline = 'middle';
  const mid = y + h / 2 + 0.5;
  if (!chip.lead) {
    ctx.textAlign = 'center';
    ctx.font = word ? fonts.word : fonts.figure;
    ctx.fillText(chip.text, chip.X, mid);
    ctx.restore();
    return;
  }
  // A numeral and a figure on one tag: two runs, each in its own face, side by side and centred together.
  ctx.textAlign = 'left';
  ctx.font = fonts.word;
  const leadWidth = ctx.measureText(chip.lead).width;
  ctx.font = fonts.figure;
  const body = ctx.measureText(chip.text).width;
  const gap = chip.size * 0.4;
  const at = chip.X - (leadWidth + gap + body) / 2;
  ctx.font = fonts.word;
  ctx.fillText(chip.lead, at, mid);
  ctx.font = fonts.figure;
  ctx.fillText(chip.text, at + leadWidth + gap, mid);
  ctx.restore();
}

