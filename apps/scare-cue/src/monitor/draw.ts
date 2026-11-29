import type { MonitorFrame } from './frame';
import { timecode } from './frame';
import { ADJACENT, NEAR } from '../vocab';

/** The palette of `game-feel.md` and its CCTV layer. */
export const PHOSPHOR = '#8cf0a8';
export const BLOOD = '#8c1c13';
export const PARCHMENT = '#e8d9b5';
const SCREEN = '#030503';
const FLOOR_A = '#0d1a11';
const FLOOR_B = '#0f1d13';
const WALL = '#040605';

const MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** Where the picture goes, in CSS pixels. */
export interface Layout {
  /** Canvas size in CSS pixels. */
  width: number;
  height: number;
  /** Side of one tile. */
  tile: number;
  /** Height of the bar at the top with the label, timecode and REC dot. */
  head: number;
  /** Device pixel ratio, from 1 to 2. */
  dpr: number;
  narrow: boolean;
}

/** The smallest tile the picture is drawn with, in CSS pixels. */
export const MIN_TILE = 8;

const headOf = (tile: number): number => Math.max(22, Math.round(tile * 0.6));

/**
 * The layout for a container of the given width. The picture never gets wider than the container. Given a height too
 * (`maxHeight`), it is the largest one that fits both, with a tile of at least `MIN_TILE`. Without one it is as before.
 */
export function layoutFor(containerWidth: number, map: { w: number; h: number }, devicePixelRatio = 1, maxHeight?: number): Layout {
  let tile = Math.max(MIN_TILE, Math.floor(containerWidth / map.w));
  if (maxHeight !== undefined && maxHeight > 0) {
    while (tile > MIN_TILE && headOf(tile) + tile * map.h > maxHeight) tile--;
  }
  const head = headOf(tile);
  const width = tile * map.w;
  return {
    width,
    height: head + tile * map.h,
    tile,
    head,
    dpr: Math.min(2, Math.max(1, devicePixelRatio || 1)),
    narrow: width < 520,
  };
}

/** What changes with time. `since` is the time since the bell changed, in ms. */
export interface Fx {
  now: number;
  since: number;
  /** `prefers-reduced-motion`: no blink, no glide, no flash, no drift. */
  reduced: boolean;
  /** The noise tile, or `null`. The caller decides whether it is refreshed. */
  noise: CanvasImageSource | null;
}

export const GLIDE_MS = 520;
export const POP_MS = 160;
export const FLASH_MS = 220;

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

/** The eased 0 to 1 progress of the visitor's step. With reduced motion the visitor is already there. */
export function glideOf(fx: Pick<Fx, 'since' | 'reduced'>): number {
  return fx.reduced ? 1 : ease(clamp01(fx.since / GLIDE_MS));
}

/** True on the half-seconds when the REC dot is lit. Steady when motion is reduced. */
export function recLit(fx: Pick<Fx, 'now' | 'reduced'>): boolean {
  return fx.reduced || Math.floor(fx.now / 600) % 2 === 0;
}

/** Draws one frame of the monitor. A function of the frame, the layout and the time. */
export function drawMonitor(ctx: CanvasRenderingContext2D, layout: Layout, frame: MonitorFrame, fx: Fx): void {
  const { width: W, height: H, tile: ts, head, dpr } = layout;
  const oy = head;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = SCREEN;
  ctx.fillRect(0, 0, W, H);

  const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < frame.map.w && y < frame.map.h && !frame.map.walls.has(y * frame.map.w + x);
  const cx = (x: number): number => (x + 0.5) * ts;
  const cy = (y: number): number => oy + (y + 0.5) * ts;

  // The house.
  for (let y = 0; y < frame.map.h; y++) {
    for (let x = 0; x < frame.map.w; x++) {
      const floor = open(x, y);
      ctx.fillStyle = floor ? ((x + y) & 1 ? FLOOR_A : FLOOR_B) : WALL;
      ctx.fillRect(x * ts, oy + y * ts, ts, ts);
      if (floor) {
        ctx.strokeStyle = 'rgba(140, 240, 168, 0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x * ts + 0.5, oy + y * ts + 0.5, ts - 1, ts - 1);
      }
    }
  }

  // Before the check, the reach of the two props that act on a visitor.
  if (frame.mode === 'standby' || frame.mode === 'searching') {
    for (const prop of [frame.jumpScare, frame.fogMachine]) {
      for (let y = 0; y < frame.map.h; y++) {
        for (let x = 0; x < frame.map.w; x++) {
          if (!open(x, y)) continue;
          const d = Math.abs(x - prop.x) + Math.abs(y - prop.y);
          if (d > NEAR) continue;
          ctx.fillStyle = d <= ADJACENT ? 'rgba(140, 240, 168, 0.16)' : 'rgba(140, 240, 168, 0.07)';
          ctx.fillRect(x * ts + 2, oy + y * ts + 2, ts - 4, ts - 4);
        }
      }
    }
  }

  // The exit light.
  {
    const x = cx(frame.exitLight.x);
    const y = cy(frame.exitLight.y);
    if (frame.lightOn) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, ts * 2.2);
      glow.addColorStop(0, 'rgba(140, 240, 168, 0.35)');
      glow.addColorStop(1, 'rgba(140, 240, 168, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - ts * 2.2, y - ts * 2.2, ts * 4.4, ts * 4.4);
    }
    ctx.fillStyle = frame.lightOn ? '#b9ffcb' : '#1b2a1f';
    ctx.fillRect(x - ts * 0.34, y - ts * 0.16, ts * 0.68, ts * 0.32);
    ctx.fillStyle = frame.lightOn ? '#06210f' : '#3a5a44';
    ctx.font = `600 ${Math.max(7, ts * 0.2)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', x, y + 1);
  }

  // The fog machine, and the fog.
  {
    const x = frame.fogMachine.x * ts;
    const y = oy + frame.fogMachine.y * ts;
    ctx.fillStyle = '#1e2b22';
    ctx.fillRect(x + ts * 0.15, y + ts * 0.2, ts * 0.7, ts * 0.55);
    ctx.fillStyle = '#5c7a64';
    ctx.fillRect(x + ts * 0.4, y + ts * 0.12, ts * 0.2, ts * 0.12);
    ctx.fillStyle = PHOSPHOR;
    ctx.font = `500 ${Math.max(6, ts * 0.15)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FOG', x + ts / 2, y + ts * 0.5);
  }
  if (frame.fogOn) {
    const drift = fx.reduced ? 0 : fx.now / 2400;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39 + drift;
      const r = (0.6 + (i % 7) * 0.32) * ts;
      const x = cx(frame.fogMachine.x) + Math.cos(a) * r * 1.3;
      const y = oy + (frame.fogMachine.y - 0.3) * ts + Math.sin(a) * r * 0.55 - (i % 3) * ts * 0.2;
      const puff = ctx.createRadialGradient(x, y, 0, x, y, ts * 0.9);
      puff.addColorStop(0, `rgba(200, 230, 210, ${frame.lightOn ? 0.16 : 0.3})`);
      puff.addColorStop(1, 'rgba(200, 230, 210, 0)');
      ctx.fillStyle = puff;
      ctx.fillRect(x - ts, y - ts, ts * 2, ts * 2);
    }
  }

  // The jump-scare. It pops out of its box on the bell it triggers.
  {
    const x = cx(frame.jumpScare.x);
    const y = cy(frame.jumpScare.y);
    const out = frame.trigger ? (fx.reduced ? 1 : clamp01(fx.since / POP_MS)) : 0;
    ctx.fillStyle = '#1e2b22';
    ctx.fillRect(x - ts * 0.38, y - ts * 0.38, ts * 0.76, ts * 0.76);
    ctx.save();
    ctx.translate(x, y + out * ts * 0.55);
    ctx.fillStyle = frame.trigger ? '#e8ffe9' : '#7fae8a';
    ctx.beginPath();
    ctx.arc(0, -ts * 0.05, ts * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SCREEN;
    ctx.beginPath();
    ctx.arc(-ts * 0.07, -ts * 0.08, ts * 0.045, 0, Math.PI * 2);
    ctx.arc(ts * 0.07, -ts * 0.08, ts * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-ts * 0.08, ts * 0.05, ts * 0.16, ts * 0.04);
    ctx.restore();
  }

  // The walk so far, and the visitor.
  if (frame.trail.length > 1) {
    ctx.strokeStyle = 'rgba(140, 240, 168, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    frame.trail.forEach((p, i) => (i === 0 ? ctx.moveTo(cx(p.x), cy(p.y)) : ctx.lineTo(cx(p.x), cy(p.y))));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  {
    const g = glideOf(fx);
    const vx = cx(frame.previous.x + (frame.visitor.x - frame.previous.x) * g);
    const vy = cy(frame.previous.y + (frame.visitor.y - frame.previous.y) * g);
    const halo = ctx.createRadialGradient(vx, vy, 0, vx, vy, ts * 0.6);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(vx - ts, vy - ts, ts * 2, ts * 2);
    ctx.fillStyle = frame.violation ? PARCHMENT : '#f1fff3';
    ctx.beginPath();
    ctx.arc(vx, vy - ts * 0.17, ts * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(vx - ts * 0.15, vy + ts * 0.28);
    ctx.lineTo(vx, vy - ts * 0.06);
    ctx.lineTo(vx + ts * 0.15, vy + ts * 0.28);
    ctx.closePath();
    ctx.fill();
  }

  // The flash of the scare.
  if (frame.trigger && !fx.reduced && fx.since < FLASH_MS) {
    ctx.fillStyle = `rgba(230, 255, 235, ${(0.25 * (1 - fx.since / FLASH_MS)).toFixed(3)})`;
    ctx.fillRect(0, oy, W, H - oy);
  }

  // Dark when the exit light is off.
  if (!frame.lightOn) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(0, oy, W, H - oy);
  }

  // The head-up display.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, 0, W, head);
  const fontSize = layout.narrow ? 10 : Math.max(11, Math.round(ts * 0.2));
  ctx.font = `500 ${fontSize}px ${MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PHOSPHOR;
  ctx.textAlign = 'left';
  ctx.fillText(layout.narrow ? 'CAM 02' : 'CAM 02 \u00B7 GARAGE HAUNT', ts * 0.3, head / 2);
  ctx.textAlign = 'right';
  const dotX = W - ts * 0.4;
  const label =
    frame.mode === 'searching'
      ? layout.narrow ? 'SEARCHING\u2026' : 'SEARCHING EVERY PATH\u2026'
      : frame.mode === 'standby'
        ? 'STANDBY'
        : `${layout.narrow ? '' : `${timecode(frame.bell)}  `}BELL ${String(frame.bell).padStart(2, '0')}/${frame.horizon}`;
  ctx.fillText(label, dotX - ts * 0.3, head / 2);
  if (frame.mode !== 'standby' && (frame.mode === 'searching' || recLit(fx))) {
    ctx.fillStyle = BLOOD;
    ctx.beginPath();
    ctx.arc(dotX, head / 2, Math.max(3, head * 0.17), 0, Math.PI * 2);
    ctx.fill();
  }
  if (frame.mode === 'clear') {
    ctx.fillStyle = PHOSPHOR;
    ctx.textAlign = 'left';
    ctx.font = `500 ${layout.narrow ? 9 : 11}px ${MONO}`;
    ctx.fillText(layout.narrow ? 'SAMPLE WALK' : 'SAMPLE WALK \u00B7 ONE OF THE PATHS CHECKED', ts * 0.3, H - ts * 0.25);
  }

  // The failure layer.
  if (frame.violation) {
    const shake = !fx.reduced && Math.sin(fx.now / 50) > 0.6 ? ts * 0.08 : 0;
    ctx.fillStyle = 'rgba(140, 28, 19, 0.38)';
    ctx.fillRect(0, oy, W, H - oy);
    ctx.strokeStyle = BLOOD;
    ctx.lineWidth = 4;
    ctx.strokeRect(3 + shake, oy + 3, W - 6, H - oy - 6);
    const bw = Math.min(W * 0.9, ts * 7);
    const bh = Math.max(24, ts * 0.9);
    ctx.fillStyle = BLOOD;
    ctx.fillRect(W / 2 - bw / 2 + shake, oy + (H - oy) / 2 - bh / 2, bw, bh);
    ctx.fillStyle = PARCHMENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(10, Math.min(ts * 0.3, bw / 22))}px ${MONO}`;
    ctx.fillText(`${frame.violation.property} VIOLATED \u00B7 ${frame.violation.short.toUpperCase()}`, W / 2 + shake, oy + (H - oy) / 2);
  } else if (frame.mode === 'clear' && frame.bell === frame.horizon) {
    const bw = Math.min(W * 0.8, ts * 5.5);
    const bh = Math.max(24, ts * 0.9);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(W / 2 - bw / 2, oy + (H - oy) / 2 - bh / 2, bw, bh);
    ctx.strokeStyle = PHOSPHOR;
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - bw / 2, oy + (H - oy) / 2 - bh / 2, bw, bh);
    ctx.fillStyle = PHOSPHOR;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(11, ts * 0.3)}px ${MONO}`;
    ctx.fillText('ALL PATHS CLEAR', W / 2, oy + (H - oy) / 2);
  }

  // The CCTV texture: scanlines, noise, vignette.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  if (fx.noise) {
    ctx.globalAlpha = 0.6;
    ctx.drawImage(fx.noise, 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  const vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
