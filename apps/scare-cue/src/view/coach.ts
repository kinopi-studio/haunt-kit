import type { CoachStep } from '../coach';
import { el } from '../dom';

/** The class that marks the control the coach points at. It pulses; with reduced motion it is a still outline. */
export const PULSE = 'sc-pulse';
export const POINT = 'sc-point';

export interface CoachHandlers {
  /** The user pressed `Got it`. */
  onHide(): void;
}

/**
 * The small pointer that names the next step. It shows a step and marks the control the step points at.
 * It decides nothing: the step comes from `coachStep`, and the app says when it is shown.
 */
export class CoachView {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private readonly tag: HTMLElement;
  private readonly text: HTMLElement;
  private marked: HTMLElement | null = null;
  private lastStep = '';

  constructor(
    root: HTMLElement,
    handlers: CoachHandlers,
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-coach');
    root.hidden = true;
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    this.tag = el(this.doc, 'span', 'sc-coach-tag');
    const hide = el(this.doc, 'button', 'sc-btn small sc-coach-hide', 'Got it');
    hide.type = 'button';
    hide.addEventListener('click', () => handlers.onHide());
    const row = el(this.doc, 'div', 'sc-coach-row');
    row.append(this.tag, hide);
    this.text = el(this.doc, 'p', 'sc-coach-text');
    root.append(row, this.text);
  }

  /** Shows a step and marks its target, or hides the coach when `step` is `null`. */
  show(step: CoachStep | null, target: HTMLElement | null, reduced: boolean): void {
    this.mark(null, reduced);
    this.element.hidden = step === null;
    this.doc.body.classList.toggle('sc-coached', step !== null);
    if (!step) return;
    this.element.classList.toggle('done', step.tag === 'Done');
    if (this.tag.textContent !== step.tag) this.tag.textContent = step.tag;
    if (this.text.textContent !== step.text) this.text.textContent = step.text;
    this.mark(target, reduced);
    // A new step that points at something out of sight brings it into view. The bar is in the page, so it covers nothing.
    if (target && step.id !== this.lastStep && typeof target.scrollIntoView === 'function') {
      const rect = target.getBoundingClientRect();
      const height = this.doc.defaultView?.innerHeight ?? 0;
      if (height > 0 && (rect.top < 0 || rect.bottom > height)) target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
    this.lastStep = step.id;
  }

  /** The element the coach points at now, for tests. */
  get pointedAt(): HTMLElement | null {
    return this.marked;
  }

  private mark(target: HTMLElement | null, reduced: boolean): void {
    this.marked?.classList.remove(PULSE, POINT);
    this.marked = target;
    target?.classList.add(reduced ? POINT : PULSE);
  }
}
