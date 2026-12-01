import { InkChoice, UI_GLYPH, manicule } from 'haunt-kit';
import type { Registry } from 'haunt-kit';
import { clampLine, composerOptions, matchesPreset, presetState, previewText } from '../composer';
import type { ComposerState, Option } from '../composer';
import { el } from '../dom';
import { PRESETS } from '../level';
import type { CardDef } from '../level';
import { MAX_RULES, addedCount } from '../rules';
import type { Rules } from '../rules';

export interface ComposerHandlers {
  /** A word of the sentence was changed. The state is the new one, not yet clamped to the prop's spec. */
  onChange(state: ComposerState): void;
  onInsert(): void;
  onPreset(preset: CardDef): void;
}

export const LIMIT_TEXT = `${MAX_RULES} rules is the most. Remove one to add another.`;

/** The words of the sentence that can be tapped. The line is chosen by a caret in the margin of the spec book, not here. */
type Field = 'kw' | 'cond' | 'actor' | 'act';

/** After `THE` the prop's name loses its own `the`. */
const bare = (o: Option): string => o.label.replace(/^the /, '');

/**
 * The card being inked: one sentence, `WHEN a visitor is near, THE jump-scare SHALL trigger.`, in which each choice is a word that can be tapped (an ink word,
 * a listbox made of paper), the three presets that write the card, and `Insert`. It holds no state of its own: `update` shows what it is given.
 */
export class ComposerView {
  readonly element: HTMLFormElement;
  private readonly doc: Document;
  private readonly words = new Map<Field, InkChoice>();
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
    root.classList.add('sc-composer', 'hk-leaf');
    root.dataset.tex = '1';
    root.setAttribute('aria-label', 'Rule composer');
    root.noValidate = true;
    const options = composerOptions(registry);

    const sentence = el(this.doc, 'p', 'sc-sentence');
    const text = (t: string): Text => this.doc.createTextNode(t);
    sentence.append(
      this.word('kw', 'Keyword', options.keywords),
      text(' '),
      this.word('cond', 'Condition', options.conditions),
      text(', THE '),
      this.word('actor', 'Prop', options.props, bare),
      text(' SHALL '),
      this.word('act', 'Action', options.actions),
      text('.'),
    );


    // The sentence as it will be written in the spec: read by assistive technology as the result of the words, and kept for the tests.
    this.preview = el(this.doc, 'p', 'sc-preview');
    this.preview.setAttribute('aria-label', 'The rule that Insert adds');

    this.insert = el(this.doc, 'button', 'hk-ink sc-insert');
    this.insert.type = 'submit';
    this.insert.innerHTML = manicule();
    this.insert.append(el(this.doc, 'span', '', 'Insert'));
    const row = el(this.doc, 'div', 'sc-row');
    row.append(this.insert, el(this.doc, 'span', 'sc-hint', 'Tap a caret in a spec page to choose the line.'));

    this.limit = el(this.doc, 'p', 'sc-limit', LIMIT_TEXT);
    this.limit.hidden = true;

    const presets = el(this.doc, 'div', 'sc-presets');
    PRESETS.forEach((preset, i) => {
      const button = el(this.doc, 'button', 'sc-preset hk-sheet');
      button.type = 'button';
      button.dataset.preset = preset.id;
      button.dataset.tex = String([2, 4, 5][i % 3]);
      button.style.setProperty('--tilt', `${[-0.9, 0.7, -0.5][i % 3]}deg`);
      button.append(el(this.doc, 'span', 'sc-preset-tag', preset.tag), this.doc.createTextNode(previewText(presetState(preset), registry)));
      button.addEventListener('click', () => handlers.onPreset(preset));
      this.presetButtons.set(preset.id, button);
      presets.append(button);
    });

    const title = el(this.doc, 'h2', 'sc-card-title');
    title.append(el(this.doc, 'span', 'sc-quill'), 'Write a rule');
    title.querySelector('.sc-quill')!.innerHTML = UI_GLYPH.quill;
    root.append(
      title,
      sentence,
      this.preview,
      row,
      this.limit,
      el(this.doc, 'p', 'sc-presets-label', 'A preset writes itself on the card. Nothing is inserted until you press Insert.'),
      presets,
    );
    root.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.insert.disabled) handlers.onInsert();
    });
  }

  private word(field: Field, label: string, options: Option[], display?: (o: Option) => string): HTMLElement {
    const choice = new InkChoice(this.doc, {
      label,
      field,
      options,
      display,
      onChange: () => this.handlers.onChange(this.read()),
    });
    this.words.set(field, choice);
    return choice.element;
  }

  private read(): ComposerState {
    const value = (field: Field): string => this.words.get(field)!.value;
    // `at` is not a word of the sentence: the caret chosen in the book keeps it, and the app clamps it.
    return { actor: value('actor'), kw: value('kw') === 'IF' ? 'IF' : 'WHEN', cond: value('cond'), act: value('act'), at: this.at };
  }

  private at = 0;

  /** The ink word of a field, for the app's tests and for the tutorial to point at. */
  field(name: Field): InkChoice {
    return this.words.get(name)!;
  }

  insertButton(): HTMLButtonElement {
    return this.insert;
  }

  presetButton(id: string): HTMLButtonElement | undefined {
    return this.presetButtons.get(id);
  }

  update(state: ComposerState, rules: Rules): void {
    const safe = clampLine(state, rules);
    this.at = safe.at;
    this.words.get('actor')!.value = safe.actor;
    this.words.get('kw')!.value = safe.kw;
    this.words.get('cond')!.value = safe.cond;
    this.words.get('act')!.value = safe.act;
    // `always` makes the ubiquitous form, so the keyword has no meaning and is not written.
    const kw = this.words.get('kw')!;
    kw.disabled = safe.cond === 'always';
    kw.element.hidden = safe.cond === 'always';
    this.preview.textContent = previewText(safe, this.registry);
    const full = addedCount(rules) >= MAX_RULES;
    this.insert.disabled = full;
    this.limit.hidden = !full;
    for (const preset of PRESETS) this.presetButtons.get(preset.id)!.setAttribute('aria-pressed', String(matchesPreset(safe, preset)));
  }
}
