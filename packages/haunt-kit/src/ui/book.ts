import { h } from './dom';
import { bookModel } from './model';
import type { ActorModel, BookNote, BookView, LineRow } from './model';
import { installSpecBookStyles } from './styles';

export interface SpecBookHandlers {
  /** A slot was chosen: the actor id and the 0-based position the new line would take. */
  onSlot?: (actor: string, at: number) => void;
  /** The remove control of a line was chosen. */
  onRemove?: (lineId: number) => void;
  /** The pointer or focus entered (an actor id) or left (null) an actor's page. */
  onActorFocus?: (actor: string | null) => void;
}

/**
 * Pictures for the parts of a page that are words in the text book, as SVG markup (the tally as a function of the count). An app that gives
 * them gets icon buttons that keep their words as `aria-label` and `data-tip`; the tally keeps its count in an `aria-label`, `fired 3 times`.
 * Without them the book is the text book it always was.
 */
export interface BookGlyphs {
  slot?: string;
  /** Words written beside the slot picture (`insert here`). They are drawn only; the button keeps its `aria-label`. */
  slotText?: string;
  remove?: string;
  tally?: (count: number) => string;
}

/** A word of a rule that the pointer or the keyboard has come to: which word, on which actor's page and line. */
export interface TermRef {
  word: string;
  actor: string;
  lineId: number;
}

/**
 * Words of a rule that can be pointed at (`near`, `adjacent`). Each occurrence in a line is wrapped in a focusable `span.hk-term`
 * (the text of the line does not change), and `onTerm` is called with the word when the pointer or the focus comes to it, and with
 * `null` when it leaves. The book draws nothing for it: the app decides what a word reaches.
 */
export interface BookTerms {
  words: readonly string[];
  onTerm: (term: TermRef | null) => void;
}

export interface SpecBookOptions {
  glyphs?: BookGlyphs;
  terms?: BookTerms;
}

export interface SlotRef {
  actor: string;
  at: number;
}

const slotKey = (actor: string, at: number): string => `${actor}\u0000${at}`;

/** The delay between two lines when a finished run burns and gilds them one after the other, in seconds. */
const LINE_DELAY = 0.12;

/**
 * The spec book: every actor's lines as a page of numbered rules. It turns a `BookView` into DOM and
 * reports events. It parses, prints and evaluates nothing.
 *
 * While the actors and lines stay the same, `update` patches the existing elements, so that a running
 * animation (a burning line, a strike) does not restart.
 */
export class SpecBook {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private structure = '';
  private readonly lineEls = new Map<number, HTMLElement>();
  private readonly actorEls = new Map<string, HTMLElement>();
  private readonly slotEls = new Map<string, HTMLElement>();
  private hot: HTMLElement | null = null;
  private notesText = new Map<string, string>();

  constructor(
    root: HTMLElement,
    private readonly handlers: SpecBookHandlers = {},
    private readonly options: SpecBookOptions = {},
  ) {
    this.element = root;
    this.doc = root.ownerDocument;
    installSpecBookStyles(this.doc);
    root.classList.add('hk-book');
    root.addEventListener('click', this.onClick);
    if (options.terms) {
      for (const type of ['mouseover', 'focusin'] as const) root.addEventListener(type, this.onTermIn);
      for (const type of ['mouseout', 'focusout'] as const) root.addEventListener(type, this.onTermOut);
    }
  }

  update(view: BookView): void {
    const model = bookModel(view);
    const structure = JSON.stringify([
      view.slots === true,
      view.slotActors ?? null,
      view.removable === true,
      model.actors.map((a) => [a.id, a.subtitle !== undefined, a.rows.map((r) => (r.kind === 'line' ? r.id : `s${r.at}`))]),
    ]);
    if (structure !== this.structure) {
      this.rebuild(model.actors);
      this.structure = structure;
    }
    this.element.classList.toggle('hk-animate', view.animate === true);

    let order = 0;
    for (const actor of model.actors) {
      const page = this.actorEls.get(actor.id)!;
      page.style.setProperty('--hk-tension', String(actor.tension));
      page.querySelector('.hk-title')!.textContent = actor.title;
      page.querySelector('.hk-badge')!.textContent = actor.badge;
      const subtitle = page.querySelector('.hk-subtitle');
      if (subtitle) subtitle.textContent = actor.subtitle ?? '';
      this.patchNotes(actor, page);
      for (const row of actor.rows) {
        if (row.kind === 'line') this.patchLine(row, order++);
      }
    }
  }

  /** The element of one line, or `null`. Apps use it to draw a thread from the line. */
  lineElement(lineId: number): HTMLElement | null {
    return this.lineEls.get(lineId) ?? null;
  }

  actorElement(actorId: string): HTMLElement | null {
    return this.actorEls.get(actorId) ?? null;
  }

  slotElement(actor: string, at: number): HTMLElement | null {
    return this.slotEls.get(slotKey(actor, at)) ?? null;
  }

  /** The slot under a point in the window, or `null`. */
  slotAt(x: number, y: number): SlotRef | null {
    const hit = this.doc.elementFromPoint(x, y);
    const slot = hit?.closest<HTMLElement>('.hk-slot');
    if (!slot || !this.element.contains(slot)) return null;
    return { actor: slot.dataset.actor ?? '', at: Number(slot.dataset.at) };
  }

  /** Marks one slot as the drop target, or none. */
  setHotSlot(slot: SlotRef | null): void {
    const next = slot ? (this.slotEls.get(slotKey(slot.actor, slot.at)) ?? null) : null;
    if (next === this.hot) return;
    this.hot?.classList.remove('hk-hot');
    next?.classList.add('hk-hot');
    this.hot = next;
  }

  /** Outlines one actor's page, or none. Used when the pointer is over that actor somewhere else. */
  setActorHighlight(actorId: string | null): void {
    for (const [id, page] of this.actorEls) page.classList.toggle('hk-focus', id === actorId);
  }

  destroy(): void {
    this.element.removeEventListener('click', this.onClick);
    for (const type of ['mouseover', 'focusin'] as const) this.element.removeEventListener(type, this.onTermIn);
    for (const type of ['mouseout', 'focusout'] as const) this.element.removeEventListener(type, this.onTermOut);
    this.element.replaceChildren();
    this.element.classList.remove('hk-book', 'hk-animate');
    this.lineEls.clear();
    this.actorEls.clear();
    this.slotEls.clear();
    this.hot = null;
    this.structure = '';
  }

  private readonly onClick = (event: Event): void => {
    const target = event.target as Element | null;
    const slot = target?.closest<HTMLElement>('.hk-slot');
    if (slot && this.element.contains(slot)) {
      this.handlers.onSlot?.(slot.dataset.actor ?? '', Number(slot.dataset.at));
      return;
    }
    const remove = target?.closest<HTMLElement>('.hk-rm');
    if (remove && this.element.contains(remove)) this.handlers.onRemove?.(Number(remove.dataset.line));
  };

  private readonly onTermIn = (event: Event): void => {
    const term = (event.target as Element | null)?.closest<HTMLElement>('.hk-term');
    const line = term?.closest<HTMLElement>('[data-line]');
    if (!term || !line || !this.element.contains(term)) return;
    this.options.terms?.onTerm({ word: term.dataset.term ?? '', actor: line.dataset.actor ?? '', lineId: Number(line.dataset.line) });
  };

  private readonly onTermOut = (event: Event): void => {
    const term = (event.target as Element | null)?.closest<HTMLElement>('.hk-term');
    if (term && this.element.contains(term)) this.options.terms?.onTerm(null);
  };

  /** Sets the text of a line. With `terms`, each listed word becomes a focusable span; the text content is the same. */
  private setRuleText(item: HTMLElement, text: string): void {
    const terms = this.options.terms;
    if (!terms || terms.words.length === 0) return this.setText(item, '.hk-txt', text);
    const target = item.querySelector<HTMLElement>('.hk-txt')!;
    if (target.dataset.text === text) return;
    target.dataset.text = text;
    const pattern = new RegExp(`\\b(${terms.words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
    const parts: (string | HTMLElement)[] = [];
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      parts.push(text.slice(last, match.index));
      const span = h(this.doc, 'span', 'hk-term', match[0]);
      span.tabIndex = 0;
      span.dataset.term = match[0].toLowerCase();
      parts.push(span);
      last = match.index + match[0].length;
    }
    parts.push(text.slice(last));
    target.replaceChildren(...parts.filter((p) => p !== ''));
  }

  private rebuild(actors: ActorModel[]): void {
    this.lineEls.clear();
    this.actorEls.clear();
    this.slotEls.clear();
    this.notesText.clear();
    this.hot = null;
    const doc = this.doc;
    const pages = actors.map((actor) => {
      const page = h(doc, 'article', 'hk-spec');
      page.dataset.actor = actor.id;
      const head = h(doc, 'h3', 'hk-head');
      head.append(h(doc, 'span', 'hk-title'));
      if (actor.subtitle !== undefined) head.append(h(doc, 'span', 'hk-subtitle'));
      head.append(h(doc, 'span', 'hk-badge'));
      const list = h(doc, 'ol', 'hk-lines');
      for (const row of actor.rows) {
        const item = h(doc, 'li');
        if (row.kind === 'slot') {
          item.className = 'hk-slot-row';
          const glyph = this.options.glyphs?.slot;
          const button = h(doc, 'button', 'hk-slot', glyph ? '' : row.label);
          button.type = 'button';
          if (glyph) {
            button.insertAdjacentHTML('beforeend', glyph);
            const words = this.options.glyphs?.slotText;
            if (words) button.append(h(doc, 'span', 'hk-slot-text', words));
            button.setAttribute('aria-label', row.label);
            button.dataset.tip = row.label;
          }
          button.dataset.actor = row.actor;
          button.dataset.at = String(row.at);
          item.append(button);
          this.slotEls.set(slotKey(row.actor, row.at), button);
        } else {
          item.dataset.line = String(row.id);
          item.dataset.actor = row.actor;
          item.append(h(doc, 'span', 'hk-ln'), h(doc, 'span', 'hk-txt'), h(doc, 'span', 'hk-tally'), h(doc, 'span', 'hk-glyph'));
          item.querySelector('.hk-glyph')!.setAttribute('aria-hidden', 'true');
          item.append(h(doc, 'span', 'hk-sr'));
          if (row.removable) {
            const glyph = this.options.glyphs?.remove;
            const remove = h(doc, 'button', 'hk-rm', glyph ? '' : '\u00D7');
            remove.type = 'button';
            if (glyph) remove.insertAdjacentHTML('beforeend', glyph);
            remove.dataset.line = String(row.id);
            remove.dataset.actor = row.actor;
            item.append(remove);
          }
          this.lineEls.set(row.id, item);
        }
        list.append(item);
      }
      const notes = h(doc, 'ul', 'hk-notes');
      page.append(head, list, notes);
      page.addEventListener('mouseenter', () => this.handlers.onActorFocus?.(actor.id));
      page.addEventListener('mouseleave', () => this.handlers.onActorFocus?.(null));
      page.addEventListener('focusin', () => this.handlers.onActorFocus?.(actor.id));
      page.addEventListener('focusout', (e) => {
        if (!page.contains((e as FocusEvent).relatedTarget as Node | null)) this.handlers.onActorFocus?.(null);
      });
      this.actorEls.set(actor.id, page);
      return page;
    });
    this.element.replaceChildren(...pages);
  }

  private patchLine(row: LineRow, order: number): void {
    const item = this.lineEls.get(row.id)!;
    const className = row.classes.join(' ');
    if (item.className !== className) item.className = className;
    item.dataset.idx = String(row.index);
    item.dataset.mark = row.mark;
    item.style.setProperty('--hk-delay', `${(order * LINE_DELAY).toFixed(2)}s`);
    this.setText(item, '.hk-ln', String(row.number));
    this.setRuleText(item, row.text);
    const tally = this.options.glyphs?.tally;
    if (tally) this.patchTally(item, row.count, tally);
    else this.setText(item, '.hk-tally', row.tally);
    this.setText(item, '.hk-glyph', row.glyph);
    this.setText(item, '.hk-sr', row.mark === 'idle' ? '' : row.markLabel);
    this.patchFind(item, row.note);
    const remove = item.querySelector('.hk-rm');
    if (remove) {
      remove.setAttribute('aria-label', `Remove the card on line ${row.number}`);
      if (this.options.glyphs?.remove) (remove as HTMLElement).dataset.tip = `Remove the card on line ${row.number}`;
    }
  }

  /** The tally as a picture: drawn again only when the count changes, and named `fired 3 times`. */
  private patchTally(item: HTMLElement, count: number, draw: (count: number) => string): void {
    const target = item.querySelector<HTMLElement>('.hk-tally')!;
    if (target.dataset.count === String(count)) return;
    target.dataset.count = String(count);
    target.replaceChildren();
    if (count > 0) {
      target.insertAdjacentHTML('beforeend', draw(count));
      const words = `fired ${count} ${count === 1 ? 'time' : 'times'}`;
      target.setAttribute('role', 'img');
      target.setAttribute('aria-label', words);
      target.dataset.tip = words;
    } else {
      for (const name of ['role', 'aria-label', 'data-tip']) target.removeAttribute(name);
    }
  }

  /** The note under a line. The element exists only while the line has a note, so a book without notes has the DOM it always had. */
  private patchFind(item: HTMLElement, note: string): void {
    const found = item.querySelector<HTMLElement>('.hk-find');
    if (note === '') return void found?.remove();
    const target = found ?? item.appendChild(h(this.doc, 'span', 'hk-find'));
    if (target.textContent !== note) target.textContent = note;
  }

  private setText(item: HTMLElement, selector: string, text: string): void {
    const target = item.querySelector(selector)!;
    if (target.textContent !== text) target.textContent = text;
  }

  private patchNotes(actor: ActorModel, page: HTMLElement): void {
    const signature = JSON.stringify(actor.notes);
    if (this.notesText.get(actor.id) === signature) return;
    this.notesText.set(actor.id, signature);
    const list = page.querySelector('.hk-notes')!;
    list.replaceChildren(
      ...actor.notes.map((note: BookNote) => {
        const item = h(this.doc, 'li', `hk-note${note.tone ? ` hk-note-${note.tone}` : ''}`, note.text);
        return item;
      }),
    );
  }
}
