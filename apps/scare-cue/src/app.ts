import { SpecBook } from 'haunt-kit';
import { buildWithRules, registry } from './level';
import { el } from './dom';
import { freshRules, toInserts } from './rules';
import type { Rules } from './rules';
import { reducedMotion } from './motion';
import { Progress, safeStorage } from './storage';
import type { StorageLike } from './storage';
import { propsBookView } from './view/book';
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
  private rules: Rules = freshRules();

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
    const bookRoot = el(this.doc, 'section', 'sc-book');
    bookRoot.setAttribute('aria-label', 'Prop specs');
    const safetyRoot = el(this.doc, 'section', '');
    right.append(bookRoot, safetyRoot);
    stage.append(left, right);

    this.element.append(top, lede, stage);
    root.replaceChildren(this.element);

    this.book = new SpecBook(bookRoot, {});
    this.safety = new SafetyPanel(safetyRoot);
    this.render();
  }

  /** The world the book shows: the props with the rules as they stand. */
  private world() {
    return buildWithRules(toInserts(this.rules));
  }

  private render(): void {
    this.book.update(propsBookView(this.world(), registry, { animate: !this.services.reducedMotion() }));
    this.safety.update(null);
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
