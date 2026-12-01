import { h } from '../dom';

export interface ChoiceOption {
  value: string;
  label: string;
}

export interface InkChoiceOptions {
  /** The accessible name of the word and of its list (`Condition`). It is never drawn. */
  label: string;
  options: readonly ChoiceOption[];
  value?: string;
  /** A name the app can find the word by (`data-field`). */
  field?: string;
  /** What the word shows in its sentence, when it differs from the label in the list (`the jump-scare` is `jump-scare` after THE). */
  display?: (option: ChoiceOption) => string;
  /** The player chose a word, by tap or by key. It is not called by `value = ...`. */
  onChange(value: string): void;
}

let counter = 0;

/**
 * A word of a sentence that can be tapped to choose another (parchment-everywhere PE4.3): a button with the chosen words in ink, which opens a slip holding a
 * listbox of the other choices. It is a select made of paper: `aria-haspopup="listbox"`, `aria-expanded`, `role="listbox"` and `role="option"` with
 * `aria-selected`, and the keyboard of a listbox (the arrows, Home, End, Enter, Space, Escape; Tab leaves). It holds no state but its value.
 */
export class InkChoice {
  readonly element: HTMLSpanElement;
  readonly button: HTMLButtonElement;
  readonly list: HTMLUListElement;
  private readonly doc: Document;
  private current: string;
  private opts: readonly ChoiceOption[];
  private active = 0;
  private readonly id: string;

  constructor(doc: Document, private readonly config: InkChoiceOptions) {
    this.doc = doc;
    this.id = `hk-choice-${++counter}`;
    this.opts = config.options;
    this.current = config.value ?? config.options[0]?.value ?? '';
    this.element = h(doc, 'span', 'hk-choice');
    this.button = h(doc, 'button', 'hk-word');
    this.button.type = 'button';
    this.button.setAttribute('aria-haspopup', 'listbox');
    this.button.setAttribute('aria-expanded', 'false');
    this.button.setAttribute('aria-controls', `${this.id}-list`);
    this.button.setAttribute('aria-label', config.label);
    if (config.field) this.button.dataset.field = config.field;
    this.list = h(doc, 'ul', 'hk-slip');
    this.list.id = `${this.id}-list`;
    this.list.setAttribute('role', 'listbox');
    this.list.setAttribute('aria-label', config.label);
    this.list.tabIndex = -1;
    this.list.hidden = true;
    this.element.append(this.button, this.list);
    this.renderOptions();

    this.button.addEventListener('click', () => (this.isOpen ? this.close(true) : this.open()));
    this.button.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!this.isOpen) this.open();
      }
    });
    this.list.addEventListener('keydown', (event) => this.onKey(event));
    this.list.addEventListener('click', (event) => {
      const item = (event.target as Element).closest<HTMLElement>('[role="option"]');
      if (item) this.choose(item.dataset.value ?? '');
    });
  }

  get value(): string {
    return this.current;
  }

  /** Sets the chosen word without calling `onChange`. A value that is not among the options leaves the word as it is. */
  set value(value: string) {
    if (!this.opts.some((o) => o.value === value)) return;
    this.current = value;
    this.paint();
  }

  get disabled(): boolean {
    return this.button.disabled;
  }

  set disabled(value: boolean) {
    this.button.disabled = value;
    if (value) this.close(false);
  }

  get isOpen(): boolean {
    return !this.list.hidden;
  }

  /** The choices as they stand now, for tests and for the app. */
  get options(): readonly ChoiceOption[] {
    return this.opts;
  }

  setOptions(options: readonly ChoiceOption[]): void {
    this.opts = options;
    if (!options.some((o) => o.value === this.current)) this.current = options[0]?.value ?? '';
    this.renderOptions();
  }

  focus(): void {
    this.button.focus();
  }

  open(): void {
    if (this.button.disabled || this.isOpen) return;
    this.list.hidden = false;
    this.button.setAttribute('aria-expanded', 'true');
    this.active = Math.max(0, this.opts.findIndex((o) => o.value === this.current));
    this.markActive();
    // The slip lies under the word; where it would leave the window it opens above it.
    const win = this.doc.defaultView;
    const rect = this.list.getBoundingClientRect?.();
    const room = win ? win.innerHeight - this.button.getBoundingClientRect().bottom : Infinity;
    this.element.dataset.flip = rect && rect.height > 0 && rect.height > room && this.button.getBoundingClientRect().top > rect.height ? 'up' : 'down';
    this.list.focus();
    this.doc.addEventListener('pointerdown', this.onOutside, true);
  }

  close(returnFocus: boolean): void {
    if (!this.isOpen) return;
    this.list.hidden = true;
    this.button.setAttribute('aria-expanded', 'false');
    this.doc.removeEventListener('pointerdown', this.onOutside, true);
    if (returnFocus) this.button.focus();
  }

  private readonly onOutside = (event: Event): void => {
    if (!this.element.contains(event.target as Node)) this.close(false);
  };

  private choose(value: string): void {
    const changed = value !== this.current;
    this.current = value;
    this.paint();
    this.close(true);
    if (changed) this.config.onChange(value);
  }

  private onKey(event: KeyboardEvent): void {
    const last = this.opts.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        this.active = Math.min(last, this.active + 1);
        break;
      case 'ArrowUp':
        this.active = Math.max(0, this.active - 1);
        break;
      case 'Home':
        this.active = 0;
        break;
      case 'End':
        this.active = last;
        break;
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const option = this.opts[this.active];
        if (option) this.choose(option.value);
        return;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        return;
      case 'Tab':
        this.close(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    this.markActive();
  }

  private renderOptions(): void {
    this.list.replaceChildren(
      ...this.opts.map((o, i) => {
        const item = h(this.doc, 'li', 'hk-option', o.label);
        item.id = `${this.id}-o${i}`;
        item.setAttribute('role', 'option');
        item.dataset.value = o.value;
        return item;
      }),
    );
    this.paint();
  }

  private paint(): void {
    const chosen = this.opts.find((o) => o.value === this.current);
    this.button.textContent = chosen ? (this.config.display?.(chosen) ?? chosen.label) : '';
    this.button.dataset.value = this.current;
    this.button.value = this.current;
    for (const item of this.list.children) item.setAttribute('aria-selected', String((item as HTMLElement).dataset.value === this.current));
  }

  private markActive(): void {
    [...this.list.children].forEach((item, i) => item.classList.toggle('hk-active', i === this.active));
    const id = this.list.children[this.active]?.id;
    if (id) this.list.setAttribute('aria-activedescendant', id);
    this.list.children[this.active]?.scrollIntoView?.({ block: 'nearest' });
  }
}
