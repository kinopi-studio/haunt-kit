import { hash2, mulberry32, seedOf } from './rng';
import { ctxOf } from './surface';
import type { Surface, SurfaceFactory } from './surface';

// What is drawn over the lit scene to make simple shapes look filmed: a slight colour grade (warm in the middle and
// low, cool toward the top corners), a vignette, and fine film grain. The grade and the vignette are painted once per
// size. The grain is a small tile of seeded noise, drawn at an offset that changes about twelve times a second.
// Text is drawn after all of this, so that it stays crisp.

/** The grade and the vignette are smooth, so they are painted at this fraction of the board. */
export const POST_SCALE = 0.5;
/** Pixels in a side of the grain tile. */
export const GRAIN_TILE = 256;
/** How long one grain pattern stays, in milliseconds: about twelve a second. */
export const GRAIN_MS = 80;

/** The offset of the grain at a time. Fixed at (0, 0) when motion is reduced. */
export function grainOffset(now: number, reduced: boolean): { x: number; y: number } {
  if (reduced) return { x: 0, y: 0 };
  const f = Math.floor(now / GRAIN_MS);
  return { x: -Math.floor(hash2(f, 1, 7) * GRAIN_TILE), y: -Math.floor(hash2(f, 2, 7) * GRAIN_TILE) };
}

/** The strength of the red of a capture at progress `k` (0 to 1): a single hump, then a thin edge that stays. */
export function pulseAlpha(k: number): number {
  const t = Math.min(1, Math.max(0, k));
  return t >= 1 ? 0.2 : Math.sin(Math.PI * t) * 0.5 + 0.2 * t;
}

export class PostLayer {
  /** The grade and the vignette. */
  readonly surface: Surface;
  /** A tile of noise. */
  readonly grain: Surface;
  /** How many times the grade and the vignette were painted. */
  graded = 0;
  private grainPainted = false;
  private key = '';

  constructor(make: SurfaceFactory) {
    this.surface = make();
    this.surface.width = 1;
    this.surface.height = 1;
    this.grain = make();
    this.grain.width = GRAIN_TILE;
    this.grain.height = GRAIN_TILE;
  }

  private paintGrade(w: number, h: number): void {
    const sw = Math.max(1, Math.ceil(w * POST_SCALE));
    const sh = Math.max(1, Math.ceil(h * POST_SCALE));
    this.surface.width = sw;
    this.surface.height = sh;
    const c = ctxOf(this.surface);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, sw, sh);
    // Cool from the top, where the moon is.
    const cool = c.createLinearGradient(0, 0, 0, sh * 0.55);
    cool.addColorStop(0, 'rgba(36, 62, 110, .16)');
    cool.addColorStop(1, 'rgba(36, 62, 110, 0)');
    c.fillStyle = cool;
    c.fillRect(0, 0, sw, sh);
    // Warm in the middle and low, where the candle is.
    const warm = c.createRadialGradient(sw / 2, sh * 0.62, 0, sw / 2, sh * 0.62, Math.max(sw, sh) * 0.55);
    warm.addColorStop(0, 'rgba(255, 168, 88, .08)');
    warm.addColorStop(1, 'rgba(255, 168, 88, 0)');
    c.fillStyle = warm;
    c.fillRect(0, 0, sw, sh);
    // The vignette.
    const v = c.createRadialGradient(sw / 2, sh / 2, Math.min(sw, sh) * 0.36, sw / 2, sh / 2, Math.max(sw, sh) * 0.78);
    v.addColorStop(0, 'rgba(0, 0, 0, 0)');
    v.addColorStop(0.65, 'rgba(0, 0, 0, .22)');
    v.addColorStop(1, 'rgba(0, 0, 0, .6)');
    c.fillStyle = v;
    c.fillRect(0, 0, sw, sh);
    this.graded++;
  }

  private paintGrain(): void {
    const c = ctxOf(this.grain);
    const rand = mulberry32(seedOf('grain'));
    for (let i = 0; i < 3600; i++) {
      c.fillStyle = rand() > 0.5 ? `rgba(255, 244, 224, ${0.025 + rand() * 0.04})` : `rgba(0, 0, 0, ${0.06 + rand() * 0.08})`;
      c.fillRect(Math.floor(rand() * GRAIN_TILE), Math.floor(rand() * GRAIN_TILE), 1, 1);
    }
    this.grainPainted = true;
  }

  /** Draws the grade, the vignette and the grain over a board of `w` by `h` CSS pixels. `ctx` has the pixel ratio set. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, reduced: boolean): void {
    const key = `${w}x${h}`;
    if (key !== this.key) {
      this.paintGrade(w, h);
      this.key = key;
    }
    if (!this.grainPainted) this.paintGrain();
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.surface as unknown as CanvasImageSource, 0, 0, w, h);
    const { x, y } = grainOffset(now, reduced);
    for (let gx = x; gx < w; gx += GRAIN_TILE) for (let gy = y; gy < h; gy += GRAIN_TILE) ctx.drawImage(this.grain as unknown as CanvasImageSource, gx, gy);
  }

  /** The red vignette of a capture at progress `k`. */
  pulse(ctx: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const a = pulseAlpha(k);
    if (a <= 0) return;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(140, 28, 19, 0)');
    g.addColorStop(0.6, `rgba(140, 28, 19, ${a * 0.45})`);
    g.addColorStop(1, `rgba(140, 28, 19, ${a * 1.4})`);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
