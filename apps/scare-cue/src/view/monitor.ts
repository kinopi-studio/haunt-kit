import { ReplayBar, UI_GLYPH } from 'haunt-kit';
import type { ReplayAction, ReplayState } from 'haunt-kit';
import type { Services } from '../app';
import { el } from '../dom';
import { drawMonitor, layoutFor } from '../monitor/draw';
import type { Layout } from '../monitor/draw';
import type { MonitorFrame } from '../monitor/frame';
import { createNoiseTile } from '../monitor/noise';
import type { NoiseTile } from '../monitor/noise';

/** The width used when the container has not been measured yet (a phone, minus the page and the monitor's frame). */
export const FALLBACK_WIDTH = 335;

/** The window width from which Scare Cue is one page that fills the window. */
export const DESKTOP_QUERY = '(min-width: 861px)';

const NOISE_EVERY_MS = 80;

export interface MonitorOptions {
  onReplay(state: ReplayState, action: ReplayAction): void;
  /** Where the replay bar stands. Absent: inside the monitor, under the screen. Scare Cue puts it on the bezel, in ink (parchment-everywhere PE4.6). */
  replayRoot?: HTMLElement;
}

/**
 * The CCTV monitor: a canvas that draws the frame it is given, the kit's replay bar under it, and a status line
 * in words. It draws on the animation frame while motion is allowed, and once per change when it is not.
 */
export class MonitorView {
  readonly element: HTMLElement;
  readonly replay: ReplayBar;
  private readonly doc: Document;
  private readonly canvas: HTMLCanvasElement;
  private readonly screen: HTMLElement;
  private readonly status: HTMLElement;
  private readonly noise: NoiseTile | null;
  private ctx: CanvasRenderingContext2D | null = null;
  private frame: MonitorFrame | null = null;
  private layout: Layout | null = null;
  private changedAt: number | null = null;
  private lastNoise = -Infinity;
  private cancelFrame: (() => void) | null = null;
  private observer: ResizeObserver | null = null;
  private destroyed = false;
  private readonly onResize = (): void => this.measure();

  constructor(
    root: HTMLElement,
    private readonly services: Services,
    options: MonitorOptions,
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-monitor');
    root.setAttribute('aria-label', 'CCTV monitor');
    this.canvas = el(this.doc, 'canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'CCTV view of the garage haunt');
    const bar = el(this.doc, 'div', 'sc-monitor-bar');
    const replay = options.replayRoot ?? el(this.doc, 'div', 'sc-replay');
    this.status = el(this.doc, 'p', 'sc-status');
    this.status.setAttribute('role', 'status');
    if (!options.replayRoot) bar.append(replay);
    bar.append(this.status);
    // The screen is the box the picture is fitted to. On desktop it takes the height the other parts leave.
    this.screen = el(this.doc, 'div', 'sc-screen');
    this.screen.append(this.canvas);
    root.append(this.screen, bar);
    // On the bezel the controls are engraved glyphs in ink, as in Midnight Ward; inside the monitor they are the text buttons of the kit.
    const glyphs = options.replayRoot
      ? { start: UI_GLYPH.toStart, back: UI_GLYPH.stepBack, play: UI_GLYPH.play, pause: UI_GLYPH.pause, replay: UI_GLYPH.replay, step: UI_GLYPH.stepForward, end: UI_GLYPH.toEnd }
      : undefined;
    this.replay = new ReplayBar(replay, { tickWord: 'Bell', length: 0, onChange: options.onReplay, glyphs });
    this.noise = createNoiseTile(this.doc);
    this.noise?.refresh(0.12);
    this.ctx = this.canvas.getContext('2d');

    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(this.screen);
    }
    this.doc.defaultView?.addEventListener('resize', this.onResize);
  }

  /** The text under the monitor, and the accessible name of the picture. */
  setStatus(text: string): void {
    if (this.status.textContent !== text) this.status.textContent = text;
    this.canvas.setAttribute('aria-label', `CCTV view of the garage haunt. ${text}`);
  }

  /** Shows a frame. The time since this call drives the glide, the pop and the flash. */
  show(frame: MonitorFrame): void {
    const changed = !this.frame || this.frame.bell !== frame.bell || this.frame.mode !== frame.mode || this.frame.trail.length !== frame.trail.length;
    this.frame = frame;
    if (changed) this.changedAt = null;
    if (!this.layout) this.measure();
    else this.requestDraw();
  }

  get currentLayout(): Layout | null {
    return this.layout;
  }

  private measure(): void {
    if (this.destroyed || !this.frame) return;
    const inner = this.screen.clientWidth;
    const width = inner > 40 ? inner : FALLBACK_WIDTH;
    // On desktop the screen has the height that is left, so the picture is fitted to it too (P5.2).
    const desktop = this.doc.defaultView?.matchMedia?.(DESKTOP_QUERY).matches ?? false;
    const room = desktop ? this.screen.clientHeight : 0;
    const layout = layoutFor(width, this.frame.map, this.services.devicePixelRatio(), room > 0 ? room : undefined);
    this.layout = layout;
    this.canvas.width = Math.round(layout.width * layout.dpr);
    this.canvas.height = Math.round(layout.height * layout.dpr);
    this.canvas.style.width = `${layout.width}px`;
    this.canvas.style.height = `${layout.height}px`;
    this.requestDraw();
  }

  private requestDraw(): void {
    if (this.cancelFrame || this.destroyed) return;
    this.cancelFrame = this.services.frame((now) => {
      this.cancelFrame = null;
      this.paint(now);
      // With motion allowed the picture is alive (noise, blink, glide), so it keeps drawing.
      if (!this.services.reducedMotion()) this.requestDraw();
    });
  }

  private paint(now: number): void {
    const { frame, layout } = this;
    if (!frame || !layout || !this.ctx) return;
    const reduced = this.services.reducedMotion();
    if (this.changedAt === null) this.changedAt = now;
    if (!reduced && now - this.lastNoise > NOISE_EVERY_MS) {
      this.noise?.refresh(frame.violation ? 0.5 : frame.mode === 'searching' ? 0.3 : 0.12);
      this.lastNoise = now;
    }
    drawMonitor(this.ctx, layout, frame, { now, since: now - this.changedAt, reduced, noise: this.noise?.source ?? null });
  }

  destroy(): void {
    this.destroyed = true;
    this.cancelFrame?.();
    this.cancelFrame = null;
    this.observer?.disconnect();
    this.doc.defaultView?.removeEventListener('resize', this.onResize);
    this.replay.destroy();
    this.element.replaceChildren();
  }
}
