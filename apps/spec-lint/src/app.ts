import { SpecBook, UI_GLYPH } from 'haunt-kit';
import { analyse } from './lint';
import { SAMPLE } from './sample';
import { pageView } from './view';

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * The page: a text area with a requirements.md in it, and next to it the kit's spec book with the criteria grouped by requirement and
 * system and the findings under the lines they are about. It lints on every keystroke, in the browser, with the same code the command
 * line runs. It sends nothing anywhere and keeps nothing.
 */
export class SpecLintApp {
  readonly element: HTMLElement;
  private readonly source: HTMLTextAreaElement;
  private readonly summary: HTMLElement;
  private readonly glyph: HTMLElement;
  private readonly sentence: HTMLElement;
  private readonly book: SpecBook;

  constructor(
    private readonly root: HTMLElement,
    initial: string = SAMPLE,
  ) {
    const doc = root.ownerDocument;
    this.element = el(doc, 'div', 'sl-app hk-paper');

    const top = el(doc, 'header', 'sl-top');
    const links = el(doc, 'nav', 'sl-links');
    links.setAttribute('aria-label', 'The other Haunt Kit apps');
    for (const [name, href] of [['Midnight Ward', '../midnight-ward/'], ['Scare Cue', '../scare-cue/']] as const) {
      const link = el(doc, 'a', 'hk-ink', name);
      link.href = href;
      links.append(link);
    }
    top.append(el(doc, 'h1', '', 'Spec Lint'), el(doc, 'span', 'sl-tag', 'a Haunt Kit tool for any Kiro requirements.md'), links);
    const lede = el(
      doc,
      'p',
      'sl-lede',
      'A ghost reads its spec from the top, and the first true line wins. Paste a requirements file and see which criterion can never take effect, which two say opposite things, and which trigger is empty or repeated.',
    );

    const work = el(doc, 'div', 'sl-work');
    const left = el(doc, 'section', 'sl-left');
    const label = el(doc, 'label', 'sl-label', 'Your requirements.md');
    label.htmlFor = 'sl-source';
    // The sheet is a leaf of vellum on the desk; the text area on it has no box of its own.
    const sheet = el(doc, 'div', 'sl-sheet hk-leaf');
    sheet.dataset.tex = '2';
    this.source = el(doc, 'textarea', 'sl-source');
    this.source.id = 'sl-source';
    this.source.spellcheck = false;
    this.source.setAttribute('autocomplete', 'off');
    this.source.value = initial;
    const tools = el(doc, 'div', 'sl-tools');
    const sample = el(doc, 'button', 'hk-ink', 'Load the sample');
    sample.type = 'button';
    sample.dataset.action = 'sample';
    const clear = el(doc, 'button', 'hk-ink', 'Clear');
    clear.type = 'button';
    clear.dataset.action = 'clear';
    tools.append(sample, clear, el(doc, 'span', 'sl-private', 'Nothing leaves this page.'));
    sheet.append(this.source);
    left.append(label, sheet, tools);

    const right = el(doc, 'section', 'sl-right');
    // The summary is one line of a ledger: drypoint under it, a margin line, the engraved mark of the worst finding and the sentence.
    const ledger = el(doc, 'div', 'sl-ledger hk-sheet hk-ledger');
    ledger.dataset.tex = '3';
    this.summary = el(doc, 'p', 'sl-summary');
    this.summary.setAttribute('aria-live', 'polite');
    this.glyph = el(doc, 'span', 'sl-glyph');
    this.glyph.setAttribute('aria-hidden', 'true');
    this.sentence = el(doc, 'span', 'sl-sentence');
    this.summary.append(this.glyph, this.sentence);
    ledger.append(this.summary);
    // The legend uses the engraved marks of the book; the text mark of each stays in the words for assistive technology.
    const key = el(doc, 'p', 'sl-key');
    for (const [glyph, icon, words] of [['\u25D0', UI_GLYPH.half, 'never takes effect'], ['\u2717', UI_GLYPH.close, 'contradicts a line, or is written wrongly'], ['\u2713', UI_GLYPH.tick, 'no finding']] as const) {
      const item = el(doc, 'span', 'sl-key-item');
      const mark = el(doc, 'span', 'sl-key-mark');
      mark.innerHTML = icon;
      item.append(mark, el(doc, 'span', 'hk-sr', `${glyph} `), words);
      key.append(item);
    }
    const bookRoot = el(doc, 'div', 'sl-book');
    bookRoot.classList.add('hk-wash');
    bookRoot.tabIndex = 0;
    bookRoot.setAttribute('role', 'region');
    bookRoot.setAttribute('aria-label', 'The criteria, with what was found');
    right.append(ledger, key, bookRoot);
    work.append(left, right);

    this.element.append(top, lede, work);
    root.replaceChildren(this.element);
    this.book = new SpecBook(bookRoot);

    this.source.addEventListener('input', () => this.render());
    sample.addEventListener('click', () => this.set(SAMPLE));
    clear.addEventListener('click', () => this.set(''));
    this.render();
  }

  /** The text in the text area. */
  get text(): string {
    return this.source.value;
  }

  set(text: string): void {
    this.source.value = text;
    this.render();
    this.source.focus();
  }

  render(): void {
    const text = this.source.value;
    const { reading, report } = analyse(text);
    const view = pageView(text, reading, report);
    this.book.update(view.book);
    const icon = view.summaryGlyph === '✗' ? UI_GLYPH.close : view.summaryGlyph === '◐' ? UI_GLYPH.half : UI_GLYPH.tick;
    this.glyph.innerHTML = `${icon}<span class="hk-sr">${view.summaryGlyph}</span>`;
    this.sentence.textContent = report.summary.replace(/\b(repeated|empty|vague|lowercase|missing)-(trigger|keyword|system|id)\b/g, '$1 $2');
    this.summary.dataset.state = view.summaryGlyph === '✗' ? 'bad' : view.summaryGlyph === '◐' ? 'warn' : 'good';
  }

  destroy(): void {
    this.book.destroy();
    this.root.replaceChildren();
  }
}

export function mountApp(root: HTMLElement): SpecLintApp {
  return new SpecLintApp(root);
}
