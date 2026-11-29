import { project } from './camera';
import type { Camera } from './camera';
import { moonShaft } from './light';
import { hash2 } from './rng';

// The small life of the room: dust that drifts in the moonbeam. Each mote is a pure function of its index and the time, so
// that a frame depends on nothing but the time it is drawn at, and at time 0 (reduced motion) the dust hangs still.

export const DUST_COUNT = 26;

export interface Mote {
  /** Floor position in tiles, and height above the floor. */
  x: number;
  y: number;
  z: number;
  /** 0 to 1. */
  alpha: number;
  /** Radius in tiles. */
  r: number;
}

/** The dust of the moonbeam at a time: motes inside the shaft that sway and rise slowly, and come round again at the top. */
export function dustMotes(windowCol: number, far: number, time: number): Mote[] {
  const [a, b, c, d] = moonShaft(windowCol, far);
  const motes: Mote[] = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    const u = 0.1 + 0.8 * hash2(i, 1, 11);
    const v = 0.05 + 0.85 * hash2(i, 2, 11);
    const near = { x: a!.x + (b!.x - a!.x) * u, y: a!.y + (b!.y - a!.y) * u };
    const away = { x: d!.x + (c!.x - d!.x) * u, y: d!.y + (c!.y - d!.y) * u };
    const speed = 0.5 + hash2(i, 3, 11);
    const rise = (hash2(i, 4, 11) + (time / 52000) * speed) % 1;
    const sway = Math.sin(time / 2300 + i * 1.7);
    motes.push({
      x: near.x + (away.x - near.x) * v + sway * 0.03,
      y: near.y + (away.y - near.y) * v + Math.cos(time / 3100 + i) * 0.03,
      z: 0.1 + rise * 1.1 + Math.sin(time / 1700 + i * 2.3) * 0.02,
      alpha: 0.14 + 0.26 * (0.5 + 0.5 * Math.sin(time / 900 + i * 2.9)) * Math.sin(Math.PI * rise),
      r: 0.008 + 0.01 * hash2(i, 5, 11),
    });
  }
  return motes;
}

/** Draws the dust over the lit scene, added to it, so that each mote shines where the moonlight catches it. */
export function drawDust(ctx: CanvasRenderingContext2D, cam: Camera, windowCol: number, far: number, time: number, strength: number): void {
  if (strength <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of dustMotes(windowCol, far, time)) {
    const p = project(cam, m.x, m.y, m.z);
    const r = Math.max(0.8, p.scale * m.r);
    ctx.fillStyle = `rgba(190, 220, 245, ${m.alpha * strength})`;
    ctx.fillRect(p.X - r, p.Y - r, r * 2, r * 2);
  }
  ctx.restore();
}
