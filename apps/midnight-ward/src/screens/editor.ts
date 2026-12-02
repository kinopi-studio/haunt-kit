import { printRule } from 'haunt-kit';
import type { Mount, Screen, Services } from '../app';
import { InkChoice } from 'haunt-kit';
import { Analyst, OVER_LINE, countLine, overNote, verdictOf } from '../analysis';
import type { Analysis } from '../analysis';
import {
  CARD_SET,
  ITEM_TYPES,
  BLANK_OFFERS,
  LIMITS,
  PENS,
  TEMPLATES,
  addBlank,
  addCard,
  checkDrawing,
  countTiles,
  emptyDrawing,
  itemTotal,
  kindsOnBoard,
  normalize,
  paint,
  penChar,
  removeBlank,
  removeCard,
  resize,
  setItems,
  setTemplate,
} from '../drawing';
import type { Drawing, Kind, Pen } from '../drawing';
import type { Route } from '../route';
import { decodeDrawing, editHash, encodeDrawing, shareLink } from '../share';
import { createRegistry } from '../vocab';
import type { PlacedItem } from '../vocab';
import { appendNumbered, el, pageAction, piecesBadge, setIcon, soundButtons } from './dom';
import { brokenLinkNote } from './drawn';
import { GLYPH, tallyMarks } from './glyphs';
import type { GlyphName } from './glyphs';
import { ICONS, ITEM_LABEL } from './icons';

/** How long the editor waits after the last change before it asks the solver (E3.1). */
export const DEBOUNCE_MS = 250;

/** How long a whisper stays: what a tool refused, or that the link was copied. */
const WHISPER_MS = 4000;

const PEN_NAME: Record<Pen, string> = { wall: 'Wall', floor: 'Floor', bed: 'Bed', window: 'Window', candle: 'Lit candle', wisp: 'Wisp', shade: 'Shade', snuffer: 'Snuffer' };
const PEN_GLYPH: Record<Pen, GlyphName> = { wall: 'wall', floor: 'floor', bed: 'bed', window: 'window', candle: 'candle', wisp: 'wisp', shade: 'shade', snuffer: 'snuffer' };

/** What a tile holds, in words, for its accessible name. */
const TILE_WORD: Record<string, string> = { '.': 'floor', '#': 'wall', B: 'her bed', W: 'the window', c: 'a lit candle', w: 'a wisp', s: 'a shade', n: 'a snuffer' };
/** The picture on a tile, by its character. */
const TILE_GLYPH: Record<string, GlyphName> = { '#': 'wall', B: 'bed', W: 'window', c: 'candle', w: 'wisp', s: 'shade', n: 'snuffer' };

const KIND_TITLE: Record<Kind, [string, string]> = { girl: ['The girl', 'The girl'], wisp: ['The wisp', 'The wisps'], shade: ['The shade', 'The shades'], snuffer: ['The snuffer', 'The snuffers'] };

const plural = (n: number, word: string): string => (n === 0 ? `no ${word}s` : n === 1 ? `1 ${word}` : `${n} ${word}s`);

/** The screen `Draw a night`: a room to draw, the solver's count beside it, the pieces to choose, and `Play it` and `Share`. */
class EditorScreen implements Screen {
  private readonly doc: Document;
  private readonly registry = createRegistry();
  private readonly analyst = new Analyst();
  private drawing: Drawing = emptyDrawing(8);
  private pen: Pen = 'wall';
  private analysis: Analysis = { kind: 'incomplete', need: '' };
  private pending = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private whisperTimer: ReturnType<typeof setTimeout> | null = null;
  private cursor = { x: 4, y: 3 };
  /** A stroke of the mouse over the room: the pen it paints with, and whether it paints a piece or takes one away. */
  private stroke: { erase: boolean } | null = null;
  private skipClick = false;
  private address = '';
  private readonly cleanups: (() => void)[] = [];

  private readonly els = {
    page: null as unknown as HTMLElement,
    grid: null as unknown as HTMLElement,
    plan: null as unknown as HTMLElement,
    pens: [] as HTMLButtonElement[],
    taller: null as unknown as HTMLButtonElement,
    shorter: null as unknown as HTMLButtonElement,
    clear: null as unknown as HTMLButtonElement,
    whisper: null as unknown as HTMLElement,
    live: null as unknown as HTMLElement,
    ledger: null as unknown as HTMLElement,
    count: null as unknown as HTMLElement,
    note: null as unknown as HTMLElement,
    fewest: null as unknown as HTMLElement,
    targets: null as unknown as HTMLElement,
    summary: null as unknown as HTMLElement,
    play: null as unknown as HTMLButtonElement,
    share: null as unknown as HTMLButtonElement,
    link: null as unknown as HTMLElement,
    linkField: null as unknown as HTMLInputElement,
    linkNote: null as unknown as HTMLElement,
    pieces: null as unknown as HTMLElement,
  };

  constructor(
    private readonly root: HTMLElement,
    private readonly services: Services,
    private readonly go: (route: Route) => void,
    route: Route,
  ) {
    this.doc = root.ownerDocument;
    services.sfx.scene('planning');
    this.build();
    let first = '';
    if (route.screen === 'draw' && route.code !== undefined) {
      const decoded = decodeDrawing(route.code);
      if (decoded.ok) {
        this.drawing = decoded.drawing;
        this.address = route.code;
      } else first = brokenLinkNote(decoded.reason);
    }
    this.renderRoom(true);
    this.renderPens();
    this.renderPieces();
    // A drawing that comes with the link is counted at once: the player has done nothing to wait for.
    this.settle();
    if (first) this.say(first, true);
  }

  destroy(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.whisperTimer) clearTimeout(this.whisperTimer);
    for (const stop of this.cleanups.splice(0)) stop();
    this.analyst.stop();
  }

  // ---- the page ----

  private build(): void {
    const { doc, els } = this;
    const page = el(doc, 'main', 'draw');
    els.page = page;

    const bar = el(doc, 'header', 'bar');
    const back = setIcon(el(doc, 'a', 'ink back'), GLYPH.back, 'Back to the nights', 'down start');
    back.setAttribute('href', '#/nights');
    const heading = el(doc, 'div', 'heading');
    heading.append(el(doc, 'span', 'numeral', 'Draw a night'), el(doc, 'span', 'concept', 'A room, a few ghosts, and what the solver makes of them'));
    const mute = soundButtons(doc, this.services);
    this.cleanups.push(mute.destroy);
    const tools = el(doc, 'div', 'bar-tools');
    tools.append(...mute.buttons);
    bar.append(back, heading, tools);

    // The room: the controls of its size, the plan, and what the pens refused.
    const room = el(doc, 'section', 'draw-room');
    room.setAttribute('aria-label', 'The room');
    const head = el(doc, 'div', 'draw-room-head');
    const mk = (id: string, glyph: string, name: string, onClick: () => void): HTMLButtonElement => {
      const b = setIcon(el(doc, 'button', 'ink'), glyph, name, 'down');
      b.type = 'button';
      b.id = id;
      b.addEventListener('click', onClick);
      return b;
    };
    els.shorter = mk('shorter', GLYPH.shorter, 'Shorter room', () => this.setHeight(this.drawing.rows.length - 1));
    els.taller = mk('taller', GLYPH.taller, 'Taller room', () => this.setHeight(this.drawing.rows.length + 1));
    els.clear = mk('clear-room', GLYPH.eraser, 'Clear the room', () => this.clearRoom());
    head.append(els.shorter, els.taller, els.clear);
    const scroll = el(doc, 'div', 'room-scroll');
    const plan = el(doc, 'div', 'room-plan');
    const grid = el(doc, 'div', 'room-grid');
    grid.setAttribute('role', 'group');
    grid.addEventListener('keydown', (e) => this.onKey(e));
    grid.addEventListener('pointerup', () => {
      this.endStroke();
      // The click that follows a mouse stroke has been skipped, or never came (the button was let go over another tile).
      setTimeout(() => {
        this.skipClick = false;
      }, 0);
    });
    grid.addEventListener('pointerleave', () => this.endStroke());
    plan.append(grid);
    scroll.append(plan);
    els.plan = plan;
    els.grid = grid;
    const whisper = el(doc, 'p', 'draw-whisper');
    els.whisper = whisper;
    room.append(head, scroll, whisper);

    // The count, the verdict and the two actions: a ledger entry.
    const side = el(doc, 'div', 'draw-side');
    const ledger = el(doc, 'section', 'draw-ledger');
    ledger.setAttribute('aria-label', 'The count');
    els.ledger = ledger;
    els.count = el(doc, 'p', 'draw-count');
    els.note = el(doc, 'p', 'draw-note');
    els.fewest = el(doc, 'div', 'draw-fewest');
    els.targets = el(doc, 'ul', 'draw-targets');
    els.summary = el(doc, 'p', 'draw-summary');
    const actions = el(doc, 'div', 'draw-actions');
    const share = setIcon(el(doc, 'button', 'ink'), GLYPH.share, 'Share', 'down start');
    share.type = 'button';
    share.id = 'share';
    share.addEventListener('click', () => this.share());
    const play = pageAction(doc, 'button', 'Play it', 'big');
    play.id = 'play-it';
    play.addEventListener('click', () => this.play());
    els.play = play;
    els.share = share;
    actions.append(share, play);
    const link = el(doc, 'div', 'draw-link slip');
    link.hidden = true;
    const field = el(doc, 'input', 'draw-link-field');
    field.type = 'text';
    field.readOnly = true;
    field.setAttribute('aria-label', 'Link to this night');
    field.addEventListener('focus', () => field.select());
    const linkNote = el(doc, 'p', 'draw-link-note');
    link.append(field, linkNote);
    els.link = link;
    els.linkField = field;
    els.linkNote = linkNote;
    ledger.append(els.count, els.note, els.fewest, els.targets, els.summary, actions, link);

    const pieces = el(doc, 'section', 'draw-pieces');
    pieces.setAttribute('aria-label', 'The pieces');
    els.pieces = pieces;
    side.append(ledger, pieces);

    // The tools: the sticky dock.
    const dock = el(doc, 'div', 'dock draw-dock');
    const inner = el(doc, 'div', 'dock-inner pens');
    inner.setAttribute('role', 'group');
    inner.setAttribute('aria-label', 'Drawing tools');
    PENS.forEach((pen, i) => {
      // The captions of the last tools line up with their right edge, so that none reaches past the window.
      const b = setIcon(el(doc, 'button', 'tool pen'), GLYPH[PEN_GLYPH[pen]], PEN_NAME[pen], i >= PENS.length - 2 ? 'end' : i < 2 ? 'start' : '');
      b.type = 'button';
      b.dataset.pen = pen;
      b.addEventListener('click', () => this.choosePen(pen));
      els.pens.push(b);
      inner.append(b);
    });
    dock.append(inner);

    const live = el(doc, 'p', 'sr-only');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    els.live = live;

    page.append(bar, room, side, dock, live);
    this.root.append(page);
  }

  // ---- the room ----

  private rebuildTiles(): void {
    const { grid } = this.els;
    const h = this.drawing.rows.length;
    grid.replaceChildren();
    grid.style.setProperty('--rows', String(h - 2));
    grid.setAttribute('aria-label', `The room, ${LIMITS.width - 2} tiles wide and ${h - 2} tall`);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < LIMITS.width - 1; x++) {
        const tile = el(this.doc, 'button', 'tile');
        tile.type = 'button';
        tile.dataset.x = String(x);
        tile.dataset.y = String(y);
        tile.addEventListener('click', () => {
          if (this.skipClick) {
            this.skipClick = false;
            return;
          }
          this.cursor = { x, y };
          this.useTool(x, y, false);
        });
        tile.addEventListener('pointerdown', (e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          this.cursor = { x, y };
          this.skipClick = true;
          this.beginStroke(x, y);
        });
        tile.addEventListener('pointerenter', (e) => {
          if (this.stroke && (e.buttons & 1) === 1) this.continueStroke(x, y);
        });
        tile.addEventListener('focus', () => {
          this.cursor = { x, y };
          this.syncCursor();
        });
        grid.append(tile);
      }
    }
  }

  private tileAt(x: number, y: number): HTMLButtonElement | null {
    return this.els.grid.querySelector<HTMLButtonElement>(`.tile[data-x="${x}"][data-y="${y}"]`);
  }

  private renderRoom(rebuild = false): void {
    const h = this.drawing.rows.length;
    if (rebuild || this.els.grid.children.length !== (LIMITS.width - 2) * (h - 2)) this.rebuildTiles();
    this.cursor = { x: Math.min(this.cursor.x, LIMITS.width - 2), y: Math.min(this.cursor.y, h - 2) };
    for (const tile of this.els.grid.querySelectorAll<HTMLButtonElement>('.tile')) {
      const x = Number(tile.dataset.x);
      const y = Number(tile.dataset.y);
      const ch = this.drawing.rows[y]![x]!;
      if (tile.dataset.tile !== ch) {
        tile.dataset.tile = ch;
        const glyph = TILE_GLYPH[ch];
        tile.innerHTML = glyph ? GLYPH[glyph] : '';
        tile.setAttribute('aria-label', `Column ${x}, row ${y}, ${TILE_WORD[ch]}`);
      }
    }
    this.syncCursor();
    const { els } = this;
    els.shorter.disabled = h <= LIMITS.minHeight;
    els.taller.disabled = h >= LIMITS.maxHeight;
    els.clear.disabled = this.drawing.rows.slice(1, -1).every((r) => r === '#.......#');
  }

  /** One tab stop for the whole room: the tile under the cursor. */
  private syncCursor(): void {
    for (const tile of this.els.grid.querySelectorAll<HTMLButtonElement>('.tile')) {
      tile.tabIndex = Number(tile.dataset.x) === this.cursor.x && Number(tile.dataset.y) === this.cursor.y ? 0 : -1;
    }
  }

  private onKey(e: KeyboardEvent): void {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const h = this.drawing.rows.length;
    let { x, y } = this.cursor;
    const d = step[e.key];
    if (d) {
      x += d[0];
      y += d[1];
    } else if (e.key === 'Home') x = 1;
    else if (e.key === 'End') x = LIMITS.width - 2;
    else return;
    e.preventDefault();
    x = Math.max(1, Math.min(LIMITS.width - 2, x));
    y = Math.max(1, Math.min(h - 2, y));
    this.cursor = { x, y };
    this.syncCursor();
    this.tileAt(x, y)?.focus();
  }

  // ---- tools ----

  private choosePen(pen: Pen): void {
    this.pen = pen;
    this.renderPens();
    this.announce(`${PEN_NAME[pen]} in hand.`);
  }

  private renderPens(): void {
    for (const b of this.els.pens) b.setAttribute('aria-pressed', String(b.dataset.pen === this.pen));
  }

  /**
   * The pen on a tile. A pen put on the piece it draws takes it away again, so that one tool both puts and removes; the floor pen only
   * clears. `stroke` is true while the mouse is held down over walls: it keeps the mode of the first tile.
   */
  private useTool(x: number, y: number, stroke: boolean): void {
    const here = this.drawing.rows[y]![x]!;
    const pen: Pen = !stroke && here === penChar(this.pen) && this.pen !== 'floor' ? 'floor' : this.pen;
    this.apply(x, y, pen);
  }

  private apply(x: number, y: number, pen: Pen): void {
    const result = paint(this.drawing, x, y, pen);
    if ('refused' in result) {
      this.say(result.refused);
      return;
    }
    if (result.drawing === this.drawing) return;
    this.drawing = result.drawing;
    if (pen !== 'floor' && pen !== 'wall') this.services.sfx.place();
    this.changed();
  }

  private beginStroke(x: number, y: number): void {
    if (this.pen !== 'wall' && this.pen !== 'floor') {
      this.useTool(x, y, false);
      return;
    }
    const erase = this.pen === 'wall' && this.drawing.rows[y]![x] === '#';
    this.stroke = { erase };
    this.apply(x, y, erase || this.pen === 'floor' ? 'floor' : 'wall');
  }

  private continueStroke(x: number, y: number): void {
    if (!this.stroke) return;
    this.apply(x, y, this.stroke.erase || this.pen === 'floor' ? 'floor' : 'wall');
  }

  private endStroke(): void {
    this.stroke = null;
  }

  private setHeight(h: number): void {
    const next = resize(this.drawing, h);
    if (next.rows.length === this.drawing.rows.length) return;
    this.drawing = next;
    this.changed();
  }

  private clearRoom(): void {
    this.drawing = normalize({ ...this.drawing, rows: emptyDrawing(this.drawing.rows.length).rows });
    this.say('The room is bare again.');
    this.changed();
  }

  // ---- what changed: draw at once, count after a pause ----

  private changed(): void {
    this.renderRoom();
    this.renderPieces();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const problems = checkDrawing(this.drawing);
    if (problems.length > 0) {
      // Nothing to count: say what is missing now, run no solver.
      this.pending = false;
      this.analysis = this.analyst.run(this.drawing);
      this.renderLedger();
      return;
    }
    this.pending = true;
    this.renderLedger();
    this.timer = setTimeout(() => this.settle(), DEBOUNCE_MS);
  }

  /** Asks the solver (through `Analyst`) and shows the answer. */
  private settle(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending = false;
    this.analysis = this.analyst.run(this.drawing);
    if (this.analysis.kind === 'counted') this.commit(this.analysis.code);
    else if (this.analysis.kind === 'over') this.commit(encodeDrawing(this.drawing));
    this.renderLedger();
    const a = this.analysis;
    if (a.kind === 'counted') this.announce(`${countLine(a)}. ${verdictOf(a).summary}`);
    else if (a.kind === 'over') this.announce(`${OVER_LINE}.`);
  }

  /**
   * Writes the drawing into the address bar, so that a reload keeps it. The hash replaces the entry of the page (the back button does not
   * walk through every change). The router hears the change and asks `adopt` whether this screen made it.
   */
  private commit(code: string): void {
    if (code === this.address) return;
    this.address = code;
    try {
      this.doc.defaultView?.location.replace(editHash(code));
    } catch {
      /* the address stays as it was */
    }
  }

  /** The hash that this screen wrote is not a new page. */
  adopt(route: Route): boolean {
    return route.screen === 'draw' && route.code === this.address;
  }

  private renderLedger(): void {
    const { els } = this;
    const a = this.analysis;
    const complete = checkDrawing(this.drawing).length === 0;
    els.ledger.dataset.state = this.pending ? 'pending' : a.kind;
    els.ledger.setAttribute('aria-busy', String(this.pending));
    els.count.replaceChildren();
    els.count.className = `draw-count${this.pending && complete ? ' waiting' : ''}`;
    els.note.textContent = '';
    els.fewest.replaceChildren();
    els.targets.replaceChildren();
    els.summary.textContent = '';
    if (!complete) {
      els.count.textContent = a.kind === 'incomplete' ? a.need : '';
    } else if (this.pending) {
      els.count.textContent = 'Counting the setups';
    } else if (a.kind === 'over') {
      els.count.textContent = OVER_LINE;
      els.note.textContent = overNote(a.cap);
    } else if (a.kind === 'counted') {
      appendNumbered(els.count, countLine(a));
      if (a.minimum > 0) els.fewest.append(piecesBadge(this.doc, a.minimum, 'pieces'));
      const verdict = verdictOf(a);
      for (const line of verdict.lines) {
        const li = el(this.doc, 'li', `target ${line.ok ? 'holds' : 'missed'}`);
        li.dataset.target = line.id;
        // A target that holds is an ink tick, one that is missed an open dashed ring: the shape says it, and so do the words.
        const mark = el(this.doc, 'span', 'target-mark');
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', line.ok ? 'holds' : 'missed');
        mark.innerHTML = line.ok ? GLYPH.tick : '';
        li.append(mark, el(this.doc, 'span', 'target-text', line.text));
        els.targets.append(li);
      }
      els.summary.textContent = verdict.summary;
    }
    els.play.disabled = this.pending || a.kind !== 'counted' || !complete;
    els.share.disabled = !complete;
  }

  // ---- the pieces ----

  private renderPieces(): void {
    const { doc, els } = this;
    const active = doc.activeElement instanceof HTMLElement ? doc.activeElement.dataset.key : undefined;
    const d = this.drawing;
    const root = els.pieces;
    root.replaceChildren();

    // The pages: one for the girl and one for each kind of ghost in the room.
    const pages = el(doc, 'div', 'draw-group');
    pages.append(el(doc, 'h3', '', 'Spec pages'));
    const inside = { rows: d.rows.slice(1, -1) };
    const kinds: Kind[] = ['girl', ...kindsOnBoard(inside)];
    for (const kind of kinds) {
      const count = kind === 'girl' ? 1 : countTiles(inside.rows, { wisp: 'w', shade: 's', snuffer: 'n' }[kind]);
      const row = el(doc, 'div', 'page-pick');
      row.dataset.kind = kind;
      const label = el(doc, 'label', 'page-kind', KIND_TITLE[kind][count > 1 ? 1 : 0]);
      // The template of a page is chosen from an ink word that opens a slip of the choices, a listbox made of paper (parchment-everywhere PE6.1: no native select).
      const title = KIND_TITLE[kind][count > 1 ? 1 : 0];
      const choice = new InkChoice(doc, {
        label: `${title} spec page`,
        field: 'page',
        options: TEMPLATES[kind].map((t, i) => ({ value: String(i), label: t.name })),
        value: String(d.templates[kind]),
        onChange: (value) => {
          this.drawing = setTemplate(this.drawing, kind, Number(value));
          this.changed();
        },
      });
      choice.button.dataset.key = `page-${kind}`;
      choice.button.dataset.kind = kind;
      choice.button.classList.add('page-select');
      label.append(choice.element);
      const template = TEMPLATES[kind][d.templates[kind]]!;
      const lines = el(doc, 'ul', 'page-lines');
      for (const line of template.lines) lines.append(el(doc, 'li', '', line));
      row.append(label, lines);
      const notes: string[] = [];
      if (count > 1) notes.push(`All ${KIND_TITLE[kind][1].slice(4)} read this page.`);
      if (kind === 'girl' && d.templates.girl === 1 && countTiles(inside.rows, 'W') === 0) notes.push('Draw the window she walks to.');
      if (notes.length > 0) row.append(el(doc, 'p', 'page-note', notes.join(' ')));
      pages.append(row);
    }
    if (kinds.length === 1) pages.append(el(doc, 'p', 'page-note', 'Place a ghost in the room to choose its page.'));
    root.append(pages);

    // The items: how many of each the player gets.
    const items = el(doc, 'div', 'draw-group');
    items.append(el(doc, 'h3', '', 'Items'));
    for (const type of ITEM_TYPES) items.append(this.itemRow(type));
    root.append(items);

    // The cards.
    const cards = el(doc, 'div', 'draw-group');
    cards.append(el(doc, 'h3', '', 'Cards'));
    CARD_SET.forEach((rule, index) => {
      const n = d.cards.filter((c) => c === index).length;
      const text = printRule('ghost', rule, this.registry);
      const row = el(doc, 'div', 'draw-card-row');
      const card = el(doc, 'button', 'card');
      card.type = 'button';
      card.dataset.card = String(index);
      card.dataset.key = `card-${index}`;
      card.setAttribute('aria-roledescription', 'card');
      card.setAttribute('aria-label', `Give the card ${text}`);
      card.setAttribute('aria-pressed', String(n > 0));
      card.disabled = d.cards.length + (d.blanks?.length ?? 0) >= LIMITS.cards;
      card.append(el(doc, 'span', 'sentence', text));
      if (n > 0) {
        const tally = el(doc, 'span', 'tag');
        tally.innerHTML = tallyMarks(n);
        card.append(tally);
      }
      card.addEventListener('click', () => {
        this.drawing = addCard(this.drawing, index);
        this.services.sfx.pickCard();
        this.changed();
      });
      const less = setIcon(el(doc, 'button', 'ink step'), GLYPH.less, `Take away the card ${text}`, 'down end');
      less.type = 'button';
      less.dataset.key = `card-less-${index}`;
      less.disabled = n === 0;
      less.addEventListener('click', () => {
        this.drawing = removeCard(this.drawing, index);
        this.changed();
      });
      row.append(card, less);
      cards.append(row);
    });
    // The blank cards: a card the player writes. Each offer is a small slip with the words it gives, and a tally of how many of it the night gets.
    BLANK_OFFERS.forEach((offer, index) => {
      const n = (d.blanks ?? []).filter((b) => b === index).length;
      const text = `A blank card for ${offer.name}`;
      const row = el(doc, 'div', 'draw-blank-row');
      const card = el(doc, 'button', 'card blank-offer');
      card.type = 'button';
      card.dataset.blank = String(index);
      card.dataset.key = `blank-${index}`;
      card.setAttribute('aria-roledescription', 'blank card');
      card.setAttribute('aria-label', `Give ${text.charAt(0).toLowerCase()}${text.slice(1)}`);
      card.setAttribute('aria-pressed', String(n > 0));
      card.disabled = (d.blanks ?? []).length >= LIMITS.blanks || d.cards.length + (d.blanks ?? []).length >= LIMITS.cards;
      card.append(el(doc, 'span', 'sentence', text));
      if (n > 0) {
        const tally = el(doc, 'span', 'tag');
        tally.innerHTML = tallyMarks(n);
        card.append(tally);
      }
      card.addEventListener('click', () => {
        this.drawing = addBlank(this.drawing, index);
        this.services.sfx.pickCard();
        this.changed();
      });
      const less = setIcon(el(doc, 'button', 'ink step'), GLYPH.less, `Take away ${text.charAt(0).toLowerCase()}${text.slice(1)}`, 'down end');
      less.type = 'button';
      less.dataset.key = `blank-less-${index}`;
      less.disabled = n === 0;
      less.addEventListener('click', () => {
        this.drawing = removeBlank(this.drawing, index);
        this.changed();
      });
      row.append(card, less);
      cards.append(row);
    });
    root.append(cards);

    if (active) root.querySelector<HTMLElement>(`[data-key="${active}"]`)?.focus({ preventScroll: true });
  }

  private itemRow(type: PlacedItem): HTMLElement {
    const { doc } = this;
    const n = this.drawing.items[type];
    const label = (ITEM_LABEL[type] ?? type).toLowerCase();
    const row = el(doc, 'div', 'draw-item');
    row.dataset.item = type;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', plural(n, label));
    const icon = el(doc, 'span', 'item-icon');
    icon.dataset.tip = ITEM_LABEL[type] ?? type;
    icon.dataset.tipPos = 'down start';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = ICONS[type] ?? '';
    const tally = el(doc, 'span', 'item-tally');
    tally.setAttribute('aria-hidden', 'true');
    tally.innerHTML = tallyMarks(n);
    const step = (by: number, glyph: string, name: string): HTMLButtonElement => {
      const b = setIcon(el(doc, 'button', 'ink step'), glyph, name, 'down end');
      b.type = 'button';
      b.dataset.key = `item-${type}-${by > 0 ? 'more' : 'less'}`;
      b.addEventListener('click', () => {
        this.drawing = setItems(this.drawing, type, this.drawing.items[type] + by);
        this.changed();
      });
      return b;
    };
    const less = step(-1, GLYPH.minus, `Remove one ${label}`);
    const more = step(1, GLYPH.plus, `Add one ${label}`);
    less.disabled = n <= 0;
    more.disabled = n >= LIMITS.perItem || itemTotal(this.drawing.items) >= LIMITS.items;
    row.append(icon, tally, less, more);
    return row;
  }

  // ---- play and share ----

  private play(): void {
    const a = this.analysis;
    if (this.pending || a.kind !== 'counted') return;
    this.go({ screen: 'drawn', code: a.code });
  }

  private share(): void {
    if (checkDrawing(this.drawing).length > 0) return;
    const code = encodeDrawing(this.drawing);
    this.commit(code);
    const win = this.doc.defaultView;
    const link = shareLink(code, win?.location.href ?? '');
    this.els.linkField.value = link;
    this.els.link.hidden = false;
    this.els.linkField.focus({ preventScroll: true });
    this.els.linkField.select();
    const clipboard = win?.navigator?.clipboard;
    const done = (copied: boolean): void => {
      const msg = copied ? 'Link copied.' : 'The link is in the field: select it and copy.';
      this.els.linkNote.textContent = copied ? 'Copied to clipboard.' : 'Select the link above and copy.';
      this.say(msg, true);
    };
    if (clipboard?.writeText) clipboard.writeText(link).then(() => done(true), () => done(false));
    else done(false);
  }

  // ---- words ----

  private announce(text: string): void {
    this.els.live.textContent = '';
    this.els.live.textContent = text;
  }

  private say(text: string, announceToo = true): void {
    this.els.whisper.textContent = text;
    if (announceToo) this.announce(text);
    if (this.whisperTimer) clearTimeout(this.whisperTimer);
    this.whisperTimer = setTimeout(() => {
      this.els.whisper.textContent = '';
    }, WHISPER_MS);
  }
}

export const mountEditor: Mount = (root, services, go, route) => new EditorScreen(root, services, go, route);
