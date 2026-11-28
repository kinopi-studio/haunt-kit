import type { Registry } from 'haunt-kit';
import { clampLine, composerOptions, lineChoices, matchesPreset, presetState, previewText } from '../composer';
import type { ComposerState, Option } from '../composer';
import { el } from '../dom';
import { PRESETS } from '../level';
import type { CardDef } from '../level';
import { MAX_RULES, addedCount } from '../rules';
import type { Rules } from '../rules';

export interface ComposerHandlers {
  /** A dropdown changed. The state is the new one, not yet clamped to the prop's spec. */
  onChange(state: ComposerState): void;
  onInsert(): void;
  onPreset(preset: CardDef): void;
}

export const LIMIT_TEXT = `${MAX_RULES} rules is the most. Remove one to add another.`;

type Field = keyof ComposerState;

/**
 * The form that builds one rule from dropdowns and inserts it at a chosen line, and the three presets that fill it.
 * It holds no state of its own: `update` shows what it is given.
 */
export class ComposerView {
  readonly element: HTMLFormElement;
  private readonly doc: Document;
  private readonly selects = new Map<Field, HTMLSelectElement>();
  private readonly preview: HTMLElement;
  private readonly insert: HTMLButtonElement;
  private readonly limit: HTMLElement;
  private readonly presetButtons = new Map<string, HTMLButtonElement>();

  constructor(
    root: HTMLFormElement,
    private readonly registry: Registry,
    private readonly handlers: ComposerHandlers,
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    root.classList.add('sc-composer');
    root.setAttribute('aria-label', 'Rule composer');
    root.noValidate = true;
    const options = composerOptions(registry);

    const sentence = el(this.doc, 'div', 'sc-sentence');
    sentence.append(
      this.select('kw', 'Keyword', options.keywords),
      this.select('cond', 'Condition', options.conditions),
      el(this.doc, 'span', 'sc-word', ', THE'),
      this.select('actor', 'Prop', options.props),
      el(this.doc, 'span', 'sc-word', 'SHALL'),
      this.select('act', 'Action', options.actions),
    );

    this.preview = el(this.doc, 'p', 'sc-preview');
    this.preview.setAttribute('aria-label', 'The rule that Insert adds');

    const lineLabel = el(this.doc, 'label', 'sc-row');
    lineLabel.append(el(this.doc, 'span', 'sc-word', 'Insert at line'), this.select('at', 'Line', []));
    this.insert = el(this.doc, 'button', 'sc-btn primary sc-insert', 'Insert');
    this.insert.type = 'submit';
    const row = el(this.doc, 'div', 'sc-row');
    row.append(lineLabel, this.insert);

    this.limit = el(this.doc, 'p', 'sc-limit', LIMIT_TEXT);
    this.limit.hidden = true;

    const presets = el(this.doc, 'div', 'sc-presets');
    for (const preset of PRESETS) {
      const button = el(this.doc, 'button', 'sc-preset');
      button.type = 'button';
      button.dataset.preset = preset.id;
      button.append(el(this.doc, 'span', 'sc-preset-tag', preset.tag), this.doc.createTextNode(previewText(presetState(preset), registry)));
      button.addEventListener('click', () => handlers.onPreset(preset));
      this.presetButtons.set(preset.id, button);
      presets.append(button);
    }

    root.append(
      el(this.doc, 'h2', '', 'Write a rule'),
      sentence,
      this.preview,
      row,
      this.limit,
      el(this.doc, 'p', 'sc-presets-label', 'Presets fill the form. Nothing is inserted until you press Insert.'),
      presets,
    );
    root.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.insert.disabled) handlers.onInsert();
    });
  }

  private select(field: Field, label: string, options: Option[]): HTMLSelectElement {
    const select = el(this.doc, 'select', 'sc-select');
    select.setAttribute('aria-label', label);
    select.dataset.field = field;
    this.fill(select, options);
    select.addEventListener('change', () => this.handlers.onChange(this.read()));
    this.selects.set(field, select);
    return select;
  }

  private fill(select: HTMLSelectElement, options: readonly Option[]): void {
    select.replaceChildren(
      ...options.map((o) => {
        const option = el(this.doc, 'option', '', o.label);
        option.value = o.value;
        return option;
      }),
    );
  }

  private read(): ComposerState {
    const value = (field: Field): string => this.selects.get(field)!.value;
    return { actor: value('actor'), kw: value('kw') === 'IF' ? 'IF' : 'WHEN', cond: value('cond'), act: value('act'), at: Number(value('at')) };
  }

  /** The select of a field, for the app's tests and for the coach to point at. */
  field(name: Field): HTMLSelectElement {
    return this.selects.get(name)!;
  }

  insertButton(): HTMLButtonElement {
    return this.insert;
  }

  presetButton(id: string): HTMLButtonElement | undefined {
    return this.presetButtons.get(id);
  }

  update(state: ComposerState, rules: Rules): void {
    const safe = clampLine(state, rules);
    const lines = lineChoices(rules, safe.actor);
    const at = this.selects.get('at')!;
    if (at.options.length !== lines.length) this.fill(at, lines);
    this.selects.get('actor')!.value = safe.actor;
    this.selects.get('kw')!.value = safe.kw;
    this.selects.get('cond')!.value = safe.cond;
    this.selects.get('act')!.value = safe.act;
    at.value = String(safe.at);
    // `always` makes the ubiquitous form, so the keyword has no meaning.
    this.selects.get('kw')!.disabled = safe.cond === 'always';
    this.preview.textContent = previewText(safe, this.registry);
    const full = addedCount(rules) >= MAX_RULES;
    this.insert.disabled = full;
    this.limit.hidden = !full;
    for (const preset of PRESETS) this.presetButtons.get(preset.id)!.setAttribute('aria-pressed', String(matchesPreset(safe, preset)));
  }
}
