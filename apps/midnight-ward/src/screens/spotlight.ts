import { el } from './dom';
import { ARROW_BOX, penArrow, penLoop, seedOf } from './hand';

/** A rectangle in window pixels. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What the layer shows: the step, the regions that stay lit, and where the aim is. Everything else dims. */
export interface SpotModel {
  /** The id of the step, written on the layer as `data-step`. */
  id: string;
  /** True when the rest of the screen dims. A step without a spotlight leaves the screen as it is. */
  dim: boolean;
  holes: readonly Rect[];
  /** Where to tap, in window pixels. */
  aim: { x: number; y: number } | null;
  /** The side the arrow comes from, when the default (above) would cover words. */
  side?: Side;
  /**
   * The size of the pen circle, when the thing to circle is not a spot of 56 px: it goes round the thing, so that no stroke of it lies on the thing's words.
   * `shape` 2 is an ellipse (a bell), 4 a rounded rectangle (a line of words).
   */
  around?: { width: number; height: number; shape?: number };
  /** The line boxes of every text on the screen: the arrow goes through the space between them (parchment PM5.4). Empty where the page has no layout. */
  avoid?: readonly Box[];
  /** Which ink a mark is drawn in at a point: `paper` (iron-gall ink) on a paper, `desk` (pale chalk) on the dark wood. */
  surfaceAt?: (x: number, y: number) => 'paper' | 'desk';
}

export type Side = 'above' | 'below' | 'left' | 'right';

/** A box in window pixels. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How much room the arrow needs above the aim, in pixels. Nearer the top of the window the arrow comes from below. */
export const ARROW_ROOM = 110;
/** The distance from the edge of the pen circle to the tip of the arrow. */
export const ARROW_GAP = 5;
/** The lengths an arrow may have, longest first: it is shortened before it is given up. */
export const ARROW_LENGTHS = [72, 56, 40, 28] as const;
/** How far a line of text is thickened when an arrow is checked against it, and how far from the window's edge an arrow stays. */
const CLEAR = 4;
const EDGE = 4;
/** How far a lit region reaches beyond its rectangle, and how rounded it is. */
const PAD = 8;

/** The side the arrow comes from: above the aim, unless there is no room for it there. */
export const arrowSide = (aim: { y: number }): Side => (aim.y >= ARROW_ROOM ? 'above' : 'below');

/** The turn of the arrow's box for each side, in degrees: it is drawn pointing down. */
const TURN: Record<Side, number> = { above: 0, below: 180, left: -90, right: 90 };

/** Where an arrow of `length` goes: its box, its turn, and its path and its tip in window pixels. */
export interface ArrowPlan {
  side: Side;
  length: number;
  /** The unturned box's left and top: the arrow is turned about the middle of it. */
  left: number;
  top: number;
  turn: number;
  tip: { x: number; y: number };
  /** The centre line, 24 points, in window pixels. */
  path: { x: number; y: number }[];
  /** The points of the two strokes of the head, in window pixels. */
  head: { x: number; y: number }[];
}

/** The plan of an arrow of `length` on `side` of an aim (its centre, and the half width and half height of its circle). */
export function placeArrow(seed: number, aim: { x: number; y: number }, half: { w: number; h: number }, side: Side, length: number): ArrowPlan {
  const { tip, line, wings } = penArrow(seed, length);
  const turn = (TURN[side] * Math.PI) / 180;
  const cx = ARROW_BOX / 2;
  const cy = length / 2;
  const turned = (p: { x: number; y: number }): { x: number; y: number } => ({
    x: cx + (p.x - cx) * Math.cos(turn) - (p.y - cy) * Math.sin(turn),
    y: cy + (p.x - cx) * Math.sin(turn) + (p.y - cy) * Math.cos(turn),
  });
  const target =
    side === 'above' ? { x: aim.x, y: aim.y - half.h - ARROW_GAP }
    : side === 'below' ? { x: aim.x, y: aim.y + half.h + ARROW_GAP }
    : side === 'left' ? { x: aim.x - half.w - ARROW_GAP, y: aim.y }
    : { x: aim.x + half.w + ARROW_GAP, y: aim.y };
  const t = turned(tip);
  const left = target.x - t.x;
  const top = target.y - t.y;
  return { side, length, left, top, turn: TURN[side], tip: target, path: line.map((p) => ({ x: left + turned(p).x, y: top + turned(p).y })), head: wings.map((p) => ({ x: left + turned(p).x, y: top + turned(p).y })) };
}

/** True when a point, thickened by `reach`, lies in the box. */
const within = (p: { x: number; y: number }, b: Box, reach: number): boolean => p.x > b.left - reach && p.x < b.right + reach && p.y > b.top - reach && p.y < b.bottom + reach;

/** An ellipse of the pen: its centre and the size of the box of the circle (the stroke included). */
export interface Ellipse {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The room the pen leaves between its stroke and the edge of the paper (the stroke, its swell where the loop crosses itself, and a little more). */
const PAPER_MARGIN = 6;
const PAPER_MARGIN_Y = 7;

/**
 * The ellipse round a line of words (parchment PM5.6): it contains the whole of `box` (a little thickened, `pad`) and lies inside `paper`, so that the
 * stroke is never on the dark desk. It is as wide as the paper allows (up to 1.3 times the half width of the line) and as low as that lets it be; its
 * centre moves along the paper, not off it. Its stroke keeps off the boxes of `avoid` (the other words of the page). `null` when no ellipse fits (the page is too narrow or too low): the caller then goes round the line with a rounded rectangle.
 */
export function ellipseAround(box: Box, paper: Box, avoid: readonly Box[] = [], pad = { x: 6, y: 4 }): Ellipse | null {
  const hw = (box.right - box.left) / 2 + pad.x;
  const hh = (box.bottom - box.top) / 2 + pad.y;
  const bx = (box.left + box.right) / 2;
  const by = (box.top + box.bottom) / 2;
  const left = paper.left + PAPER_MARGIN;
  const right = paper.right - PAPER_MARGIN;
  const top = paper.top + PAPER_MARGIN_Y;
  const bottom = paper.bottom - PAPER_MARGIN_Y;
  const a = Math.min(hw * 1.3, (right - left) / 2);
  const clamp = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi));
  const cx = clamp(bx, left + a, right - a);
  // The four corners of the thickened box must lie inside the ellipse: for each height of the centre the least `b` that holds them is found, and the centre
  // that gives the lowest ellipse that stays on the paper and off the other words is taken.
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({ x: bx + sx * hw - cx, y: sy * hh })));
  if (corners.some((c) => (c.x / a) ** 2 >= 0.9)) return null;
  let best: Ellipse | null = null;
  let bestB = Infinity;
  for (let cy = Math.ceil(top); cy <= bottom; cy++) {
    const b = Math.max(hh, ...corners.map((c) => Math.abs(by + c.y - cy) / Math.sqrt(1 - (c.x / a) ** 2)));
    if (cy - b < top || cy + b > bottom || b >= bestB - 0.01) continue;
    let clear = true;
    for (let k = 0; k < 96 && clear; k++) {
      const t = (k / 96) * Math.PI * 2;
      clear = !avoid.some((w) => within({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t) }, w, 2));
    }
    if (!clear) continue;
    bestB = b;
    best = { x: cx, y: cy, width: Math.round(2 * a + 6), height: Math.round(2 * b + 6) };
  }
  return best;
}

/**
 * The arrow goes through empty space (parchment PM5.4): the lengths are tried from the longest down and at each length the sides in order (the preferred one, then above, below, right and left). The first plan whose path crosses no box of `avoid` and stays in the window is returned. When no side is
 * free the arrow is not drawn (`null`) and the circle alone points. `avoid` holds the line boxes of every text on the screen.
 */
export function routeArrow(
  seed: number,
  aim: { x: number; y: number },
  half: { w: number; h: number },
  prefer: Side | undefined,
  view: { width: number; height: number },
  avoid: readonly Box[],
): ArrowPlan | null {
  const first = prefer ?? arrowSide(aim);
  const order = [first, ...(['above', 'below', 'right', 'left'] as const).filter((s) => s !== first)];
  // Longest first: a free side at full length is better than a stub on the preferred side, so every side is tried at one length before the arrow is shortened.
  for (const length of ARROW_LENGTHS) {
    for (const side of order) {
      const plan = placeArrow(seed, aim, half, side, length);
      const inWindow = [...plan.path, ...plan.head].every((p) => p.x >= EDGE && p.y >= EDGE && p.x <= view.width - EDGE && p.y <= view.height - EDGE);
      if (!inWindow) continue;
      // The path is sampled in 24 points; between two of them the box of the segment is checked as well, so that a thin line of text cannot slip between.
      const dense = plan.path.flatMap((p, i) => (i === 0 ? [p] : [{ x: (plan.path[i - 1]!.x + p.x) / 2, y: (plan.path[i - 1]!.y + p.y) / 2 }, p]));
      if ([...dense, ...plan.head].some((p) => avoid.some((b) => within(p, b, CLEAR)))) continue;
      return plan;
    }
  }
  return null;
}

let counter = 0;

/** The ink circle round the place to tap: one thin loop of a pen that overlaps itself once (parchment PM5.2). Its ink is chosen by the surface it is on. */
function aimSvg(seed: number, w: number, h: number, shape: number): string {
  return `<svg viewBox="0 0 ${w} ${h}" focusable="false"><path class="pen" d="${penLoop(seed, w, h, shape)}" stroke-width="2.2" pathLength="1"/></svg>`;
}

/** The arrow of the guide: a thin quill shaft, thick at the tail and a point at the head, and a head of two thin strokes, drawn from a seed (parchment PM5.3). */
function arrowSvg(seed: number, length: number): string {
  const { shaft, head } = penArrow(seed, length);
  return `<svg viewBox="0 0 ${ARROW_BOX} ${length}" width="${ARROW_BOX}" height="${length}" focusable="false"><path class="shaft" d="${shaft}"/><path class="head-ink" d="${head}"/></svg>`;
}

/**
 * The layer of a guided step (first-night F3): a dim over the window with soft holes where the lit things are, a pen circle round the place
 * to tap and a hand-drawn arrow that points at it. Both are drawn once, from a seed made of the step and the place, and have no glow. It takes no pointer event, so nothing under it is blocked; it is not in the accessibility
 * tree, because the slip says the step in words. It draws what it is given and reads nothing from the page.
 */
export class Spotlight {
  readonly element: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly aim: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly mask: SVGGElement;
  private readonly veil: SVGRectElement;
  private readonly white: SVGRectElement;
  private aimSeed = -1;

  constructor(private readonly doc: Document) {
    const ns = 'http://www.w3.org/2000/svg';
    const id = `guide-mask-${++counter}`;
    this.element = el(doc, 'div', 'guide');
    this.element.setAttribute('aria-hidden', 'true');
    this.element.hidden = true;
    this.svg = doc.createElementNS(ns, 'svg');
    this.svg.setAttribute('class', 'guide-dim');
    this.svg.innerHTML = `<defs><filter id="${id}-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>` +
      `<mask id="${id}" maskUnits="userSpaceOnUse"><rect class="guide-white" fill="#fff"/><g class="guide-holes" fill="#000" filter="url(#${id}-blur)"></g></mask></defs>` +
      `<rect class="guide-veil" mask="url(#${id})"/>`;
    this.mask = this.svg.querySelector('.guide-holes') as SVGGElement;
    this.white = this.svg.querySelector('.guide-white') as SVGRectElement;
    this.veil = this.svg.querySelector('.guide-veil') as SVGRectElement;
    this.aim = el(doc, 'div', 'guide-aim');
    this.aim.dataset.guideAim = '';
    this.arrow = el(doc, 'div', 'guide-arrow');
    this.element.append(this.svg, this.arrow, this.aim);
  }

  /** Shows a step, or hides the layer for `null`. `view` is the size of the window. */
  render(model: SpotModel | null, view: { width: number; height: number }): void {
    const layer = this.element;
    layer.hidden = !model;
    if (!model) return;
    layer.dataset.step = model.id;
    this.svg.setAttribute('width', String(view.width));
    this.svg.setAttribute('height', String(view.height));
    this.svg.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    for (const r of [this.white, this.veil]) {
      r.setAttribute('width', String(view.width));
      r.setAttribute('height', String(view.height));
    }
    this.svg.style.display = model.dim ? '' : 'none';
    this.mask.replaceChildren(
      ...model.holes.map((hole) => {
        const rect = this.doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', String(Math.round(hole.left - PAD)));
        rect.setAttribute('y', String(Math.round(hole.top - PAD)));
        rect.setAttribute('width', String(Math.round(hole.width + 2 * PAD)));
        rect.setAttribute('height', String(Math.round(hole.height + 2 * PAD)));
        rect.setAttribute('rx', '12');
        return rect;
      }),
    );
    const { aim } = model;
    this.aim.hidden = !aim;
    this.arrow.hidden = !aim;
    if (!aim) return;
    // The pen draws a circle once for a step and a place; moving a little (a scroll, a resize) does not draw it again.
    const around = model.around;
    const w = around ? Math.round(around.width) : 60;
    const h = around ? Math.round(around.height) : 60;
    const seed = seedOf(`${model.id}:${Math.round(aim.x / 24)}:${Math.round(aim.y / 24)}:${w}x${h}`);
    this.aim.style.width = around ? `${w}px` : '';
    this.aim.style.height = around ? `${h}px` : '';
    this.aim.style.margin = around ? `${-h / 2}px 0 0 ${-w / 2}px` : '';
    if (seed !== this.aimSeed) {
      this.aimSeed = seed;
      this.aim.innerHTML = aimSvg(seed, w, h, around?.shape ?? 2);
    }
    this.aim.style.left = `${Math.round(aim.x)}px`;
    this.aim.style.top = `${Math.round(aim.y)}px`;
    this.aim.dataset.surface = model.surfaceAt?.(aim.x, aim.y) ?? 'desk';
    // The arrow goes through empty space: the free side and length are found from the text boxes of the page.
    const plan = routeArrow(seedOf(`${model.id} arrow`), aim, { w: w / 2, h: h / 2 }, model.side, view, model.avoid ?? []);
    this.arrow.hidden = !plan;
    if (!plan) return;
    this.arrow.dataset.side = plan.side;
    this.arrow.dataset.length = String(plan.length);
    this.arrow.innerHTML = arrowSvg(seedOf(`${model.id} arrow`), plan.length);
    this.arrow.style.width = `${ARROW_BOX}px`;
    this.arrow.style.height = `${plan.length}px`;
    this.arrow.style.left = `${Math.round(plan.left)}px`;
    this.arrow.style.top = `${Math.round(plan.top)}px`;
    this.arrow.style.transform = plan.turn === 0 ? '' : `rotate(${plan.turn}deg)`;
    const mid = plan.path[Math.floor(plan.path.length / 2)]!;
    this.arrow.dataset.surface = model.surfaceAt?.(mid.x, mid.y) ?? 'desk';
  }

  destroy(): void {
    this.element.remove();
  }
}
