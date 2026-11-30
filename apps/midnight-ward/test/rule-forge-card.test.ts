// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PART_TITLE, chooseWord, partsOf, pieces, sentenceOf, slipOf } from '../src/forge';
import { SAY, inkStep } from '../src/guide';
import { INK_LEVELS } from '../src/levels-ink';
import { PROLOGUE } from '../src/levels';
import { freshPlan, offeredRules, writeCard } from '../src/plan';
import { mountPlay } from '../src/screens/play';
import type { Screen } from '../src/app';
import { createRegistry } from '../src/vocab';
import { MemoryStorage, testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const [NIGHT_5_INK, NIGHT_4_CHALLENGE_INK] = INK_LEVELS as [(typeof INK_LEVELS)[number], (typeof INK_LEVELS)[number]];
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};

let root: HTMLElement;
let rig: TestServices;
let screen: Screen | undefined;

function open(id: string, options: { guide?: boolean; storage?: MemoryStorage } = {}): void {
  screen?.destroy();
  const storage = options.storage ?? new MemoryStorage();
  storage.setItem('mw.cleared', JSON.stringify(['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']));
  storage.setItem('mw.challenges', JSON.stringify(['night4-challenge']));
  if (!options.guide) storage.setItem('mw.guide', JSON.stringify(['prologue', 'night1', 'ink']));
  rig = testServices({ storage, guide: true });
  root.replaceChildren();
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
}
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = undefined;
  vi.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T => must(root.querySelector<T>(selector));
const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const sentence = (): string => q('.card.blank .sentence').textContent ?? '';
const tap = (target: Element): void => void target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const bookLines = (actor: string) => qa(`.hk-spec[data-actor="${actor}"] .hk-line`);

describe('rule-forge: the model of a card being inked', () => {
  it('W4.1: a blank card says the first words of its offer, in the IF ... THEN form, cut into frame and words', () => {
    const plan = freshPlan(NIGHT_5_INK);
    expect(sentenceOf(NIGHT_5_INK, plan, 1)).toBe('IF a lit candle is near, THEN THE ghost SHALL stay still.');
    expect(pieces(NIGHT_5_INK, plan, 1).filter((p) => p.kind === 'word').map((p) => [p.part, p.text])).toEqual([['cond', 'a lit candle is near'], ['act', 'stay still']]);
    // A condition with a number is cut round it: the figure is a word of its own.
    const clock = writeCard(NIGHT_4_CHALLENGE_INK, freshPlan(NIGHT_4_CHALLENGE_INK), 0, must(offeredRules(NIGHT_4_CHALLENGE_INK)[0]!.find((r) => r.cond === 'tick_after' && r.n === 6)));
    expect(pieces(NIGHT_4_CHALLENGE_INK, must(clock), 0).filter((p) => p.kind === 'word').map((p) => [p.part, p.text])).toEqual([['cond', 'the clock has struck'], ['n', '6'], ['act', 'stay still']]);
    expect(partsOf(NIGHT_4_CHALLENGE_INK, must(clock), 0)).toEqual(['cond', 'n', 'act']);
    expect(partsOf(NIGHT_5_INK, plan, 1)).toEqual(['cond', 'act']);
  });

  it('W4.2: a slip lists only the phrases the offer holds, a number slip only the numbers, and choosing writes the rule', () => {
    const level = NIGHT_4_CHALLENGE_INK;
    const registry = createRegistry();
    let plan = freshPlan(level);
    const slip = must(slipOf(level, plan, 0, 'cond'));
    expect(slip.title).toBe(PART_TITLE.cond);
    expect(slip.words.map((w) => w.key)).toEqual(['bell_near', 'girl_near', 'tick_after']);
    expect(slip.words.map((w) => w.on)).toEqual([true, false, false]);
    for (const w of slip.words) expect(registry.condition(w.key)).toBeDefined();
    expect(slipOf(level, plan, 0, 'n')).toBeNull();
    expect(must(slipOf(level, plan, 0, 'act')).words.map((w) => w.key)).toEqual(['stay', 'away_girl']);
    // Choosing the clock keeps the action and takes the first number; the number slip then offers 5 and 6.
    plan = must(chooseWord(level, plan, 0, 'cond', 'tick_after'));
    expect(sentenceOf(level, plan, 0)).toBe('IF the clock has struck 5, THEN THE ghost SHALL stay still.');
    expect(must(slipOf(level, plan, 0, 'n')).words.map((w) => [w.key, w.on])).toEqual([['5', true], ['6', false]]);
    plan = must(chooseWord(level, plan, 0, 'n', '6'));
    expect(sentenceOf(level, plan, 0)).toBe('IF the clock has struck 6, THEN THE ghost SHALL stay still.');
    // Back to a condition with no number: the number goes, and the number slip with it. A word the offer does not hold is refused.
    plan = must(chooseWord(level, plan, 0, 'cond', 'girl_near'));
    expect(sentenceOf(level, plan, 0)).toBe('IF the girl is near, THEN THE ghost SHALL stay still.');
    expect(chooseWord(level, plan, 0, 'act', 'toward_girl')).toBeNull();
    expect(chooseWord(level, plan, 0, 'cond', 'salt_adjacent')).toBeNull();
    expect(slipOf(PROLOGUE, freshPlan(PROLOGUE), 0, 'cond')).toBeNull();
  });
});

describe('rule-forge: the blank card on the play screen', () => {
  it('W4.1: the tray shows the blank card in the player\u2019s ink with a word for each choice, and no select', () => {
    open('night5-ink');
    const cards = qa('.tray .card');
    expect(cards.map((c) => c.classList.contains('blank'))).toEqual([false, true]);
    expect(sentence()).toBe('IF a lit candle is near, THEN THE ghost SHALL stay still.');
    expect(qa('.card.blank .word').map((w) => [w.dataset.part, w.textContent])).toEqual([['cond', 'a lit candle is near'], ['act', 'stay still']]);
    expect(root.querySelectorAll('select')).toHaveLength(0);
    expect(q('.card.blank').getAttribute('aria-label')).toBe('Blank card, IF a lit candle is near, THEN THE ghost SHALL stay still.');
    expect(q('.card.blank').dataset.card).toBe('1');
  });

  it('W4.2: tapping a word opens a slip of the words it may be; choosing one closes it and rewrites the card; a tap outside writes nothing', () => {
    open('night5-ink');
    expect(root.querySelector('.ink-slip')).toBeNull();
    tap(q('.card.blank .word[data-part="act"]'));
    const slip = q('.ink-slip');
    expect(slip.querySelectorAll('.slip-part')).toHaveLength(1);
    expect(qa('.ink-slip .nib').map((n) => n.textContent)).toEqual(['stay still', 'move away from the girl']);
    expect(qa('.ink-slip .nib').map((n) => n.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(qa('.ink-slip .nib').map((n) => n.getAttribute('aria-label'))).toEqual(['Action: stay still', 'Action: move away from the girl']);
    tap(qa('.ink-slip .nib')[1]!);
    expect(root.querySelector('.ink-slip')).toBeNull();
    expect(sentence()).toBe('IF a lit candle is near, THEN THE ghost SHALL move away from the girl.');
    expect(q('#live').textContent).toBe('The card now says IF a lit candle is near, THEN THE ghost SHALL move away from the girl.');
    // A tap outside closes the slip and writes nothing.
    tap(q('.card.blank .word[data-part="cond"]'));
    expect(qa('.ink-slip .nib').map((n) => n.textContent)).toEqual(['a lit candle is near', 'salt is adjacent']);
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(root.querySelector('.ink-slip')).toBeNull();
    expect(sentence()).toBe('IF a lit candle is near, THEN THE ghost SHALL move away from the girl.');
    // A second tap on the same word closes its slip.
    tap(q('.card.blank .word[data-part="cond"]'));
    tap(q('.card.blank .word[data-part="cond"]'));
    expect(root.querySelector('.ink-slip')).toBeNull();
  });

  it('W4.2: a condition with a number shows a number slip, and choosing the condition opens it next', () => {
    open('night4-challenge-ink');
    tap(q('.card.blank .word[data-part="cond"]'));
    tap(qa('.ink-slip .nib').find((n) => n.dataset.key === 'tick_after')!);
    expect(sentence()).toBe('IF the clock has struck 5, THEN THE ghost SHALL stay still.');
    // The number slip is open now: small figures, in monospace.
    expect(qa('.ink-slip .nib').map((n) => [n.textContent, n.querySelector('.num') !== null])).toEqual([['5', true], ['6', true]]);
    expect(q('.ink-slip .slip-title').textContent).toBe('the number');
    expect(q('.card.blank .word.num').textContent).toBe('5');
    tap(qa('.ink-slip .nib')[1]!);
    expect(sentence()).toBe('IF the clock has struck 6, THEN THE ghost SHALL stay still.');
    expect(root.querySelector('.ink-slip')).toBeNull();
  });

  it('W4.3: the quill opens every part in reading order, keeps the focus in the slip, and Escape closes it and returns the focus to the quill', () => {
    open('night4-challenge-ink');
    const quill = q<HTMLButtonElement>('.quill');
    expect(quill.getAttribute('aria-label')).toBe('Write the line');
    expect(quill.dataset.tip).toBe('Write the line');
    expect(quill.tagName).toBe('BUTTON');
    tap(quill);
    expect(qa('.ink-slip .slip-part').map((p) => p.dataset.part)).toEqual(['cond', 'act']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Condition: the bell is near');
    // Choose the clock: the slip stays (the quill's choices go on), and now holds the number between the condition and the action.
    tap(qa('.ink-slip .nib').find((n) => n.dataset.key === 'tick_after')!);
    expect(qa('.ink-slip .slip-part').map((p) => p.dataset.part)).toEqual(['cond', 'n', 'act']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Condition: the clock has struck');
    expect(qa('.ink-slip .nib').map((n) => n.getAttribute('aria-label'))).toEqual([
      'Condition: the bell is near', 'Condition: the girl is near', 'Condition: the clock has struck', 'Number: 5', 'Number: 6', 'Action: stay still', 'Action: move away from the girl',
    ]);
    q('.ink-slip').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(root.querySelector('.ink-slip')).toBeNull();
    expect(document.activeElement).toBe(q('.quill'));
    expect(sentence()).toBe('IF the clock has struck 5, THEN THE ghost SHALL stay still.');
  });

  it('W4.4: the card is picked, placed and taken out like another card, and writing it in a spec rewrites its line at once, in the player\u2019s ink', () => {
    open('night5-ink');
    tap(q('.card.blank'));
    expect(q('.card.blank').getAttribute('aria-pressed')).toBe('true');
    tap(q('.hk-spec[data-actor="snuffer"] .hk-slot[data-at="0"]'));
    const line = () => bookLines('snuffer')[0]!;
    expect(line().querySelector('.hk-txt')!.textContent).toBe('IF a lit candle is near, THEN THE snuffer SHALL stay still.');
    expect(line().classList.contains('hk-written')).toBe(true);
    expect(line().classList.contains('hk-origin-card')).toBe(true);
    expect(bookLines('wisp').some((l) => l.classList.contains('hk-written'))).toBe(false);
    // Rewriting the placed card: the card is not disabled, and its line changes in the book.
    expect(q<HTMLButtonElement>('.card.blank').disabled).toBe(false);
    expect(q('.card.blank').classList.contains('used')).toBe(true);
    tap(q('.card.blank .word[data-part="act"]'));
    tap(qa('.ink-slip .nib')[1]!);
    expect(line().querySelector('.hk-txt')!.textContent).toBe('IF a lit candle is near, THEN THE snuffer SHALL move away from the girl.');
    expect(line().classList.contains('hk-written')).toBe(true);
    // Taking it out puts it back in the tray, with the words that were written.
    tap(line().querySelector('.hk-rm')!);
    expect(bookLines('snuffer').some((l) => l.classList.contains('hk-written'))).toBe(false);
    expect(sentence()).toBe('IF a lit candle is near, THEN THE ghost SHALL move away from the girl.');
    expect(q('.card.blank').classList.contains('used')).toBe(false);
  });

  it('W4.9: the card and the slip follow the Interface rules: no select, no box on a word, targets of 36 px (44 px for touch), the amber ring, reduced motion', () => {
    for (const rule of ['.card.blank .word', '.nib', '.quill', '.ink-slip']) expect(css, rule).toContain(rule);
    const block = (selector: string): string => must(new RegExp(`^${selector.replace(/[.[\]"=]/g, '\\$&')} \\{([^}]*)\\}`, 'm').exec(css))[1]!;
    expect(block('.card.blank .word')).not.toMatch(/border|box-shadow|background-color|background:/);
    expect(block('.nib')).not.toMatch(/border: [1-9]|box-shadow/);
    expect(block('.nib')).toMatch(/min-height: 36px/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{\n  \.nib \{ min-height: 44px; \}/);
    expect(block('.quill')).toMatch(/min-width: 44px; min-height: 44px/);
    expect(css).toMatch(/\.nib:focus-visible \{[^}]*outline: 2px solid var\(--amber\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.card\.blank \.word, \.nib \{ transition: none; \}/);
    // The words are the serif, a figure is the monospace, and the ink is dark enough on paper (WCAG AA).
    expect(block('.nib')).not.toMatch(/font-family/);
    const ink = /--ink-written: (#[0-9a-f]{6})/.exec(css)![1]!;
    const lum = (hex: string): number => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(contrast(ink, '#e8d9b5')).toBeGreaterThan(7);
    expect(ink).toBe('#27407a');
    open('night5-ink');
    expect(q('.tray').querySelector('select, input, textarea')).toBeNull();
    // The text a reader sees holds no `key: value`, no `·`, and no uppercase eyebrow beside the card.
    expect(q('.tray').textContent).not.toMatch(/·|\b\w+: \w/);
  });
});

describe('rule-forge: the first time', () => {
  it('W4.8: the first time a blank card appears, one step lights it, says the sentence and points at a word', () => {
    expect(SAY.ink).toBe('Write the line yourself. Tap a word to change it.');
    open('night5-ink', { guide: true });
    expect(q('.coach').hidden).toBe(false);
    expect(q('.coach .text').textContent).toBe('Write the line yourself. Tap a word to change it.');
    expect(q('.coach').classList.contains('guided')).toBe(true);
    const layer = q('.guide');
    expect(layer.dataset.step).toBe('ink');
    // It dims at most 0.6 and takes no pointer event.
    expect(layer.querySelector<HTMLElement>('.guide-dim')).not.toBeNull();
    expect(css).toMatch(/\.guide[^{]*\{[^}]*pointer-events: none/);
    // The step is a function of the board: the pure function says the same.
    expect(inkStep(NIGHT_5_INK, { phase: 'plan', touched: false })).toMatchObject({ id: 'ink', text: SAY.ink, aim: { kind: 'blank', card: 1 }, spot: 'aim', dim: true });
    expect(inkStep(NIGHT_5_INK, { phase: 'plan', touched: true })).toBeNull();
    expect(inkStep(NIGHT_5_INK, { phase: 'night', touched: false })).toBeNull();
    expect(inkStep(PROLOGUE, { phase: 'plan', touched: false })).toBeNull();
  });

  it('W4.8: it waits for a tap on a word (nothing moves on by itself), and then it is remembered in mw.guide under ink', () => {
    const storage = new MemoryStorage();
    open('night5-ink', { guide: true, storage });
    vi.advanceTimersByTime(60_000);
    expect(q('.guide').dataset.step).toBe('ink');
    tap(q('.card.blank .word[data-part="cond"]'));
    expect(q('.coach').hidden).toBe(true);
    expect(JSON.parse(storage.getItem('mw.guide')!)).toContain('ink');
    // A second visit has no step.
    open('night5-ink', { guide: true, storage });
    expect(q('.coach').hidden).toBe(true);
  });

  it('W4.8: it can be skipped with `I know how to play`, and `Show tutorial` brings it back', () => {
    const storage = new MemoryStorage();
    open('night5-ink', { guide: true, storage });
    expect(q('#coach-toggle').hidden).toBe(true);
    tap(q('#guide-skip'));
    expect(q('.coach').hidden).toBe(true);
    expect(JSON.parse(storage.getItem('mw.guide')!)).toContain('ink');
    expect(q('#coach-toggle').hidden).toBe(false);
    tap(q('#coach-toggle'));
    expect(q('.guide').dataset.step).toBe('ink');
    expect(JSON.parse(storage.getItem('mw.guide')!)).not.toContain('ink');
  });

  it('W4.8: a level with no blank card has no such step', () => {
    open('night1', { guide: true });
    expect(q('.guide').dataset.step ?? '').not.toBe('ink');
    open('night5', { guide: true });
    expect(q('.coach').hidden).toBe(true);
  });
});
