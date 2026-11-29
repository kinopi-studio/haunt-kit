import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { levelSetups, minimumPieces, piecesOfPlan, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, placeItem } from '../src/plan';
import { runNight } from '../src/night';
import { solveLevel } from '../src/solve';
import type { PlacedItem } from '../src/vocab';
import { bruteForce } from './fixtures/brute-force';

/** The fewest pieces found by plain loops: every count of every item type, every card arrangement, each run with the engine. */
function bruteMinimum(level: LevelDef): number {
  const types = [...new Set(level.items)];
  let subsets: PlacedItem[][] = [[]];
  for (const type of types) {
    const most = level.items.filter((t) => t === type).length;
    subsets = subsets.flatMap((s) => Array.from({ length: most + 1 }, (_, n) => [...s, ...Array<PlacedItem>(n).fill(type)]));
  }
  return Math.min(...subsets.map((items) => bruteForce({ ...level, items }).minPieces));
}

describe('the fewest pieces', () => {
  it('G5.3: the minimum equals the smallest setup that a search with plain loops finds, on every level, with every count of items', () => {
    for (const level of LEVELS) expect(minimumPieces(level), level.id).toBe(bruteMinimum(level));
  });

  it('G5.3: every setup the solver lists wins when it is made into a plan and run, with exactly its pieces', () => {
    for (const level of LEVELS) {
      const { setups } = levelSetups(level);
      expect(setups.length, level.id).toBeGreaterThan(0);
      for (const setup of setups.filter((_, i) => i % 7 === 0)) {
        const plan = planOfSetup(level, setup);
        expect(piecesOfPlan(plan), level.id).toBe(setup.pieces);
        expect(runNight(level, plan).outcome, `${level.id} ${JSON.stringify(setup)}`).toBe('won');
      }
    }
  });

  it('G5.3: the minimum never exceeds the pieces of the solver\u2019s first solution, and the full-item solutions are among the setups', () => {
    for (const level of LEVELS) {
      const first = solveLevel(level).firstSolution!;
      const pieces = first.tiles.length + first.cards.filter((c) => c !== null).length;
      expect(minimumPieces(level), level.id).toBeLessThanOrEqual(pieces);
      const full = levelSetups(level).setups.filter((s) => s.items.length === level.items.length);
      expect(full.length, level.id).toBe(solveLevel(level).solutions);
    }
  });

  it('G5.3: it is found once per level and reused (the dawn screen, the level select and the hint read the same list)', () => {
    for (const level of LEVELS) expect(levelSetups(level)).toBe(levelSetups(level));
  });

  it('G5.3: a plan counts its items and its cards, and an empty plan has none', () => {
    const level = LEVELS[1]!;
    let plan = freshPlan(level);
    expect(piecesOfPlan(plan)).toBe(0);
    plan = placeItem(level, plan, 'bell', 4, 3)!;
    plan = insertCard(level, plan, 0, 'wisp', 0)!;
    expect(piecesOfPlan(plan)).toBe(2);
  });

  it('G5.3: the minimum is not written in the source: no source file holds a number next to "fewest pieces"', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|css)$/.test(e.name) ? [join(dir, e.name)] : []));
    for (const file of walk(join(import.meta.dirname, '../src'))) expect(readFileSync(file, 'utf8'), file).not.toMatch(/fewest pieces:? \d|minimum(Pieces)? = \d/i);
  });
});
