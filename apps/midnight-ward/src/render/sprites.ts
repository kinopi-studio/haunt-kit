import { PITCH, project } from './camera';
import type { Camera } from './camera';
import { AMBER, FONT_MONO, INK, PARCHMENT, ROOM, TEAL } from './theme';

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
  const rx = floor.scale * options.shadow;
  const shadow = shadowFor(options.shadowAlpha, options.light);
  ctx.fillStyle = `rgba(0, 0, 0, ${shadow.alpha})`;
  ctx.beginPath();
  ctx.ellipse(floor.X + shadow.shift * floor.scale, floor.Y, rx * shadow.stretch, rx * Math.sin(PITCH) * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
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
  body.addColorStop(0.45, 'rgba(160, 228, 218, .62)');
  body.addColorStop(1, 'rgba(110, 202, 192, .14)');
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

/** She is drawn a little larger than a tile unit, so that she is not lost beside the floating wisps. */
export const GIRL_SCALE = 1.15;

/** Where the girl's candle flame is, relative to her feet, in tiles. The scene aims her glow and her thread here. */
export const GIRL_FLAME = { x: 0.2, y: -0.66 } as const;

/**
 * The girl: an upright child in a long cream nightgown, with long dark hair and a face, holding a candle in front of
 * her. A warm amber glow surrounds her. She is taller than a wisp, has arms and a head, and is the only thing on the
 * board with a flame in her hand, so that she reads at a glance as the person the ghosts are after. `breath` (0 to 1)
 * makes her candle flicker and her gown rise a little.
 */
export function drawGirl(ctx: CanvasRenderingContext2D, breath: number): void {
  ctx.save();
  ctx.scale(GIRL_SCALE, GIRL_SCALE);
  const rise = breath * 0.012;
  // The candle glow: a warm halo around the whole figure.
  const glow = ctx.createRadialGradient(0.1, -0.5, 0, 0.1, -0.5, 0.85);
  glow.addColorStop(0, 'rgba(242, 165, 65, .42)');
  glow.addColorStop(0.55, 'rgba(242, 165, 65, .14)');
  glow.addColorStop(1, 'rgba(242, 165, 65, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-0.85, -1.4, 1.9, 1.9);

  // Hair at the back: long, past the shoulders.
  ctx.fillStyle = ROOM.hair;
  ctx.beginPath();
  ctx.moveTo(-0.15, -0.8);
  ctx.quadraticCurveTo(-0.22, -0.55, -0.17, -0.34);
  ctx.lineTo(0.17, -0.34);
  ctx.quadraticCurveTo(0.22, -0.55, 0.15, -0.8);
  ctx.closePath();
  ctx.fill();

  // The gown: narrow shoulders, a long bell of cloth to the floor, a hem with a few folds.
  ctx.fillStyle = ROOM.gown;
  ctx.beginPath();
  ctx.moveTo(-0.1, -0.62 - rise);
  ctx.quadraticCurveTo(0, -0.67 - rise, 0.1, -0.62 - rise);
  ctx.lineTo(0.14, -0.4);
  ctx.lineTo(0.26, -0.03);
  ctx.quadraticCurveTo(0.13, 0.03, 0, -0.01);
  ctx.quadraticCurveTo(-0.13, 0.03, -0.26, -0.03);
  ctx.lineTo(-0.14, -0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60, 40, 20, .55)';
  ctx.lineWidth = 0.018;
  ctx.stroke();
  // Folds and a sash.
  ctx.strokeStyle = 'rgba(60, 40, 20, .22)';
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(-0.05, -0.34);
  ctx.lineTo(-0.1, -0.03);
  ctx.moveTo(0.05, -0.34);
  ctx.lineTo(0.1, -0.03);
  ctx.stroke();
  ctx.fillStyle = 'rgba(140, 90, 40, .55)';
  ctx.fillRect(-0.13, -0.42, 0.26, 0.035);

  // Her left arm hangs by her side. The right arm is bent and holds the candle out in front of her.
  ctx.strokeStyle = ROOM.skin;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.1, -0.58);
  ctx.lineTo(-0.16, -0.34);
  ctx.moveTo(0.1, -0.58);
  ctx.lineTo(0.17, -0.44);
  ctx.lineTo(0.2, -0.46);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // The candle: a short holder, a wax stub and a flame.
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(0.145, -0.43, 0.11, 0.025);
  ctx.fillStyle = ROOM.wax;
  ctx.fillRect(0.175, -0.58, 0.05, 0.15);
  const flick = Math.sin(breath * Math.PI * 2) * 0.01;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.ellipse(GIRL_FLAME.x, GIRL_FLAME.y + 0.04 + flick, 0.035, 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff2c8';
  ctx.beginPath();
  ctx.ellipse(GIRL_FLAME.x, GIRL_FLAME.y + 0.055 + flick, 0.015, 0.035, 0, 0, Math.PI * 2);
  ctx.fill();

  // The head: a pale face under a fringe, with two small eyes.
  ctx.fillStyle = ROOM.skin;
  ctx.beginPath();
  ctx.arc(0, -0.75, 0.115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ROOM.hair;
  ctx.beginPath();
  ctx.arc(0, -0.78, 0.13, Math.PI * 0.97, Math.PI * 2.03);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-0.04, -0.74, 0.013, 0, Math.PI * 2);
  ctx.arc(0.04, -0.74, 0.013, 0, Math.PI * 2);
  ctx.fill();

  // Bare feet below the hem.
  ctx.fillStyle = ROOM.skin;
  ctx.fillRect(-0.09, -0.02, 0.06, 0.04);
  ctx.fillRect(0.03, -0.02, 0.06, 0.04);
  ctx.restore();
}

/** A pile of salt: a white mound with a few grains around it. */
export function drawSalt(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = ROOM.salt;
  ctx.beginPath();
  ctx.moveTo(-0.3, 0);
  ctx.quadraticCurveTo(-0.16, -0.06, -0.1, -0.2);
  ctx.quadraticCurveTo(0, -0.34, 0.1, -0.2);
  ctx.quadraticCurveTo(0.16, -0.06, 0.3, 0);
  ctx.quadraticCurveTo(0, 0.05, -0.3, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, .12)';
  ctx.beginPath();
  ctx.moveTo(0.02, -0.3);
  ctx.quadraticCurveTo(0.14, -0.08, 0.3, 0);
  ctx.quadraticCurveTo(0.12, 0.02, 0.02, -0.02);
  ctx.fill();
  ctx.fillStyle = ROOM.salt;
  for (const [x, y] of [[-0.36, 0.02], [0.37, 0.03], [-0.2, 0.06], [0.22, 0.07], [0.0, 0.08]] as const) ctx.fillRect(x, y, 0.025, 0.025);
}

/** A hand bell on a short stand. It swings a little. */
export function drawBell(ctx: CanvasRenderingContext2D, time: number): void {
  const swing = Math.sin(time / 300) * 0.06;
  ctx.strokeStyle = ROOM.wood;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.17, 0);
  ctx.lineTo(-0.17, -0.55);
  ctx.lineTo(0.17, -0.55);
  ctx.lineTo(0.17, 0);
  ctx.stroke();
  ctx.save();
  ctx.translate(0, -0.55);
  ctx.rotate(swing);
  ctx.strokeStyle = ROOM.brassDark;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 0.07);
  ctx.stroke();
  ctx.fillStyle = ROOM.brass;
  ctx.beginPath();
  ctx.moveTo(0, 0.06);
  ctx.bezierCurveTo(0.13, 0.06, 0.13, 0.22, 0.17, 0.3);
  ctx.lineTo(-0.17, 0.3);
  ctx.bezierCurveTo(-0.13, 0.22, -0.13, 0.06, 0, 0.06);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 245, 210, .35)';
  ctx.fillRect(-0.07, 0.1, 0.025, 0.14);
  ctx.fillStyle = ROOM.brassDark;
  ctx.beginPath();
  ctx.arc(0, 0.33, 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A candle, lit or snuffed. */
export function drawCandle(ctx: CanvasRenderingContext2D, lit: boolean, time: number): void {
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(-0.14, -0.04, 0.28, 0.05);
  ctx.fillStyle = ROOM.wax;
  ctx.fillRect(-0.07, -0.44, 0.14, 0.4);
  if (lit) {
    const flick = Math.sin(time / 90) * 0.02;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(0, -0.54 + flick, 0.04, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff2c8';
    ctx.beginPath();
    ctx.ellipse(0, -0.52 + flick, 0.018, 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(200, 200, 200, .35)';
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const px = Math.sin(time / 400 + i) * 0.04;
      const py = -0.46 - i * 0.06;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

export interface Chip {
  text: string;
  /** Centre in canvas pixels. */
  X: number;
  /** Bottom edge in canvas pixels. */
  Y: number;
  /** Font size in pixels. */
  size: number;
  /**
   * `line` chips show a line number in amber, `numeral` chips the roman numeral of a ghost in teal, and `name` chips
   * the word `girl` under the girl, on ink with an amber outline.
   */
  tone: 'line' | 'girl' | 'numeral' | 'name';
}

/** A small label chip, drawn in screen space after the sprites so that nothing hides it. */
export function drawChip(ctx: CanvasRenderingContext2D, chip: Chip): void {
  ctx.font = `500 ${chip.size}px ${FONT_MONO}`;
  const w = ctx.measureText(chip.text).width + chip.size * 0.9;
  const h = chip.size * 1.45;
  const x = chip.X - w / 2;
  const y = chip.Y - h;
  ctx.fillStyle = chip.tone === 'line' ? 'rgba(242, 165, 65, .96)' : chip.tone === 'girl' ? 'rgba(232, 217, 181, .96)' : 'rgba(13, 11, 10, .85)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  if (chip.tone === 'numeral' || chip.tone === 'name') {
    ctx.strokeStyle = chip.tone === 'name' ? AMBER : TEAL;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = chip.tone === 'numeral' || chip.tone === 'name' ? PARCHMENT : INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(chip.text, chip.X, y + h / 2 + 0.5);
}
