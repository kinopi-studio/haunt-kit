import { project } from './camera';
import type { Camera } from './camera';
import { WINDOW } from './materials';
import { ctxOf } from './surface';
import type { Surface, SurfaceFactory } from './surface';

// The light of the ward is one layer over the whole scene. It is drawn into a small canvas (the light map): a dark,
// cool ambient first, then light added to it (a warm pool at each candle, a cool shaft from the window, a faint teal
// glow at each ghost), then a falloff that takes the corners to near black. The light map is multiplied over the scene.
// A warm bloom is added over that, so that a candle glows and does not only brighten what is near it.
//
// Everything here is a function of the lights, the phase and the time. Nothing reads the clock or a random number.

/** The light map is at most this fraction of the board in each direction. Light is soft, so a small map is enough. */
export const LIGHT_SCALE = 0.5;
/** The darkest ambient factor. Under it a floor tile, an item or a ghost could no longer be told from the dark. */
export const AMBIENT_MIN = 0.12;
/** How far a candle's light reaches, in tiles, for the lighting of sprites. */
export const CANDLE_REACH = 4.5;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** The ambient factor for a darkness (0 bright to 1 black): about 0.35 while planning, 0.16 in a night. */
export const ambientFor = (darkness: number): number => Math.max(AMBIENT_MIN, 0.5 - 0.4 * darkness);

/**
 * A soft, uneven flicker around 1: three sines of different periods. It is a function of the time and a seed, so the
 * same moment always flickers the same way. At time 0 (reduced motion) it is a constant.
 */
export function flicker(time: number, seed = 0): number {
  return 1 + 0.045 * Math.sin(time / 83 + seed) + 0.03 * Math.sin(time / 37 + 2.1 * seed) + 0.02 * Math.sin(time / 171 + 4.7 * seed);
}

/** How lit something is by a candle at `distance` tiles: 1 at the candle, 0 at its reach, falling smoothly. */
export function candleLight(distance: number, reach = CANDLE_REACH): number {
  return Math.pow(clamp01(1 - distance / reach), 1.4);
}

export type LightKind = 'candle' | 'ghost' | 'moon';

/** A light on the floor. `x` and `y` are in tiles (a tile's middle is x + 0.5), `z` is the height of the flame or the ghost. */
export interface Light {
  kind: LightKind;
  x: number;
  y: number;
  z: number;
  /** Radius of the pool on the floor, in tiles. */
  radius: number;
  /** 0 to 1. */
  strength: number;
  /** Decides the phase of the flicker. */
  seed: number;
}

export interface LightSources {
  /** The girl's tile (her candle is the main light), or null. */
  girl: { x: number; y: number } | null;
  /** `fade` (0 to 1, default 1) dims a ghost's glow while it dissolves. */
  ghosts: { x: number; y: number; fade?: number }[];
  /** Tiles of lit candle items. */
  candles: { x: number; y: number }[];
  /**
   * The window's moon: where its shaft lands on the floor gives a second, faint, cool light that spills over the floor
   * beyond the end of the shaft (A10.6). `fade` (0 to 1, default 1) dims it as the morning comes. Absent in a room without a window.
   */
  moon?: { col: number; far: number; fade?: number } | null;
}

/**
 * How many tiles deep the shaft of the window reaches in a room with `rows` rows. A room of eight rows or fewer has the
 * shaft it always had (4.8 tiles); a deeper room has a longer one, so that its far end is not left in the dark.
 */
export function shaftFar(rows: number): number {
  return Math.min(rows - 1, 4.8 + Math.max(0, rows - 8) * 1.6);
}

/** Strength of the moon spill at its brightest. */
export const MOON_SPILL = 0.5;

/** Where on the floor the girl's flame is, relative to her tile's middle, in tiles. */
export const GIRL_FLAME_AT = { dx: 0.33, dy: 0.1, z: 1.1 } as const;

/** The lights for what is in the room. A function of the sources and the time only. */
export function lightList(src: LightSources, time: number): Light[] {
  const lights: Light[] = [];
  const flame = (x: number, y: number, z: number, radius: number, seed: number): Light => {
    const f = flicker(time, seed);
    return { kind: 'candle', x, y, z, radius: radius * (0.94 + 0.06 * f), strength: Math.min(1, 0.86 * f), seed };
  };
  if (src.girl) lights.push(flame(src.girl.x + 0.5 + GIRL_FLAME_AT.dx, src.girl.y + 0.5 + GIRL_FLAME_AT.dy, GIRL_FLAME_AT.z, 4.4, 0));
  src.candles.forEach((c, i) => lights.push(flame(c.x + 0.5, c.y + 0.55, 0.5, 2.7, 1.7 + i * 2.3)));
  if (src.moon) {
    // Where the shaft ends, a little beyond it and in the middle of its width.
    const mid = src.moon.col + (WINDOW.x0 + WINDOW.x1) / 2 + 1;
    lights.push({ kind: 'moon', x: mid, y: src.moon.far + 0.3, z: 0, radius: 3.3, strength: MOON_SPILL * (src.moon.fade ?? 1), seed: 0 });
  }
  for (const g of src.ghosts) lights.push({ kind: 'ghost', x: g.x + 0.5, y: g.y + 0.62, z: 0.45, radius: 1.35, strength: 0.7 * (g.fade ?? 1), seed: 0 });
  return lights;
}

/** Where the moonlight shaft from the window lands: four floor points, from the window out and across. */
export function moonShaft(windowCol: number, far: number): { x: number; y: number }[] {
  return [
    { x: windowCol + WINDOW.x0 + 0.04, y: 1 },
    { x: windowCol + WINDOW.x1 - 0.04, y: 1 },
    { x: windowCol + WINDOW.x1 + 1.3, y: far },
    { x: windowCol + WINDOW.x0 - 0.2 + 0.9, y: far },
  ];
}

/** How far the morning has reached from the window, in pixels, at progress `dawn` (0 to 1). */
export const sweepRadius = (dawn: number, width: number, height: number): number => clamp01(dawn) * Math.hypot(width, height) * 1.15;

export interface LightFrame {
  /** 0 to 1. */
  darkness: number;
  /** 0 to 1: how far the morning has come. */
  dawn: number;
  lights: Light[];
  /** The column of the window, or null for a room without one. */
  windowCol: number | null;
  /** The size of the board in CSS pixels. */
  width: number;
  height: number;
  /** How many rows deep the shaft reaches (the floor's depth). */
  floorRows: number;
}

/** A light placed on the screen itself (the title screen has no floor plan): a pool, `r` pixels wide, squashed as light spreads over a floor. */
export interface ScreenLight {
  kind: LightKind | 'moon';
  /** Centre, in CSS pixels. */
  X: number;
  Y: number;
  /** Radius in CSS pixels. */
  r: number;
  /** 1 is round; a floor pool is about 0.6. */
  squash: number;
  strength: number;
}

export interface ScreenLightFrame {
  darkness: number;
  dawn: number;
  lights: ScreenLight[];
  /** A beam of cool light between four screen points, from the window out, with its strength. */
  beam: { points: { X: number; Y: number }[]; strength: number } | null;
  width: number;
  height: number;
}

/** The light map and the passes that put it on the scene. */
export class LightLayer {
  readonly surface: Surface;

  constructor(make: SurfaceFactory) {
    this.surface = make();
    this.surface.width = 1;
    this.surface.height = 1;
  }

  /** Draws the light over what `ctx` already holds. `ctx` has the pixel ratio set; coordinates are CSS pixels. */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, f: LightFrame): void {
    const s = LIGHT_SCALE;
    const w = Math.max(1, Math.ceil(f.width * s));
    const h = Math.max(1, Math.ceil(f.height * s));
    if (this.surface.width !== w || this.surface.height !== h) {
      this.surface.width = w;
      this.surface.height = h;
    }
    const m = ctxOf(this.surface);
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    // Ambient: cool and dark at night, warm and pale at dawn.
    const a = ambientFor(f.darkness) + 0.42 * f.dawn;
    const tint = [0.8 + 0.3 * f.dawn, 0.92 + 0.04 * f.dawn, 1.12 - 0.3 * f.dawn];
    const channel = (t: number): number => Math.round(255 * Math.min(1, Math.max(AMBIENT_MIN, a * t)));
    m.fillStyle = `rgb(${channel(tint[0]!)}, ${channel(tint[1]!)}, ${channel(tint[2]!)})`;
    m.fillRect(0, 0, w, h);

    m.globalCompositeOperation = 'lighter';
    if (f.windowCol !== null) this.moon(m, cam, f);
    for (const light of f.lights) this.pool(m, cam, light);

    // Falloff: the corners of the room go to near black, the middle stays as lit.
    m.globalCompositeOperation = 'multiply';
    const cx = w / 2;
    const cy = h * 0.56;
    const edge = 0.46 + 0.4 * f.dawn;
    const g = m.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgb(255, 255, 255)');
    g.addColorStop(0.55, 'rgb(214, 214, 224)');
    g.addColorStop(1, `rgb(${Math.round(255 * edge)}, ${Math.round(255 * edge)}, ${Math.round(255 * Math.min(1, edge + 0.04))})`);
    m.fillStyle = g;
    m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'source-over';

    // Onto the scene: multiplied, then the warm glow of each flame added.
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.surface as unknown as CanvasImageSource, 0, 0, f.width, f.height);
    ctx.globalCompositeOperation = 'lighter';
    for (const light of f.lights) this.bloom(ctx, cam, light, f.darkness);
    if (f.dawn > 0) this.sweep(ctx, cam, f);
    ctx.restore();
  }

  /** The same light, for a picture that is not a floor plan: the lights are given in screen pixels. */
  drawScreen(ctx: CanvasRenderingContext2D, f: ScreenLightFrame): void {
    const s = LIGHT_SCALE;
    const w = Math.max(1, Math.ceil(f.width * s));
    const h = Math.max(1, Math.ceil(f.height * s));
    if (this.surface.width !== w || this.surface.height !== h) {
      this.surface.width = w;
      this.surface.height = h;
    }
    const m = ctxOf(this.surface);
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    const a = ambientFor(f.darkness) + 0.42 * f.dawn;
    const channel = (t: number): number => Math.round(255 * Math.min(1, Math.max(AMBIENT_MIN, a * t)));
    m.fillStyle = `rgb(${channel(0.8)}, ${channel(0.92)}, ${channel(1.12)})`;
    m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'lighter';
    if (f.beam) {
      const [p0, p1, p2, p3] = f.beam.points as [typeof f.beam.points[0], typeof f.beam.points[0], typeof f.beam.points[0], typeof f.beam.points[0]];
      const g = m.createLinearGradient(((p0.X + p1.X) / 2) * s, ((p0.Y + p1.Y) / 2) * s, ((p2.X + p3.X) / 2) * s, ((p2.Y + p3.Y) / 2) * s);
      g.addColorStop(0, `rgba(120, 165, 210, ${0.62 * f.beam.strength})`);
      g.addColorStop(0.6, `rgba(100, 140, 190, ${0.22 * f.beam.strength})`);
      g.addColorStop(1, 'rgba(90, 130, 180, 0)');
      m.fillStyle = g;
      m.beginPath();
      m.moveTo(p0.X * s, p0.Y * s);
      for (const p of [p1, p2, p3]) m.lineTo(p.X * s, p.Y * s);
      m.closePath();
      m.fill();
    }
    for (const light of f.lights) {
      const r = light.r * s;
      const k = light.strength;
      const colours =
        light.kind === 'candle'
          ? ([[0, `rgba(255, 214, 150, ${k})`], [0.3, `rgba(255, 176, 100, ${0.6 * k})`], [0.7, `rgba(255, 140, 70, ${0.2 * k})`], [1, 'rgba(255, 120, 50, 0)']] as const)
          : light.kind === 'moon'
            ? ([[0, `rgba(130, 175, 220, ${0.7 * k})`], [1, 'rgba(100, 140, 190, 0)']] as const)
            : ([[0, `rgba(80, 190, 180, ${0.55 * k})`], [0.5, `rgba(60, 150, 150, ${0.2 * k})`], [1, 'rgba(60, 150, 150, 0)']] as const);
      m.save();
      m.translate(light.X * s, light.Y * s);
      m.scale(1, light.squash);
      const g = m.createRadialGradient(0, 0, 0, 0, 0, r);
      for (const [at, c] of colours) g.addColorStop(at, c);
      m.fillStyle = g;
      m.fillRect(-r, -r, r * 2, r * 2);
      m.restore();
    }
    m.globalCompositeOperation = 'multiply';
    const g = m.createRadialGradient(w / 2, h * 0.56, Math.min(w, h) * 0.28, w / 2, h * 0.56, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgb(255, 255, 255)');
    g.addColorStop(0.55, 'rgb(214, 214, 224)');
    g.addColorStop(1, 'rgb(92, 92, 102)');
    m.fillStyle = g;
    m.fillRect(0, 0, w, h);
    m.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.surface as unknown as CanvasImageSource, 0, 0, f.width, f.height);
    ctx.globalCompositeOperation = 'lighter';
    for (const light of f.lights) {
      if (light.kind !== 'candle') continue;
      const r = light.r * 0.34;
      const b = ctx.createRadialGradient(light.X, light.Y - light.r * 0.1, 0, light.X, light.Y - light.r * 0.1, r);
      b.addColorStop(0, `rgba(255, 190, 110, ${0.3 * light.strength})`);
      b.addColorStop(1, 'rgba(255, 130, 50, 0)');
      ctx.fillStyle = b;
      ctx.fillRect(light.X - r, light.Y - light.r * 0.1 - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /** A pool of light on the floor, and a wash of it up the nearest wall. */
  private pool(m: CanvasRenderingContext2D, cam: Camera, light: Light): void {
    const s = LIGHT_SCALE;
    const floor = project(cam, light.x, light.y, 0);
    const r = light.radius * floor.scale * s;
    const k = light.strength;
    const colours =
      light.kind === 'candle'
        ? ([[0, `rgba(255, 214, 150, ${k})`], [0.3, `rgba(255, 176, 100, ${0.6 * k})`], [0.7, `rgba(255, 140, 70, ${0.2 * k})`], [1, 'rgba(255, 120, 50, 0)']] as const)
        : light.kind === 'moon'
          ? ([[0, `rgba(120, 165, 215, ${k})`], [0.5, `rgba(100, 140, 195, ${0.45 * k})`], [1, 'rgba(90, 130, 185, 0)']] as const)
          : ([[0, `rgba(80, 190, 180, ${0.55 * k})`], [0.5, `rgba(60, 150, 150, ${0.2 * k})`], [1, 'rgba(60, 150, 150, 0)']] as const);
    m.save();
    m.translate(floor.X * s, floor.Y * s);
    m.scale(1, 0.66);
    const g = m.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [at, c] of colours) g.addColorStop(at, c);
    m.fillStyle = g;
    m.fillRect(-r, -r, r * 2, r * 2);
    m.restore();
    // The moon's spill lies on the floor only. The light of a flame or a ghost also climbs what stands around it.
    if (light.kind === 'moon') return;
    // The light also climbs the walls and the furniture around it.
    const air = project(cam, light.x, light.y, light.z);
    const rw = r * (light.kind === 'candle' ? 1.05 : 0.6);
    const w = m.createRadialGradient(air.X * s, air.Y * s, 0, air.X * s, air.Y * s, rw);
    for (const [at, c] of colours) w.addColorStop(at, c);
    m.save();
    m.globalAlpha = light.kind === 'candle' ? 0.8 : 0.6;
    m.fillStyle = w;
    m.fillRect(air.X * s - rw, air.Y * s - rw, rw * 2, rw * 2);
    m.restore();
  }

  /** The shaft of moonlight: a cool, long quad from the window across the floor, and a glow on the glass. */
  private moon(m: CanvasRenderingContext2D, cam: Camera, f: LightFrame): void {
    const s = LIGHT_SCALE;
    const col = f.windowCol!;
    const far = shaftFar(f.floorRows);
    const quad = moonShaft(col, far).map((p) => project(cam, p.x, p.y, 0));
    const strength = (1 - 0.7 * f.dawn) * (0.75 + 0.25 * (1 - f.darkness));
    const g = m.createLinearGradient(quad[0]!.X * s, quad[0]!.Y * s, ((quad[2]!.X + quad[3]!.X) / 2) * s, ((quad[2]!.Y + quad[3]!.Y) / 2) * s);
    g.addColorStop(0, `rgba(120, 165, 210, ${0.7 * strength})`);
    g.addColorStop(0.6, `rgba(100, 140, 190, ${0.3 * strength})`);
    g.addColorStop(1, 'rgba(90, 130, 180, 0)');
    m.fillStyle = g;
    m.beginPath();
    m.moveTo(quad[0]!.X * s, quad[0]!.Y * s);
    for (const p of quad.slice(1)) m.lineTo(p.X * s, p.Y * s);
    m.closePath();
    m.fill();
    // The pane glows and lights the wall around it.
    const glass = project(cam, col + 0.5, 1, (WINDOW.sill + WINDOW.top) / 2);
    const r = glass.scale * 1.15 * s;
    const w = m.createRadialGradient(glass.X * s, glass.Y * s, 0, glass.X * s, glass.Y * s, r);
    w.addColorStop(0, `rgba(130, 175, 220, ${0.7 * strength})`);
    w.addColorStop(1, 'rgba(100, 140, 190, 0)');
    m.fillStyle = w;
    m.fillRect(glass.X * s - r, glass.Y * s - r, r * 2, r * 2);
  }

  /**
   * The morning: warm light that comes in at the window and spreads over the room. Its radius grows with `dawn`, so at 0 it
   * is nothing and at 1 it has filled the whole board.
   */
  private sweep(ctx: CanvasRenderingContext2D, cam: Camera, f: LightFrame): void {
    const from = f.windowCol !== null ? project(cam, f.windowCol + 0.5, 1, (WINDOW.sill + WINDOW.top) / 2) : { X: f.width / 2, Y: 0 };
    const r = Math.max(1, sweepRadius(f.dawn, f.width, f.height));
    const g = ctx.createRadialGradient(from.X, from.Y, 0, from.X, from.Y, r);
    const k = 0.34 * (1 - 0.5 * f.dawn);
    g.addColorStop(0, `rgba(255, 220, 160, ${k})`);
    g.addColorStop(0.55, `rgba(255, 196, 130, ${k * 0.55})`);
    g.addColorStop(1, 'rgba(255, 180, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, f.width, f.height);
  }

  /** The glow added over the multiplied scene at a flame, so that a candle shines. */
  private bloom(ctx: CanvasRenderingContext2D, cam: Camera, light: Light, darkness: number): void {
    if (light.kind === 'moon') return;
    const air = project(cam, light.x, light.y, light.z);
    if (light.kind === 'ghost') {
      // A ghost shines a little by itself, so that it is never lost in a dark corner.
      const gr = air.scale * 0.8;
      const gg = ctx.createRadialGradient(air.X, air.Y, 0, air.X, air.Y, gr);
      gg.addColorStop(0, `rgba(120, 225, 214, ${0.22 * light.strength})`);
      gg.addColorStop(1, 'rgba(120, 225, 214, 0)');
      ctx.fillStyle = gg;
      ctx.fillRect(air.X - gr, air.Y - gr, gr * 2, gr * 2);
      return;
    }
    const r = air.scale * (0.9 + 0.5 * light.radius * 0.2);
    const g = ctx.createRadialGradient(air.X, air.Y, 0, air.X, air.Y, r);
    const k = 0.28 * light.strength * (0.75 + 0.5 * darkness);
    g.addColorStop(0, `rgba(255, 190, 110, ${k})`);
    g.addColorStop(0.4, `rgba(255, 150, 70, ${0.4 * k})`);
    g.addColorStop(1, 'rgba(255, 130, 50, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(air.X - r, air.Y - r, r * 2, r * 2);
  }
}

export { clamp01 };
