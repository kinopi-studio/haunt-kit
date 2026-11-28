import type { Services } from '../app';
import type { Outcome } from '../check';
import { el } from '../dom';
import { reportText } from '../report';
import type { FailureText } from '../wording';

const fmt = (n: number): string => n.toLocaleString('en-US');
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/**
 * The verdict under the monitor: a green one with the paths checked and the scare percentage, or a red one with
 * the plain-English explanation. It is a live region, so a screen reader hears the result.
 */
export class VerdictView {
  readonly element: HTMLElement;
  private readonly doc: Document;

  constructor(root: HTMLElement) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-verdict');
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
  }

  update(outcome: Outcome | null, failure: FailureText | null): void {
    this.element.classList.remove('good', 'bad');
    if (!outcome) {
      this.element.replaceChildren();
      return;
    }
    const { result } = outcome;
    if (result.verdict === 'safe') {
      this.element.classList.add('good');
      this.element.replaceChildren(
        el(this.doc, 'h2', 'sc-head-line', 'Safe to open'),
        el(this.doc, 'p', '', 'Both safety rules hold on every walk a visitor can take through the garage.'),
        el(
          this.doc,
          'p',
          'sc-stat',
          `${fmt(result.paths)} paths checked \u00B7 ${outcome.coveragePct}% of them still get a jump-scare \u00B7 ${fmt(result.states)} states searched`,
        ),
      );
      return;
    }
    this.element.classList.add('bad');
    const why = el(this.doc, 'ul', 'sc-why');
    for (const sentence of failure?.sentences ?? []) why.append(el(this.doc, 'li', '', sentence));
    const also = result.counterexamples.slice(1).map((c) => `${c.property} at bell ${c.tick}`);
    this.element.replaceChildren(
      el(this.doc, 'h2', 'sc-head-line', failure?.headline ?? 'The check failed.'),
      why,
      el(this.doc, 'p', 'sc-stat', `Shortest failing walk: ${result.shortest.tick} ${plural(result.shortest.tick, 'bell', 'bells')} \u00B7 ${fmt(result.states)} states searched`),
      ...(also.length > 0 ? [el(this.doc, 'p', 'sc-stat', `Also broken: ${also.join(', ')}.`)] : []),
    );
  }
}

export const COPIED = 'Copied';
export const COPY_FALLBACK = 'Press Ctrl+C to copy';

/** The plain-text report and its Copy button. */
export class ReportView {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private readonly pre: HTMLPreElement;
  private readonly button: HTMLButtonElement;
  private readonly note: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly services: Services,
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-report');
    root.hidden = true;
    this.pre = el(this.doc, 'pre');
    this.pre.tabIndex = 0;
    this.pre.setAttribute('aria-label', 'Safety report, plain text');
    this.button = el(this.doc, 'button', 'sc-btn sc-copy', 'Copy report');
    this.button.type = 'button';
    this.note = el(this.doc, 'span', 'sc-copy-note');
    this.note.setAttribute('role', 'status');
    const row = el(this.doc, 'div', 'sc-copy-row');
    row.append(this.button, this.note);
    root.append(el(this.doc, 'h3', '', 'Safety report'), this.pre, row);
    this.button.addEventListener('click', () => void this.copy());
  }

  get text(): string {
    return this.pre.textContent ?? '';
  }

  copyButton(): HTMLButtonElement {
    return this.button;
  }

  update(outcome: Outcome | null): void {
    this.element.hidden = outcome === null;
    this.note.textContent = '';
    this.pre.textContent = outcome ? reportText(outcome) : '';
  }

  /** Writes exactly the report text to the clipboard. When that is not possible, selects the text for the user. */
  async copy(): Promise<void> {
    const text = this.text;
    try {
      if (!this.services.clipboard) throw new Error('no clipboard');
      await this.services.clipboard.writeText(text);
      this.note.textContent = COPIED;
    } catch {
      this.select();
      this.note.textContent = COPY_FALLBACK;
    }
  }

  private select(): void {
    try {
      const selection = this.doc.defaultView?.getSelection();
      const range = this.doc.createRange();
      range.selectNodeContents(this.pre);
      selection?.removeAllRanges();
      selection?.addRange(range);
    } catch {
      /* the note still tells the user what to do */
    }
  }
}
