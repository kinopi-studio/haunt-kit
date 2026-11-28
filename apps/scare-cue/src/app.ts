import { SpecBook } from 'haunt-kit';
import { clampLine, composeRule, initialComposer, presetState } from './composer';
import type { ComposerState } from './composer';
import { el } from './dom';
import { PROPS, buildWithRules, registry } from './level';
import { clearRules, freshRules, insertRule, keyAt, removeRule, toInserts } from './rules';
import type { Rules } from './rules';
import { reducedMotion } from './motion';
import { Progress, safeStorage } from './storage';
import type { StorageLike } from './storage';
import { propsBookView } from './view/book';
import { ComposerView } from './view/composer';
import { SafetyPanel } from './view/safety';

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

/** The page. It owns the state, runs the views and keeps them in step. */
export class ScareCueApp {
  readonly element: HTMLElement;
  private readonly doc: Document;
  private readonly progress: Progress;
  private readonly book: SpecBook;
  private readonly safety: SafetyPanel;
  private readonly composerView: ComposerView;
  private readonly clearButton: HTMLButtonElement;
  private rules: Rules = freshRules();
  private composer: ComposerState = initialComposer(registry);

  constructor(
    private readonly root: HTMLElement,
    private readonly services: Services,
  ) {
    this.doc = root.ownerDocument;
    this.progress = new Progress(services.storage);
    this.element = el(this.doc, 'div', 'sc-app');

    const top = el(this.doc, 'header', 'sc-top');
    const kit = el(this.doc, 'span', 'sc-kit', 'Same rule engine and spec book as ');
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

    const stage = el(this.doc, 'div', 'sc-stage');
    const left = el(this.doc, 'div', 'sc-left');
    const right = el(this.doc, 'div', 'sc-right');
    const controls = el(this.doc, 'div', 'sc-controls');
    this.clearButton = el(this.doc, 'button', 'sc-btn sc-clear', 'Remove all rules');
    this.clearButton.type = 'button';
    controls.append(this.clearButton);
    left.append(controls);
    const composerRoot = el(this.doc, 'form', '');
    const bookRoot = el(this.doc, 'section', 'sc-book');
    bookRoot.setAttribute('aria-label', 'Prop specs');
    const safetyRoot = el(this.doc, 'section', '');
    right.append(composerRoot, bookRoot, safetyRoot);
    stage.append(left, right);

    this.element.append(top, lede, stage);
    root.replaceChildren(this.element);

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
    this.book = new SpecBook(bookRoot, { onRemove: (lineId) => this.removeLine(lineId) });
    this.safety = new SafetyPanel(safetyRoot);
    this.clearButton.addEventListener('click', () => this.changeRules(clearRules(this.rules)));
    this.render();
  }

  /** The world the book shows: the props with the rules as they stand. */
  private world() {
    return buildWithRules(toInserts(this.rules));
  }

  /** Puts the rule the composer describes into the chosen prop at the chosen line. */
  private insertFromComposer(): void {
    const next = insertRule(this.rules, this.composer.actor, this.composer.at, composeRule(this.composer, registry));
    if (next) this.changeRules(next);
  }

  /** The user took an added rule out by its line in the book. */
  private removeLine(lineId: number): void {
    const world = this.world();
    for (const prop of PROPS) {
      const index = world.actors.find((a) => a.id === prop.id)?.lines.findIndex((l) => l.id === lineId) ?? -1;
      const key = index >= 0 ? keyAt(this.rules, prop.id, index) : null;
      if (key !== null) {
        this.changeRules(removeRule(this.rules, key));
        return;
      }
    }
  }

  /** Any change of the rules: the composer keeps its choices, and every view is drawn again. */
  private changeRules(rules: Rules): void {
    this.rules = rules;
    this.composer = clampLine(this.composer, rules);
    this.render();
  }

  private render(): void {
    this.book.update(propsBookView(this.world(), registry, { animate: !this.services.reducedMotion() }));
    this.safety.update(null);
    this.composerView.update(this.composer, this.rules);
    this.clearButton.disabled = toInserts(this.rules).length === 0;
  }

  destroy(): void {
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
