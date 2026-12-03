import type { Item, World } from 'haunt-kit';
import type { Trail } from '../intent';
import { NEAR } from '../vocab';
import { dollhouseAspect, fitBoard, makeCamera, project, tileAt } from './camera';
import type { Camera } from './camera';
import { sortDrawables, thingKey } from './drawlist';
import type { Drawable } from './drawlist';
import { FloorLayer, drawFloorStrips } from './floor';
import type { RangeMark } from './floor';
import { dawnMotes, drawDawnMotes, drawDust, drawScorch, ghostFade, scorchAlpha } from './ambient';
import { layoutLabels } from './labels';
import type { Box, LabelRequest } from './labels';
import { seedOf } from './rng';
import { PostLayer } from './post';
import { afterimage, clamp01, ease } from './trail';
import { LightLayer, candleLight, lightList, shaftFar } from './light';
import type { Light } from './light';
import { BED_SCALE, FOOT_OFFSET, chipSize, drawBedBack, drawBedFront, drawBell, drawCandle, drawChip, drawGirl, drawSalt, silhouetteOf, upright } from './sprites';
import { drawGhost, ghostBox } from './ghosts';
import { drawClock } from './props';
import type { Lit } from './sprites';
import { ctxOf, isWall, windowColumn } from './surface';
import type { MapInfo, Surface, SurfaceFactory, Tile } from './surface';
import { AMBER, ROOM, TEAL } from './theme';
import { Materials } from './materials';
import { drawBackWall, drawCurtains, drawWallBlock, drawWallRims, wallBlocks } from './walls';
import type { WallBlock } from './walls';

export type ScenePhase = 'plan' | 'night' | 'dawn' | 'caught';

/** How dark the ward is in each phase: a candle-lit room while planning, black at night, a pale room at dawn. */
export const DARKNESS: Record<ScenePhase, number> = { plan: 0.22, night: 0.72, dawn: 0.08, caught: 0.8 };

/** Milliseconds the morning takes to sweep over the room, and the red tint to settle after a capture. */
export const DAWN_MS = 1800;
export const CAUGHT_MS = 900;

export interface SceneEnvironment {
  /** True when the player asked for less motion. */
  reduced: () => boolean;
  /** Device pixel ratio. The scene uses at most 2. */
  dpr: () => number;
  viewportHeight: () => number;
  /** The canvas on the page, in CSS pixels. */
  rect: () => { left: number; top: number; width: number; height: number };
}

export interface SceneMarks {
  /** The tile the coach points at. */
  coach: Tile | null;
  /** The keyboard cursor. */
  cursor: Tile | null;
  /** The tile under the pointer, and whether the selected item may go there. */
  hover: (Tile & { ok: boolean }) | null;
  /** An item that is selected and where it would stand: shows its range. */
  preview: { type: string; x: number; y: number } | null;
  /** An actor whose page is being looked at: it is outlined and its reach is shown. */
  focus: string | null;
  /** The footprints of the ghosts with the plan on the board. Drawn while planning only. */
  trails: readonly Trail[];
  /** The tiles an item may go to, and the strongest of them (while an item is selected, and in the guide's tile step). */
  glow: readonly Tile[];
  strong: Tile | null;
  /** The reach of a word of a rule that the player is pointing at (`near`): drawn in any phase. */
  ranges: readonly RangeMark[];
}

export interface Hit {
  tile: Tile | null;
  /** Index into `world.items` of the item under the point. */
  item: number | null;
  /** Id of the actor under the point. */
  actor: string | null;
  /**
   * The floor tile under the point, whatever stands there: a tall sprite hides the floor behind it, but the chalked tile that the player
   * taps is the floor they see. An item is put down on this tile (first-night F5.1). Left out, it is `tile`.
   */
  floor?: Tile | null;
}

interface ActorView {
  id: string;
  kind: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  start: number;
  x: number;
  y: number;
}


/** What the screens use of a scene. Tests give screens a stub with this shape. */
export type SceneApi = Pick<Scene, 'resize' | 'setWorld' | 'setChips' | 'setNumerals' | 'setGirlLabel' | 'setMarks' | 'setPhase' | 'start' | 'stop' | 'hit' | 'actorPoint' | 'tilePoint' | 'size' | 'camera' | 'currentPhase'>;

/** True when a spec reads the clock (`the clock has struck n`, `the clock strikes n`) or the level has a scheduled write. */
export function usesClock(world: World): boolean {
  return world.events.length > 0 || world.actors.some((a) => a.lines.some((l) => l.rule.cond === 'tick_after' || l.rule.cond === 'tick_is'));
}

/** What the scene needs to know about a world's map: its size, walls, the bed, the window target and whether a clock hangs there. */
export function mapInfo(world: World): MapInfo {
  return {
    w: world.map.w,
    h: world.map.h,
    walls: world.map.walls,
    bed: world.markers.bed?.[0] ?? null,
    window: world.markers.window?.[0] ?? null,
    clock: usesClock(world),
  };
}

/** The environment of a page. */
export function pageEnvironment(canvas: HTMLCanvasElement, reduced: () => boolean): SceneEnvironment {
  return {
    reduced,
    dpr: () => Math.min(2, globalThis.devicePixelRatio || 1),
    viewportHeight: () => globalThis.innerHeight || 800,
    rect: () => canvas.getBoundingClientRect(),
  };
}

/**
 * The ward on a canvas: a dollhouse cutaway seen from one fixed camera. The floor is drawn top-down to a texture and
 * projected in strips; walls, items and characters stand up from it in depth order. The scene holds only what it
 * needs to draw (where characters are gliding, how dark it is). What the world contains is given to `setWorld`.
 */
export class Scene {
  private cam: Camera;
  private readonly floor: FloorLayer;
  private readonly blocks: WallBlock[];
  private readonly materials: Materials;
  private readonly light: LightLayer;
  private readonly post: PostLayer;
  /** The floor and the back wall, projected once per size: they never change between two resizes. */
  private readonly backdrop: Surface;
  private backdropDirty = true;
  /** The lights of the frame being drawn. Sprites are lit by the nearest candle among them. */
  private lit: Light[] = [];
  /** How far the capture and the dawn have come in this frame (0 to 1), and which ghost lunges. */
  private caughtK = 0;
  private dawnK = 0;
  private lunger: string | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private cssW = 0;
  private cssH = 0;
  private world: World | null = null;
  private actors: ActorView[] = [];
  private chips = new Map<string, number>();
  private numerals: Record<string, string> = {};
  private girlLabel = '';
  private marks: SceneMarks = { coach: null, cursor: null, hover: null, preview: null, focus: null, trails: [], glow: [], strong: null, ranges: [] };
  private phase: ScenePhase = 'plan';
  private darkness = DARKNESS.plan;
  private phaseSince = 0;
  private tickMs = 620;
  private dirty = true;
  private lastNow = 0;
  private frame = 0;
  private loop = false;

  constructor(
    private readonly canvas: Surface & { style?: { width: string; height: string } },
    private readonly map: MapInfo,
    make: SurfaceFactory,
    private readonly env: SceneEnvironment,
  ) {
    this.ctx = ctxOf(canvas);
    this.floor = new FloorLayer(map, make);
    this.blocks = wallBlocks(map);
    this.materials = new Materials(make);
    this.light = new LightLayer(make);
    this.post = new PostLayer(make);
    this.backdrop = make();
    this.cam = makeCamera(map, 1, 1);
  }

  /** Device pixels per CSS pixel, at most 2: a sharper canvas is not worth four times the fill. */
  private pixelRatio(): number {
    return Math.min(2, Math.max(1, this.env.dpr()));
  }

  /** The camera. It is set by `resize` and never changes between two resizes. */
  get camera(): Camera {
    return this.cam;
  }

  get size(): { width: number; height: number } {
    return { width: this.cssW, height: this.cssH };
  }

  /**
   * Sizes the canvas and fits the dollhouse. Given a box height too (`maxHeight`), the canvas is the largest one with
   * the dollhouse's aspect that fits the box (`fitBoard`). Without it, the canvas is as wide as the container and at
   * most 78% of the window tall.
   */
  resize(width: number, maxHeight?: number): void {
    const aspect = dollhouseAspect(this.map);
    let w: number;
    let h: number;
    if (maxHeight !== undefined && maxHeight > 0) {
      ({ width: w, height: h } = fitBoard(Math.floor(width), maxHeight, aspect));
    } else {
      w = Math.max(160, Math.floor(width));
      h = Math.round(Math.min(w * aspect, Math.max(240, this.env.viewportHeight() * 0.78)));
    }
    const dpr = this.pixelRatio();
    this.cssW = w;
    this.cssH = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    this.cam = makeCamera(this.map, w, h);
    this.backdrop.width = this.canvas.width;
    this.backdrop.height = this.canvas.height;
    this.backdropDirty = true;
    this.dirty = true;
  }

  /**
   * Shows a world frame. With `animate`, characters glide from where they are drawn now to their new tiles in
   * `tickMs`; otherwise (a scrub, a reset, reduced motion) they jump.
   */
  setWorld(world: World, options: { animate: boolean; tickMs?: number; now?: number } = { animate: false }): void {
    const now = options.now ?? this.lastNow;
    const glide = options.animate && !this.env.reduced();
    this.tickMs = options.tickMs ?? this.tickMs;
    const before = new Map(this.actors.map((a) => [a.id, a]));
    this.actors = world.actors.map((a) => {
      const old = before.get(a.id);
      const fromX = glide && old ? old.x : a.pos.x;
      const fromY = glide && old ? old.y : a.pos.y;
      return { id: a.id, kind: a.kind, fromX, fromY, toX: a.pos.x, toY: a.pos.y, start: now, x: fromX, y: fromY };
    });
    this.world = world;
    this.dirty = true;
  }

  /** The number of the line each actor ran at this cursor, 1-based, shown as a chip above it. */
  setChips(lines: Map<string, number>): void {
    this.chips = lines;
    this.dirty = true;
  }

  /** Roman numerals for ghosts that share a kind. */
  setNumerals(numerals: Record<string, string>): void {
    this.numerals = numerals;
    this.dirty = true;
  }

  /** The word under the girl (`girl`). Empty shows none. Ghosts have numerals; she has this. */
  setGirlLabel(text: string): void {
    this.girlLabel = text;
    this.dirty = true;
  }

  setMarks(marks: Partial<SceneMarks>): void {
    this.marks = { ...this.marks, ...marks };
    this.dirty = true;
  }

  setPhase(phase: ScenePhase, now = this.lastNow): void {
    if (phase === this.phase) return;
    this.phase = phase;
    this.phaseSince = now;
    if (this.env.reduced()) this.darkness = DARKNESS[phase];
    this.dirty = true;
  }

  get currentPhase(): ScenePhase {
    return this.phase;
  }

  /** The current darkness, 0 to 1. */
  get currentDarkness(): number {
    return this.darkness;
  }

  /** Where an actor is drawn now, in tiles (fractional while it glides). */
  position(id: string): { x: number; y: number } | null {
    const a = this.actors.find((v) => v.id === id);
    return a ? { x: a.x, y: a.y } : null;
  }

  /** Where an actor's sprite is on the page (client pixels), for the ink thread that runs to it. */
  actorPoint(id: string): { x: number; y: number } | null {
    const a = this.actors.find((v) => v.id === id);
    if (!a) return null;
    const rect = this.env.rect();
    const p = project(this.cam, a.toX + 0.5, a.toY + 0.62, a.kind === 'girl' ? 0.9 : 0.6);
    return { x: rect.left + (p.X * rect.width) / (this.cssW || 1), y: rect.top + (p.Y * rect.height) / (this.cssH || 1) };
  }

  /** Where the middle of a floor tile is on the page (client pixels): the aim of the guide for a tile. */
  tilePoint(x: number, y: number): { x: number; y: number } {
    const rect = this.env.rect();
    const p = project(this.cam, x + 0.5, y + 0.5, 0);
    return { x: rect.left + (p.X * rect.width) / (this.cssW || 1), y: rect.top + (p.Y * rect.height) / (this.cssH || 1) };
  }

  /** What is under a point of the page: an item or character if one is drawn there, else the floor tile. */
  hit(clientX: number, clientY: number): Hit {
    const rect = this.env.rect();
    const X = ((clientX - rect.left) * this.cssW) / (rect.width || 1);
    const Y = ((clientY - rect.top) * this.cssH) / (rect.height || 1);
    const candidates: { key: number; item: number | null; actor: string | null; tile: Tile }[] = [];
    const inside = (x: number, y: number, lift: number, width: number, height: number): boolean => {
      const p = project(this.cam, x + 0.5, y + 0.62, lift);
      return Math.abs(X - p.X) <= (p.scale * width) / 2 && Y <= p.Y + p.scale * 0.08 && Y >= p.Y - p.scale * height;
    };
    const floor = tileAt(this.cam, X, Y);
    this.world?.items.forEach((item, index) => {
      const onTile = floor !== null && floor.x === item.pos.x && floor.y === item.pos.y;
      if (onTile || inside(item.pos.x, item.pos.y, 0, 0.7, item.type === 'salt' ? 0.4 : 0.7)) {
        candidates.push({ key: item.pos.y, item: index, actor: null, tile: { x: item.pos.x, y: item.pos.y } });
      }
    });
    for (const a of this.actors) {
      if (inside(a.x, a.y, a.kind === 'girl' ? 0 : 0.18, a.kind === 'girl' ? 1.1 : 0.6, a.kind === 'girl' ? 1.3 : ghostBox(a.kind).reach)) {
        candidates.push({ key: a.y, item: null, actor: a.id, tile: { x: Math.round(a.x), y: Math.round(a.y) } });
      }
    }
    const front = candidates.sort((p, q) => q.key - p.key)[0];
    if (front) return { tile: front.tile, item: front.item, actor: front.actor, floor };
    return { tile: floor, item: null, actor: null, floor };
  }

  /** Starts the frame loop. It draws every frame unless the player asked for less motion, then only when something changed. */
  start(): void {
    if (this.loop) return;
    this.loop = true;
    const step = (now: number): void => {
      if (!this.loop) return;
      this.frame = globalThis.requestAnimationFrame(step);
      if (!this.env.reduced() || this.dirty || this.moving(now) || this.settling(now)) this.draw(now);
    };
    this.frame = globalThis.requestAnimationFrame(step);
  }

  stop(): void {
    this.loop = false;
    globalThis.cancelAnimationFrame?.(this.frame);
  }

  private moving(now: number): boolean {
    const first = this.actors[0];
    return !!first && this.actors.some((a) => a.x !== a.toX || a.y !== a.toY) && now - first.start < this.tickMs + 50;
  }

  private settling(now: number): boolean {
    return Math.abs(this.darkness - DARKNESS[this.phase]) > 0.003 || now - this.phaseSince < DAWN_MS + 50;
  }

  /** Draws one frame. */
  draw(now: number): void {
    const world = this.world;
    if (!world || this.cssW === 0) return;
    const reduced = this.env.reduced();
    const dt = Math.min(500, Math.max(0, now - this.lastNow));
    this.lastNow = now;
    this.dirty = false;
    const time = reduced ? 0 : now;

    // Glide, and ease the darkness.
    for (const a of this.actors) {
      const k = reduced || this.tickMs <= 0 ? 1 : clamp01((now - a.start) / this.tickMs);
      const e = ease(k);
      a.x = a.fromX + (a.toX - a.fromX) * e;
      a.y = a.fromY + (a.toY - a.fromY) * e;
    }
    const target = DARKNESS[this.phase];
    this.darkness = reduced ? target : this.darkness + (target - this.darkness) * (1 - Math.pow(0.002, dt / 1000));
    const since = now - this.phaseSince;
    const dawn = this.phase === 'dawn' ? (reduced ? 1 : clamp01(since / DAWN_MS)) : 0;
    const caught = this.phase === 'caught' ? (reduced ? 1 : clamp01(since / CAUGHT_MS)) : 0;

    const { map, cam } = this;
    const girl = this.actors.find((a) => a.kind === 'girl');
    this.caughtK = caught;
    this.dawnK = dawn;
    this.lunger = this.phase === 'caught' ? this.nearestGhost(girl) : null;
    const breath = (Math.sin(time / 900) * 0.5 + 0.5) * (reduced ? 0 : 1);

    // 1. The painted floor and the back wall, projected once per size and copied each frame.
    this.floor.draw({
      ranges: this.ranges(world),
      coach: this.marks.coach,
      cursor: this.marks.cursor,
      hover: this.marks.hover,
      trails: this.phase === 'plan' ? this.marks.trails : [],
      glow: this.phase === 'plan' ? this.marks.glow : [],
      strong: this.phase === 'plan' ? this.marks.strong : null,
      pulse: reduced ? 1 : Math.sin(now / 240) * 0.5 + 0.5,
    });
    const ctx = this.ctx;
    const dpr = this.pixelRatio();
    const column = windowColumn(map);
    const hasWindow = !isWall(map, column, 1);
    if (this.backdropDirty) {
      const b = ctxOf(this.backdrop);
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.globalCompositeOperation = 'source-over';
      b.fillStyle = ROOM.void;
      b.fillRect(0, 0, this.cssW, this.cssH);
      drawFloorStrips(b, cam, this.floor.surface, map);
      drawBackWall(b, cam, map, this.materials.backWall(map.w, hasWindow ? column : null) as unknown as CanvasImageSource);
      this.backdropDirty = false;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.backdrop as unknown as CanvasImageSource, 0, 0, this.cssW, this.cssH);
    // Where a ghost dissolved at dawn, a faint scorch stays on the floor (A10.2).
    if (this.phase === 'dawn') for (const a of this.actors) if (a.kind !== 'girl') drawScorch(ctx, cam, seedOf(a.id), a.toX, a.toY, scorchAlpha(dawn));

    // 2. Curtains, walls and things that stand up, back to front.
    this.lit = lightList(
      {
        girl: girl ? { x: girl.x, y: girl.y } : null,
        ghosts: this.actors.filter((a) => a.kind !== 'girl').map((a) => ({ x: a.x, y: a.y, fade: this.phase === 'dawn' ? ghostFade(dawn) : 1 })),
        candles: world.items.filter((i) => i.type === 'candle' && i.state.lit === true).map((i) => ({ x: i.pos.x, y: i.pos.y })),
        moon: hasWindow ? { col: column, far: shaftFar(map.h), fade: 1 - 0.7 * dawn } : null,
      },
      time,
    );
    if (hasWindow) drawCurtains(ctx, cam, column, this.materials, reduced ? 0 : Math.sin(time / 1700) * 0.012);
    if (map.clock) drawClock(ctx, cam, world.tick, reduced ? 0 : Math.sin(time / 760));
    const drawables: Drawable[] = this.blocks.map((block) => ({ kind: 'wall', key: block.key, block }) as Drawable);
    world.items.forEach((item, index) => drawables.push(this.itemDrawable(item, index, time)));
    for (const a of this.actors) drawables.push(this.actorDrawable(a, time, breath));
    if (map.bed) drawables.push(...this.bedDrawables(map.bed, time));
    for (const d of sortDrawables(drawables)) {
      if (d.kind === 'wall') drawWallBlock(ctx, cam, map, d.block, this.materials);
      else d.draw();
    }

    // 3. The light, multiplied over everything, and the glow of the flames added to it.
    this.light.draw(ctx, cam, {
      darkness: this.darkness,
      dawn,
      lights: this.lit,
      windowCol: hasWindow ? column : null,
      width: this.cssW,
      height: this.cssH,
      floorRows: map.h,
    });
    drawWallRims(ctx, cam, map, this.blocks);
    // At dawn the ghosts come apart into motes that rise and fade.
    if (this.phase === 'dawn') for (const a of this.actors) if (a.kind !== 'girl') drawDawnMotes(ctx, cam, dawnMotes(seedOf(a.id), a.x, a.y, dawn));
    // Dust drifts in the moonbeam, and shines where the moon catches it.
    if (hasWindow) drawDust(ctx, cam, column, shaftFar(map.h), time, 1 - 0.8 * dawn);
    // The marks of the plan come after the light, so that the dark never hides them.
    if (this.floor.hasMarks) drawFloorStrips(ctx, cam, this.floor.marks, map);

    // 4. The post layer: grade, vignette and grain. The red of a capture comes with it. The text comes last, so that it stays crisp.
    this.post.draw(ctx, this.cssW, this.cssH, now, reduced);
    if (this.phase === 'caught') this.post.pulse(ctx, this.cssW, this.cssH, caught);
    this.drawChips(ctx);
  }

  private ranges(world: World): RangeMark[] {
    const ranges: RangeMark[] = [];
    if (this.phase === 'plan') {
      for (const item of world.items) {
        if (item.type === 'bell') ranges.push({ x: item.pos.x, y: item.pos.y, r: NEAR.bell, tone: 'bell' });
        if (item.type === 'candle') ranges.push({ x: item.pos.x, y: item.pos.y, r: NEAR.candle, tone: 'candle' });
      }
      const p = this.marks.preview;
      if (p && (p.type === 'bell' || p.type === 'candle')) ranges.push({ x: p.x, y: p.y, r: p.type === 'bell' ? NEAR.bell : NEAR.candle, tone: p.type === 'bell' ? 'bell' : 'candle' });
    }
    ranges.push(...this.marks.ranges);
    const focus = this.actors.find((a) => a.id === this.marks.focus && a.kind !== 'girl');
    const usesGirlNear = focus && world.actors.find((a) => a.id === focus.id)?.lines.some((l) => l.rule.cond === 'girl_near');
    if (focus && usesGirlNear) ranges.push({ x: Math.round(focus.x), y: Math.round(focus.y), r: NEAR.girl, tone: 'ghost' });
    return ranges;
  }

  /** How the nearest candle lights a sprite standing on a tile: how much, and from which side. */
  private lightOn(x: number, y: number): Lit {
    let best: Lit = { lit: 0, side: 1 };
    for (const l of this.lit) {
      if (l.kind !== 'candle') continue;
      const d = Math.abs(l.x - (x + 0.5)) + Math.abs(l.y - (y + 0.62));
      const lit = candleLight(d);
      if (lit >= best.lit) best = { lit, side: l.x >= x + 0.5 ? 1 : -1 };
    }
    return best;
  }

  private itemDrawable(item: Item, index: number, time: number): Drawable {
    return {
      kind: 'thing',
      id: `item-${index}`,
      key: thingKey(item.pos.y),
      draw: () => {
        const ctx = this.ctx;
        const options = { shadow: item.type === 'salt' ? 0.34 : 0.26, shadowAlpha: item.type === 'salt' ? 0.18 : 0.3, light: this.lightOn(item.pos.x, item.pos.y) };
        upright(ctx, this.cam, item.pos.x, item.pos.y, options, () => {
          if (item.type === 'salt') drawSalt(ctx, options.light);
          else if (item.type === 'bell') drawBell(ctx, time, options.light);
          else if (item.type === 'candle') drawCandle(ctx, item.state.lit === true, time, options.light);
        });
      },
    };
  }

  /** The iron bed: its head and pillow behind the girl, its blanket and foot in front of her. They share her depth, a hair apart. */
  private bedDrawables(bed: Tile, time: number): Drawable[] {
    void time;
    const key = thingKey(bed.y);
    const draw = (part: 'back' | 'front'): (() => void) => () => {
      const ctx = this.ctx;
      const light = this.lightOn(bed.x, bed.y);
      const options = part === 'back' ? { shadow: 0.6, shadowAlpha: 0.42, light } : { shadow: 0, shadowAlpha: 0 };
      upright(ctx, this.cam, bed.x, bed.y, options, () => {
        ctx.scale(BED_SCALE, BED_SCALE);
        if (part === 'back') drawBedBack(ctx, light);
        else drawBedFront(ctx, light);
      });
    };
    return [
      { kind: 'thing', id: 'bed-back', key: key - 0.01, draw: draw('back') },
      { kind: 'thing', id: 'bed-front', key: key + 0.01, draw: draw('front') },
    ];
  }

  /** The ghost that is on the girl, or else the one nearest to her: it is the one that catches her. */
  private nearestGhost(girl: ActorView | undefined): string | null {
    if (!girl) return null;
    let best: string | null = null;
    let bestD = Infinity;
    for (const a of this.actors) {
      if (a.kind === 'girl') continue;
      const d = Math.abs(a.x - girl.x) + Math.abs(a.y - girl.y);
      if (d < bestD) {
        best = a.id;
        bestD = d;
      }
    }
    return best;
  }

  private actorDrawable(a: ActorView, time: number, breath: number): Drawable {
    const ghost = a.kind !== 'girl';
    const phase = (a.id.length + a.id.charCodeAt(a.id.length - 1)) * 0.9;
    const bob = ghost ? Math.sin(time / 420 + phase) * 0.04 * (this.env.reduced() ? 0 : 1) : 0;
    // The ghost that catches her lunges: it grows, comes toward the camera and opens its mouth.
    const lunge = ghost && this.lunger === a.id ? ease(this.caughtK) : 0;
    const y = a.y + 0.2 * lunge;
    const fade = ghost && this.phase === 'dawn' ? ghostFade(this.dawnK) : 1;
    return {
      kind: 'thing',
      id: a.id,
      key: thingKey(y),
      draw: () => {
        if (fade <= 0.01) return;
        const ctx = this.ctx;
        const light = this.lightOn(a.x, y);
        const inBed = !ghost && !!this.map.bed && Math.round(a.x) === this.map.bed.x && Math.round(a.y) === this.map.bed.y;
        const look = ghost ? { time, phase, highlight: false, kind: silhouetteOf(this.numerals[a.id] ?? '', a.id) } : null;
        // The places it was a moment ago, fading behind a ghost that moves.
        if (look && fade >= 1) {
          for (const copy of afterimage(a, this.lastNow, this.tickMs, this.env.reduced()).reverse()) {
            upright(ctx, this.cam, copy.x, copy.y, { shadow: 0, shadowAlpha: 0, lift: 0.18 + bob }, () => {
              ctx.globalAlpha = copy.alpha;
              drawGhost(ctx, a.kind, look);
            });
          }
        }
        const shadow = inBed ? { shadow: 0, shadowAlpha: 0 } : { shadow: ghost ? 0.24 : 0.26, shadowAlpha: ghost ? 0.2 : 0.4 };
        upright(ctx, this.cam, a.x, y, { ...shadow, lift: ghost ? 0.18 + bob : 0, light }, () => {
          if (ghost) {
            if (lunge > 0) ctx.scale(1 + 0.45 * lunge, 1 + 0.45 * lunge);
            drawGhost(ctx, a.kind, { time, phase, highlight: this.marks.focus === a.id, kind: silhouetteOf(this.numerals[a.id] ?? '', a.id), light, open: lunge, fade });
          }
          else {
            if (inBed) ctx.scale(BED_SCALE, BED_SCALE);
            drawGirl(ctx, breath, inBed ? 'bed' : 'stand', time);
          }
        });
      },
    };
  }

  /** How much of a ghost's labels show: they fade with the ghost at dawn and are gone with it (A10.2). */
  private labelAlpha(a: ActorView): number {
    return a.kind !== 'girl' && this.phase === 'dawn' ? ghostFade(this.dawnK) : 1;
  }

  /** The heads that no label may cover: the girl's face and hair, and the hollow face of each ghost that is still there. */
  private faceBoxes(): Box[] {
    const boxes: Box[] = [];
    for (const a of this.actors) {
      const ghost = a.kind !== 'girl';
      if (ghost && this.labelAlpha(a) <= 0.01) continue;
      const inBed = !ghost && !!this.map.bed && Math.round(a.x) === this.map.bed.x && Math.round(a.y) === this.map.bed.y;
      const feet = project(this.cam, a.x + 0.5, a.y + FOOT_OFFSET, ghost ? 0.18 : 0);
      const s = feet.scale * (inBed ? BED_SCALE : 1);
      const [top, bottom, half] = ghost ? ghostBox(a.kind).face : [-1.34, -0.93, 0.22];
      boxes.push({ x: feet.X - half * s, y: feet.Y + top * s, w: 2 * half * s, h: (bottom - top) * s });
    }
    return boxes;
  }

  /**
   * The chips and numerals of the actors. Each starts where it belongs (the line chip above a head, the numeral under the
   * feet); `layoutLabels` moves the ones that would overlap another label or a face, and a thin leader joins a moved label
   * to the place it belongs.
   */
  private drawChips(ctx: CanvasRenderingContext2D): void {
    const ghostTiles = new Set(this.actors.filter((a) => a.kind !== 'girl').map((a) => `${Math.round(a.x)},${Math.round(a.y)}`));
    // A ghost that shares a tile with another actor or neighbours it would have its numeral and its line chip far apart, with
    // other labels between them: it gets one tag with both (`II` in the serif, then `L1`).
    const crowded = (a: ActorView): boolean => this.actors.some((b) => b !== a && Math.abs(b.x - a.x) < 1.5 && Math.abs(b.y - a.y) < 1.5);
    interface Wanted extends LabelRequest {
      text: string;
      lead?: string;
      tone: 'line' | 'girl' | 'numeral' | 'name';
      size: number;
      alpha: number;
    }
    const wanted: Wanted[] = [];
    const add = (key: string, text: string, tone: Wanted['tone'], X: number, Y: number, size: number, alpha: number, lead?: string): void => {
      if (alpha <= 0.01) return;
      const { w, h } = chipSize(ctx, text, size, tone, lead);
      wanted.push({ key, text, lead, tone, X, Y, size, alpha, w, h });
    };
    // Ghosts first, so that the labels of the one that catches her keep their own places; the girl's after them.
    const ordered = [...this.actors.filter((a) => a.kind !== 'girl'), ...this.actors.filter((a) => a.kind === 'girl')];
    for (const a of ordered) {
      const ghost = a.kind !== 'girl';
      const alpha = this.labelAlpha(a);
      const p = project(this.cam, a.x + 0.5, a.y + 0.62, ghost ? 0.18 : 0);
      const size = Math.max(9, Math.min(14, p.scale * 0.2));
      const line = this.chips.get(a.id);
      const hidden = !ghost && ghostTiles.has(`${Math.round(a.x)},${Math.round(a.y)}`);
      const numeral = this.numerals[a.id];
      const merged = ghost && !!numeral && line !== undefined && this.phase !== 'plan' && crowded(a);
      if (line !== undefined && !hidden && this.phase !== 'plan') {
        const lift = ghost ? 1.62 + Math.max(0, -ghostBox(a.kind).head - 0.88) : 2.95; // above the head, not on the face
        const head = project(this.cam, a.x + 0.5, a.y + 0.62, lift + (ghost ? 0.18 : 0));
        add(`${a.id}:line`, `L${line}`, ghost ? 'line' : 'girl', head.X, head.Y, size, alpha, merged ? numeral : undefined);
      }
      if (numeral && ghost && !merged) add(`${a.id}:numeral`, numeral, 'numeral', p.X, p.Y + size * 1.9, size * 0.9, alpha);
      // The girl's label stands where a ghost's numeral stands. A ghost on her tile has its own, so hers is left out.
      if (!ghost && this.girlLabel && !hidden) add(`${a.id}:name`, this.girlLabel, 'name', p.X, p.Y + size * 1.9, size * 0.9, alpha);
    }
    const placed = layoutLabels(wanted, this.faceBoxes(), { w: this.cssW, h: this.cssH });
    // The leaders first, so that every chip is drawn over them.
    wanted.forEach((label, i) => {
      const at = placed[i]!;
      if (!at.moved) return;
      ctx.save();
      ctx.globalAlpha = 0.7 * label.alpha;
      ctx.strokeStyle = label.tone === 'numeral' ? TEAL : AMBER;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(at.X, at.Y - label.h / 2);
      ctx.lineTo(label.X, label.Y - label.h / 2);
      ctx.stroke();
      ctx.restore();
    });
    wanted.forEach((label, i) => {
      const at = placed[i]!;
      drawChip(ctx, { text: label.text, lead: label.lead, X: at.X, Y: at.Y, size: label.size, tone: label.tone, alpha: label.alpha });
    });
  }
}
