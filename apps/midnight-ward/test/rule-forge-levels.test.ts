import { parseGrid, run as runWorld } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { LEVELS, NIGHT_5, buildWorld } from '../src/levels';
import { CHALLENGES } from '../src/levels-challenges';
import { INK_LEVELS, inkBaseOf, inkOf } from '../src/levels-ink';
import { runNight } from '../src/night';
import { levelSetups, minimumPieces, piecesOfPlan, planOfSetup } from '../src/pieces';
import { blankCount, cardCount, cardRule, freshPlan, isBlankCard, offeredRules, writeCard } from '../src/plan';
import { emptyBoard, solveLevel } from '../src/solve';
import { LEGEND, createRegistry, makeItem } from '../src/vocab';

const [NIGHT_5_INK, NIGHT_4_CHALLENGE_INK] = INK_LEVELS as [(typeof INK_LEVELS)[number], (typeof INK_LEVELS)[number]];

describe('rule-forge: the levels with a blank card', () => {
  it('W3.1: there are two ink levels, each its base with one printed card left blank and nothing else changed', () => {
    expect(INK_LEVELS.map((l) => [l.id, l.name])).toEqual([['night5-ink', 'Night V in ink'], ['night4-challenge-ink', 'Night IV challenge in ink']]);
    for (const level of INK_LEVELS) {
      const base = inkBaseOf(level)!;
      expect(base, level.id).toBeDefined();
      expect(level.ink).toBe(true);
      expect(level.challenge?.of).toBe(base.id);
      expect(inkOf(base.id)).toBe(level);
      const { id, name, cards, blanks, ink, challenge, ...rest } = level;
      const { id: _i, name: _n, cards: baseCards, blanks: _b, ink: _k, challenge: _c, ...baseRest } = base;
      void [id, name, ink, challenge, _i, _n, _b, _k, _c];
      expect(rest).toEqual(baseRest);
      expect(blanks).toHaveLength(1);
      // One printed card is blank: the others are the base's, in order.
      expect(baseCards.length - cards.length).toBe(1);
      expect(cards.every((c) => baseCards.some((b) => JSON.stringify(b) === JSON.stringify(c)))).toBe(true);
      expect(cardCount(level)).toBe(baseCards.length);
    }
    expect(NIGHT_5_INK.cards).toEqual([NIGHT_5.cards[0]]);
    expect(NIGHT_4_CHALLENGE_INK.cards).toEqual([]);
  });

  it('W3.2: each offer holds only registered phrases, at most 8 rules, one level offers a number, and the lists of the nights hold no blank card', () => {
    const registry = createRegistry();
    for (const level of INK_LEVELS) {
      const rules = offeredRules(level)[0]!;
      expect(rules.length).toBeGreaterThan(1);
      expect(rules.length).toBeLessThanOrEqual(8);
      for (const rule of rules) {
        expect(registry.condition(rule.cond), rule.cond).toBeDefined();
        expect(registry.action(rule.act), rule.act).toBeDefined();
      }
    }
    expect(offeredRules(NIGHT_4_CHALLENGE_INK)[0]!.filter((r) => r.n !== undefined).map((r) => r.n)).toEqual([5, 5, 6, 6]);
    expect(offeredRules(NIGHT_5_INK)[0]!.some((r) => r.n !== undefined)).toBe(false);
    for (const level of [...LEVELS, ...CHALLENGES]) {
      expect(level.blanks, level.id).toBeUndefined();
      expect(blankCount(level)).toBe(0);
    }
    expect(LEVELS).toHaveLength(6);
    expect(CHALLENGES).toHaveLength(6);
  });

  for (const level of INK_LEVELS) {
    it(`W3.3: ${level.name} is tuned with the solver: a solution, the empty board loses, the printed line survives, another survives, one never does`, () => {
      const found = solveLevel(level);
      expect(found.solutions).toBeGreaterThanOrEqual(2);
      expect(found.solutions).toBeLessThan(found.total);
      expect(emptyBoard(level)).toBe('violated');
      const base = inkBaseOf(level)!;
      const replaced = base.cards.find((c) => !level.cards.some((k) => JSON.stringify(k) === JSON.stringify(c)))!;
      const { setups } = levelSetups(level);
      const key = (r: { cond: string; n?: number; act: string }): string => `${r.cond}:${r.n ?? ''}:${r.act}`;
      const written = new Set(setups.flatMap((s) => s.cards.flatMap((c) => (c.rule ? [key(c.rule)] : []))));
      // The card that the blank one replaced is one of the lines that work (in the base, on this level's cards).
      expect(written.has(key(replaced)), 'the printed line survives').toBe(true);
      expect(written.size).toBeGreaterThanOrEqual(2);
      const offered = offeredRules(level)[0]!;
      expect(written.size).toBeLessThan(offered.length);
      for (const w of written) expect(offered.some((r) => key(r) === w)).toBe(true);
    });

    it(`W2.4: every surviving setup of ${level.name} makes a plan that wins, and the fewest pieces count a blank card as one`, () => {
      const { setups, minimum } = levelSetups(level);
      expect(setups.length).toBe(setups.filter((s) => s.cards.some((c) => c.rule) || s.cards.length === 0).length);
      for (const setup of setups) {
        const plan = planOfSetup(level, setup);
        expect(runNight(level, plan).outcome, JSON.stringify(setup)).toBe('won');
        expect(piecesOfPlan(plan)).toBe(setup.pieces);
        expect(setup.pieces).toBe(setup.items.length + setup.cards.length);
        for (const c of setup.cards) expect(isBlankCard(level, c.card)).toBe(c.rule !== undefined);
      }
      expect(minimum).toBe(Math.min(...setups.map((s) => s.pieces)));
      expect(minimumPieces(level)).toBe(minimum);
    });
  }

  it('W2.2: the solver count of a level of Midnight Ward equals a brute force that builds every world by hand', () => {
    const level = NIGHT_4_CHALLENGE_INK;
    const registry = createRegistry();
    const free = parseGrid(level.rows, LEGEND).free;
    const rules = offeredRules(level)[0]!;
    const actors = buildWorld(level).actors.map((a) => ({ id: a.id, lines: a.lines.length }));
    let total = 0;
    let solutions = 0;
    const play = (tile: { x: number; y: number }, card?: { actor: string; at: number; rule: (typeof rules)[number] }): void => {
      const world = buildWorld(level, [makeItem('bell', tile.x, tile.y)], card ? [{ actor: card.actor, at: card.at, rule: card.rule, written: true }] : [], registry);
      world.properties = ['girl_safe'];
      runWorld(world, registry);
      total++;
      if (world.status === 'complete') solutions++;
    };
    for (const tile of free) {
      play(tile);
      for (const a of actors) for (let at = 0; at <= a.lines; at++) for (const rule of rules) play(tile, { actor: a.id, at, rule });
    }
    const found = solveLevel(level);
    expect(found.total).toBe(total);
    expect(found.solutions).toBe(solutions);
    expect(solutions).toBeGreaterThan(0);
  });

  it('W2.4: writing a card changes only the card that is written, and only to a rule the offer lists', () => {
    const plan = freshPlan(NIGHT_5_INK);
    expect(plan.inks).toEqual([offeredRules(NIGHT_5_INK)[0]![0]]);
    expect(cardRule(NIGHT_5_INK, plan, 0)).toEqual(NIGHT_5.cards[0]);
    const second = offeredRules(NIGHT_5_INK)[0]![3]!;
    const written = writeCard(NIGHT_5_INK, plan, 1, second)!;
    expect(cardRule(NIGHT_5_INK, written, 1)).toEqual(second);
    expect(cardRule(NIGHT_5_INK, plan, 1)).toEqual(offeredRules(NIGHT_5_INK)[0]![0]);
    expect(writeCard(NIGHT_5_INK, plan, 0, second)).toBeNull();
    expect(writeCard(NIGHT_5_INK, plan, 1, { kw: 'IF', cond: 'girl_near', act: 'stay' })).toBeNull();
    expect(freshPlan(NIGHT_5).inks).toBeUndefined();
  });
});
