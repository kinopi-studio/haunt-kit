import { describe, expect, it } from 'vitest';
import { LEVELS, buildWorld } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { ALL_LEVELS, CHALLENGES, baseOf, challengeId, challengeOf, findLevel } from '../src/levels-challenges';
import { levelInfo, nightTitle } from '../src/content';
import { standing } from '../src/pieces';
import { emptyBoard, isHarder, solveLevel } from '../src/solve';
import { bruteForce } from './fixtures/brute-force';

/** The tiles at which a map differs from another: `[x, y, was, now]`. */
function tileChanges(a: readonly string[], b: readonly string[]): [number, number, string, string][] {
  const changes: [number, number, string, string][] = [];
  a.forEach((row, y) => [...row].forEach((tile, x) => tile !== b[y]![x] && changes.push([x, y, tile, b[y]![x]!])));
  return changes;
}

/** What each challenge changes in the room of its night, written out so that a change of the data shows here. */
const CHANGES: Record<string, { tiles: [number, number, string, string][]; lines: number; cards: number }> = {
  prologue: { tiles: [[4, 3, '.', 'w']], lines: 0, cards: 0 },
  night1: { tiles: [[7, 1, '.', 'w']], lines: 0, cards: 1 },
  night2: { tiles: [[4, 5, '.', 's']], lines: 0, cards: 1 },
  night3: { tiles: [], lines: 1, cards: 0 },
  night4: { tiles: [[1, 3, '.', 'w']], lines: 0, cards: 0 },
  night5: { tiles: [[4, 2, '.', 'w'], [5, 3, 'w', '.']], lines: 0, cards: 0 },
};

describe('a challenge for every night', () => {
  it('N3.1: there are six challenges, one for each night in order, each a level with its own id and a title and a rule, and the nights hold none', () => {
    expect(CHALLENGES.map((c) => c.id)).toEqual(LEVELS.map((l) => `${l.id}-challenge`));
    expect(LEVELS.map((l) => challengeOf(l.id)?.id)).toEqual(CHALLENGES.map((c) => c.id));
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(LEVELS.length + CHALLENGES.length);
    for (const level of CHALLENGES) {
      expect(level.id).toBe(challengeId(level.challenge!.of));
      expect(baseOf(level)?.id).toBe(level.challenge!.of);
      expect(level.challenge!.title.length).toBeGreaterThan(8);
      expect(level.challenge!.rule.length).toBeGreaterThan(40);
      expect(findLevel(level.id)).toBe(level);
      expect(level.name).toBe(`${baseOf(level)!.name} challenge`);
    }
    for (const level of LEVELS) expect(level.challenge).toBeUndefined();
    expect(findLevel('night9')).toBeUndefined();
  });

  it('N3.1: the heading names the night and the challenge, and the line under it says the constraint', () => {
    for (const level of CHALLENGES) {
      const base = baseOf(level)!;
      expect(nightTitle(level)).toBe(nightTitle(base));
      expect(levelInfo(level).concept).toBe(level.challenge!.title);
      expect(levelInfo(level).lesson).toBe(level.challenge!.rule);
      expect(levelInfo(level).numeral).toBe(levelInfo(base).numeral);
    }
    expect(CHALLENGES.map(nightTitle)).toEqual(['Prologue', 'Night I', 'Night II', 'Night III', 'Night IV', 'Night V']);
  });

  it('N3.2: each challenge is the room of its night with one constraint: a ghost more or nearer, a line more, or a card more, and only words of the vocabulary', () => {
    for (const level of CHALLENGES) {
      const base = baseOf(level)!;
      const expected = CHANGES[base.id]!;
      expect(tileChanges(base.rows, level.rows), level.id).toEqual(expected.tiles);
      expect(level.rows.map((r) => r.length), level.id).toEqual(base.rows.map((r) => r.length));
      expect(level.specText.split('\n').length - base.specText.split('\n').length, `${level.id} spec lines`).toBe(expected.lines);
      expect(level.cards.length - base.cards.length, `${level.id} cards`).toBe(expected.cards);
      expect(level.cards.slice(0, base.cards.length)).toEqual(base.cards);
      expect(level.items).toEqual(base.items);
      // The world builds: the parser and the registry accept every line.
      expect(() => buildWorld(level), level.id).not.toThrow();
    }
  });

  it('N3.2: Night III\u2019s extra line is the first line of the wisp\u2019s spec, and the spec of the night is otherwise the same', () => {
    const level = challengeOf('night3')!;
    const wisp = buildWorld(level).actors.find((a) => a.kind === 'wisp')!;
    expect(wisp.lines.map((l) => [l.rule.cond, l.rule.act])).toEqual([['tick_after', 'toward_girl'], ['candle_near', 'stay'], ['always', 'toward_girl']]);
    const without = level.specText.split('\n').filter((l) => !l.startsWith('WHEN the clock has struck 3, THE wisp')).join('\n');
    expect(without).toBe(baseOf(level)!.specText);
  });

  it('N3.3: each challenge has a surviving setup, loses on an empty board, and is harder than its night', () => {
    for (const level of CHALLENGES) {
      const base = baseOf(level)!;
      const found = solveLevel(level);
      expect(found.solutions, level.id).toBeGreaterThanOrEqual(1);
      expect(emptyBoard(level), level.id).toBe('violated');
      const a = standing(base);
      const b = standing(level);
      expect(isHarder(a, b), `${level.id}: ${JSON.stringify(b)} against ${JSON.stringify(a)}`).toBe(true);
    }
  }, 30_000);

  it('N3.3: harder means more fewest pieces, or a lower rate and fewer surviving setups, and a rate alone is not enough', () => {
    const base = { solutions: 10, total: 1000, minimum: 3 };
    expect(isHarder(base, { solutions: 10, total: 1000, minimum: 4 })).toBe(true);
    expect(isHarder(base, { solutions: 5, total: 1000, minimum: 3 })).toBe(true);
    expect(isHarder(base, { solutions: 10, total: 2000, minimum: 3 })).toBe(false);
    expect(isHarder(base, { solutions: 11, total: 5000, minimum: 3 })).toBe(false);
    expect(isHarder(base, { solutions: 10, total: 1000, minimum: 3 })).toBe(false);
    expect(isHarder(base, { solutions: 20, total: 1000, minimum: 2 })).toBe(false);
  });

  it('N3.3: the solver\u2019s counts equal a brute force written with plain loops, for every challenge', () => {
    for (const level of CHALLENGES as readonly LevelDef[]) {
      const brute = bruteForce(level);
      const solved = solveLevel(level);
      expect([brute.wins, brute.total], level.id).toEqual([solved.solutions, solved.total]);
    }
  }, 60_000);
});
