import { LightLayer, flicker } from './light';
import type { ScreenLight } from './light';
import { CURTAIN, Materials, TONES } from './materials';
import { PostLayer } from './post';
import { hash2, mulberry32, seedOf } from './rng';
import { BED_SCALE, GIRL_FLAME, drawBedBack, drawBedFront, drawGirl, drawWisp } from './sprites';
import { ctxOf } from './surface';
import type { Surface, SurfaceFactory } from './surface';

// The cover of the game. It is its own picture and has nothing to do with the play board: a bedroom seen straight on,
// at night. A girl sits up in her iron bed with a candle, at the left of a tall window; a ghost drifts slowly past the
// glass outside. Fog crawls over the floor. It is painted with the same materials, the same light layer and the same
// post layer as the ward, and nothing else.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TitleLayout {
  /** The y of the line where the wall meets the floor. */
  floorY: number;
  /** The glass of the window. */
  pane: Rect;
  /** The bed's feet (its origin), and the scale of the bed's units in pixels. */
  bed: { x: number; y: number; k: number };
  /** The text of the title belongs to the left, or to the top on a tall window: where the picture leaves room for it. */
  wide: boolean;
}

/**
 * Where everything stands, for a canvas of `w` by `h` CSS pixels. On a wide window the text has the left and the picture
 * has the right; on a tall one the text has the top and the picture the bottom.
 */
export function titleLayout(w: number, h: number): TitleLayout {
  if (w >= h * 1.05) {
    const k = 0.235 * h;
    const paneH = 0.44 * h;
    const paneW = Math.min(0.27 * h, 0.17 * w);
    return {
      wide: true,
      floorY: 0.74 * h,
      pane: { x: 0.84 * w - paneW / 2, y: 0.12 * h, w: paneW, h: paneH },
      bed: { x: 0.6 * w, y: 0.9 * h, k },
    };
  }
  const k = 0.33 * w;
  const paneW = 0.24 * w;
  return {
    wide: false,
    floorY: 0.8 * h,
    pane: { x: 0.8 * w - paneW / 2, y: 0.5 * h, w: paneW, h: 0.17 * h },
    bed: { x: 0.34 * w, y: 0.97 * h, k },
  };
}

/** Where the ghost is behind the glass at a time: it drifts from one side of the pane to the other, slowly, and comes round again. */
export function ghostAt(pane: Rect, time: number, size: number): { x: number; y: number } {
  // The drift starts with the ghost already in the glass, so that the first frame shows it.
  const t = ((time + 9000) / 26000) % 1;
  const span = pane.w + size * 1.4;
  return { x: pane.x - size * 0.7 + span * t, y: pane.y + pane.h * 0.82 + Math.sin(time / 1500) * pane.h * 0.03 };
}

/** The ghost standing in the middle of the window, for a still frame. */
export const STILL_GHOST_TIME = 13000;

/** A layer of fog: soft blobs, painted once from a seed, that tile sideways. */
export function paintFog(ctx: CanvasRenderingContext2D, w: number, h: number, seed: string): void {
  const rand = mulberry32(seedOf(seed));
  for (let i = 0; i < 26; i++) {
    const x = rand() * w;
    const y = h * (0.25 + rand() * 0.5);
    const r = h * (0.18 + rand() * 0.3);
    for (const dx of [-w, 0, w]) {
      const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      g.addColorStop(0, `rgba(150, 190, 196, ${0.1 + rand() * 0.07})`);
      g.addColorStop(1, 'rgba(150, 190, 196, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
}

export interface TitleEnvironment {
  reduced: () => boolean;
  dpr: () => number;
}

/** The three fog layers: how fast each drifts (in pixels per second), how high it lies on the floor, and how strong it is. */
export const FOG_LAYERS = [
  { speed: 9, lift: 0.0, alpha: 0.55 },
  { speed: -15, lift: 0.07, alpha: 0.4 },
  { speed: 23, lift: 0.16, alpha: 0.28 },
] as const;

export class TitleScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly materials: Materials;
  private readonly light: LightLayer;
  private readonly post: PostLayer;
  private readonly back: Surface;
  private readonly front: Surface;
  private readonly fog: Surface;
  private w = 0;
  private h = 0;
  private dirty = true;
  private frame = 0;
  private running = false;
  private glowListener: ((glow: number) => void) | null = null;

  constructor(
    private readonly canvas: Surface & { style?: { width: string; height: string } },
    make: SurfaceFactory,
    private readonly env: TitleEnvironment,
  ) {
    this.ctx = ctxOf(canvas);
    this.materials = new Materials(make);
    this.light = new LightLayer(make);
    this.post = new PostLayer(make);
    this.back = make();
    this.front = make();
    this.fog = make();
  }

  /** Calls `listener` with the flicker of the candle (about 1), so that the page can light the title with it. */
  onGlow(listener: (glow: number) => void): void {
    this.glowListener = listener;
  }

  get size(): { width: number; height: number } {
    return { width: this.w, height: this.h };
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(2, Math.max(1, this.env.dpr()));
    this.w = Math.max(1, Math.floor(width));
    this.h = Math.max(1, Math.floor(height));
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${this.w}px`;
      this.canvas.style.height = `${this.h}px`;
    }
    for (const s of [this.back, this.front]) {
      s.width = this.canvas.width;
      s.height = this.canvas.height;
    }
    this.fog.width = this.w;
    this.fog.height = Math.round(this.h * 0.5);
    ctxOf(this.fog).clearRect(0, 0, this.fog.width, this.fog.height);
    paintFog(ctxOf(this.fog), this.fog.width, this.fog.height, 'title-fog');
    this.dirty = true;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    const step = (now: number): void => {
      if (!this.running) return;
      this.frame = globalThis.requestAnimationFrame(step);
      if (!this.env.reduced() || this.dirty) this.draw(now);
    };
    this.frame = globalThis.requestAnimationFrame(step);
  }

  stop(): void {
    this.running = false;
    globalThis.cancelAnimationFrame?.(this.frame);
  }

  /** The parts that never change between two resizes: the room, and the window's frame with the rod. */
  private paintStatic(): void {
    const { w, h } = this;
    const dpr = Math.min(2, Math.max(1, this.env.dpr()));
    const L = titleLayout(w, h);
    const b = ctxOf(this.back);
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, w, h);
    // The wall: wallpaper from the ceiling down, then the dark panelling.
    b.fillStyle = 'rgb(20, 18, 16)';
    b.fillRect(0, 0, w, h);
    const tile = 0.2 * h;
    const paper = this.materials.wallpaper() as unknown as CanvasImageSource;
    for (let y = 0; y < L.floorY; y += tile) for (let x = 0; x < w; x += tile) b.drawImage(paper, x, y, tile, tile);
    const dado = L.floorY - 0.22 * h;
    b.fillStyle = 'rgb(66, 47, 33)';
    b.fillRect(0, dado, w, L.floorY - dado);
    const panel = 0.14 * h;
    for (let x = 0.01 * h; x < w; x += panel) {
      b.fillStyle = 'rgb(54, 38, 27)';
      b.fillRect(x, dado + 0.025 * h, panel - 0.02 * h, L.floorY - dado - 0.07 * h);
      b.fillStyle = 'rgba(255, 226, 180, .14)';
      b.fillRect(x, dado + 0.025 * h, panel - 0.02 * h, 2);
      b.fillStyle = 'rgba(0, 0, 0, .4)';
      b.fillRect(x, L.floorY - 0.045 * h - 2, panel - 0.02 * h, 2);
    }
    b.fillStyle = 'rgb(86, 62, 42)';
    b.fillRect(0, dado - 0.012 * h, w, 0.014 * h);
    b.fillStyle = 'rgba(255, 226, 180, .3)';
    b.fillRect(0, dado - 0.012 * h, w, 2);
    b.fillStyle = 'rgb(30, 21, 15)';
    b.fillRect(0, L.floorY - 0.032 * h, w, 0.032 * h);
    // A stain and a crack, as in the ward.
    const rand = mulberry32(seedOf('title-wall'));
    const stain = b.createRadialGradient(0.33 * w, 0.2 * h, 0, 0.33 * w, 0.2 * h, 0.1 * h);
    stain.addColorStop(0, 'rgba(40, 28, 16, .3)');
    stain.addColorStop(1, 'rgba(40, 28, 16, 0)');
    b.fillStyle = stain;
    b.fillRect(0.2 * w, 0.05 * h, 0.3 * w, 0.3 * h);
    b.strokeStyle = 'rgba(14, 10, 8, .55)';
    b.lineWidth = 1.4;
    b.beginPath();
    let cx = 0.5 * w;
    let cy = 0;
    b.moveTo(cx, cy);
    for (let i = 0; i < 9; i++) {
      cx += (rand() - 0.4) * 0.02 * h;
      cy += 0.025 * h + rand() * 0.02 * h;
      b.lineTo(cx, cy);
    }
    b.stroke();
    // The floor: boards that run toward the viewer, a rug under the bed.
    const floor = b.createLinearGradient(0, L.floorY, 0, h);
    floor.addColorStop(0, 'rgb(48, 33, 22)');
    floor.addColorStop(1, 'rgb(86, 58, 38)');
    b.fillStyle = floor;
    b.fillRect(0, L.floorY, w, h - L.floorY);
    const vx = w * 0.5;
    for (let i = -40; i <= 40; i++) {
      const x0 = vx + i * 0.07 * h;
      const x1 = vx + i * 0.07 * h * 3;
      b.strokeStyle = i % 3 === 0 ? 'rgba(0, 0, 0, .5)' : 'rgba(0, 0, 0, .28)';
      b.lineWidth = 1;
      b.beginPath();
      b.moveTo(x0, L.floorY);
      b.lineTo(x1, h);
      b.stroke();
    }
    b.fillStyle = 'rgba(0, 0, 0, .35)';
    for (let y = L.floorY + 0.03 * h; y < h; y += 0.05 * h + (y - L.floorY) * 0.25) b.fillRect(0, y, w, 2);
    const rug = { x: L.bed.x - 1.05 * L.bed.k, y: L.bed.y - 0.62 * L.bed.k, w: 2.1 * L.bed.k, h: 0.7 * L.bed.k };
    b.fillStyle = 'rgba(0, 0, 0, .4)';
    b.fillRect(rug.x + 6, rug.y + 7, rug.w, rug.h);
    b.fillStyle = `rgb(${TONES.rug[0] * 0.6}, ${TONES.rug[1] * 0.6}, ${TONES.rug[2] * 0.6})`;
    b.fillRect(rug.x, rug.y, rug.w, rug.h);
    b.fillStyle = `rgb(${TONES.rug[0]}, ${TONES.rug[1]}, ${TONES.rug[2]})`;
    b.fillRect(rug.x + 10, rug.y + 8, rug.w - 20, rug.h - 16);
    b.strokeStyle = 'rgba(214, 170, 92, .6)';
    b.lineWidth = 2;
    b.strokeRect(rug.x + 18, rug.y + 15, rug.w - 36, rug.h - 30);
    // The sky behind the glass.
    const { pane } = L;
    const sky = b.createLinearGradient(0, pane.y, 0, pane.y + pane.h);
    sky.addColorStop(0, 'rgb(74, 108, 128)');
    sky.addColorStop(0.6, 'rgb(46, 74, 94)');
    sky.addColorStop(1, 'rgb(28, 44, 60)');
    b.fillStyle = sky;
    b.fillRect(pane.x, pane.y, pane.w, pane.h);
    const moon = b.createRadialGradient(pane.x + pane.w * 0.7, pane.y + pane.h * 0.2, 0, pane.x + pane.w * 0.7, pane.y + pane.h * 0.2, pane.w * 0.34);
    moon.addColorStop(0, 'rgba(236, 244, 240, .95)');
    moon.addColorStop(0.3, 'rgba(200, 228, 226, .5)');
    moon.addColorStop(1, 'rgba(160, 210, 210, 0)');
    b.fillStyle = moon;
    b.fillRect(pane.x, pane.y, pane.w, pane.h);

    // The frame, the sill and the rod, over the glass and the ghost.
    const f = ctxOf(this.front);
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, w, h);
    f.strokeStyle = 'rgb(34, 24, 17)';
    f.lineWidth = Math.max(5, pane.w * 0.045);
    f.strokeRect(pane.x, pane.y, pane.w, pane.h);
    f.lineWidth = Math.max(3, pane.w * 0.03);
    f.beginPath();
    f.moveTo(pane.x + pane.w / 2, pane.y);
    f.lineTo(pane.x + pane.w / 2, pane.y + pane.h);
    f.moveTo(pane.x, pane.y + pane.h * 0.42);
    f.lineTo(pane.x + pane.w, pane.y + pane.h * 0.42);
    f.stroke();
    f.strokeStyle = 'rgba(255, 235, 200, .2)';
    f.lineWidth = 1;
    f.strokeRect(pane.x - 3, pane.y - 3, pane.w + 6, pane.h + 6);
    f.fillStyle = 'rgb(102, 74, 50)';
    f.fillRect(pane.x - pane.w * 0.08, pane.y + pane.h + 3, pane.w * 1.16, pane.h * 0.04);
    f.fillStyle = 'rgba(0, 0, 0, .5)';
    f.fillRect(pane.x - pane.w * 0.08, pane.y + pane.h + 3 + pane.h * 0.04, pane.w * 1.16, 3);
    f.fillStyle = 'rgba(200, 156, 76, .9)';
    f.fillRect(pane.x - pane.w * 0.45, pane.y - pane.h * 0.1, pane.w * 1.9, 4);
    for (const x of [pane.x - pane.w * 0.45, pane.x + pane.w * 1.45]) {
      f.beginPath();
      f.arc(x, pane.y - pane.h * 0.1 + 2, 6, 0, Math.PI * 2);
      f.fill();
    }
    this.dirty = true;
  }

  /** The curtains: the two pictures of the ward, hung either side of the pane, swaying in rows a little. */
  private drawCurtains(ctx: CanvasRenderingContext2D, pane: Rect, time: number): void {
    const rows = 14;
    const cw = pane.w * 0.46;
    const ch = pane.h * 1.18;
    const top = pane.y - pane.h * 0.07;
    for (const side of [-1, 1] as const) {
      const picture = this.materials.curtain(side) as unknown as CanvasImageSource;
      const x0 = side === -1 ? pane.x - cw * 0.92 : pane.x + pane.w - cw * 0.08;
      for (let r = 0; r < rows; r++) {
        const shift = Math.sin(time / 1700 + r * 0.1) * (r / rows) ** 1.4 * pane.w * 0.02 * side;
        ctx.drawImage(picture, 0, (r * CURTAIN.h) / rows, CURTAIN.w, CURTAIN.h / rows, x0 + shift, top + (r * ch) / rows, cw, ch / rows + 0.6);
      }
    }
  }

  /** Draws one frame. Under reduced motion the time is fixed and the ghost stands in the window. */
  draw(now: number): void {
    if (this.w === 0) return;
    const reduced = this.env.reduced();
    const time = reduced ? 0 : now;
    const dpr = Math.min(2, Math.max(1, this.env.dpr()));
    const { w, h } = this;
    const L = titleLayout(w, h);
    if (this.dirty) {
      this.paintStatic();
      this.dirty = false;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.back as unknown as CanvasImageSource, 0, 0, w, h);

    // The ghost, outside the glass.
    const { pane } = L;
    const size = pane.h * 0.5;
    const ghost = ghostAt(pane, reduced ? STILL_GHOST_TIME : time, size);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x, pane.y, pane.w, pane.h);
    ctx.clip();
    ctx.translate(ghost.x, ghost.y);
    ctx.scale(size, size);
    drawWisp(ctx, { time, phase: 0.4, highlight: false, kind: 'hood', fade: 0.88 });
    ctx.restore();
    ctx.drawImage(this.front as unknown as CanvasImageSource, 0, 0, w, h);
    this.drawCurtains(ctx, pane, time);

    // The bed and the girl, with her candle.
    ctx.fillStyle = 'rgba(0, 0, 0, .42)';
    ctx.beginPath();
    ctx.ellipse(L.bed.x, L.bed.y - 0.02 * L.bed.k, 0.62 * L.bed.k * BED_SCALE, 0.12 * L.bed.k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(L.bed.x, L.bed.y - 0.04 * L.bed.k);
    ctx.scale(L.bed.k * BED_SCALE, L.bed.k * BED_SCALE);
    const lit = { lit: 0.9, side: -1 as const };
    drawBedBack(ctx, lit);
    drawGirl(ctx, reduced ? 0 : Math.sin(time / 900) * 0.5 + 0.5, 'bed', time);
    drawBedFront(ctx, lit);
    ctx.restore();

    // The light: the candle's warm pool, the cold of the window and its beam on the floor, the glow of the ghost.
    const u = L.bed.k * BED_SCALE;
    const flame = { X: L.bed.x + GIRL_FLAME.x * u, Y: L.bed.y - 0.04 * L.bed.k + GIRL_FLAME.y * u };
    const f = flicker(time, 0);
    const lights: ScreenLight[] = [
      { kind: 'candle', X: flame.X, Y: flame.Y + 0.1 * h, r: 0.62 * h * (0.94 + 0.06 * f), squash: 0.82, strength: Math.min(1, 0.86 * f) },
      { kind: 'candle', X: L.bed.x, Y: L.bed.y - 0.02 * h, r: 0.5 * h, squash: 0.34, strength: 0.7 * f },
      { kind: 'moon', X: pane.x + pane.w / 2, Y: pane.y + pane.h * 0.5, r: pane.h * 0.9, squash: 1, strength: 0.9 },
      { kind: 'ghost', X: ghost.x, Y: ghost.y - size * 0.4, r: size * 0.9, squash: 1, strength: ghost.x > pane.x && ghost.x < pane.x + pane.w ? 0.9 : 0.2 },
    ];
    const reach = pane.x - 0.5 * h;
    const beam = {
      points: [
        { X: pane.x, Y: pane.y + pane.h },
        { X: pane.x + pane.w, Y: pane.y + pane.h },
        { X: pane.x + pane.w + reach * 0.35 - pane.w * 0.2, Y: h },
        { X: reach, Y: h },
      ],
      strength: 1,
    };
    this.light.drawScreen(ctx, { darkness: 0.5, dawn: 0, lights, beam, width: w, height: h });
    this.glowListener?.(f);

    // Fog crawls over the floor, lit by the moon: it is added to the picture.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fogH = this.fog.height;
    for (const layer of FOG_LAYERS) {
      const offset = (((time / 1000) * layer.speed) % w + w) % w;
      const y = L.floorY - fogH * 0.45 + layer.lift * h;
      ctx.globalAlpha = layer.alpha;
      for (const x of [offset - w, offset]) ctx.drawImage(this.fog as unknown as CanvasImageSource, x, y);
    }
    ctx.restore();

    // Dust in the beam of the moon.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const v = 0.1 + 0.8 * hash2(i, 2, 31);
      const x = pane.x + pane.w * 0.1 + (reach - pane.x - pane.w * 0.1 + pane.w * 0.4) * v + hash2(i, 1, 31) * pane.w * 0.8 * (1 - v) + Math.sin(time / 2300 + i) * 4;
      const y = pane.y + pane.h + (h - pane.y - pane.h) * v + Math.cos(time / 3100 + i) * 3;
      ctx.fillStyle = `rgba(190, 220, 245, ${0.12 + 0.2 * (0.5 + 0.5 * Math.sin(time / 900 + i * 2.9))})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();

    this.post.draw(ctx, w, h, now, reduced);
  }
}
