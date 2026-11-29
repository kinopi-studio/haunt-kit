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

/** How much of a ghost is left at dawn progress `k` (0 to 1): all of it at first, then it thins out, and by the end it is gone. */
export function ghostFade(k: number): number {
  return 1 - Math.min(1, Math.max(0, (k - 0.1) / 0.7));
}

export const MOTES_PER_GHOST = 16;

/** The motes a ghost turns into at dawn progress `k`: they rise from where it stood, drift and fade. Seeded by its id. */
export function dawnMotes(seed: number, x: number, y: number, k: number): Mote[] {
  if (k <= 0 || k >= 1) return [];
  const motes: Mote[] = [];
  for (let i = 0; i < MOTES_PER_GHOST; i++) {
    const born = 0.1 + 0.55 * hash2(seed, i, 21);
    const age = (k - born) / (1 - born);
    if (age <= 0) continue;
    motes.push({
      x: x + 0.5 + (hash2(seed, i, 22) - 0.5) * 0.5 + Math.sin(age * 5 + i) * 0.04,
      y: y + 0.62 + (hash2(seed, i, 23) - 0.5) * 0.2,
      z: 0.2 + hash2(seed, i, 24) * 0.55 + age * (0.5 + hash2(seed, i, 25) * 0.7),
      alpha: 0.7 * (1 - age) * Math.min(1, age * 6),
      r: 0.012 + 0.012 * hash2(seed, i, 26),
    });
  }
  return motes;
}

/** Draws the motes of one dissolving ghost, added to the light. */
export function drawDawnMotes(ctx: CanvasRenderingContext2D, cam: Camera, motes: Mote[]): void {
  if (motes.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of motes) {
    const p = project(cam, m.x, m.y, m.z);
    const r = Math.max(1, p.scale * m.r);
    ctx.fillStyle = `rgba(150, 235, 224, ${m.alpha})`;
    ctx.fillRect(p.X - r, p.Y - r, r * 2, r * 2);
  }
  ctx.restore();
}

/**
 * How dark the scorch is where a ghost stood, 0 to 0.34, at dawn progress `k`. It comes as the ghost goes (the body is gone
 * at k = 0.8, see `ghostFade`) and stays.
 */
export function scorchAlpha(k: number): number {
  const t = Math.min(1, Math.max(0, (k - 0.35) / 0.5));
  return 0.34 * t * t * (3 - 2 * t);
}

/** A faint ash mark on the floor where a ghost stood: a soft dark patch with a few specks, seeded by the ghost's id. */
export function drawScorch(ctx: CanvasRenderingContext2D, cam: Camera, seed: number, x: number, y: number, alpha: number): void {
  if (alpha <= 0.004) return;
  const c = project(cam, x + 0.5, y + 0.62, 0);
  const rx = c.scale * (0.3 + 0.05 * hash2(seed, 1, 31));
  const ry = rx * 0.5;
  ctx.save();
  ctx.translate(c.X, c.Y);
  ctx.rotate((hash2(seed, 2, 31) - 0.5) * 0.4);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(12, 9, 7, ${alpha})`);
  g.addColorStop(0.6, `rgba(12, 9, 7, ${alpha * 0.55})`);
  g.addColorStop(1, 'rgba(12, 9, 7, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = hash2(seed, i, 32) * Math.PI * 2;
    const d = 0.35 + 0.6 * hash2(seed, i, 33);
    ctx.fillStyle = `rgba(12, 9, 7, ${alpha * 0.7})`;
    ctx.fillRect(Math.cos(a) * rx * d, Math.sin(a) * ry * d, Math.max(1, rx * 0.04), Math.max(1, rx * 0.025));
  }
  ctx.restore();
}
