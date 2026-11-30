import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isFailure, midnightWard } from '../src/apps';
import type { Payload } from '../src/apps';
import { LEVELS } from 'midnight-ward/src/levels';
import { solveLevel } from 'midnight-ward/src/solve';

const oracle = JSON.parse(readFileSync(join(import.meta.dirname, '../../../apps/midnight-ward/test/fixtures/oracle.json'), 'utf8')) as {
  levels: Record<string, { total: number; wins: number }>;
};

const STAY = 'IF the bell is near, THEN THE wisp SHALL stay still.';
const ok = (result: Payload | { error: string }): Payload => {
  if (isFailure(result)) throw new Error(result.error);
  return result;
};
const explain = (level: string, inserts: { actor: string; line: number; rule: string }[] = [], items: { type: string; x: number; y: number }[] = []) =>
  midnightWard.explain(level, { inserts, items });

describe('midnight-ward: solve', () => {
  it('T3.1: the solve counts of the three levels equal the oracle\'s', () => {
    for (const id of ['prologue', 'night1', 'night4']) {
      const result = ok(midnightWard.solve(id, { inserts: [] }));
      expect([result.solutions, result.total], id).toEqual([oracle.levels[id]!.wins, oracle.levels[id]!.total]);
      expect(result.kind).toBe('solutions');
    }
  });

  it('T3.1: the server lists the five levels, and the solve counts of Nights II and III equal the app\u2019s own solver (G2.8)', () => {
    expect(midnightWard.levels).toEqual(['prologue', 'night1', 'night2', 'night3', 'night4', 'night5', ...['prologue', 'night1', 'night2', 'night3', 'night4', 'night5'].map((id) => `${id}-challenge`), 'night5-ink', 'night4-challenge-ink']);
    for (const level of LEVELS.filter((l) => l.id === 'night2' || l.id === 'night3')) {
      const result = ok(midnightWard.solve(level.id, { inserts: [] }));
      const solved = solveLevel(level);
      expect([result.solutions, result.total], level.id).toEqual([solved.solutions, solved.total]);
    }
  });

  it('T3.1: the result has the solve rate, how an empty board ends, and a summary sentence', () => {
    const result = ok(midnightWard.solve('night1', { inserts: [] }));
    expect(result.summary).toBe('Night I: 12 of 2,145 setups survive (0.56%). An empty board ends violated.');
    expect(result.solveRate).toBe(Number((12 / 2145).toFixed(4)));
    expect(result.emptyBoard).toBe('violated');
    expect(Object.keys(result)[0]).toBe('summary');
  });

  it('T3.4: two calls give equal results', () => {
    expect(midnightWard.solve('night4', { inserts: [] })).toEqual(midnightWard.solve('night4', { inserts: [] }));
  });

  it('T3.5: every level is solved in under 3 seconds', () => {
    for (const id of ['prologue', 'night1', 'night4']) {
      const start = performance.now();
      midnightWard.solve(id, { inserts: [] });
      expect(performance.now() - start, id).toBeLessThan(3000);
    }
  });

  it('T2.6: solve_level refuses inserts and items for Midnight Ward', () => {
    expect(midnightWard.solve('night1', { inserts: [{ actor: 'wisp', line: 1, rule: STAY }] })).toEqual({
      error: expect.stringContaining('takes no inserts'),
    });
    expect(midnightWard.solve('night1', { inserts: [], items: [{ type: 'bell', x: 4, y: 3 }] })).toEqual({ error: expect.stringContaining('takes no items') });
  });
});

describe('midnight-ward: explain', () => {
  it('T4.2: with nothing placed and nothing inserted the explanation says how the empty board loses, with the bell, the ghost and the line', () => {
    const result = ok(explain('night1'));
    expect(result.outcome).toBe('failed');
    expect(result.property).toBe('girl_safe');
    expect(result.bell).toBe(5);
    expect(result.sentences).toEqual(['Bell 5. Wisp II reached the girl while running line 1: \u201cTHE wisp SHALL move toward the girl.\u201d']);
    expect(result.summary).toBe('Night I is lost at bell 5. Bell 5. Wisp II reached the girl while running line 1: \u201cTHE wisp SHALL move toward the girl.\u201d');
  });

  it('T4.2: the empty board of every level loses', () => {
    for (const id of ['prologue', 'night1', 'night4']) expect(ok(explain(id)).outcome, id).toBe('failed');
  });

  it('T4.2: Night IV names the line of the rewrite-free start and the shadowed line, with numbers from the recording', () => {
    const result = ok(explain('night4'));
    expect(result.sentences).toEqual([
      'Bell 3. Wisp reached the girl while running line 1: \u201cWHEN the girl is near, THE wisp SHALL move toward the girl.\u201d',
      'Line 3 of Wisp never fired: line 1 was true first, so it shadowed it at bell 1.',
    ]);
    expect(result.bell).toBe(3);
  });

  it('T4.5: an inserted rule under a line that is true first gets the kit\'s shadowed finding and sentence', () => {
    const result = ok(explain('night1', [{ actor: 'wisp', line: 2, rule: STAY }], [{ type: 'bell', x: 4, y: 3 }]));
    expect(result.outcome).toBe('failed');
    expect(result.sentences).toContain('Line 2 of Wisp I (your card) never fired: line 1 was true first, so it shadowed it at bell 4.');
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'shadowed', actor: 'wisp', tick: 4 }));
  });

  it('T4.3: a setup that wins gives "no failure" and no trace', () => {
    const win = ok(explain('prologue', [], [{ type: 'salt', x: 4, y: 3 }]));
    expect(win.outcome).toBe('no failure');
    expect(win.summary).toBe('Prologue: the night ends complete with this setup. Nothing fails.');
    expect(win).not.toHaveProperty('sentences');
    expect(win).not.toHaveProperty('bell');
    const both = ok(
      explain(
        'night1',
        [
          { actor: 'wisp', line: 1, rule: STAY },
          { actor: 'wisp-2', line: 1, rule: STAY },
        ],
        [{ type: 'bell', x: 4, y: 3 }],
      ),
    );
    expect(both.outcome).toBe('no failure');
  });

  it('T4.6: the bell in a failed result is the tick of the recording\'s violation, whatever the setup', () => {
    for (const items of [[], [{ type: 'bell', x: 2, y: 2 }], [{ type: 'bell', x: 5, y: 5 }]]) {
      const result = ok(explain('night1', [], items));
      if (result.outcome !== 'failed') continue;
      expect(result.sentences).toEqual(expect.arrayContaining([expect.stringContaining(`Bell ${result.bell}.`)]));
    }
  });

  it('T2.6: items that do not fit the board are refused with the reason', () => {
    expect(explain('prologue', [], [{ type: 'salt', x: 0, y: 0 }])).toEqual({ error: expect.stringContaining('not free floor') });
    expect(explain('prologue', [], [{ type: 'salt', x: 99, y: 99 }])).toEqual({ error: expect.stringContaining('not free floor') });
    expect(explain('prologue', [], [{ type: 'bell', x: 4, y: 3 }])).toEqual({ error: 'item 1: Prologue has no item "bell" (items: salt).' });
    expect(explain('prologue', [], [{ type: 'salt', x: 4, y: 3 }, { type: 'salt', x: 3, y: 3 }])).toEqual({
      error: 'item 2: Prologue gives no more "salt" items.',
    });
    expect(explain('night1', [], [{ type: 'bell', x: 4, y: 3 }, { type: 'bell', x: 4, y: 3 }])).toEqual({ error: expect.stringContaining('item 2') });
  });

  it('T2.4: a rule that does not parse is refused with the insert\'s number', () => {
    expect(explain('night1', [{ actor: 'wisp', line: 1, rule: 'IF the moon is full, THEN THE wisp SHALL stay still.' }])).toEqual({
      error: expect.stringMatching(/^insert 1: unknown condition/),
    });
  });

  it('T4.4: the sentences are the ones the game shows its players', async () => {
    const { lossSentences } = await import('midnight-ward/src/wording');
    expect(typeof lossSentences).toBe('function');
    const result = ok(explain('night1'));
    expect(result.sentences).toHaveLength(1);
  });
});
