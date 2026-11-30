import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { run } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, PROLOGUE } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { GIRL_SAFE, emptyBoard, levelChoices, solveLevel } from '../src/solve';
import { createRegistry } from '../src/vocab';

// The expected numbers are the prototype solver's. They are literals here: the search below reads the
// level rows, items, cards and the vocabulary, and never the recorded fixture.

describe('Midnight Ward solved by search', () => {
  it('S7.1: the Prologue has 4 solutions out of 29', () => {
    const { solutions, total } = solveLevel(PROLOGUE);
    expect([solutions, total]).toEqual([4, 29]);
  });

  it('S7.1: Night I has 12 solutions out of 2145', () => {
    const { solutions, total } = solveLevel(NIGHT_1);
    expect([solutions, total]).toEqual([12, 2145]);
  });

  it('S7.1: Night IV has 7 solutions out of 329', () => {
    const { solutions, total } = solveLevel(NIGHT_4);
    expect([solutions, total]).toEqual([7, 329]);
  });

  it('S7.1: the levels of the product are the Prologue and Nights I to V, in that order (changed by G2.1: Nights II and III are levels)', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']);
  });

  it('S7.3: with the prototype map, items and no cards, Night II has 4 solutions out of 741 and Night III 15 out of 1482 (the prototype\u2019s numbers)', () => {
    // The prototype's map for Night II had the bed at (2, 2), the shade at (5, 4) and the window at (7, 6); the shipped night moved them.
    const prototypeRows = ['#########', '#.......#', '#.B.....#', '#.......#', '#....s..#', '#.......#', '#......W#', '#########'];
    const night2 = solveLevel({ ...NIGHT_2, rows: prototypeRows, items: ['salt', 'salt'], cards: [] });
    const night3 = solveLevel({ ...NIGHT_3, items: ['candle', 'salt'], cards: [] });
    expect([night2.solutions, night2.total]).toEqual([4, 741]);
    expect([night3.solutions, night3.total]).toEqual([15, 1482]);
  });

  it('G2.6: Night II and Night III as shipped: counts the solver returned in the run that tuned them', () => {
    const night2 = solveLevel(NIGHT_2);
    const night3 = solveLevel(NIGHT_3);
    expect([night2.solutions, night2.total]).toEqual([10, 1599]);
    expect([night3.solutions, night3.total]).toEqual([237, 4251]);
  });
});

describe('Midnight Ward: empty boards and first solutions', () => {
  const all: readonly LevelDef[] = LEVELS;

  it('S7.2: with no items placed and no cards inserted the night ends violated', () => {
    for (const level of [PROLOGUE, NIGHT_1, NIGHT_4]) expect(emptyBoard(level), level.id).toBe('violated');
  });

  it('S7.2: the same holds for Nights II and III', () => {
    for (const level of [NIGHT_2, NIGHT_3]) expect(emptyBoard(level), level.id).toBe('violated');
  });

  it('S7.4: the first solution of each level, built and run, ends complete', () => {
    for (const level of all) {
      const registry = createRegistry();
      const generator = levelChoices(level, registry);
      const { firstSolution, solutions } = solveLevel(level);
      expect(solutions, level.id).toBeGreaterThan(0);
      const world = generator.build(firstSolution!);
      run(world, registry);
      expect(world.status, level.id).toBe('complete');
    }
  });

  it('S7.4: a choice that is not the first solution can lose, and the property checked is girl_safe', () => {
    const registry = createRegistry();
    const generator = levelChoices(PROLOGUE, registry);
    const first = [...generator.choices()][0]!;
    const world = generator.build(first);
    run(world, registry);
    expect(world.status).toBe('violated');
    expect(world.properties).toEqual([GIRL_SAFE]);
  });
});

describe('Midnight Ward: the search stands on its own', () => {
  it('S7.5: no source file of the app reads or names the recorded oracle fixture', () => {
    const dir = join(import.meta.dirname, '../src');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      expect(readFileSync(join(dir, file), 'utf8'), file).not.toMatch(/oracle/i);
    }
  });

  it('S7.5: the levels carry their own item list and card list, taken from the level definition', () => {
    expect(PROLOGUE.items).toEqual(['salt']);
    expect(NIGHT_1.items).toEqual(['bell']);
    expect(NIGHT_1.cards).toHaveLength(2);
    expect(NIGHT_4.cards).toEqual([{ kw: 'IF', cond: 'bell_near', act: 'away_girl' }]);
  });
});
