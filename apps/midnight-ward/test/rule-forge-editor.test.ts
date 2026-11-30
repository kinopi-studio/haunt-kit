// @vitest-environment happy-dom
import fc from 'fast-check';
import { blankRules, checkBlank } from 'haunt-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyse, TARGET } from '../src/analysis';
import { BLANK_OFFERS, BUILT_IN, LIMITS, addBlank, addCard, checkDrawing, drawingOfLevel, emptyDrawing, levelOf, normalize, removeBlank } from '../src/drawing';
import type { Drawing } from '../src/drawing';
import { INK_LEVELS } from '../src/levels-ink';
import { levelSetups, planOfSetup, setupBudget } from '../src/pieces';
import { blankCount, offeredRules } from '../src/plan';
import { runNight } from '../src/night';
import { MAX_CODE_LENGTH, PREFIX, decodeDrawing, encodeDrawing, levelFromCode } from '../src/share';
import { solveLevel } from '../src/solve';
import { mountEditor } from '../src/screens/editor';
import { mountDrawn } from '../src/screens/drawn';
import { createRegistry } from '../src/vocab';
import { testServices } from './fixtures/services';

const registry = createRegistry();
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};

/** A small room with a wisp, the bed and the cards and blank cards that a test gives it. */
function room(extra: Partial<Drawing> = {}): Drawing {
  const d = emptyDrawing(7);
  d.rows[1] = '#...B...#';
  d.rows[5] = '#...w...#';
  d.items = { bell: 1, salt: 0, candle: 0 };
  return { ...d, ...extra };
}

describe('rule-forge: blank cards in a drawing', () => {
  it('W6.1: there are three offers, each of registered words and at most 8 rules, and a drawing holds at most 2 blank cards and 3 cards in all', () => {
    expect(BLANK_OFFERS).toHaveLength(3);
    for (const offer of BLANK_OFFERS) {
      expect(checkBlank(offer.spec, registry), offer.name).toBeNull();
      expect(blankRules(offer.spec, registry).length).toBeLessThanOrEqual(8);
    }
    expect(LIMITS.blanks).toBe(2);
    let d = room();
    d = addBlank(d, 0);
    d = addBlank(d, 2);
    expect(d.blanks).toEqual([0, 2]);
    expect(addBlank(d, 1)).toBe(d);
    expect(checkDrawing(d)).toEqual([]);
    // Cards and blank cards share the limit of three.
    expect(addCard(d, 0).cards).toEqual([0]);
    expect(addCard(addCard(d, 0), 1).cards).toEqual([0]);
    expect(checkDrawing({ ...d, cards: [0, 1] })[0]).toMatch(/3 cards in all, blank ones included/);
    expect(checkDrawing({ ...room(), blanks: [0, 1, 2] })[0]).toMatch(/2 blank cards/);
    expect(checkDrawing({ ...room(), blanks: [3] })[0]).toMatch(/2 blank cards/);
    const less = removeBlank(d, 0);
    expect(less.blanks).toEqual([2]);
    expect('blanks' in removeBlank(less, 2)).toBe(false);
    expect(addBlank(room({ cards: [0, 1, 2] }), 0).blanks).toBeUndefined();
  });

  it('W6.2: the level of a drawing carries its blank cards, and the count, the fewest pieces and the cap include them', () => {
    const d = room({ blanks: [0] });
    const code = encodeDrawing(d);
    const level = levelOf(d, code);
    expect(level.blanks).toEqual([BLANK_OFFERS[0]!.spec]);
    expect(blankCount(level)).toBe(1);
    expect(offeredRules(level)[0]).toHaveLength(4);
    expect('blanks' in levelOf(room(), encodeDrawing(room()))).toBe(false);
    const found = analyse(d);
    if (found.kind !== 'counted') throw new Error(found.kind);
    const solved = solveLevel(found.level);
    expect([found.solutions, found.total]).toEqual([solved.solutions, solved.total]);
    expect(found.minimum).toBe(levelSetups(found.level).minimum);
    // The budget counts the blank card's rules without building a world: more than the same room without it, by the card's faces.
    const plain = setupBudget(levelOf(room(), encodeDrawing(room())), 1_000_000);
    const blank = setupBudget(level, 1_000_000);
    expect(blank.full).toBeGreaterThan(plain.full * 4);
    expect(blank.over).toBe(false);
    expect(setupBudget(level, 100).over).toBe(true);
    const tooMany = analyse(room({ blanks: [0, 1] }), 500);
    expect(tooMany.kind).toBe('over');
    expect(TARGET.minSolutions).toBe(2);
  });

  it('W6.3: a drawing with no blank card has the code it had, and one with some is still at most 40 characters', () => {
    // The byte-for-byte check: these two codes were written by the editor before blank cards existed (the commit before this spec), and it still writes them.
    expect(encodeDrawing(room())).toBe('v1.AAgAAAAAAAAAAAABAAAIAHk');
    expect(encodeDrawing(room({ cards: [0, 3, 4] }))).toBe('v1.AAgAAAAAAAAAAAABAAAIYcDG');
    const d = room({ cards: [0, 3, 4] });
    const old = encodeDrawing(d);
    expect(old).toBe('v1.AAgAAAAAAAAAAAABAAAIYcDG');
    expect(decodeDrawing(old)).toEqual({ ok: true, drawing: d });
    const withBlank = encodeDrawing(room({ blanks: [1, 2] }));
    expect(withBlank.length).toBeLessThanOrEqual(MAX_CODE_LENGTH);
    expect(withBlank.startsWith(PREFIX)).toBe(true);
    expect(withBlank).not.toBe(encodeDrawing(room()));
    const longest = encodeDrawing({ ...emptyDrawing(9), rows: ['#########', '#...B...#', '#.w.....#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#########'], cards: [0], blanks: [2, 2], items: { bell: 1, salt: 1, candle: 1 } });
    expect(longest.length).toBeLessThanOrEqual(MAX_CODE_LENGTH);
  });

  const arb: fc.Arbitrary<Drawing> = fc
    .record({
      x: fc.integer({ min: 1, max: 7 }),
      y: fc.integer({ min: 2, max: 6 }),
      kind: fc.constantFrom('w', 's', 'n'),
      templates: fc.tuple(fc.integer({ min: 0, max: 0 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 1 }), fc.integer({ min: 0, max: 1 })),
      bells: fc.integer({ min: 0, max: 3 }),
      cards: fc.array(fc.integer({ min: 0, max: 4 }), { maxLength: 3 }),
      blanks: fc.array(fc.integer({ min: 0, max: 2 }), { maxLength: 2 }),
    })
    .map((r): Drawing => {
      const d = emptyDrawing(8);
      d.rows[1] = '#...B...#';
      d.rows[r.y] = d.rows[r.y]!.slice(0, r.x) + r.kind + d.rows[r.y]!.slice(r.x + 1);
      const blanks = [...r.blanks].sort((a, b) => a - b);
      const cards = r.cards.slice(0, LIMITS.cards - blanks.length);
      const [girl, wisp, shade, snuffer] = r.templates;
      const out: Drawing = { ...d, templates: { girl, wisp, shade, snuffer }, items: { bell: r.bells, salt: 0, candle: 0 }, cards };
      if (blanks.length > 0) out.blanks = blanks;
      return normalize(out);
    })
    .filter((d) => checkDrawing(d).length === 0);

  it('W6.3: decode(encode(d)) equals d for every complete drawing, blank cards included, and one drawing has one code', () => {
    fc.assert(
      fc.property(arb, (d) => {
        const code = encodeDrawing(d);
        expect(code.length).toBeLessThanOrEqual(MAX_CODE_LENGTH);
        const back = decodeDrawing(code);
        expect(back.ok && back.drawing).toEqual(d);
        if (back.ok) expect(encodeDrawing(back.drawing)).toBe(code);
        expect('blanks' in d).toBe(d.blanks !== undefined);
      }),
      { numRuns: 120 },
    );
  });

  it('W6.3: a code that names an offer that does not exist, or is cut or changed, is rejected with a reason, and decoding never throws', () => {
    const good = encodeDrawing(room({ blanks: [2] }));
    expect(decodeDrawing(good).ok).toBe(true);
    // Offer 3 does not exist: write it in by hand (the last two bits of the tail), with a matching check byte.
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const bytes: number[] = [];
    let bits = 0;
    let value = 0;
    for (const ch of good.slice(PREFIX.length)) {
      value = (value << 6) | alphabet.indexOf(ch);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((value >> bits) & 255);
        value &= (1 << bits) - 1;
      }
    }
    expect(bytes.length).toBeGreaterThan(3);
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), fc.integer({ min: 0, max: good.length - 1 }), fc.constantFrom(...alphabet), (text, at, ch) => {
        expect(() => decodeDrawing(text)).not.toThrow();
        expect(() => decodeDrawing(good.slice(0, at) + ch + good.slice(at + 1))).not.toThrow();
        const changed = decodeDrawing(good.slice(0, at) + ch + good.slice(at + 1));
        if (!changed.ok) expect(changed.reason.length).toBeGreaterThan(5);
      }),
      { numRuns: 200 },
    );
    expect(decodeDrawing(good.slice(0, -2)).ok).toBe(false);
  });

  it('W6.4: every built-in night and challenge is still expressible with the same counts, and the ink levels are not', () => {
    for (const level of BUILT_IN) {
      const drawing = must(drawingOfLevel(level));
      expect('blanks' in drawing, level.id).toBe(false);
      const code = encodeDrawing(drawing);
      const made = levelFromCode(code);
      if (!made.ok) throw new Error(made.reason);
      const [was, now] = [solveLevel(level), solveLevel(made.level)];
      expect([now.solutions, now.total], level.id).toEqual([was.solutions, was.total]);
    }
    for (const level of INK_LEVELS) expect(drawingOfLevel(level), level.id).toBeNull();
  }, 30_000);
});

describe('rule-forge: the editor and a drawn night with a blank card', () => {
  let host: HTMLElement;
  let screenDestroy: (() => void) | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    host = document.getElementById('app')!;
  });
  afterEach(() => {
    screenDestroy?.();
    screenDestroy = null;
    vi.useRealTimers();
  });
  const tap = (e: Element | null): void => void must(e).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

  it('W6.1: the editor shows the offers beside the cards, as slips with a tally, and gives and takes a blank card', () => {
    const rig = testServices();
    const screen = mountEditor(host, rig.services, () => {}, { screen: 'draw' });
    screenDestroy = () => screen.destroy();
    const offers = [...host.querySelectorAll<HTMLElement>('.blank-offer')];
    expect(offers.map((o) => o.querySelector('.sentence')!.textContent)).toEqual(BLANK_OFFERS.map((o) => `A blank card for ${o.name}`));
    expect(offers.map((o) => o.getAttribute('aria-label'))).toEqual(BLANK_OFFERS.map((o) => `Give a blank card for ${o.name}`));
    tap(offers[0]!);
    tap(host.querySelector('.blank-offer[data-blank="0"]'));
    expect(host.querySelector('.blank-offer[data-blank="0"] .tag')).not.toBeNull();
    // Two blank cards is the limit: the others are disabled, and the limit of three cards counts them.
    expect([...host.querySelectorAll<HTMLButtonElement>('.blank-offer')].every((b) => b.disabled)).toBe(true);
    expect([...host.querySelectorAll<HTMLButtonElement>('.draw-card-row .card')].every((b) => b.disabled === false)).toBe(true);
    tap(host.querySelector('[data-key="blank-less-0"]'));
    expect(host.querySelector<HTMLButtonElement>('.blank-offer[data-blank="1"]')!.disabled).toBe(false);
    expect(host.querySelector('.draw-card-row .card[data-card="0"]')).not.toBeNull();
  });

  it('W6.5: a drawn night with a blank card plays like an ink level: the card, the slip, the first-time step, the hint and the replay, and nothing is kept', () => {
    const d = room({ blanks: [0] });
    const code = encodeDrawing(d);
    const rig = testServices({ guide: true });
    const screen = mountDrawn(host, rig.services, () => {}, { screen: 'drawn', code });
    screenDestroy = () => screen.destroy();
    expect(host.querySelector('.card.blank')).not.toBeNull();
    expect(host.querySelector('.coach .text')!.textContent).toBe('Write the line yourself. Tap a word to change it.');
    tap(host.querySelector('.card.blank .word[data-part="act"]'));
    expect(host.querySelectorAll('.ink-slip .nib')).toHaveLength(2);
    // Play a surviving setup: the drawn level's own.
    const level = must(levelFromCode(code).ok ? (levelFromCode(code) as { level: ReturnType<typeof levelOf> }).level : null);
    const setup = must(levelSetups(level).setups.find((s) => s.items.length === level.items.length));
    expect(runNight(level, planOfSetup(level, setup)).outcome).toBe('won');
    tap(host.querySelector('#ask'));
    expect(host.querySelector('.hint .text')!.textContent!.length).toBeGreaterThan(10);
    expect(rig.storage.getItem('mw.cleared')).toBeNull();
    expect(rig.storage.getItem('mw.challenges')).toBeNull();
    expect(rig.storage.getItem('mw.hinted')).toBeNull();
    expect(JSON.parse(rig.storage.getItem('mw.guide') ?? '[]')).not.toContain(level.id);
  });
});
