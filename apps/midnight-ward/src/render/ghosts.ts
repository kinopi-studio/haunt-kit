import { drawWisp, rim } from './sprites';
import type { GhostLook } from './sprites';
import { AMBER, ROOM } from './theme';

// The two ghosts of Nights II and III, drawn in the same upright tile units as the wisps (feet at the origin, y up the
// screen as negative numbers, one outline weight of 0.018 tile). Each has its own silhouette: the shade is tall and thin and
// darker than a wisp, the snuffer is small and hunched and carries a long snuffer on a rod.

/** Where a ghost's face is, and the top of its head, in tiles above its feet, for the labels that must not cover it. */
export interface GhostBox {
  /** The top of the head (a chip stands above it). */
  head: number;
  /** The face: top, bottom and half-width. */
  face: [number, number, number];
  /** The height a click or tap reaches, in tiles. */
  reach: number;
}

export const GHOST_BOXES: Record<string, GhostBox> = {
  wisp: { head: -0.88, face: [-0.8, -0.34, 0.22], reach: 1.0 },
  shade: { head: -1.14, face: [-1.04, -0.74, 0.16], reach: 1.3 },
  snuffer: { head: -0.68, face: [-0.66, -0.3, 0.24], reach: 1.0 },
};

/** The box of a ghost of the given kind. Unknown kinds are drawn as wisps. */
export function ghostBox(kind: string): GhostBox {
  return GHOST_BOXES[kind] ?? GHOST_BOXES.wisp!;
}

export const SHADE_TOP = -1.14;
export const SNUFFER_TOP = -0.58;

/** The shade's body: a tall, narrow shape with a pointed crown, a waist, and a hem of two long tails that sway with `t`. */
function shadeBody(ctx: CanvasRenderingContext2D, t: number): void {
  const wave = Math.sin(t) * 0.035;
  const wave2 = Math.sin(t * 1.3 + 2) * 0.04;
  ctx.moveTo(0, SHADE_TOP);
  ctx.bezierCurveTo(0.08, -1.08, 0.17, -0.98, 0.18, -0.84);
  ctx.bezierCurveTo(0.19, -0.7, 0.13, -0.58, 0.14, -0.44);
  ctx.bezierCurveTo(0.15, -0.32, 0.21, -0.22, 0.2, -0.12);
  // Two long tails, one longer than the other.
  ctx.quadraticCurveTo(0.17, 0.06 + wave, 0.08, 0.2 + wave);
  ctx.quadraticCurveTo(0.03, 0.04, -0.02, -0.06);
  ctx.quadraticCurveTo(-0.08, 0.1 + wave2, -0.18, 0.12 + wave2);
  ctx.quadraticCurveTo(-0.2, -0.04, -0.2, -0.12);
  ctx.bezierCurveTo(-0.21, -0.22, -0.15, -0.32, -0.14, -0.44);
  ctx.bezierCurveTo(-0.13, -0.58, -0.19, -0.7, -0.18, -0.84);
  ctx.bezierCurveTo(-0.17, -0.98, -0.08, -1.08, 0, SHADE_TOP);
}

/**
 * The shade: a tall, thin ghost, darker than a wisp. A pointed crown, two slanted eyes with a thin glow, long arms that hang
 * to the hem, a hem of two long tails and a trail of dark mist. It has no hood and no halo, only a faint cold light of its own.
 */
export function drawShade(ctx: CanvasRenderingContext2D, look: GhostLook): void {
  const t = look.time / 190 + look.phase;
  const fade = look.fade ?? 1;
  ctx.save();
  if (fade < 1) ctx.globalAlpha = fade;

  const glow = ctx.createRadialGradient(0, -0.6, 0, 0, -0.6, 0.8);
  glow.addColorStop(0, 'rgba(84, 130, 150, .16)');
  glow.addColorStop(1, 'rgba(84, 130, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-0.9, -1.4, 1.8, 1.9);

  // Mist under the tails, dark and slow.
  const drift = Math.sin(t * 0.7) * 0.05;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(18, 28, 36, ${0.3 - i * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(0.04 * (i - 1) + drift * (i + 1), 0.1 + i * 0.07, 0.2 - i * 0.04, 0.05 - i * 0.008, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The arms: long, thin, hanging from the shoulders to the hem, drawn behind the body.
  ctx.strokeStyle = 'rgba(112, 162, 172, .5)';
  ctx.lineWidth = 0.02;
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    const sway = Math.sin(t * 0.9 + side) * 0.025;
    ctx.beginPath();
    ctx.moveTo(side * 0.16, -0.86);
    ctx.bezierCurveTo(side * 0.3, -0.7, side * 0.3 + sway, -0.42, side * 0.26 + sway, -0.06);
    ctx.stroke();
    // Three long fingers.
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.moveTo(side * 0.26 + sway, -0.06);
      ctx.lineTo(side * (0.26 + f * 0.03) + sway * 1.3, 0.08 + Math.abs(f) * -0.02);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';

  const body = ctx.createLinearGradient(0, SHADE_TOP, 0, 0.2);
  body.addColorStop(0, 'rgba(120, 150, 162, .94)');
  body.addColorStop(0.4, 'rgba(58, 84, 98, .88)');
  body.addColorStop(1, 'rgba(24, 40, 52, .2)');
  ctx.fillStyle = body;
  ctx.beginPath();
  shadeBody(ctx, t);
  ctx.closePath();
  ctx.fill();
  rim(ctx, look.light, { x0: -0.22, x1: 0.22, y0: SHADE_TOP, y1: 0.2 }, () => shadeBody(ctx, t));
  ctx.strokeStyle = look.highlight ? AMBER : 'rgba(124, 178, 186, .55)';
  ctx.lineWidth = look.highlight ? 0.035 : 0.018;
  ctx.stroke();

  // A hollow under the crown, then two slanted eyes with a thin light in them, and a long, narrow mouth.
  const hollow = ctx.createRadialGradient(0, -0.9, 0.01, 0, -0.9, 0.17);
  hollow.addColorStop(0, 'rgba(4, 10, 14, .7)');
  hollow.addColorStop(1, 'rgba(4, 10, 14, 0)');
  ctx.fillStyle = hollow;
  ctx.fillRect(-0.16, -1.06, 0.32, 0.34);
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(side * 0.065, -0.9);
    ctx.rotate(side * 0.5);
    ctx.fillStyle = 'rgba(4, 10, 14, .96)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.026, 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(206, 236, 240, .6)';
    ctx.beginPath();
    ctx.ellipse(0, 0.018, 0.009, 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const open = Math.min(1, Math.max(0, look.open ?? 0));
  ctx.fillStyle = 'rgba(4, 10, 14, .92)';
  ctx.beginPath();
  ctx.ellipse(0, -0.76 + open * 0.04, 0.016 + open * 0.05, 0.05 + open * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The snuffer's body: a small head, a hump on its back and a short hem, leaning toward the way it faces (east). */
function snufferBody(ctx: CanvasRenderingContext2D, t: number): void {
  const w = Math.sin(t) * 0.03;
  ctx.moveTo(0.12, SNUFFER_TOP);
  ctx.bezierCurveTo(0.24, -0.58, 0.31, -0.48, 0.28, -0.36);
  ctx.bezierCurveTo(0.27, -0.3, 0.3, -0.24, 0.3, -0.16);
  // Three short tails.
  ctx.quadraticCurveTo(0.26, 0.0 + w, 0.17, -0.07 + w);
  ctx.quadraticCurveTo(0.1, 0.06 - w, 0.02, -0.07);
  ctx.quadraticCurveTo(-0.07, 0.04 + w, -0.16, -0.08);
  ctx.quadraticCurveTo(-0.26, 0.0 - w, -0.34, -0.14);
  // The hump: the back rises behind the head and falls into the neck.
  ctx.bezierCurveTo(-0.4, -0.3, -0.4, -0.52, -0.24, -0.64);
  ctx.bezierCurveTo(-0.12, -0.72, 0.0, -0.66, 0.04, -0.6);
  ctx.bezierCurveTo(0.06, -0.58, 0.08, -0.58, 0.12, SNUFFER_TOP);
}

/** The snuffer's tool: a long rod from its hand up to a hook, with a brass cup hanging from the hook. */
function drawSnufferTool(ctx: CanvasRenderingContext2D, t: number): void {
  const tip = Math.sin(t * 0.8) * 0.012;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = ROOM.brassDark;
  ctx.lineWidth = 0.034;
  ctx.beginPath();
  ctx.moveTo(0.3, -0.22);
  ctx.lineTo(0.5 + tip, -1.0);
  // The hook at the top, curling back over the cup.
  ctx.bezierCurveTo(0.5 + tip, -1.1, 0.34, -1.12, 0.33, -1.0);
  ctx.stroke();
  ctx.strokeStyle = ROOM.brass;
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.moveTo(0.31, -0.24);
  ctx.lineTo(0.49 + tip, -0.99);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // The cup: a small brass cone that hangs mouth down from the hook.
  const cup = ctx.createLinearGradient(0.25, 0, 0.41, 0);
  cup.addColorStop(0, ROOM.brassDark);
  cup.addColorStop(0.5, '#f1d37e');
  cup.addColorStop(1, ROOM.brassDark);
  ctx.fillStyle = cup;
  ctx.beginPath();
  ctx.moveTo(0.33, -1.0);
  ctx.bezierCurveTo(0.27, -0.97, 0.25, -0.9, 0.24, -0.84);
  ctx.lineTo(0.42, -0.84);
  ctx.bezierCurveTo(0.41, -0.9, 0.39, -0.97, 0.33, -1.0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 46, 8, .7)';
  ctx.lineWidth = 0.012;
  ctx.stroke();
  // A hand, pale and thin, around the rod.
  ctx.fillStyle = 'rgba(190, 232, 226, .85)';
  ctx.beginPath();
  ctx.ellipse(0.31, -0.24, 0.04, 0.032, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The snuffer: a small ghost, bent forward, with a hump on its back and a long snuffer on a rod. It reads by its low, bent
 * outline and the brass cup held high. It is paler at the hem like a wisp and has two small, close eyes.
 */
export function drawSnuffer(ctx: CanvasRenderingContext2D, look: GhostLook): void {
  const t = look.time / 170 + look.phase;
  const fade = look.fade ?? 1;
  ctx.save();
  if (fade < 1) ctx.globalAlpha = fade;
  // A little larger than its numbers say, so that the bend of its back reads at the size of the board.
  ctx.scale(1.18, 1.18);

  const halo = ctx.createRadialGradient(0, -0.3, 0, 0, -0.3, 0.7);
  halo.addColorStop(0, 'rgba(127, 209, 199, .22)');
  halo.addColorStop(1, 'rgba(127, 209, 199, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-0.8, -1.0, 1.6, 1.3);

  // The tool behind the body's front edge, so that the hand reads as holding it.
  drawSnufferTool(ctx, t);

  const body = ctx.createLinearGradient(0, SNUFFER_TOP - 0.1, 0, 0);
  body.addColorStop(0, 'rgba(196, 238, 232, .92)');
  body.addColorStop(0.5, 'rgba(140, 208, 200, .78)');
  body.addColorStop(1, 'rgba(100, 184, 176, .26)');
  ctx.fillStyle = body;
  ctx.beginPath();
  snufferBody(ctx, t);
  ctx.closePath();
  ctx.fill();
  rim(ctx, look.light, { x0: -0.4, x1: 0.31, y0: -0.72, y1: 0 }, () => snufferBody(ctx, t));
  ctx.strokeStyle = look.highlight ? AMBER : 'rgba(127, 209, 199, .62)';
  ctx.lineWidth = look.highlight ? 0.035 : 0.018;
  ctx.stroke();

  // The face is toward the east: two small close eyes and a hollow mouth low on the front.
  for (const ex of [0.15, 0.24]) {
    ctx.fillStyle = 'rgba(8, 20, 24, .94)';
    ctx.beginPath();
    ctx.ellipse(ex, -0.44, 0.028, 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 255, 248, .55)';
    ctx.beginPath();
    ctx.ellipse(ex, -0.425, 0.008, 0.012, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const open = Math.min(1, Math.max(0, look.open ?? 0));
  ctx.fillStyle = 'rgba(8, 20, 24, .9)';
  ctx.beginPath();
  ctx.ellipse(0.22, -0.31 + open * 0.03, 0.02 + open * 0.04, 0.022 + open * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // The hump is shaded darker, so that the bent back reads against the head.
  ctx.save();
  ctx.beginPath();
  snufferBody(ctx, t);
  ctx.clip();
  const back = ctx.createRadialGradient(-0.26, -0.44, 0.02, -0.26, -0.44, 0.3);
  back.addColorStop(0, 'rgba(30, 80, 84, .5)');
  back.addColorStop(1, 'rgba(30, 80, 84, 0)');
  ctx.fillStyle = back;
  ctx.fillRect(-0.5, -0.8, 0.8, 0.8);
  ctx.restore();
  // A faint teal line under the hump, so that the bend reads.
  ctx.strokeStyle = 'rgba(160, 232, 222, .28)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.3, -0.5);
  ctx.bezierCurveTo(-0.22, -0.36, -0.1, -0.3, 0.02, -0.3);
  ctx.stroke();
  ctx.restore();
}

/** Draws a ghost of any kind: the shade, the snuffer, or else a wisp (with the silhouette that `look.kind` names). */
export function drawGhost(ctx: CanvasRenderingContext2D, kind: string, look: GhostLook): void {
  if (kind === 'shade') drawShade(ctx, look);
  else if (kind === 'snuffer') drawSnuffer(ctx, look);
  else drawWisp(ctx, look);
}
