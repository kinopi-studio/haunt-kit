import { project } from './camera';
import type { Camera } from './camera';
import type { Tile } from './surface';
import { AMBER, ROOM } from './theme';

// Two props that belong to the clock and the window of Nights II and IV: the target tile of the window on the floor, and a
// clock face on the back wall. Both are code. Neither reads the clock of the page or a random number: the hand of the
// clock is a function of the bell it is given.

/** The angle of the clock's hand at a bell, in radians clockwise from twelve o'clock: twelve bells make one turn. */
export function handAngle(tick: number): number {
  return (Math.max(0, Math.min(12, tick)) / 12) * Math.PI * 2;
}

/** Where the clock hangs on the back wall: its centre column (in tiles) and its height (in tiles above the floor). */
export const CLOCK = { x: 2.6, z: 1.12, r: 0.24 } as const;

/**
 * The clock face on the back wall: a brass rim, an ivory face with twelve marks (a longer one at each quarter), a pendulum
 * case below, and one hand that points at the bell of the frame. The hand ends in a small amber bell. `swing` moves the
 * pendulum (0 when motion is reduced).
 */
export function drawClock(ctx: CanvasRenderingContext2D, cam: Camera, tick: number, swing: number): void {
  // The wall plane y = 1, seen from the camera: three projected points give the transform from tile units on the wall.
  const o = project(cam, CLOCK.x, 1, CLOCK.z);
  const ex = project(cam, CLOCK.x + 1, 1, CLOCK.z);
  const ez = project(cam, CLOCK.x, 1, CLOCK.z + 1);
  ctx.save();
  ctx.transform(ex.X - o.X, ex.Y - o.Y, o.X - ez.X, o.Y - ez.Y, o.X, o.Y);
  const r = CLOCK.r;
  // Drop shadow on the wall.
  ctx.fillStyle = 'rgba(0, 0, 0, .3)';
  ctx.beginPath();
  ctx.ellipse(0.02, 0.025, r * 1.08, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // The pendulum case under the face, with a brass bob that swings.
  ctx.fillStyle = ROOM.brassDark;
  ctx.fillRect(-0.045, 0, 0.09, 0.4);
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(-0.036, 0.04, 0.072, 0.34);
  ctx.strokeStyle = ROOM.brass;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(0, r - 0.02);
  ctx.lineTo(swing * 0.03, 0.3);
  ctx.stroke();
  ctx.fillStyle = ROOM.brass;
  ctx.beginPath();
  ctx.arc(swing * 0.03, 0.3, 0.022, 0, Math.PI * 2);
  ctx.fill();
  // The brass rim, then the ivory face.
  const rim = ctx.createLinearGradient(-r, -r, r, r);
  rim.addColorStop(0, '#f1d37e');
  rim.addColorStop(0.5, ROOM.brass);
  rim.addColorStop(1, ROOM.brassDark);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  const face = ctx.createRadialGradient(-0.04, -0.05, 0.02, 0, 0, r * 0.84);
  face.addColorStop(0, '#f6ecd0');
  face.addColorStop(1, '#d6c79c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.fill();
  // Twelve marks, a longer one at 12, 3, 6 and 9.
  ctx.strokeStyle = '#2a2118';
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 3 === 0;
    const from = r * (long ? 0.6 : 0.68);
    ctx.lineWidth = long ? 0.018 : 0.011;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * from, -Math.cos(a) * from);
    ctx.lineTo(Math.sin(a) * r * 0.77, -Math.cos(a) * r * 0.77);
    ctx.stroke();
  }
  // The hand: it points at the bell. A thin shaft, a small amber bell at its tip, a round hub.
  const a = handAngle(tick);
  const tipX = Math.sin(a) * r * 0.58;
  const tipY = -Math.cos(a) * r * 0.58;
  ctx.strokeStyle = '#1a140e';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-Math.sin(a) * r * 0.14, Math.cos(a) * r * 0.14);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 0.026, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a140e';
  ctx.beginPath();
  ctx.arc(0, 0, 0.022, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'butt';
  ctx.restore();
}

/**
 * The window as a target on the floor: the moonlight of its panes laid on the boards as two columns of three panes with dark
 * mullions, a pale sill line on the wall side and a dotted frame, so that it reads as "the place she walks to". Painted
 * into the floor texture once.
 */
export function paintWindowTarget(ctx: CanvasRenderingContext2D, tile: Tile, T: number): void {
  const x = tile.x * T;
  const y = tile.y * T;
  ctx.save();
  const pool = ctx.createRadialGradient(x + T / 2, y + T / 2, T * 0.1, x + T / 2, y + T / 2, T * 0.75);
  pool.addColorStop(0, 'rgba(176, 208, 232, .34)');
  pool.addColorStop(1, 'rgba(176, 208, 232, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(x - T * 0.3, y - T * 0.3, T * 1.6, T * 1.6);
  const pad = T * 0.16;
  const w = T - 2 * pad;
  const h = T - 2 * pad;
  const gap = T * 0.035;
  const cols = 2;
  const rows = 3;
  const pw = (w - gap * (cols - 1)) / cols;
  const ph = (h - gap * (rows - 1)) / rows;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = `rgba(206, 226, 242, ${0.46 - r * 0.06})`;
      ctx.fillRect(x + pad + c * (pw + gap), y + pad + r * (ph + gap), pw, ph);
    }
  }
  ctx.strokeStyle = 'rgba(232, 240, 250, .7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(x + pad - 4, y + pad - 4, w + 8, h + 8);
  ctx.setLineDash([]);
  ctx.restore();
}
