import { SAFETY_IDS } from '../level';
import { propertyText } from '../check';
import type { PropertyState } from '../check';
import { el } from '../dom';

export interface SafetyRow {
  id: string;
  text: string;
  /** `unchecked` before a check. */
  state: PropertyState['state'] | 'unchecked';
  bell: number | null;
}

export const SAFETY_GLYPH: Record<SafetyRow['state'], string> = {
  violated: '\u2717',
  holds: '\u2713',
  open: '\u00B7',
  unchecked: '\u00B7',
};

/** The words of a state, so that no state is shown by colour alone. */
export function safetyLabel(row: Pick<SafetyRow, 'state' | 'bell'>): string {
  switch (row.state) {
    case 'violated':
      return `violated at bell ${row.bell}`;
    case 'holds':
      return 'holds';
    case 'open':
      return 'no failure found';
    default:
      return 'not checked';
  }
}

/** The rows of the panel for the properties of an outcome, or for no check yet. */
export function safetyRows(properties: readonly PropertyState[] | null): SafetyRow[] {
  if (properties) return properties.map((p) => ({ id: p.id, text: p.text, state: p.state, bell: p.bell }));
  return SAFETY_IDS.map((id) => ({ id, text: propertyText(id), state: 'unchecked', bell: null }));
}

export const SAFETY_NOTE =
  'The visitor may walk anywhere, or stand still, at every bell. Every walk is tried, and these rules are checked after every prop acts.';

/** The two safety rules and what the last check found for each. */
export class SafetyPanel {
  readonly element: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly doc: Document;

  constructor(root: HTMLElement) {
    this.doc = root.ownerDocument;
    this.element = root;
    root.classList.add('sc-safety', 'hk-leaf', 'hk-ledger');
    root.dataset.tex = '5';
    root.setAttribute('aria-label', 'Safety rules');
    const head = el(this.doc, 'h3', 'sc-head');
    head.append(el(this.doc, 'span', 'sc-title', 'Safety rules'), el(this.doc, 'span', 'hk-subtitle', 'the house rules'));
    this.list = el(this.doc, 'ol', 'sc-rules');
    root.append(head, this.list, el(this.doc, 'p', 'sc-note', SAFETY_NOTE));
    this.update(null);
  }

  update(properties: readonly PropertyState[] | null): void {
    const rows = safetyRows(properties);
    this.list.replaceChildren(
      ...rows.map((row) => {
        const item = el(this.doc, 'li', `sc-rule sc-state-${row.state}`);
        item.dataset.property = row.id;
        const state = el(this.doc, 'span', 'sc-state');
        const glyph = el(this.doc, 'span', 'sc-glyph', SAFETY_GLYPH[row.state]);
        glyph.setAttribute('aria-hidden', 'true');
        state.append(glyph, el(this.doc, 'span', 'sc-state-text', safetyLabel(row)));
        item.append(el(this.doc, 'span', 'sc-id', row.id), el(this.doc, 'span', 'sc-text', row.text), state);
        return item;
      }),
    );
  }
}
