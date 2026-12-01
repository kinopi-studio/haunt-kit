import { el } from './dom';
import { penArrow, penCircle, seedOf } from './hand';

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
}

export type Side = 'above' | 'below';

/** How much room the arrow needs above the aim, in pixels. Nearer the top of the window the arrow comes from below. */
export const ARROW_ROOM = 110;
/** The distance from the aim to the tip of the arrow. */
export const ARROW_GAP = 26;
const ARROW = 72;
/** The size of the standard pen circle. */
const AIM = 56;
/** How far a lit region reaches beyond its rectangle, and how rounded it is. */
const PAD = 8;

/** The side the arrow comes from: above the aim, unless there is no room for it there. */
export const arrowSide = (aim: { y: number }): Side => (aim.y >= ARROW_ROOM ? 'above' : 'below');

/** Where the arrow's box goes so that its tip is `ARROW_GAP` from the aim. The arrow is drawn pointing down and turned for `below`. */
export function arrowBox(aim: { x: number; y: number }, prefer?: Side, halfHeight = AIM / 2): { left: number; top: number; side: Side } {
  const side = prefer ?? arrowSide(aim);
  // The tip stays ARROW_GAP from the aim's centre for the standard circle, and the same distance from the edge of a larger one.
  const gap = ARROW_GAP + (halfHeight - AIM / 2);
  const top = side === 'above' ? aim.y - gap - ARROW : aim.y + gap;
  return { left: aim.x - ARROW / 2, top, side };
}

let counter = 0;

/** The ink circle round the place to tap: three loops of a pen, thick strokes first, over a thin dark under-stroke so that it reads on the desk and on paper (object-ui O5.1). */
function aimSvg(seed: number, w: number, h: number, shape: number): string {
  const loops = penCircle(seed, w, h, 3, shape);
  const under = loops.map((d, i) => `<path class="under" d="${d}" stroke-width="${[7, 6, 5][i]}" pathLength="1"/>`).join('');
  const ink = loops.map((d, i) => `<path class="pen" d="${d}" stroke-width="${[3.2, 2.6, 2][i]}" pathLength="1"/>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" focusable="false">${under}${ink}</svg>`;
}

/** The arrow of the guide: a brush shaft, thick at the tail and thin at the head, and a head of two strokes, drawn from a seed (object-ui O5.2). */
function arrowSvg(seed: number): string {
  const { shaft, head } = penArrow(seed);
  return `<svg viewBox="0 0 72 72" focusable="false"><path class="shaft" d="${shaft}"/><path class="head-under" d="${head}"/><path class="head-ink" d="${head}"/></svg>`;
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
      this.arrow.innerHTML = arrowSvg(seedOf(`${model.id} arrow`));
    }
    this.aim.style.left = `${Math.round(aim.x)}px`;
    this.aim.style.top = `${Math.round(aim.y)}px`;
    const box = arrowBox(aim, model.side, around ? around.height / 2 : undefined);
    this.arrow.dataset.side = box.side;
    this.arrow.style.left = `${Math.round(box.left)}px`;
    this.arrow.style.top = `${Math.round(box.top)}px`;
  }

  destroy(): void {
    this.element.remove();
  }
}
