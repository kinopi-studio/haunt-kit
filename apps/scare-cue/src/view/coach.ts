import { ARROW_BOX, UI_GLYPH, penArrow, routeArrow, seedOf } from 'haunt-kit';
import type { Box } from 'haunt-kit';
import type { CoachStep } from '../coach';
import { el } from '../dom';

/** The classes that mark the control the tutorial points at. Both draw the same ink circle (`data-guide-aim`); `PULSE` is for a page where motion is allowed. */
export const PULSE = 'sc-pulse';
export const POINT = 'sc-point';

export interface CoachHandlers {
  /** The user pressed `Got it`. */
  onHide(): void;
}

/**
 * The slip of the tutorial: a strip of parchment with a quill, one sentence and `Got it`, and, on the page, a pen circle round the control it points at and a thin
 * quill arrow that comes from a side where it crosses no words (parchment-everywhere PE4.8). It decides nothing: the step comes from `coachStep`, and the app says
 * when it is shown.
 */
export class CoachView {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private readonly icon: HTMLElement;
  private readonly tag: HTMLElement;
  private readonly text: HTMLElement;
  private readonly arrow: HTMLElement;
  private marked: HTMLElement | null = null;
  private lastStep = '';
  private readonly relayout = (): void => this.layoutArrow();

  constructor(
    root: HTMLElement,
    handlers: CoachHandlers,
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-coach', 'hk-sheet');
    root.dataset.tex = '0';
    root.hidden = true;
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    this.icon = el(this.doc, 'span', 'sc-coach-icon');
    this.icon.setAttribute('aria-hidden', 'true');
    this.tag = el(this.doc, 'span', 'sc-coach-tag hk-sr');
    const hide = el(this.doc, 'button', 'hk-ink sc-coach-hide', 'Got it');
    hide.type = 'button';
    hide.addEventListener('click', () => handlers.onHide());
    this.text = el(this.doc, 'p', 'sc-coach-text');
    root.append(this.icon, this.tag, this.text, hide);
    this.arrow = el(this.doc, 'div', 'hk-arrow');
    this.arrow.setAttribute('aria-hidden', 'true');
    this.arrow.hidden = true;
    (root.parentElement ?? this.doc.body).append(this.arrow);
    const win = this.doc.defaultView;
    win?.addEventListener('resize', this.relayout);
    this.doc.addEventListener('scroll', this.relayout, true);
  }

  /** Shows a step and marks its target, or hides the coach when `step` is `null`. */
  show(step: CoachStep | null, target: HTMLElement | null, reduced: boolean): void {
    this.mark(null, reduced);
    this.element.hidden = step === null;
    this.doc.body.classList.toggle('sc-coached', step !== null);
    if (!step) {
      this.arrow.hidden = true;
      return;
    }
    this.element.classList.toggle('done', step.tag === 'Done');
    const done = step.tag === 'Done';
    this.icon.innerHTML = done ? UI_GLYPH.tick : UI_GLYPH.quill;
    if (this.tag.textContent !== step.tag) this.tag.textContent = step.tag;
    if (this.text.textContent !== step.text) this.text.textContent = step.text;
    // A new step that points at something out of sight brings it into view. The slip is in the page, so it covers nothing.
    if (target && !done && step.id !== this.lastStep && typeof target.scrollIntoView === 'function') {
      const rect = target.getBoundingClientRect();
      const height = this.doc.defaultView?.innerHeight ?? 0;
      if (height > 0 && (rect.top < 0 || rect.bottom > height)) target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
    this.lastStep = step.id;
    this.mark(target, reduced);
    this.layoutArrow();
  }

  /** The element the tutorial points at now, for tests. */
  get pointedAt(): HTMLElement | null {
    return this.marked;
  }

  /** The arrow's element, for tests. */
  get arrowElement(): HTMLElement {
    return this.arrow;
  }

  destroy(): void {
    this.doc.defaultView?.removeEventListener('resize', this.relayout);
    this.doc.removeEventListener('scroll', this.relayout, true);
    this.arrow.remove();
  }

  private mark(target: HTMLElement | null, reduced: boolean): void {
    this.marked?.classList.remove(PULSE, POINT);
    this.marked?.removeAttribute('data-guide-aim');
    this.marked = target;
    if (target) {
      target.classList.add(reduced ? POINT : PULSE);
      target.setAttribute('data-guide-aim', '');
    }
  }

  /** Draws the arrow from the side of the target where it crosses no words, shortened if need be, or not at all (the circle stays). */
  private layoutArrow(): void {
    const target = this.marked;
    const win = this.doc.defaultView;
    this.arrow.hidden = true;
    if (!target || !win || this.element.hidden) return;
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const aim = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const half = { w: rect.width / 2 + 10, h: rect.height / 2 + 8 };
    const plan = routeArrow(seedOf(`coach ${this.lastStep}`), aim, half, undefined, { width: win.innerWidth, height: win.innerHeight }, this.textBoxes(target));
    if (!plan) return;
    const { shaft, head } = penArrow(seedOf(`coach ${this.lastStep}`), plan.length);
    this.arrow.innerHTML = `<svg viewBox="0 0 ${ARROW_BOX} ${plan.length}" width="${ARROW_BOX}" height="${plan.length}" focusable="false"><path class="shaft" d="${shaft}"/><path class="head-ink" d="${head}"/></svg>`;
    this.arrow.style.left = `${plan.left}px`;
    this.arrow.style.top = `${plan.top}px`;
    this.arrow.style.height = `${plan.length}px`;
    this.arrow.style.transform = `rotate(${plan.turn}deg)`;
    this.arrow.dataset.surface = target.closest('.hk-sheet, .hk-leaf') ? 'paper' : 'desk';
    this.arrow.hidden = false;
  }

  /** The line boxes of every text on the page except the target's own words and the monitor: the arrow must not cross them. */
  private textBoxes(target: HTMLElement): Box[] {
    const boxes: Box[] = [];
    const walker = this.doc.createTreeWalker(this.doc.body, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !(node.textContent ?? '').trim() || parent.closest('canvas, script, style, [hidden], .hk-arrow')) continue;
      if (target.contains(parent)) continue;
      const range = this.doc.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) boxes.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    return boxes;
  }
}
