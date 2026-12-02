import { SpecBook, UI_GLYPH, bookState, recordMoves, stampButton } from 'haunt-kit';
import type { Recording, ReplayAction, ReplayState } from 'haunt-kit';
import { coachStep } from './coach';
import type { CoachInput, CoachTarget } from './coach';
import { runCheck } from './check';
import type { Outcome } from './check';
import { clampLine, composeRule, initialComposer, presetState } from './composer';
import type { ComposerState } from './composer';
import { el } from './dom';
import { PROPS, buildWithRules, registry } from './level';
import { monitorFrame } from './monitor/frame';
import type { MonitorMode } from './monitor/frame';
import { reducedMotion } from './motion';
import { clearRules, freshRules, insertRule, keyAt, removeRule, toInserts } from './rules';
import type { Rules } from './rules';
import { Progress, safeStorage } from './storage';
import type { StorageLike } from './storage';
import { propsBookView } from './view/book';
import { CoachView } from './view/coach';
import { ComposerView } from './view/composer';
import { MonitorView } from './view/monitor';
import { SafetyPanel } from './view/safety';
import { ReportView, VerdictView } from './view/verdict';
import { VISITOR } from './vocab';
import { explainOutcome, statusLine } from './wording';
import type { FailureText } from './wording';

/** What the app needs from the browser. The real ones are made by `createServices`; tests pass fakes. */
export interface Services {
  storage: StorageLike;
  reducedMotion(): boolean;
  /** Runs `fn` after `ms` milliseconds and returns the function that cancels it. */
  schedule(fn: () => void, ms: number): () => void;
  clipboard: { writeText(text: string): Promise<void> } | null;
  /** Calls `fn` before the next paint and returns the function that cancels it. */
  frame(fn: (now: number) => void): () => void;
  devicePixelRatio(): number;
}

/** How long the monitor shows the search before the result, in ms. A beat for the eye; the check itself has already run. */
export const CHECK_BEAT_MS = 700;

/** What the monitor and the book are showing. */
type Phase = 'standby' | 'searching' | 'footage';

/** The page. It owns the state, runs the views and keeps them in step. */
export class ScareCueApp {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private readonly progress: Progress;
  private readonly book: SpecBook;
  private readonly safety: SafetyPanel;
  private readonly composerView: ComposerView;
  private readonly monitor: MonitorView;
  private readonly verdict: VerdictView;
  private readonly report: ReportView;
  private readonly coach: CoachView;
  private readonly rightCol: HTMLElement;
  private readonly checkButton: HTMLButtonElement;
  private readonly clearButton: HTMLButtonElement;

  private rules: Rules = freshRules();
  private composer: ComposerState = initialComposer(registry);
  private outcome: Outcome | null = null;
  private failure: FailureText | null = null;
  private phase: Phase = 'standby';
  private cursor = 0;
  private cancelBeat: (() => void) | null = null;
  /** The coach is shown until the user hides it or reaches a safe result; once, ever. */
  private coachShown: boolean;
  private everChecked = false;
  /** The property that failed first in the last unsafe result. Kept when the result is discarded. */
  private lastFailed: string | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly services: Services,
  ) {
    this.doc = root.ownerDocument;
    this.progress = new Progress(services.storage);
    this.coachShown = !this.progress.coachDone();
    this.element = el(this.doc, 'div', 'sc-app hk-paper');

    const top = el(this.doc, 'header', 'sc-top');
    const kit = el(this.doc, 'span', 'sc-kit', 'The same rule engine and spec book as ');
    const link = el(this.doc, 'a', '', 'Midnight Ward');
    link.href = '../midnight-ward/';
    kit.append(link);
    top.append(el(this.doc, 'h1', '', 'Scare Cue'), el(this.doc, 'span', 'sc-tag', 'a Haunt Kit tool for home haunters'), kit);
    const lede = el(
      this.doc,
      'p',
      'sc-lede',
      'Guests arrive at eight. The checker tries every walk a visitor can take through the garage. Two safety rules must hold on all of them.',
    );

    const coachRoot = el(this.doc, 'section');
    const stage = el(this.doc, 'div', 'sc-stage');
    const left = el(this.doc, 'div', 'sc-left');
    const right = el(this.doc, 'div', 'sc-right');
    this.rightCol = right;

    const monitorRoot = el(this.doc, 'section');
    const controls = el(this.doc, 'div', 'sc-controls');
    // The one primary of the screen is a wax stamp; the other action is ink.
    this.checkButton = stampButton(this.doc, 'Check all visitor paths', UI_GLYPH.tick, 'sc-check');
    this.clearButton = el(this.doc, 'button', 'hk-ink sc-clear', 'Remove all rules');
    this.clearButton.type = 'button';
    controls.append(this.checkButton, this.clearButton);
    const verdictRoot = el(this.doc, 'section');
    const reportRoot = el(this.doc, 'section');
    // The monitor stands in its bezel on the bench.
    const bezel = el(this.doc, 'div', 'sc-bezel');
    const replayRoot = el(this.doc, 'div', 'sc-replay');
    bezel.append(monitorRoot, replayRoot);
    left.append(bezel, controls);

    const composerRoot = el(this.doc, 'form', '');
    const bookRoot = el(this.doc, 'section', 'sc-book');
    bookRoot.setAttribute('aria-label', 'Prop specs');
    const safetyRoot = el(this.doc, 'section', '');
    // The right column reads top to bottom: what happened, how to fix it, the rules, the safety rules, the report.
    right.append(verdictRoot, composerRoot, bookRoot, safetyRoot, reportRoot);
    stage.append(left, right);

    const foot = el(this.doc, 'footer', 'sc-foot', 'The same kit also reads a Kiro requirements.md: ');
    const lint = el(this.doc, 'a', '', 'Spec Lint');
    lint.href = '../spec-lint/';
    foot.append(lint);
    this.element.append(top, lede, coachRoot, stage, foot);
    root.replaceChildren(this.element);

    this.monitor = new MonitorView(monitorRoot, services, { onReplay: (state, action) => this.onReplay(state, action), replayRoot });
    this.coach = new CoachView(coachRoot, {
      onHide: () => {
        this.progress.markCoachDone();
        this.coachShown = false;
        this.render();
      },
    });
    this.verdict = new VerdictView(verdictRoot);
    this.report = new ReportView(reportRoot, services);
    this.composerView = new ComposerView(composerRoot, registry, {
      onChange: (state) => {
        this.composer = clampLine(state, this.rules);
        this.render();
      },
      onInsert: () => this.insertFromComposer(),
      onPreset: (preset) => {
        this.composer = presetState(preset);
        this.render();
      },
    });
    this.book = new SpecBook(
      bookRoot,
      {
        onRemove: (lineId) => this.removeLine(lineId),
        // The caret of the line a rule goes at: a mark in the margin of the page of the prop being written.
        onSlot: (actor, at) => {
          this.composer = clampLine({ ...this.composer, actor, at }, this.rules);
          this.render();
        },
      },
      { glyphs: { slot: UI_GLYPH.caret, slotText: 'insert here', remove: UI_GLYPH.close } },
    );
    this.safety = new SafetyPanel(safetyRoot);
    this.checkButton.addEventListener('click', () => this.check());
    this.clearButton.addEventListener('click', () => this.changeRules(clearRules(this.rules)));
    this.render();
  }

  /** The house with the rules as they stand, before any bell. */
  private world() {
    return buildWithRules(toInserts(this.rules));
  }

  /** What the monitor and the book read: the footage of the last check, or the house on standby. */
  private recording(): Recording {
    if (this.outcome && this.phase === 'footage') return this.outcome.footage.recording;
    return recordMoves(this.world(), registry, VISITOR, []);
  }

  /** Puts the rule the composer describes into the chosen prop at the chosen line. */
  private insertFromComposer(): void {
    const next = insertRule(this.rules, this.composer.actor, this.composer.at, composeRule(this.composer, registry));
    if (next) this.changeRules(next);
  }

  /** The user took an added rule out by its line in the book. */
  private removeLine(lineId: number): void {
    const world = this.recording().frames[this.cursor]!;
    for (const prop of PROPS) {
      const index = world.actors.find((a) => a.id === prop.id)?.lines.findIndex((l) => l.id === lineId) ?? -1;
      const key = index >= 0 ? keyAt(this.rules, prop.id, index) : null;
      if (key !== null) {
        this.changeRules(removeRule(this.rules, key));
        return;
      }
    }
  }

  /** Any change of the rules: the old result no longer describes them, so it goes. The composer keeps its choices. */
  private changeRules(rules: Rules): void {
    this.rules = rules;
    this.composer = clampLine(this.composer, rules);
    this.discard();
    this.render();
  }

  private discard(): void {
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.outcome = null;
    this.failure = null;
    this.phase = 'standby';
    this.cursor = 0;
    this.monitor.replay.reset(0);
  }

  /** Runs the check. The search is done at once; the monitor shows it for a beat before the result appears. */
  private check(): void {
    if (this.phase === 'searching') return;
    const outcome = runCheck(this.rules);
    this.discard();
    this.phase = 'searching';
    this.render();
    this.cancelBeat = this.services.schedule(
      () => {
        this.cancelBeat = null;
        this.outcome = outcome;
        this.failure = explainOutcome(outcome);
        this.everChecked = true;
        this.lastFailed = this.failure?.property ?? null;
        this.phase = 'footage';
        const length = outcome.footage.recording.traces.length;
        this.monitor.replay.reset(length);
        // With reduced motion the footage does not play by itself: it stops on the last bell, and the user steps back.
        this.monitor.replay.dispatch({ type: this.services.reducedMotion() ? 'end' : 'play' });
        if (outcome.verdict === 'safe') this.progress.markCoachDone();
        this.rightCol.scrollTop = 0;
        this.render();
      },
      this.services.reducedMotion() ? 0 : CHECK_BEAT_MS,
    );
  }

  private onReplay(state: ReplayState, _action: ReplayAction): void {
    this.cursor = state.cursor;
    this.render();
  }

  private render(): void {
    const recording = this.recording();
    const cursor = Math.min(this.cursor, recording.frames.length - 1);
    const footage = this.phase === 'footage' && this.outcome !== null;

    const struck = footage && this.failure?.blamed && cursor === recording.traces.length ? [this.failure.blamed.lineId] : [];
    const state = footage ? bookState(recording, cursor, { struck }) : null;
    this.book.update(
      propsBookView(recording.frames[cursor]!, registry, { marks: state?.marks, tally: state?.tally, animate: !this.services.reducedMotion(), slotsFor: this.composer.actor }),
    );
    this.book.setHotSlot({ actor: this.composer.actor, at: this.composer.at });

    this.safety.update(footage ? this.outcome!.properties : null);
    this.verdict.update(footage ? this.outcome : null, this.failure);
    this.report.update(footage ? this.outcome : null);
    this.composerView.update(this.composer, this.rules);

    const mode: MonitorMode = this.phase === 'searching' ? 'searching' : footage ? (this.outcome!.footage.kind === 'sample' ? 'clear' : 'footage') : 'standby';
    const frame = monitorFrame(recording, cursor, mode);
    this.monitor.show(frame);
    this.monitor.setStatus(statusLine(frame));

    this.renderCoach(recording, cursor);

    this.checkButton.disabled = this.phase === 'searching';
    this.checkButton.setAttribute('aria-busy', String(this.phase === 'searching'));
    this.clearButton.disabled = toInserts(this.rules).length === 0 || this.phase === 'searching';
  }

  /** What the coach says now, and the control it points at. */
  private renderCoach(recording: Recording, cursor: number): void {
    if (!this.coachShown) {
      this.coach.show(null, null, false);
      return;
    }
    const failure = this.phase === 'footage' ? this.failure : null;
    const shadowed = failure?.shadowed[0];
    const input: CoachInput = {
      phase: this.phase === 'searching' ? 'searching' : this.phase === 'footage' ? (this.outcome!.verdict === 'safe' ? 'safe' : 'unsafe') : this.everChecked ? 'stale' : 'start',
      lastFailed: this.lastFailed,
      rules: this.rules,
      composer: this.composer,
      shadowedKey: shadowed ? keyAt(this.rules, shadowed.actor, shadowed.index) : null,
    };
    const step = coachStep(input);
    this.coach.show(step, this.targetOf(step.target, recording, cursor), this.services.reducedMotion());
  }

  private targetOf(target: CoachTarget | null, recording: Recording, cursor: number): HTMLElement | null {
    switch (target?.kind) {
      case 'check':
        return this.checkButton;
      case 'preset':
        return this.composerView.presetButton(target.id) ?? null;
      case 'insert':
        return this.composerView.insertButton();
      case 'copy':
        return this.report.copyButton();
      case 'remove': {
        const world = recording.frames[cursor]!;
        for (const prop of PROPS) {
          const index = (this.rules.lists[prop.id] ?? []).findIndex((e) => e.t === 'rule' && e.key === target.key);
          const line = index >= 0 ? world.actors.find((a) => a.id === prop.id)?.lines[index] : undefined;
          if (line) return this.book.lineElement(line.id)?.querySelector<HTMLElement>('.hk-rm') ?? null;
        }
        return null;
      }
      default:
        return null;
    }
  }

  destroy(): void {
    this.coach.show(null, null, false);
    this.coach.destroy();
    this.cancelBeat?.();
    this.monitor.destroy();
    this.book.destroy();
    this.root.replaceChildren();
  }

  /** For tests. */
  get coachDone(): boolean {
    return this.progress.coachDone();
  }
}

export function mountApp(root: HTMLElement, services: Services): ScareCueApp {
  return new ScareCueApp(root, services);
}

/** The real services of a browser page. */
export function createServices(): Services {
  return {
    storage: safeStorage(),
    reducedMotion,
    schedule: (fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
    clipboard: globalThis.navigator?.clipboard ?? null,
    frame: (fn) => {
      const id = requestAnimationFrame(fn);
      return () => cancelAnimationFrame(id);
    },
    devicePixelRatio: () => globalThis.devicePixelRatio || 1,
  };
}
