import { ReplayBar, SpecBook, bookState, printRule } from 'haunt-kit';
import type { BookView, Registry, ReplayAction, ReplayState, TermRef, World } from 'haunt-kit';
import type { FxApi, Mount, Screen, Services } from '../app';
import { coachStep, hasCoach } from '../coach';
import { GOAL, JOURNAL, levelInfo, makeNames, nightTitle, playLesson } from '../content';
import type { Names } from '../content';
import { glowTiles } from '../glow';
import { INK_GUIDE, cardsStep, guideStep, hasGuide, inkStep } from '../guide';
import type { GuideAim, GuideSpot } from '../guide';
import { chooseWord, partsOf, pieces, slipOf } from '../forge';
import type { Part } from '../forge';
import { footprints, trailLimit } from '../intent';
import type { Trail } from '../intent';
import { buildWorld } from '../levels';
import type { LevelDef } from '../levels';
import { runNight } from '../night';
import type { NightRun } from '../night';
import { THREAD_MS } from '../render/fx';
import {
  blankCount,
  cardCount,
  floorTiles,
  freshPlan,
  insertCard,
  isFreeTile,
  itemTypes,
  levelActors,
  pieceAt,
  placeItem,
  remaining,
  removeCard,
  takeItem,
  toInserts,
  toPlacement,
  usedCards,
} from '../plan';
import type { Plan, Selection } from '../plan';
import type { RangeMark } from '../render/floor';
import type { Hit, SceneApi } from '../render/scene';
import type { Tile } from '../render/surface';
import { burnCue, burnPlan, nightCues, stepSeconds } from '../night-sound';
import { panOf } from '../sound/mixer';
import { NEAR, createRegistry } from '../vocab';
import { dawnText, lossText, solveCounts } from '../wording';
import type { PlacedItem } from '../vocab';
import { bookViewOf } from './book-view';
import { MAX_HINTS, hintFor } from '../hint';
import type { Hint } from '../hint';
import { minimumPieces } from '../pieces';
import { editHash } from '../share';
import { SEAL_IDS, SEAL_LABEL, earnedSeals, sealsOf } from '../seals';
import { appendNumbered, bellObject, el, pageAction, numbered, piecesBadge, sealRow, setIcon, soundButtons } from './dom';
import { GLYPH, candles, tallyMarks, ticks } from './glyphs';
import { makeDraggable } from './drag';
import { Spotlight, ellipseAround } from './spotlight';
import { seedOf } from './hand';
import { waxSeal } from './wax';
import type { Box, Rect, SpotModel } from './spotlight';
import { BELL_PIP, ICONS, ITEM_LABEL, SEAL_ICONS } from './icons';

/** The selector of every paper surface: a mark over one of these is drawn in ink, and over anything else in chalk. */
const PAPER_SURFACES = '.verdict, .hk-spec, .card, .slip, .journal-page, .bell-label, .folio, .note, .idea, .draw-ledger';

const BELLS = 12;

/** How long a whisper stays under the board, in milliseconds. It is a note that goes away, not a step that waits. */
export const WHISPER_MS = 3500;

/** The window width from which the play screen is one page that fills the window (P1.1). Below it, the screen is stacked. */
export const DESKTOP_QUERY = '(min-width: 861px)';
/** The space, in CSS pixels, above and below the diorama frame (the `.canvas-box` margin in the stylesheet). */
export const FRAME_MARGIN = 7;
/** How many pixels of the spec book may lie below its edge before the `more` cue shows: a rounding error is not a page. */
export const MORE_SLACK = 4;

/** The play screen of one level. */
class PlayScreen implements Screen {
  private readonly doc: Document;
  private readonly registry: Registry = createRegistry();
  private readonly names: Names;
  private plan: Plan;
  private selection: Selection | null = null;
  private focus: string | null = null;
  private hover: Tile | null = null;
  private keyboard: Tile;
  private keyboardOn = false;
  private grabbed: { type: PlacedItem; x: number; y: number } | null = null;
  private coachOn: boolean;
  private coachTile: Tile | null = null;
  private coachId = '';
  /** The hint the player asked for on the plan on the board: how many have been given, and the plan they were given for. */
  private hintStep = 0;
  private hintKey = '';
  private hint: Hint | null = null;
  /** The slip of words that is open under a blank card: which card, and which part (`all` from the quill). */
  private slip: { card: number; part: Part | 'all' } | null = null;
  private phase: 'plan' | 'night' = 'plan';
  private run: NightRun | null = null;
  private cursor = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private readonly cleanups: (() => void)[] = [];

  private readonly els = {
    page: null as unknown as HTMLElement,
    canvas: null as unknown as HTMLCanvasElement,
    box: null as unknown as HTMLElement,
    tray: null as unknown as HTMLElement,
    clock: null as unknown as HTMLElement,
    pips: [] as HTMLElement[],
    clockState: null as unknown as HTMLElement,
    clockIcon: null as unknown as HTMLElement,
    verdict: null as unknown as HTMLElement,
    live: null as unknown as HTMLElement,
    dock: null as unknown as HTMLElement,
    coach: null as unknown as HTMLElement,
    coachTag: null as unknown as HTMLElement,
    coachText: null as unknown as HTMLElement,
    coachToggle: null as unknown as HTMLButtonElement,
    clear: null as unknown as HTMLButtonElement,
    ask: null as unknown as HTMLButtonElement,
    hint: null as unknown as HTMLElement,
    hintTag: null as unknown as HTMLElement,
    hintText: null as unknown as HTMLElement,
    ring: null as unknown as HTMLButtonElement,
    back: null as unknown as HTMLButtonElement,
    bar: null as unknown as HTMLElement,
    dawn: null as unknown as HTMLElement,
    bookBox: null as unknown as HTMLElement,
    skip: null as unknown as HTMLButtonElement,
    carry: null as unknown as HTMLElement,
    whisper: null as unknown as HTMLElement,
  };
  private bar!: ReplayBar;
  private fx!: FxApi;
  private fxCanvas!: HTMLCanvasElement;
  private readonly book: SpecBook;
  private readonly scene: SceneApi;
  private preview: World;
  /** Where each ghost will walk with the plan on the board (F4). Recomputed by the engine at every change of the plan. */
  private trails: Trail[] = [];
  /** The guide's step for a blank card (W4.8): on until the player has opened a slip of words, or skipped it. */
  private inkOn: boolean;
  private inkTouched = false;
  private whisperTimer: ReturnType<typeof setTimeout> | null = null;
  /** The guided first night (first-night F2): on until it is finished or skipped, and what the player has done in it. */
  private guideOn: boolean;
  private guideRead = false;
  private guideLosses = 0;
  private guideFinished = false;
  /** The step the screen points at now: what to aim at, what to light and whether the rest dims. */
  private aimStep: { id: string; aim: GuideAim | null; spot: GuideSpot; dim: boolean } | null = null;
  /** Which of the guide's own steps is on the slip, or '' when the coach or nothing is. */
  private guideId = '';
  /** The tile that glows strongest in the guide's tile step. */
  private strongTile: Tile | null = null;
  private spotlight!: Spotlight;
  /** Where a mouse or a pen is over the board, for the item it carries. A touch has none. */
  private pointerAt: { x: number; y: number } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly services: Services,
    private readonly level: LevelDef,
  ) {
    this.doc = root.ownerDocument;
    services.sfx.scene('planning');
    this.plan = freshPlan(level);
    this.coachOn = hasCoach(level) && !services.progress.coachDone(level.id);
    // A player who has cleared the night, or finished its coach before the guide existed, is not guided again.
    const seen = services.progress.guideDone(level.id) || services.progress.coachDone(level.id) || services.progress.isCleared(level.id);
    this.guideOn = hasGuide(level) && !seen;
    this.inkOn = blankCount(level) > 0 && !services.progress.guideDone(INK_GUIDE);
    this.preview = this.buildPreview();
    this.names = makeNames(levelActors(level));
    const tiles = floorTiles(level);
    const centre = { x: this.preview.map.w / 2, y: this.preview.map.h / 2 };
    this.keyboard = [...tiles].sort((a, b) => Math.hypot(a.x - centre.x, a.y - centre.y) - Math.hypot(b.x - centre.x, b.y - centre.y))[0] ?? { x: 1, y: 1 };

    this.build();
    this.book = new SpecBook(this.els.page.querySelector<HTMLElement>('.book')!, {
      onSlot: (actor, at) => this.insert(actor, at),
      onRemove: (lineId) => this.removeLine(lineId),
      onActorFocus: (id) => this.setFocus(id),
    }, { terms: { words: ['near', 'adjacent'], onTerm: (term) => this.showReach(term) }, glyphs: { slot: GLYPH.caret, slotText: 'insert here', remove: GLYPH.close, tally: tallyMarks } });
    this.scene = services.makeScene(this.els.canvas, this.preview);
    this.scene.setGirlLabel('girl');
    this.fxCanvas = el(this.doc, 'canvas', 'fx-layer');
    this.fxCanvas.setAttribute('aria-hidden', 'true');
    this.doc.body.append(this.fxCanvas);
    this.fx = services.makeFx(this.fxCanvas);
    this.fx.resize();
    this.bar = new ReplayBar(this.els.bar, {
      tickWord: 'Bell',
      glyphs: { start: GLYPH.toStart, back: GLYPH.stepBack, play: GLYPH.play, pause: GLYPH.pause, replay: GLYPH.replay, step: GLYPH.stepForward, end: GLYPH.toEnd },
      intervalMs: (speed) => stepSeconds(speed, services.reduced()) * 1000,
      onChange: (state, action) => this.onReplay(state, action),
      onSpeed: (speed) => services.progress.setSpeed(speed),
    });
    if (services.progress.speed() === 2) this.bar.setSpeed(2);
    this.spotlight = new Spotlight(this.doc);
    this.root.append(this.spotlight.element);
    this.wire();
    this.fit();
    this.refresh();
    this.scene.start();
    this.openJournal();
  }

  destroy(): void {
    this.scene.stop();
    this.clearTimers();
    this.clearWhisper();
    this.bar.destroy();
    this.fx.stop();
    this.fxCanvas.remove();
    this.spotlight.destroy();
    for (const stop of this.cleanups.splice(0)) stop();
    this.book.destroy();
  }

  // ---- building the page ----

  private build(): void {
    const { doc, level } = this;
    const info = levelInfo(level);
    const page = el(doc, 'main', 'play');
    this.els.page = page;

    const bar = el(doc, 'header', 'bar');
    // A night that a player drew leads back to its drawing, and keeps nothing (level-editor E4.3, E4.4).
    const back = setIcon(el(doc, 'a', 'ink back'), GLYPH.back, level.drawn ? 'Back to the drawing' : 'Back to the nights', 'down start');
    back.setAttribute('href', level.drawn ? editHash(level.drawn.code) : '#/nights');
    const heading = el(doc, 'div', 'heading');
    const concept = el(doc, 'span', 'concept', info.concept);
    if (level.challenge) {
      // The star says that this is the night's challenge, and the title after it says which.
      const mark = setIcon(el(doc, 'span', 'challenge-mark'), level.ink ? GLYPH.quill : GLYPH.challenge, level.ink ? 'Ink' : 'Challenge');
      mark.setAttribute('role', 'img');
      concept.prepend(mark);
    }
    heading.append(el(doc, 'span', 'numeral', nightTitle(level)), concept);
    const tools = el(doc, 'div', 'bar-tools');
    const mute = soundButtons(doc, this.services);
    this.cleanups.push(mute.destroy);
    const toggle = setIcon(el(doc, 'button', 'ink'), GLYPH.tutorial, 'Show tutorial', 'down end');
    toggle.type = 'button';
    toggle.id = 'coach-toggle';
    this.els.coachToggle = toggle;
    tools.append(toggle, ...mute.buttons);
    bar.append(back, heading, tools);

    const lesson = el(doc, 'p', 'lesson', playLesson(level));
    lesson.title = playLesson(level);

    // The tutorial is a slip of paper tucked under the board, with a little cross to fold it away. It has no bar and no tag line.
    const coach = el(doc, 'section', 'coach slip');
    coach.setAttribute('role', 'status');
    coach.setAttribute('aria-live', 'polite');
    const coachTag = el(doc, 'span', 'tag sr-only');
    const coachText = el(doc, 'p', 'text');
    const hide = setIcon(el(doc, 'button', 'fold'), GLYPH.close, 'Fold away the tutorial', 'end');
    hide.type = 'button';
    hide.id = 'coach-hide';
    // `I know how to play` ends the guide. It is on the slip only while a guided step is (see renderCoach).
    const skip = el(doc, 'button', 'ink guide-skip', 'I know how to play');
    skip.type = 'button';
    skip.id = 'guide-skip';
    this.els.skip = skip;
    coach.append(coachTag, coachText, hide);
    this.els.coach = coach;
    this.els.coachTag = coachTag;
    this.els.coachText = coachText;

    const stage = el(doc, 'div', 'stage');
    const room = el(doc, 'section', 'room');
    room.setAttribute('aria-label', 'The ward');
    const clock = el(doc, 'div', 'clock');
    const pips = el(doc, 'div', 'pips');
    pips.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < BELLS; i++) {
      const pip = el(doc, 'span', 'pip');
      pip.innerHTML = BELL_PIP;
      this.els.pips.push(pip);
      pips.append(pip);
    }
    // The clock is twelve bells and one small icon for the state. The state is also written, for assistive technology (`Bell 4 of 12`).
    const clockIcon = el(doc, 'span', 'clock-icon');
    clockIcon.setAttribute('aria-hidden', 'true');
    const clockState = el(doc, 'span', 'clock-state sr-only');
    // The goal is written beside the bells, so that it is on the page in every phase of every night (F1.1).
    clock.append(el(doc, 'span', 'goal', GOAL), pips, clockIcon, clockState);
    this.els.clock = clock;
    this.els.clockIcon = clockIcon;
    this.els.clockState = clockState;

    const box = el(doc, 'div', 'canvas-box');
    const canvas = el(doc, 'canvas');
    canvas.id = 'room';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute(
      'aria-label',
      'The ward. Use the arrow keys to move over the floor. Enter puts down the selected item, or picks up the item on the tile. Escape lets go.',
    );
    const dawn = el(doc, 'div', 'dawn-card');
    dawn.innerHTML = SEAL_ICONS.survive;
    dawn.hidden = true;
    dawn.setAttribute('aria-hidden', 'true');
    box.append(canvas, dawn);
    // The slot is what the layout gives the board; the frame (`canvas-box`) is as big as the canvas drawn in it, so
    // that no bar of empty glass is left at the sides (A10.1).
    const slot = el(doc, 'div', 'board-slot');
    // A whisper: one gentle line, after a tap that did nothing (F5.3). The live region says it too, so it is hidden from the tree.
    const whisper = el(doc, 'div', 'whisper');
    whisper.setAttribute('aria-hidden', 'true');
    whisper.hidden = true;
    whisper.append(el(doc, 'span', 'slip'));
    // The item in hand follows the pointer over the board (F5.1).
    const carry = el(doc, 'div', 'carry');
    carry.setAttribute('aria-hidden', 'true');
    carry.hidden = true;
    this.els.whisper = whisper;
    this.els.carry = carry;
    slot.append(box, whisper);
    this.els.dawn = dawn;
    this.els.box = slot;
    this.els.canvas = canvas;

    const tray = el(doc, 'div', 'tray');
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', 'Items and cards');
    this.els.tray = tray;
    const verdict = el(doc, 'div', 'verdict');
    verdict.setAttribute('aria-live', 'polite');
    this.els.verdict = verdict;
    room.append(clock, slot, coach);

    // The side column: the tray, then the outcome of a night, then the spec pages (P1.5, P3.2).
    const side = el(doc, 'div', 'side');
    const book = el(doc, 'section', 'book');
    book.setAttribute('aria-label', 'Spec book');
    this.els.bookBox = book;
    // The hint of the ghost: up to three, one after another, in the place above the tray.
    const hint = el(doc, 'section', 'hint slip');
    hint.setAttribute('aria-label', 'The ghost\u2019s hint');
    hint.setAttribute('role', 'status');
    hint.hidden = true;
    const hintTag = el(doc, 'span', 'tag');
    const hintText = el(doc, 'p', 'text');
    hint.append(hintTag, hintText);
    this.els.hint = hint;
    this.els.hintTag = hintTag;
    this.els.hintText = hintText;
    side.append(hint, tray, verdict, book);
    stage.append(room, side);

    const dock = el(doc, 'div', 'dock');
    dock.dataset.phase = 'plan';
    const plan = el(doc, 'div', 'dock-plan');
    const clear = setIcon(el(doc, 'button', 'ink'), GLYPH.eraser, 'Clear board');
    clear.type = 'button';
    clear.id = 'clear';
    this.els.clear = clear;
    const ring = bellObject(doc);
    ring.id = 'ring';
    this.els.ring = ring;
    const ask = el(doc, 'button', 'ink ask');
    ask.dataset.tipPos = 'start';
    ask.type = 'button';
    ask.id = 'ask';
    this.els.ask = ask;
    plan.append(ask, clear, ring);
    const night = el(doc, 'div', 'dock-night');
    const barRoot = el(doc, 'div');
    this.els.bar = barRoot;
    const toPlan = setIcon(el(doc, 'button', 'ink'), GLYPH.undo, 'Back to planning', 'end');
    toPlan.type = 'button';
    toPlan.id = 'back-to-plan';
    this.els.back = toPlan;
    night.append(barRoot, toPlan);
    dock.append(plan, night);
    this.els.dock = dock;

    const live = el(doc, 'div', 'sr-only');
    live.id = 'live';
    live.setAttribute('aria-live', 'polite');
    this.els.live = live;

    page.append(bar, lesson, stage, dock, live, carry);
    this.root.append(page);
  }

  private wire(): void {
    const { canvas, clear } = this.els;
    const on = <E extends Event>(target: EventTarget, type: string, handler: (e: E) => void): void => {
      target.addEventListener(type, handler as EventListener);
      this.cleanups.push(() => target.removeEventListener(type, handler as EventListener));
    };

    // A tap outside the slip, the words and the quill closes the slip, and writes nothing.
    on<PointerEvent>(this.doc, 'pointerdown', (e) => {
      if (!this.slip || (e.target as Element).closest?.('.ink-slip, .card.blank .word, .quill')) return;
      this.closeSlip(false);
    });
    on(this.els.ring, 'click', () => this.ring());
    on(this.els.ask, 'click', () => this.askGhost());
    on(coachHide(this.els.coach), 'click', () => this.setCoach(false));
    on(this.els.skip, 'click', () => this.skipGuide());
    on(this.els.coachToggle, 'click', () => this.setCoach(true));
    on(this.els.back, 'click', () => this.backToPlan());
    on(clear, 'click', () => {
      this.plan = freshPlan(this.level);
      this.selection = null;
      this.announce('Board cleared. Every item and card is back in the tray.');
      this.refresh();
    });

    on<MouseEvent>(canvas, 'click', (e) => this.tapBoard(this.scene.hit(e.clientX, e.clientY)));
    on<PointerEvent>(canvas, 'pointermove', (e) => {
      this.pointerAt = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
      this.updateCarry();
      const hit = this.scene.hit(e.clientX, e.clientY);
      // With an item in hand the tile under the pointer is the floor that is seen, even where a sprite stands over it.
      const tile = this.selection?.kind === 'item' ? (hit.floor ?? hit.tile) : hit.tile;
      const moved = tile?.x !== this.hover?.x || tile?.y !== this.hover?.y;
      this.hover = tile;
      this.setFocus(hit.actor);
      if (moved) this.syncScene();
    });
    on(canvas, 'pointerleave', () => {
      this.pointerAt = null;
      this.updateCarry();
      this.hover = null;
      this.setFocus(null);
      this.syncScene();
    });
    on(canvas, 'focus', () => {
      this.keyboardOn = true;
      this.syncScene();
    });
    on(canvas, 'blur', () => {
      this.keyboardOn = false;
      this.syncScene();
    });
    on<KeyboardEvent>(canvas, 'keydown', (e) => this.onKey(e));

    // A mouse can drag a placed item to another tile. A touch taps it up and taps it down.
    this.cleanups.push(
      makeDraggable(canvas, {
        canStart: (e) => this.phase === 'plan' && e.pointerType === 'mouse' && this.scene.hit(e.clientX, e.clientY).item !== null,
        ghost: () => this.itemGhost(this.grabType()),
        onStart: (x, y) => {
          const tile = this.scene.hit(x, y).tile;
          const piece = tile ? pieceAt(this.plan, tile.x, tile.y) : undefined;
          if (!piece) return;
          this.grabbed = { ...piece };
          this.plan = takeItem(this.plan, piece.x, piece.y)!.plan;
          this.selection = { kind: 'item', type: piece.type };
          this.refresh();
        },
        onMove: (x, y) => this.dragOver(x, y),
        onEnd: (x, y) => this.dropItem(x, y),
        onCancel: () => this.cancelDrag(),
      }),
    );

    // A tap on a page that does not take what is in hand says so (F5.3).
    on<MouseEvent>(this.els.bookBox, 'click', (e) => this.tapBook(e.target as Element | null));

    // The spec book scrolls inside its column when its pages are taller than the room the outcome leaves (G13.1).
    on(this.els.bookBox, 'scroll', () => {
      this.updateMore();
      this.layoutGuide();
    });
    // The guide follows the thing it marks when the page scrolls, in the page or in a column (capture reaches both).
    const win = this.doc.defaultView;
    if (win) {
      const follow = (): void => this.layoutGuide();
      win.addEventListener('scroll', follow, true);
      this.cleanups.push(() => win.removeEventListener('scroll', follow, true));
    }
    // The wisp's page can be read with the keyboard too: it takes focus while the guide asks for it.
    on<KeyboardEvent>(this.els.bookBox, 'keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).matches?.('.hk-spec[tabindex]')) {
        e.preventDefault();
        this.readPage();
      }
    });
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.fit());
      observer.observe(this.els.box);
      observer.observe(this.els.bookBox);
      // The clock and the tutorial slip follow the frame of the board, which the scene sizes after the layout has settled.
      observer.observe(this.els.canvas);
      this.cleanups.push(() => observer.disconnect());
    }
    const view = this.doc.defaultView;
    if (view) on(view, 'resize', () => this.fit());
  }

  /**
   * Says whether the spec book has pages below its visible edge: `data-more="true"` shows a fade and a `more` mark
   * (styles.css), and the attribute goes away at the end of the book, so the last line is never under the fade.
   */
  private updateMore(): void {
    const book = this.els.bookBox;
    const hidden = book.scrollHeight - book.clientHeight - book.scrollTop;
    book.dataset.more = String(hidden > MORE_SLACK);
  }

  /**
   * Sizes the board to its box. On desktop the box takes the height the other parts leave, so the board gets that
   * height too (P1.3). When the screen is stacked the box grows with the board, and only the width is given.
   */
  private fit(): void {
    this.updateMore();
    const { box } = this.els;
    const width = box.clientWidth;
    if (width <= 0) return;
    const desktop = this.doc.defaultView?.matchMedia?.(DESKTOP_QUERY).matches ?? false;
    // The frame has a margin above and below it (FRAME_MARGIN), which the slot must hold as well.
    const height = desktop ? box.clientHeight - 2 * FRAME_MARGIN : 0;
    if (height > 0) this.scene.resize(width, height);
    else this.scene.resize(width);
    // The clock and the tutorial slip are as wide as the frame of the board, so that they share its left and right edges.
    const frame = this.els.canvas.clientWidth;
    if (frame > 0) this.els.page.style.setProperty('--board-w', `${frame + 20}px`);
    this.layoutGuide();
  }

  // ---- state to screen ----

  private buildPreview(): World {
    return buildWorld(this.level, toPlacement(this.level, this.plan), toInserts(this.level, this.plan), this.registry);
  }

  private refresh(): void {
    if (this.phase === 'night') {
      this.show(this.cursor, 'jump');
      return;
    }
    this.preview = this.buildPreview();
    this.trails = footprints(runNight(this.level, this.plan, this.registry), trailLimit(this.level));
    this.renderTray();
    this.renderBook();
    this.renderClock();
    this.renderCoach();
    this.renderHint();
    this.syncScene();
  }

  private renderClock(): void {
    const run = this.run;
    const lit = this.phase === 'night' ? this.cursor : 0;
    const atEnd = !!run && this.cursor === run.bells;
    this.els.pips.forEach((pip, i) => {
      pip.classList.toggle('on', i < lit);
      // The bell that has just rung swings once.
      pip.classList.toggle('now', this.phase === 'night' && i === lit - 1);
      // The bell she was caught at is crossed through: a shape, not only a colour.
      pip.classList.toggle('struck', atEnd && run!.outcome === 'lost' && i === lit - 1);
    });
    const state =
      this.phase === 'plan' || !run ? 'Planning' : atEnd ? (run.outcome === 'won' ? 'Dawn' : `Caught at bell ${run.bells}`) : `Bell ${this.cursor} of ${BELLS}`;
    this.els.clockState.replaceChildren();
    appendNumbered(this.els.clockState, state);
    // The state as a picture only where a picture adds something: the sunrise ends the track when the dawn has come. Planning is twelve
    // outline bells, and a night lost is the bell she was caught at, crossed through (it carries the caption). The words are hidden text.
    const dawn = atEnd && run?.outcome === 'won';
    const icon = this.els.clockIcon;
    icon.className = `clock-icon${dawn ? ' won' : ''}`;
    icon.innerHTML = dawn ? SEAL_ICONS.survive : '';
    if (dawn) icon.dataset.tip = state;
    else delete icon.dataset.tip;
    icon.dataset.tipPos = 'end';
    this.els.pips.forEach((pip, i) => {
      if (pip.classList.contains('struck') && i === lit - 1) pip.dataset.tip = state;
      else delete pip.dataset.tip;
    });
    this.els.dock.dataset.phase = this.phase;
    this.els.page.dataset.phase = this.phase;
  }

  private renderTray(): void {
    const { doc, level, plan, selection } = this;
    const tray = this.els.tray;
    tray.replaceChildren();
    for (const type of itemTypes(level)) {
      const left = remaining(level, plan, type);
      const button = el(doc, 'button', 'tool');
      button.type = 'button';
      button.dataset.tool = type;
      // An item is its picture and one pip for each piece the level gives: solid for one left, an outline for one placed. No words.
      const name = ITEM_LABEL[type] ?? type;
      const total = level.items.filter((t) => t === type).length;
      button.innerHTML = ICONS[type] ?? '';
      const count = el(doc, 'span', 'count');
      count.setAttribute('aria-hidden', 'true');
      count.innerHTML = ticks(total, left);
      button.append(count);
      button.setAttribute('aria-label', `${name}, ${left} left`);
      button.dataset.tip = `${name}, ${left} left`;
      // Under the tool, lined up with its left edge: above it lie the board and the slip, and the caption must stay inside the window.
      button.dataset.tipPos = 'down start';
      button.setAttribute('aria-pressed', String(selection?.kind === 'item' && selection.type === type));
      button.disabled = left <= 0 || this.phase !== 'plan';
      button.addEventListener('click', () => this.toggleItem(type));
      this.dragSource(button, () => this.beginItemDrag(type));
      tray.append(button);
    }
    const used = usedCards(plan);
    level.cards.forEach((rule, index) => {
      const inSpec = used.has(index);
      const button = el(doc, 'button', `card${inSpec ? ' used' : ''}`);
      button.type = 'button';
      button.dataset.card = String(index);
      // A card carries only its rule. `in a spec` says it is placed; how to place one is the single line under the tray.
      button.setAttribute('aria-roledescription', 'card');
      button.setAttribute('aria-describedby', 'how-to-place');
      if (inSpec) {
        // The card is dimmed (it is placed), so a caption would be dim too: the tick is named, and the dimmed card says the rest.
        const tag = setIcon(el(doc, 'span', 'tag'), GLYPH.tick, 'in a spec');
        delete tag.dataset.tip;
        button.append(tag);
      }
      button.append(el(doc, 'span', 'sentence', printRule('ghost', rule, this.registry)));
      button.setAttribute('aria-pressed', String(selection?.kind === 'card' && selection.card === index));
      button.disabled = inSpec || this.phase !== 'plan';
      button.addEventListener('click', () => this.toggleCard(index));
      this.dragSource(button, () => this.beginCardDrag(index));
      tray.append(button);
    });
    if (this.phase !== 'plan') this.slip = null;
    for (let index = level.cards.length; index < cardCount(level); index++) tray.append(this.blankCard(index));
    if (tray.children.length === 0) tray.append(el(doc, 'span', 'tray-empty', 'Nothing to place.'));
    // How to place a card is said once, for assistive technology, and every card points at it. It is not drawn: a picture of it was not
    // clear without its caption, the tutorial says it, and once a card is in hand the open lines of the spec pages say it.
    if (cardCount(level) > 0) {
      const how = el(doc, 'span', 'sr-only', 'tap a card, then choose a line');
      how.id = 'how-to-place';
      tray.append(how);
    }
  }

  // ---- a blank card ----

  /**
   * A blank card: a card as the others, whose sentence is set in the player's ink with each choosable phrase a word that can be tapped, and a
   * quill beside it that opens the same choices for the keyboard. A button cannot hold buttons, so the words are spans and a tap on one is read by the
   * card's own click handler. A card in a spec stays writable: its line is rewritten at once.
   */
  private blankCard(index: number): HTMLElement {
    const { doc, level, plan, selection } = this;
    const inSpec = usedCards(plan).has(index);
    const wrap = el(doc, 'div', 'card-wrap');
    const card = el(doc, 'button', `card blank${inSpec ? ' used' : ''}`);
    card.type = 'button';
    card.dataset.card = String(index);
    card.setAttribute('aria-roledescription', 'blank card');
    card.setAttribute('aria-describedby', 'how-to-place');
    const sentence = el(doc, 'span', 'sentence');
    for (const piece of pieces(level, plan, index)) {
      if (piece.kind === 'text') sentence.append(doc.createTextNode(piece.text));
      else {
        const word = el(doc, 'span', `word${piece.part === 'n' ? ' num' : ''}`, piece.text);
        word.dataset.part = piece.part!;
        sentence.append(word);
      }
    }
    card.setAttribute('aria-label', `Blank card, ${sentence.textContent}${inSpec ? ' In a spec.' : ''}`);
    if (inSpec) {
      const tag = setIcon(el(doc, 'span', 'tag'), GLYPH.tick, 'in a spec');
      delete tag.dataset.tip;
      card.append(tag);
    }
    card.append(sentence);
    card.setAttribute('aria-pressed', String(selection?.kind === 'card' && selection.card === index));
    card.disabled = this.phase !== 'plan';
    card.addEventListener('click', (e) => {
      // A press on the card takes the pointer (the card can be dragged), so the click lands on the card and not on the word: read the word under the pointer.
      const under = e.clientX > 0 || e.clientY > 0 ? this.doc.elementFromPoint?.(e.clientX, e.clientY) : null;
      const word = ((e.target as Element).closest?.('.word') ?? under?.closest?.('.word') ?? null) as HTMLElement | null;
      if (word && card.contains(word)) this.openSlip(index, word.dataset.part as Part, false);
      else if (!inSpec) this.toggleCard(index);
    });
    if (!inSpec) this.dragSource(card, () => this.beginCardDrag(index));
    const quill = setIcon(el(doc, 'button', 'ink quill'), GLYPH.quill, 'Write the line', 'down end');
    quill.type = 'button';
    quill.dataset.quill = String(index);
    quill.disabled = this.phase !== 'plan';
    quill.addEventListener('click', () => this.openSlip(index, 'all', true));
    wrap.append(card, quill);
    if (this.slip?.card === index) wrap.append(this.slipView(index, this.slip.part));
    return wrap;
  }

  /** The slip of words under a card: the parts it shows, each a small serif title and the words of the offer for that place. */
  private slipView(card: number, which: Part | 'all'): HTMLElement {
    const { doc, level, plan } = this;
    const box = el(doc, 'div', 'slip ink-slip');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Write the line');
    const NAME: Record<Part, string> = { cond: 'Condition', n: 'Number', act: 'Action' };
    for (const part of which === 'all' ? partsOf(level, plan, card) : [which]) {
      const slip = slipOf(level, plan, card, part);
      if (!slip) continue;
      const section = el(doc, 'div', 'slip-part');
      section.dataset.part = part;
      const words = el(doc, 'div', 'slip-words');
      for (const word of slip.words) {
        const pen = el(doc, 'button', 'nib');
        // A figure is a number, so it is set in the monospace of the numbers.
        if (part === 'n') pen.append(el(doc, 'span', 'num', word.text));
        else pen.textContent = word.text;
        pen.type = 'button';
        pen.dataset.part = part;
        pen.dataset.key = word.key;
        pen.setAttribute('aria-pressed', String(word.on));
        pen.setAttribute('aria-label', `${NAME[part]}: ${word.text}`);
        pen.addEventListener('click', () => this.writeWord(card, part, word.key));
        words.append(pen);
      }
      section.append(el(doc, 'span', 'slip-title', slip.title), words);
      box.append(section);
    }
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      this.closeSlip(true);
    });
    return box;
  }

  /** Opens the slip of a part under its card (a second tap on the same word closes it). `focus` puts the keyboard in it, as the quill does. */
  private openSlip(card: number, part: Part | 'all', focus: boolean): void {
    this.services.sfx.unlock();
    if (this.phase !== 'plan') return;
    this.inkTouched = true;
    const same = this.slip?.card === card && this.slip.part === part;
    this.slip = same ? null : { card, part };
    this.refresh();
    if (this.slip && focus) this.root.querySelector<HTMLElement>('.ink-slip .nib[aria-pressed="true"], .ink-slip .nib')?.focus();
  }

  /** Closes the slip without writing anything. After the keyboard (`Escape`), the focus goes back to the quill. */
  private closeSlip(returnFocus: boolean): void {
    const card = this.slip?.card;
    this.slip = null;
    this.renderTray();
    if (returnFocus && card !== undefined) this.root.querySelector<HTMLElement>(`[data-quill="${card}"]`)?.focus();
  }

  /** The player chose a word: the card says it, and where it is in a spec its line is rewritten at once. */
  private writeWord(card: number, part: Part, key: string): void {
    const next = chooseWord(this.level, this.plan, card, part, key);
    if (!next) return;
    const open = this.slip;
    this.plan = next;
    // From the quill the slip stays and the choice goes on; from a word it closes, unless the new condition takes a number: that is the next word.
    this.slip = open?.part === 'all' ? open : part === 'cond' && partsOf(this.level, next, card).includes('n') ? { card, part: 'n' } : null;
    this.services.sfx.pickCard();
    this.announce(`The card now says ${pieces(this.level, next, card).map((p) => p.text).join('')}`);
    this.refresh();
    if (this.slip) this.root.querySelector<HTMLElement>(`.ink-slip .nib[data-part="${open?.part === 'all' ? part : 'n'}"][aria-pressed="true"]`)?.focus();
  }

  private bookView(): BookView {
    return bookViewOf(this.preview, this.registry, this.names, { slots: this.selection?.kind === 'card', removable: true });
  }

  private renderBook(): void {
    this.book.update(this.bookView());
    this.updateMore();
  }

  /** Pushes what the scene shows: the world, the pointer marks, the focus and the numerals. */
  private syncScene(): void {
    if (this.phase === 'night') return;
    const { selection, hover, plan } = this;
    const holding = selection?.kind === 'item' ? selection : null;
    const tile = hover ?? null;
    const ok = !!(tile && holding && isFreeTile(this.level, plan, tile.x, tile.y));
    this.scene.setPhase('plan');
    this.scene.setWorld(this.preview, { animate: false });
    this.scene.setNumerals(Object.fromEntries(this.preview.actors.map((a) => [a.id, this.names.numeral(a.id)])));
    this.scene.setMarks({
      hover: tile && holding ? { ...tile, ok } : null,
      preview: ok && holding && tile ? { type: holding.type, x: tile.x, y: tile.y } : null,
      cursor: this.keyboardOn ? this.keyboard : null,
      focus: this.focus,
      coach: this.hint?.target?.kind === 'tile' ? { x: this.hint.target.x, y: this.hint.target.y } : this.coachTile,
      trails: this.trails,
      glow: glowTiles(this.level, plan, selection),
      strong: this.strongTile,
    });
    this.updateCarry();
  }

  /** Draws what a word of a rule reaches on the board while the pointer or the focus is on it (F5.4). */
  private showReach(term: TermRef | null): void {
    this.scene.setMarks({ ranges: term ? reachOf(this.preview, term.lineId, term.actor) : [] });
  }

  private setFocus(id: string | null): void {
    if (id === this.focus) return;
    this.focus = id;
    this.book.setActorHighlight(id);
    this.scene.setMarks({ focus: id });
  }

  /** Where a tile is heard from: -0.8 at the left column to +0.8 at the right. */
  private panOfTile(x: number): number {
    return panOf(x, this.preview.map.w);
  }

  private announce(text: string): void {
    this.els.live.textContent = '';
    this.els.live.textContent = text;
  }

  // ---- the player's moves ----

  private toggleItem(type: PlacedItem): void {
    this.services.sfx.unlock();
    this.guideRead = true;
    if (this.phase !== 'plan') return;
    const same = this.selection?.kind === 'item' && this.selection.type === type;
    this.selection = same ? null : { kind: 'item', type };
    this.refresh();
  }

  private toggleCard(card: number): void {
    this.services.sfx.unlock();
    if (this.phase !== 'plan') return;
    const same = this.selection?.kind === 'card' && this.selection.card === card;
    this.selection = same ? null : { kind: 'card', card };
    if (!same) this.services.sfx.pickCard();
    this.refresh();
    if (!same) this.showBook();
  }

  /** On a narrow screen the book is below the board: bring its first page into view when a card has been picked. */
  private showBook(): void {
    const page = this.book.element.firstElementChild as HTMLElement | null;
    if (!page?.scrollIntoView) return;
    const rect = page.getBoundingClientRect();
    const height = this.doc.defaultView?.innerHeight ?? 800;
    if (rect.top > height * 0.7 || rect.bottom < 0) page.scrollIntoView({ block: 'center', behavior: this.services.reduced() ? 'auto' : 'smooth' });
  }

  private placeAt(x: number, y: number): boolean {
    const sel = this.selection;
    if (sel?.kind !== 'item') return false;
    const next = placeItem(this.level, this.plan, sel.type, x, y);
    if (!next) {
      this.whisper(pieceAt(this.plan, x, y) ? 'That tile is taken. Tap a chalked tile.' : `${ITEM_LABEL[sel.type] ?? sel.type} goes on bare floor. Tap a chalked tile.`);
      return false;
    }
    this.plan = next;
    if (remaining(this.level, next, sel.type) <= 0) this.selection = null;
    this.services.sfx.place(this.panOfTile(x), false);
    this.announce(`${ITEM_LABEL[sel.type] ?? sel.type} placed at column ${x + 1}, row ${y + 1}.`);
    this.refresh();
    return true;
  }

  private pickUp(x: number, y: number): boolean {
    const taken = takeItem(this.plan, x, y);
    if (!taken) return false;
    this.plan = taken.plan;
    this.selection = { kind: 'item', type: taken.type };
    this.services.sfx.place(this.panOfTile(x), true);
    this.announce(`${ITEM_LABEL[taken.type] ?? taken.type} taken back from column ${x + 1}, row ${y + 1}.`);
    this.refresh();
    return true;
  }

  private tapBoard(hit: Hit): void {
    this.services.sfx.unlock();
    if (this.phase === 'plan' && this.selection?.kind === 'item') {
      const tile = hit.floor ?? hit.tile;
      if (tile) {
        if (hit.item !== null && pieceAt(this.plan, tile.x, tile.y)?.type === this.selection.type && this.pickUp(tile.x, tile.y)) return;
        this.placeAt(tile.x, tile.y);
      }
      return;
    }
    if (this.phase === 'plan' && hit.item !== null && hit.tile && this.pickUp(hit.tile.x, hit.tile.y)) return;
    if (hit.actor) {
      this.setFocus(this.focus === hit.actor ? null : hit.actor);
      return;
    }
    if (this.phase !== 'plan') return;
    if (this.selection?.kind === 'card') this.whisper('A card goes into a spec. Tap a line in a spec page.');
    else if (this.selection === null) {
      const left = itemTypes(this.level).some((t) => remaining(this.level, this.plan, t) > 0) || usedCards(this.plan).size < cardCount(this.level);
      this.whisper(left ? 'Pick something from the tray first.' : 'Everything is placed. Ring midnight when you are ready.');
    }
  }

  /** A tap in the spec book that is not on a slot or a remove cross: with something in hand, say what that page takes. */
  private tapBook(target: Element | null): void {
    if (this.guideId === 'spec' && target?.closest('.hk-spec[data-actor="wisp"]')) {
      this.readPage();
      return;
    }
    if (this.phase !== 'plan' || !target || target.closest('.hk-rm') || target.closest('.hk-slot')) return;
    if (this.selection?.kind === 'item') this.whisper('That page takes cards. Tap a tile on the board.');
    else if (this.selection?.kind === 'card') this.whisper('Tap a caret to put the card there.');
  }

  /** One gentle line under the board for a tap that did nothing. It is announced, and it goes away by itself. */
  private whisper(text: string): void {
    const { whisper } = this.els;
    whisper.firstElementChild!.textContent = text;
    whisper.hidden = false;
    this.announce(text);
    if (this.whisperTimer) clearTimeout(this.whisperTimer);
    this.whisperTimer = setTimeout(() => this.clearWhisper(), WHISPER_MS);
  }

  private clearWhisper(): void {
    if (this.whisperTimer) clearTimeout(this.whisperTimer);
    this.whisperTimer = null;
    this.els.whisper.hidden = true;
  }

  /** The item in hand rides with a mouse or a pen over the board, and rests when none is selected. */
  private updateCarry(): void {
    const { carry } = this.els;
    const sel = this.selection;
    const show = this.phase === 'plan' && sel?.kind === 'item' && this.pointerAt !== null;
    carry.hidden = !show;
    if (!show || !sel || !this.pointerAt) return;
    if (carry.dataset.type !== sel.type) {
      carry.dataset.type = sel.type;
      carry.innerHTML = ICONS[sel.type] ?? '';
    }
    carry.style.left = `${this.pointerAt.x}px`;
    carry.style.top = `${this.pointerAt.y}px`;
  }

  private insert(actor: string, at: number): void {
    const sel = this.selection;
    if (sel?.kind !== 'card') return;
    const next = insertCard(this.level, this.plan, sel.card, actor, at);
    if (!next) return;
    this.plan = next;
    this.selection = null;
    this.services.sfx.insert();
    this.announce(`Card written at line ${at + 1} of ${this.names.title(actor)}. The lines below it moved down.`);
    this.refresh();
  }

  private removeLine(lineId: number): void {
    for (const actor of this.preview.actors) {
      const index = actor.lines.findIndex((l) => l.id === lineId);
      if (index === -1) continue;
      const entry = this.plan.lists[actor.id]?.[index];
      if (entry?.t !== 'card') return;
      this.plan = removeCard(this.plan, entry.c);
      this.services.sfx.pickCard();
      this.announce(`Card taken out of ${this.names.title(actor.id)}. It is back in the tray.`);
      this.refresh();
      return;
    }
  }

  // ---- dragging ----

  /** Makes a tray button a drag source. */
  private dragSource(button: HTMLButtonElement, begin: () => void): void {
    makeDraggable(button, {
      canStart: () => !button.disabled && this.phase === 'plan',
      ghost: () => {
        const copy = button.cloneNode(true) as HTMLElement;
        copy.classList.add('drag-ghost');
        copy.removeAttribute('data-tool');
        copy.removeAttribute('data-card');
        return copy;
      },
      onStart: begin,
      onMove: (x, y) => this.dragOver(x, y),
      onEnd: (x, y) => (this.selection?.kind === 'card' ? this.dropCard(x, y) : this.dropItem(x, y)),
      onCancel: () => this.cancelDrag(),
    });
  }

  private beginItemDrag(type: PlacedItem): void {
    this.selection = { kind: 'item', type };
    this.refresh();
  }

  private beginCardDrag(card: number): void {
    this.services.sfx.pickCard();
    this.selection = { kind: 'card', card };
    this.refresh();
  }

  private grabType(): PlacedItem {
    return this.grabbed?.type ?? (this.selection?.kind === 'item' ? this.selection.type : 'salt');
  }

  private itemGhost(type: PlacedItem): HTMLElement {
    const ghost = el(this.doc, 'div', 'tool drag-ghost');
    ghost.innerHTML = ICONS[type] ?? '';
    return ghost;
  }

  private dragOver(x: number, y: number): void {
    if (this.selection?.kind === 'card') {
      this.book.setHotSlot(this.book.slotAt(x, y));
      return;
    }
    const hit = this.scene.hit(x, y);
    this.hover = hit.floor ?? hit.tile;
    this.syncScene();
  }

  private dropItem(x: number, y: number): void {
    const hit = this.scene.hit(x, y);
    const tile = hit.floor ?? hit.tile;
    const placed = !!tile && this.placeAt(tile.x, tile.y);
    if (!placed) this.cancelDrag();
    this.grabbed = null;
    this.hover = null;
  }

  private dropCard(x: number, y: number): void {
    const slot = this.book.slotAt(x, y);
    this.book.setHotSlot(null);
    if (slot) this.insert(slot.actor, slot.at);
    else this.cancelDrag();
  }

  /** The drag did not land: an item goes back to where it was picked up, a card stays in the tray. */
  private cancelDrag(): void {
    const back = this.grabbed;
    this.grabbed = null;
    if (back) this.plan = placeItem(this.level, this.plan, back.type, back.x, back.y) ?? this.plan;
    this.selection = null;
    this.book.setHotSlot(null);
    this.hover = null;
    this.refresh();
  }

  // ---- the diary ----

  /**
   * The page of the girl's diary that comes before a night, the first time the night is opened. It lies over the board and goes
   * away with a click, Enter, Space or Escape (Skip does the same). The page is remembered once it has been turned.
   */
  private openJournal(): void {
    const lines = JOURNAL[this.level.id];
    if (!lines || this.services.progress.journalSeen(this.level.id)) return;
    const { doc } = this;
    const overlay = el(doc, 'div', 'journal');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'A page from her diary');
    const paper = el(doc, 'div', 'journal-page');
    const label = el(doc, 'p', 'journal-label', `Her diary, Night ${levelInfo(this.level).numeral}`);
    paper.append(label);
    for (const line of lines) paper.append(el(doc, 'p', 'journal-line', line));
    const turn = pageAction(doc, 'button', 'Turn the page', 'journal-turn');
    const skip = setIcon(el(doc, 'button', 'ink journal-skip'), GLYPH.close, 'Skip');
    skip.type = 'button';
    const actions = el(doc, 'div', 'journal-actions');
    actions.append(skip, turn);
    paper.append(actions);
    overlay.append(paper);
    this.root.append(overlay);
    const close = (): void => {
      if (!overlay.isConnected) return;
      doc.removeEventListener('keydown', onKey, true);
      overlay.remove();
      this.services.progress.markJournalSeen(this.level.id);
      this.services.sfx.unlock();
      this.services.sfx.page();
      this.els.canvas.focus({ preventScroll: true });
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    overlay.addEventListener('click', close);
    doc.addEventListener('keydown', onKey, true);
    this.cleanups.push(() => doc.removeEventListener('keydown', onKey, true));
    this.cleanups.push(() => overlay.remove());
    turn.focus({ preventScroll: true });
  }

  // ---- the ghost's hint ----

  /** Gives the next hint for the plan on the board (up to three). Using it marks the night `hinted` and costs no seal. */
  private askGhost(): void {
    if (this.phase !== 'plan') return;
    this.services.sfx.unlock();
    const key = JSON.stringify(this.plan);
    if (key !== this.hintKey) {
      this.hintStep = 0;
      this.hintKey = key;
    }
    if (this.hintStep >= MAX_HINTS) {
      this.announce('The ghost has nothing more to say about this setup.');
      return;
    }
    this.hintStep++;
    this.hint = hintFor(this.level, this.plan, this.hintStep, this.registry);
    if (!this.level.drawn) this.services.progress.markHinted(this.level.id);
    this.services.sfx.pickCard();
    this.announce(`Hint ${this.hintStep} of ${MAX_HINTS}. ${this.hint.text}`);
    this.renderHint();
    this.syncScene();
  }

  /** Shows the hint, or takes it away when the plan on the board is not the one it was given for. Points at the piece of step 3. */
  private renderHint(): void {
    const { hint: box, ask } = this.els;
    if (this.hint && JSON.stringify(this.plan) !== this.hintKey) {
      this.hint = null;
      this.hintStep = 0;
    }
    const given = this.hint;
    box.hidden = !given || this.phase !== 'plan';
    ask.hidden = false;
    const done = this.hintStep >= MAX_HINTS && !!given;
    ask.disabled = this.phase !== 'plan' || done;
    // The ghost with a question, and three candles for the hints it has given: lit for a hint given, a bare stub for one still to come.
    const name = done ? 'No more hints' : this.hintStep > 0 ? `Ask the ghost again, ${this.hintStep} of ${MAX_HINTS} hints given` : 'Ask the ghost';
    setIcon(ask, `${GLYPH.ghostAsk}${candles(MAX_HINTS, this.hintStep)}`, name);
    if (!given || this.phase !== 'plan') return;
    // The heading of the hint: the ghost and a pip for each hint given. Its name says which one it is.
    this.els.hintTag.innerHTML = `${GLYPH.ghost}${candles(MAX_HINTS, given.step)}`;
    this.els.hintTag.setAttribute('role', 'img');
    this.els.hintTag.setAttribute('aria-label', `Hint ${given.step} of ${MAX_HINTS}`);
    this.els.hintText.textContent = given.text;
    const target = given.target;
    let selector: string | null = null;
    if (target?.kind === 'card') {
      // With the card in hand, the slot it goes to glows; before that, the card does.
      selector = this.selection?.kind === 'card' && this.selection.card === target.index ? `.hk-spec[data-actor="${target.actor}"] .hk-slot[data-at="${target.at}"]` : `[data-card="${target.index}"]`;
    } else if (target?.kind === 'remove') selector = `.hk-spec[data-actor="${target.actor}"] .hk-line[data-idx="${target.at}"] .hk-rm`;
    else if (target?.kind === 'ring') selector = '#ring';
    if (selector) this.root.querySelector<HTMLElement>(selector)?.classList.add('pulse');
  }

  // ---- the coach ----

  /** The slip of the blank card's step is over: remembered under the id `ink`, and it comes back with `Show tutorial`. */
  private endInk(): void {
    this.inkOn = false;
    this.services.progress.markGuideDone(INK_GUIDE);
  }

  private setCoach(on: boolean): void {
    if (blankCount(this.level) > 0 && !hasCoach(this.level)) {
      if (on) {
        this.services.progress.resetGuide(INK_GUIDE);
        this.inkOn = true;
        this.inkTouched = false;
      } else this.endInk();
      this.renderCoach();
      this.syncScene();
      return;
    }
    this.coachOn = on;
    if (on) this.services.progress.resetCoach(this.level.id);
    else this.services.progress.markCoachDone(this.level.id);
    if (on && hasGuide(this.level)) this.restartGuide();
    this.renderCoach();
    this.syncScene();
  }

  /** `Show tutorial` on a guided level starts the guide from its first step, on an empty board (F2.6). */
  private restartGuide(): void {
    this.services.progress.resetGuide(this.level.id);
    this.guideOn = true;
    this.guideRead = false;
    this.guideLosses = 0;
    this.guideFinished = false;
    if (this.level.id !== 'prologue') return;
    if (this.phase !== 'plan') this.backToPlan();
    this.plan = freshPlan(this.level);
    this.selection = null;
    this.refresh();
  }

  /** `I know how to play`: the guide is over, remembered, and the coach of the level goes with it. */
  private skipGuide(): void {
    if (this.guideId === 'ink') {
      this.setCoach(false);
      return;
    }
    this.endGuide();
    this.setCoach(false);
  }

  private endGuide(): void {
    this.guideOn = false;
    this.guideFinished = false;
    this.services.progress.markGuideDone(this.level.id);
  }

  /** The player has read the wisp's page: the guide goes on to Ring midnight. */
  private readPage(): void {
    if (!this.guideOn || this.guideRead) return;
    this.guideRead = true;
    this.services.sfx.page();
    this.renderCoach();
    this.syncScene();
  }

  private selectorOf(target: GuideAim): string | null {
    switch (target.kind) {
      case 'tool':
        return `[data-tool="${target.type}"]`;
      case 'card':
        return `[data-card="${target.index}"]`;
      case 'blank':
        return `[data-card="${target.card}"]`;
      case 'slot':
        return `.hk-spec[data-actor="${target.actor}"] .hk-slot[data-at="${target.at}"]`;
      case 'remove':
        return `.hk-spec[data-actor="${target.actor}"] .hk-line[data-idx="${target.at}"] .hk-rm`;
      case 'page':
        return `.hk-spec[data-actor="${target.actor}"]`;
      case 'ring':
        return '#ring';
      case 'retry':
        return '#retry';
      case 'next':
        return '#next';
      case 'tile':
        return null;
    }
  }

  /**
   * Says the next instruction, and points at the control or tile it is about. On a guided level the guide's step comes first (the
   * Prologue's own, or Night I's card step); the older coach says the rest. Night I also gets the ink arrow on its coach steps (F7.2).
   */
  private renderCoach(): void {
    const { coach, coachToggle } = this.els;
    const coached = hasCoach(this.level);
    const inked = blankCount(this.level) > 0 && !coached;
    if (this.inkOn && this.inkTouched) this.endInk();
    coachToggle.hidden = inked ? this.inkOn : !coached || this.coachOn;
    for (const old of this.root.querySelectorAll('.pulse')) old.classList.remove('pulse');
    this.coachTile = null;
    const run = this.run;
    const atEnd = !!run && this.cursor === run.bells;
    const phase = this.phase === 'plan' ? 'plan' : atEnd && run ? (run.outcome === 'won' ? 'won' : 'lost') : 'night';
    const index = this.services.levels.findIndex((l) => l.id === this.level.id);
    const coachNow =
      this.coachOn && coached
        ? coachStep(this.level, {
            phase,
            plan: this.plan,
            selection: this.selection,
            hasNext: index >= 0 && index < this.services.levels.length - 1,
            shadowedCard: !!run && [...run.stats.values()].some((s) => s.origin === 'card' && s.fired === 0 && s.shadowed > 0),
          })
        : null;
    if (this.guideOn && this.level.id === 'night1' && usedCards(this.plan).size > 0) this.endGuide();
    const guide = this.inkOn && inked
      ? inkStep(this.level, { phase, touched: this.inkTouched })
      : !this.guideOn
      ? null
      : this.level.id === 'prologue'
        ? guideStep(this.level, { phase, plan: this.plan, selection: this.selection, read: this.guideRead, losses: this.guideLosses })
        : this.coachOn
          ? cardsStep(this.level, { phase, plan: this.plan, selection: this.selection }, coachNow)
          : null;
    if (guide?.id === 'dawn' && this.level.id === 'prologue' && !this.guideFinished) {
      // The dawn step is the last one: the guide is finished when it has been shown (F2.6), and the coach of the Prologue with it (F2.7).
      this.guideFinished = true;
      this.services.progress.markGuideDone(this.level.id);
      this.services.progress.markCoachDone(this.level.id);
    }
    const step = guide ?? coachNow;
    coach.hidden = !step;
    coach.classList.toggle('done', !guide && step?.id === 'won');
    coach.classList.toggle('guided', !!guide);
    const { skip } = this.els;
    if (guide && !skip.isConnected) coach.insertBefore(skip, coach.lastElementChild);
    if (!guide && skip.isConnected) skip.remove();
    // The wisp's page takes the keyboard while the guide asks to be told it has been read.
    for (const page of this.els.bookBox.querySelectorAll<HTMLElement>('.hk-spec')) {
      if (guide?.id === 'spec' && page.dataset.actor === 'wisp') page.tabIndex = 0;
      else page.removeAttribute('tabindex');
    }
    this.guideId = guide?.id ?? '';
    if (!step) {
      this.coachId = '';
      this.strongTile = null;
      this.aimStep = null;
      this.layoutGuide();
      return;
    }
    this.els.coachTag.textContent = `${guide ? 'Guide' : 'Tutorial'}, ${this.level.name}`;
    this.els.coachText.textContent = step.text;
    const aim: GuideAim | null = guide ? guide.aim : (coachNow?.target ?? null);
    this.strongTile = guide?.id === 'tile' && aim?.kind === 'tile' ? { x: aim.x, y: aim.y } : null;
    // A tile is lit on the board: the coach's own tile, or the guide's strongest one (syncScene).
    if (!guide && aim?.kind === 'tile') this.coachTile = { x: aim.x, y: aim.y };
    const selector = aim ? this.selectorOf(aim) : null;
    const target = selector ? this.root.querySelector<HTMLElement>(selector) : null;
    this.markAimedPage(target, aim?.kind);
    // The first and last steps of the guide do not pulse the page; the arrow and the ring are its pointing.
    if (!guide) target?.classList.add('pulse');
    this.aimStep = guide
      ? { id: guide.id, aim, spot: guide.spot, dim: guide.dim }
      : this.level.id === 'night1' && aim
        ? { id: step.id, aim, spot: null, dim: false }
        : null;
    if (target && step.id !== this.coachId) {
      // Night I's steps keep their sentence in the window too, as the guide's do.
      if (guide || this.level.id === 'night1') this.bringIntoView(target);
      else if (this.coachId !== '' && target.scrollIntoView) {
        const rect = target.getBoundingClientRect();
        const height = this.doc.defaultView?.innerHeight ?? 800;
        if (rect.top < 0 || rect.bottom > height - 90) target.scrollIntoView({ block: 'center', behavior: this.services.reduced() ? 'auto' : 'smooth' });
      }
    }
    this.coachId = step.id;
    this.layoutGuide();
  }

  /**
   * On a stacked screen the thing a step points at may lie below the window or under the sticky dock. The page scrolls just far enough to
   * show it above the dock. The sentence is on a slip under the board, and the steps of the guide are placed so that the slip stays in the
   * window too; where it cannot (a slot far down the book), the thing to tap comes first and the live region says the sentence.
   */
  private bringIntoView(target: HTMLElement): void {
    // On the desktop layout the book scrolls inside its column: bring the thing to the middle of it, at once, before the page is measured.
    const book = this.els.bookBox;
    if (book.contains(target) && book.scrollHeight > book.clientHeight + 1 && book.scrollTo) {
      const b = book.getBoundingClientRect();
      const t = target.getBoundingClientRect();
      if (t.height > 0 && (t.top < b.top || t.bottom > b.bottom)) book.scrollTo({ top: book.scrollTop + (t.top - b.top) - (b.height - t.height) / 2, behavior: 'auto' });
    }
    const win = this.doc.defaultView;
    if (!win?.scrollBy) return;
    const rect = target.getBoundingClientRect();
    if (rect.height === 0) return;
    const dock = this.els.dock.getBoundingClientRect();
    // The pen circle round the thing is a little larger than the thing: leave room for it above the dock.
    const floor = dock.height > 0 && dock.top > 0 ? dock.top - 26 : win.innerHeight - 100;
    let by = rect.bottom > floor ? rect.bottom - floor : rect.top < 8 ? rect.top - 8 : 0;
    if (by !== 0) win.scrollBy({ top: by, behavior: this.services.reduced() ? 'auto' : 'smooth' });
  }

  /** The page whose line is circled has room above and under the line, so that the loop is an ellipse that stays on the paper (parchment PM5.6). Marked before the page is measured or scrolled to. */
  private markAimedPage(target: Element | null, kind: string | undefined): void {
    for (const page of Array.from(this.root.querySelectorAll('.hk-spec[data-aimed]'))) if (page !== target || kind !== 'page') page.removeAttribute('data-aimed');
    if (target && kind === 'page') target.setAttribute('data-aimed', '');
  }

  /** The line boxes of the words inside an element, in window pixels. Empty where the page has no layout. */
  private wordBoxes(element: Element | null): { left: number; top: number; right: number; bottom: number }[] {
    const out: { left: number; top: number; right: number; bottom: number }[] = [];
    if (!element) return out;
    const walker = this.doc.createTreeWalker(element, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || node.parentElement?.closest('.sr-only, [hidden]')) continue;
      const range = this.doc.createRange();
      range.selectNodeContents(node);
      if (typeof range.getClientRects !== 'function') continue;
      for (const r of Array.from(range.getClientRects())) if (r.width > 1 && r.height > 1) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    return out;
  }

  /** The box that holds all of `boxes`, or `null` for none. */
  private unionOf(boxes: readonly Box[]): Box | null {
    if (boxes.length === 0) return null;
    return { left: Math.min(...boxes.map((b) => b.left)), top: Math.min(...boxes.map((b) => b.top)), right: Math.max(...boxes.map((b) => b.right)), bottom: Math.max(...boxes.map((b) => b.bottom)) };
  }

  /** What is drawn on an open line: the caret and the ink line after it (the hidden words `insert here` lie between them). */
  private slotInk(slot: Element | null): Box | null {
    if (!slot) return null;
    const caret = this.rectOf(slot.querySelector('svg'));
    if (!caret) return null;
    const win = this.doc.defaultView;
    const text = slot.querySelector('.hk-slot-text')?.getBoundingClientRect();
    const style = win?.getComputedStyle(slot);
    const gap = parseFloat(style?.columnGap ?? '') || 0;
    const line = parseFloat(win?.getComputedStyle(slot, '::after').width ?? '') || 110;
    const right = (text && text.width > 0 ? text.right : caret.left + caret.width) + gap + line;
    return { left: caret.left, top: caret.top, right, bottom: caret.top + caret.height };
  }

  /**
   * Where the pen goes round a line of words: an ellipse that holds the whole of `words` and lies on `paper`, or where none fits a rounded
   * rectangle that hugs them. The centre of the circle is then inside the words' box, and never on the empty end of the paper.
   */
  private aroundLine(words: Box | null, fallback: Rect, paper: Rect, page: readonly Box[]): { point: { x: number; y: number }; around?: SpotModel['around'] } {
    if (!words) return { point: { x: fallback.left + fallback.width / 2, y: fallback.top + fallback.height / 2 } };
    // The other words of the page are the ones that are not part of the line itself.
    const others = page.filter((w) => !((w.left + w.right) / 2 > words.left && (w.left + w.right) / 2 < words.right && (w.top + w.bottom) / 2 > words.top && (w.top + w.bottom) / 2 < words.bottom));
    const e = ellipseAround(words, { left: paper.left, top: paper.top, right: paper.left + paper.width, bottom: paper.top + paper.height }, others);
    if (e) return { point: { x: e.x, y: e.y }, around: { width: e.width, height: e.height, shape: 2 } };
    const point = { x: (words.left + words.right) / 2, y: (words.top + words.bottom) / 2 };
    return { point, around: { width: words.right - words.left + 20, height: words.bottom - words.top + 14, shape: 4 } };
  }

  /** The window rectangle of an element, or `null` when it is not drawn. */
  private rectOf(element: Element | null): Rect | null {
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
  }

  /** Puts the spotlight, the ring and the arrow where the step's things are on the page now. Called whenever the page may have moved. */
  private layoutGuide(): void {
    if (!this.spotlight) return;
    const step = this.aimStep;
    const win = this.doc.defaultView;
    if (!step || !win) {
      this.spotlight.render(null, { width: 0, height: 0 });
      return;
    }
    const selector = step.aim ? this.selectorOf(step.aim) : null;
    const aimEl = selector ? this.root.querySelector<HTMLElement>(selector) : null;
    this.markAimedPage(step.aim ? aimEl : null, step.aim?.kind);
    const aimRect = this.rectOf(aimEl);
    let point: { x: number; y: number } | null = null;
    let around: SpotModel['around'];
    if (step.aim?.kind === 'tile') point = this.scene.tilePoint(step.aim.x, step.aim.y);
    // A page is aimed at by its line: the pen goes round the line number and the sentence, on the paper (parchment PM5.6).
    else if (aimRect && step.aim?.kind === 'page') {
      const line = aimEl?.querySelector('.hk-line') ?? null;
      const words = this.unionOf([...this.wordBoxes(line?.querySelector('.hk-ln') ?? null), ...this.wordBoxes(line?.querySelector('.hk-txt') ?? null)]);
      ({ point, around } = this.aroundLine(words, aimRect, aimRect, this.wordBoxes(aimEl)));
    }
    // An open line is aimed at by what is drawn on it, the caret and the short ink line, and not by the empty paper at its middle.
    else if (aimRect && step.aim?.kind === 'slot') {
      ({ point, around } = this.aroundLine(this.slotInk(aimEl), aimRect, this.rectOf(aimEl?.closest('.hk-spec') ?? null) ?? aimRect, this.wordBoxes(aimEl?.closest('.hk-spec') ?? null)));
    }
    // A card is aimed at on its right end, past the words of the rule.
    else if (aimRect && step.aim?.kind === 'blank') {
      // The first word of the blank card: the arrow points at what to tap.
      const word = this.rectOf(aimEl?.querySelector('.word') ?? null);
      point = word ? { x: word.left + word.width / 2, y: word.top + word.height / 2 } : { x: aimRect.left + aimRect.width / 2, y: aimRect.top + aimRect.height / 2 };
    } else if (aimRect && step.aim?.kind === 'card') {
      point = { x: aimRect.left + aimRect.width - 36, y: aimRect.top + aimRect.height / 2 };
      // Where the words of the card run to its right edge (a phone), the pen goes round the whole card instead of over its words.
      const spot = { left: point.x - 30, top: point.y - 30, right: point.x + 30, bottom: point.y + 30 };
      if (this.wordBoxes(aimEl).some((w) => w.left < spot.right && spot.left < w.right && w.top < spot.bottom && spot.top < w.bottom)) {
        point = { x: aimRect.left + aimRect.width / 2, y: aimRect.top + aimRect.height / 2 };
        around = { width: Math.min(aimRect.width + 16, win.innerWidth - 8), height: aimRect.height + 24, shape: 8 };
      }
    }
    // Ring midnight is circled round the bell, never over the words on its label (object-ui O5.1).
    else if (aimRect && step.aim?.kind === 'ring') {
      const bell = this.rectOf(aimEl?.querySelector('.bell-art') ?? null) ?? aimRect;
      point = { x: bell.left + bell.width / 2, y: bell.top + bell.height / 2 };
      around = { width: bell.width + 10, height: bell.height + 14, shape: 2 };
    }
    // A page action is circled all round, hand and words, so that no stroke of the pen lies on the words (object-ui O5.1).
    else if (aimRect && (step.aim?.kind === 'retry' || step.aim?.kind === 'next')) {
      point = { x: aimRect.left + aimRect.width / 2, y: aimRect.top + aimRect.height / 2 };
      // The pen circle is no wider than the paper the action is written on (or the window), and keeps inside it, so that no stroke of it lies on the dark desk.
      const holder = this.rectOf(aimEl?.closest('.verdict, .journal-page, .draw-ledger') ?? null);
      const lo = (holder ? holder.left : 0) + 6;
      const hi = (holder ? holder.left + holder.width : win.innerWidth) - 6;
      const width = Math.min(aimRect.width * 1.3 + 30, hi - lo);
      point.x = Math.min(Math.max(point.x, lo + width / 2), hi - width / 2);
      around = { width, height: aimRect.height * 1.25 + 12, shape: 4 };
    } else if (aimRect) point = { x: aimRect.left + aimRect.width / 2, y: aimRect.top + aimRect.height / 2 };
    const spots: Record<NonNullable<GuideSpot>, Rect | null> = {
      aim: aimRect,
      board: this.rectOf(this.els.canvas.parentElement),
      verdict: this.rectOf(this.els.verdict),
      book: this.rectOf(this.els.bookBox),
    };
    const holes = [step.spot ? spots[step.spot] : null, this.els.coach.hidden ? null : this.rectOf(this.els.coach)].filter((r): r is Rect => r !== null);
    // Under happy-dom nothing has a size: the layer still says which step it is.
    // The buttons of the ledger sit under the words of the outcome: their arrow comes from below, so that it does not cover the note.
    const side = step.aim?.kind === 'retry' || step.aim?.kind === 'next' ? 'below' : undefined;
    // The arrow goes through the space between the lines of text of the whole screen, and a mark is drawn in the ink of the surface under it (parchment PM5).
    const avoid = [...this.wordBoxes(this.root), ...Array.from(this.root.querySelectorAll('.seals')).flatMap((e) => this.rectOf(e) ?? []).map((r) => ({ left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height }))];
    const surfaceAt = (x: number, y: number): 'paper' | 'desk' => (this.doc.elementsFromPoint?.(x, y) ?? []).some((e) => e.closest?.(PAPER_SURFACES)) ? 'paper' : 'desk';
    this.spotlight.render({ id: step.id, dim: step.dim, holes, aim: point, side, around, avoid, surfaceAt }, { width: win.innerWidth, height: win.innerHeight });
  }

  // ---- the night ----

  private clearTimers(): void {
    for (const t of this.timers.splice(0)) clearTimeout(t);
  }

  private ring(): void {
    if (this.phase !== 'plan') return;
    this.services.sfx.unlock();
    this.services.sfx.scene('night');
    this.run = runNight(this.level, this.plan, this.registry);
    // Ringing is reading the page, and a night the guide sees lost is a lesson it counts (F2.3).
    this.guideRead = true;
    if (this.guideOn && this.run.outcome === 'lost') this.guideLosses++;
    this.phase = 'night';
    this.selection = null;
    this.hover = null;
    this.clearWhisper();
    this.updateCarry();
    this.cursor = 0;
    this.els.canvas.blur();
    this.bar.reset(this.run.bells);
    this.show(0, 'jump');
    this.bar.dispatch({ type: 'play' });
    this.bar.dispatch({ type: 'advance' });
  }

  private backToPlan(): void {
    this.clearTimers();
    // A guide that has been finished is over once the player goes back to planning.
    if (this.guideFinished) {
      this.guideOn = false;
      this.guideFinished = false;
      this.coachOn = false;
    }
    this.bar.reset(0);
    this.phase = 'plan';
    this.run = null;
    this.cursor = 0;
    this.selection = null;
    this.setFocus(null);
    this.els.verdict.replaceChildren();
    this.els.verdict.className = 'verdict';
    this.els.dawn.hidden = true;
    this.services.sfx.nightFalls();
    this.refresh();
    this.announce('Back to planning. Your setup is as you left it.');
  }

  private onReplay(state: ReplayState, action: ReplayAction): void {
    if (this.phase !== 'night' || !this.run || action.type === 'reset') return;
    const forward = state.cursor === this.cursor + 1 && (action.type === 'advance' || action.type === 'step');
    this.show(state.cursor, forward ? 'forward' : 'jump');
  }

  /**
   * Shows the night at a cursor. What is shown is a function of the recording and the cursor. Only a step forward by
   * one bell plays sound, threads, glides and the end sequences; any other move snaps and stays silent.
   */
  private show(cursor: number, how: 'forward' | 'jump'): void {
    const run = this.run;
    if (!run) return;
    const { recording } = run;
    const forward = how === 'forward';
    const atEnd = cursor === run.bells;
    const lost = atEnd && run.outcome === 'lost';
    const won = atEnd && run.outcome === 'won';
    const speed = this.bar.speed;
    const frame = recording.frames[cursor]!;
    const state = bookState(recording, cursor, { final: won, struck: lost ? run.struck : [] });
    this.cursor = cursor;
    this.clearTimers();

    this.preview = frame;
    this.book.update(
      bookViewOf(frame, this.registry, this.names, {
        marks: state.marks,
        tally: state.tally,
        bleed: new Set(state.written.map((w) => w.lineId)),
        animate: forward,
      }),
    );

    const chips = new Map<string, number>();
    for (const f of state.fired) chips.set(f.actor, f.index + 1);
    this.scene.setPhase(won ? 'dawn' : lost ? 'caught' : 'night');
    this.scene.setNumerals(Object.fromEntries(frame.actors.map((a) => [a.id, this.names.numeral(a.id)])));
    this.scene.setChips(chips);
    this.scene.setMarks({ hover: null, preview: null, cursor: null, coach: null, focus: this.focus, trails: [], glow: [], strong: null });
    this.scene.setWorld(frame, { animate: forward, tickMs: (speed === 2 ? 260 : 620) - 60 });
    this.renderTray();
    this.renderClock();
    this.renderVerdict(won, lost, forward);
    // After the verdict, so that the coach can point at its buttons.
    this.renderCoach();
    this.renderHint();

    if (!forward) return;
    // The sound of the bell: the toll and the music, the ghosts, the lines that ran, the rewrite, the sting or the dawn.
    for (const cue of nightCues(run, cursor, stepSeconds(speed, this.services.reduced()))) this.services.sfx.play(cue);
    for (const fired of state.fired) {
      const line = this.book.lineElement(fired.lineId);
      const to = this.scene.actorPoint(fired.actor);
      if (!line || !to) continue;
      const rect = line.getBoundingClientRect();
      const girl = this.preview.actors.find((a) => a.id === fired.actor)?.kind === 'girl';
      this.fx.thread({ x: rect.left + 10, y: rect.top + rect.height / 2 }, to, {
        ms: THREAD_MS[speed],
        color: girl ? 'rgba(232, 217, 181, .9)' : 'rgba(127, 209, 199, .95)',
      });
    }
    if (won) this.dawnSequence(state.marks);
  }

  /** The dawn: lines that never ran burn one after the other (with a crackle) while the ones that ran turn gold. The dawn's sound comes with the last bell's cues. */
  private dawnSequence(marks: ReadonlyMap<number, string>): void {
    this.els.dawn.hidden = false;
    this.els.dawn.style.animation = 'none';
    void this.els.dawn.offsetWidth;
    this.els.dawn.style.animation = '';
    for (const burning of burnPlan(this.preview, marks)) {
      this.timers.push(
        setTimeout(() => {
          const element = this.book.lineElement(burning.lineId);
          if (!element) return;
          this.fx.ash(element.getBoundingClientRect());
          this.services.sfx.play(burnCue(this.preview, burning.actor, 0));
        }, burning.delayMs),
      );
    }
  }

  private renderVerdict(won: boolean, lost: boolean, forward: boolean): void {
    const box = this.els.verdict;
    const run = this.run;
    box.replaceChildren();
    box.className = 'verdict';
    if (!run || (!won && !lost)) {
      this.els.dawn.hidden = true;
      return;
    }
    const doc = this.doc;
    const actions = el(doc, 'div', 'actions');
    let primary: HTMLButtonElement;
    if (lost) {
      const text = lossText(run);
      box.classList.add('lost');
      box.append(el(doc, 'p', 'head', text.headline));
      for (const sentence of text.sentences) box.append(el(doc, 'p', '', sentence));
      primary = pageAction(doc, 'button', 'Try again');
      primary.id = 'retry';
      primary.addEventListener('click', () => this.backToPlan());
      this.els.dawn.hidden = true;
    } else {
      if (this.level.drawn) {
        /* A drawn night is not one of the nights: nothing is kept. */
      } else if (this.level.challenge) this.services.progress.markChallengeBeaten(this.level.id);
      else this.services.progress.markCleared(this.level.id);
      if (hasCoach(this.level)) this.services.progress.markCoachDone(this.level.id);
      const text = dawnText(run, solveCounts(this.level));
      box.classList.add('won');
      box.append(el(doc, 'p', 'head', text.headline));
      for (const sentence of text.sentences) box.append(numbered(doc, 'p', '', sentence));
      this.renderSeals(box, run);
      // A challenge leads back to the nights. A night leads to the next night, and the last night to the last page.
      const index = this.services.levels.findIndex((l) => l.id === this.level.id);
      const next = this.level.challenge ? undefined : this.services.levels[index + 1];
      const words = this.level.drawn ? 'Back to the drawing' : next ? `Go to ${next.id === 'prologue' ? next.name : `Night ${levelInfo(next).numeral}`}` : this.level.challenge ? 'Back to the nights' : 'Read the last page';
      primary = pageAction(doc, 'button', words);
      primary.id = 'next';
      primary.addEventListener('click', () => {
        window.location.hash = this.level.drawn ? editHash(this.level.drawn.code) : this.level.challenge ? '#/nights' : next ? `#/night/${next.id}` : '#/ending';
      });
      if (!forward) this.els.dawn.hidden = true;
    }
    actions.append(primary);
    box.append(actions);
    if (forward) {
      this.announce(lost ? 'She is gone.' : `Dawn. She is still asleep. ${box.querySelector('.seal-summary')?.textContent ?? ''}`.trim());
      primary.focus({ preventScroll: true });
      // Only when it is out of sight (a phone): on desktop the outcome stands in the side column and the page stays.
      const rect = box.getBoundingClientRect();
      const height = this.doc.defaultView?.innerHeight ?? 0;
      if (height > 0 && (rect.top < 0 || rect.bottom > height)) box.scrollIntoView?.({ block: 'nearest', behavior: this.services.reduced() ? 'auto' : 'smooth' });
    }
  }

  /** The three seals of this run: which were earned (kept for good), why each missed one was missed, and the fewest pieces. */
  private renderSeals(box: HTMLElement, run: NightRun): void {
    const doc = this.doc;
    const minimum = minimumPieces(this.level);
    const report = sealsOf(run, minimum, this.names);
    const earned = earnedSeals(report);
    if (!this.level.drawn) this.services.progress.earnSeals(this.level.id, earned);
    // The seals and the fewest pieces share one row, to keep the dawn short enough for the spec pages under it.
    const block = el(doc, 'div', 'seal-block');
    // The badge is at the right end of the ledger: its caption lines up with its right edge, so that it never reaches past the window.
    const pieces = piecesBadge(doc, minimum);
    pieces.dataset.tipPos = 'end';
    block.append(sealRow(doc, earned, '', true), pieces);
    box.append(block);
    const words = earned.map((id) => SEAL_LABEL[id]);
    const joined = words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
    box.append(el(doc, 'p', 'seal-line seal-summary', words.length > 0 ? `Tonight you earned the ${joined} ${words.length === 1 ? 'seal' : 'seals'}.` : 'No seal earned tonight.'));
    for (const id of SEAL_IDS) {
      if (report[id].earned) continue;
      const line = el(doc, 'p', 'seal-line seal-missed');
      line.dataset.seal = id;
      // The seal is the lead of the reason: a small blind impression of the seal with its mark; its words are for assistive technology.
      const mini = el(doc, 'span', 'seal-word');
      mini.innerHTML = waxSeal(seedOf(`wax ${this.level.id} ${id}`), SEAL_ICONS[id], 'blind');
      line.append(mini, el(doc, 'span', 'sr-only', `${SEAL_LABEL[id]} seal missed. `), doc.createTextNode(report[id].why));
      box.append(line);
    }
  }

  // ---- keyboard ----

  private describe(tile: Tile): string {
    const world = this.preview;
    const parts = [`Column ${tile.x + 1}, row ${tile.y + 1}.`];
    const piece = pieceAt(this.plan, tile.x, tile.y);
    if (piece) parts.push(`${ITEM_LABEL[piece.type] ?? piece.type} here.`);
    const actor = world.actors.find((a) => a.pos.x === tile.x && a.pos.y === tile.y);
    if (actor) parts.push(`${this.names.title(actor.id)} starts here.`);
    if (!piece && !actor) parts.push(isFreeTile(this.level, this.plan, tile.x, tile.y) ? 'Free floor.' : 'Not free.');
    return parts.join(' ');
  }

  private onKey(e: KeyboardEvent): void {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = step[e.key];
    if (d) {
      const { map } = this.preview;
      const x = this.keyboard.x + d[0];
      const y = this.keyboard.y + d[1];
      if (x >= 0 && y >= 0 && x < map.w && y < map.h && !map.walls.has(y * map.w + x)) {
        this.keyboard = { x, y };
        this.hover = null;
        this.syncScene();
        this.announce(this.describe(this.keyboard));
      }
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      this.selection = null;
      this.refresh();
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const { x, y } = this.keyboard;
    if (this.phase === 'plan' && this.selection?.kind === 'item') this.placeAt(x, y);
    else if (this.phase !== 'plan' || !this.pickUp(x, y)) {
      const actor = this.preview.actors.find((a) => a.pos.x === x && a.pos.y === y);
      if (actor) this.setFocus(this.focus === actor.id ? null : actor.id);
    }
  }
}

const coachHide = (coach: HTMLElement): HTMLElement => coach.querySelector<HTMLElement>('#coach-hide')!;

/** The play screen of a level that is already known: a night, a challenge, or a night that a player drew. */
export function mountLevel(root: HTMLElement, services: Services, level: LevelDef): Screen {
  return new PlayScreen(root, services, level);
}

export const mountPlay: Mount = (root, services, go, route) => {
  const level = [...services.levels, ...services.challenges, ...(services.inks ?? [])].find((l) => route.screen === 'night' && l.id === route.id);
  if (!level) throw new Error('no such level');
  // A challenge is locked until its night has been survived: the address shows the level select instead.
  if (level.challenge && !services.progress.challengeOpen(level.challenge.of)) {
    go({ screen: 'nights' });
    return { destroy() {} };
  }
  return new PlayScreen(root, services, level);
};

/**
 * The range a condition word draws: the diamond round each thing the line's condition is about, as far as the vocabulary says it
 * reaches (`NEAR`). It reads the line's own rule in the world on show, so a rewritten or inserted line draws its own.
 */
export function reachOf(world: World, lineId: number, actorId: string): RangeMark[] {
  const line = world.actors.flatMap((a) => a.lines).find((l) => l.id === lineId);
  const items = (type: string, lit = false) => world.items.filter((i) => i.type === type && (!lit || i.state.lit === true));
  const around = (things: { x: number; y: number }[], r: number, tone: RangeMark['tone']): RangeMark[] => things.map((p) => ({ x: p.x, y: p.y, r, tone }));
  switch (line?.rule.cond) {
    case 'bell_near':
      return around(items('bell').map((i) => i.pos), NEAR.bell, 'bell');
    case 'candle_near':
      return around(items('candle', true).map((i) => i.pos), NEAR.candle, 'candle');
    case 'salt_adjacent':
      return around(items('salt').map((i) => i.pos), NEAR.salt, 'bell');
    case 'girl_near':
      return around(world.actors.filter((a) => a.kind === 'girl').map((a) => a.pos), NEAR.girl, 'ghost');
    case 'ghost_near':
      return around(world.actors.filter((a) => a.kind !== 'girl' && a.id !== actorId).map((a) => a.pos), NEAR.ghost, 'ghost');
    default:
      return [];
  }
}
