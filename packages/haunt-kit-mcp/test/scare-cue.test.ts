import { describe, expect, it } from 'vitest';
import { isFailure, scareCue } from '../src/apps';
import type { Payload } from '../src/apps';

const LIGHT_FIX = { actor: 'exit light', line: 1, rule: 'IF the fog is on, THEN THE exit light SHALL stay on.' };
const JUMP_FIX = { actor: 'jump-scare', line: 1, rule: 'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.' };
const DECOY = { actor: 'fog machine', line: 1, rule: 'IF the exit light is off, THEN THE fog machine SHALL stop the fog.' };

const ok = (result: Payload | { error: string }): Payload => {
  if (isFailure(result)) throw new Error(result.error);
  return result;
};
const solve = (inserts: { actor: string; line: number; rule: string }[] = []) => scareCue.solve('garage', { inserts });
const explain = (inserts: { actor: string; line: number; rule: string }[] = []) => scareCue.explain('garage', { inserts, items: [] });

describe('scare-cue: solve', () => {
  it('T3.2: with no inserts the check is unsafe, S2 fails at bell 2 and S1 at bell 5, and the shortest walk is the S2 one', () => {
    const result = ok(solve());
    expect(result.verdict).toBe('unsafe');
    expect(result.failed).toEqual([{ property: 'S2', bell: 2 }, { property: 'S1', bell: 5 }]);
    expect(result.shortest).toEqual({ property: 'S2', bell: 2, moves: [expect.any(Object), expect.any(Object)] });
    expect((result.shortest as { moves: { x: number; y: number }[] }).moves.every((m) => Number.isInteger(m.x) && Number.isInteger(m.y))).toBe(true);
    expect(result.summary).toBe('Unsafe: S2 fails at bell 2, S1 fails at bell 5. The shortest failing walk takes 2 bells.');
    expect(Object.keys(result)[0]).toBe('summary');
  });

  it('T3.3: with both fixes at line 1 the check is safe with 4,008,562 paths and 92% still scared', () => {
    const result = ok(solve([LIGHT_FIX, JUMP_FIX]));
    expect(result.verdict).toBe('safe');
    expect(result.paths).toBe(4_008_562);
    expect(result.scarePercent).toBe(92);
    expect(result.scarePercent).toBe(Math.round((100 * (result.goalPaths as number)) / (result.paths as number)));
    expect(result.states).toBeGreaterThan(0);
    expect(result.summary).toBe('Safe: 4,008,562 paths checked, and 92% of them still get a scare.');
  });

  it('T3.3: the order of the two fixes does not change the answer', () => {
    expect(ok(solve([JUMP_FIX, LIGHT_FIX])).paths).toBe(ok(solve([LIGHT_FIX, JUMP_FIX])).paths);
  });

  it('T3.3: the decoy alone leaves the check unsafe, and both fixes at line 2 are unsafe too', () => {
    expect(ok(solve([DECOY])).verdict).toBe('unsafe');
    expect(ok(solve([{ ...LIGHT_FIX, line: 2 }, { ...JUMP_FIX, line: 2 }])).verdict).toBe('unsafe');
  });

  it('T3.4: two calls with the same arguments give equal results', () => {
    expect(solve([LIGHT_FIX])).toEqual(solve([LIGHT_FIX]));
    expect(solve()).toEqual(solve());
  });

  it('T3.5: the check is done in under 3 seconds', () => {
    const start = performance.now();
    solve([LIGHT_FIX, JUMP_FIX]);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('T2.6: items are refused', () => {
    expect(scareCue.solve('garage', { inserts: [], items: [{ type: 'bell', x: 1, y: 1 }] })).toEqual({ error: expect.stringContaining('takes no items') });
    expect(scareCue.explain('garage', { inserts: [], items: [{ type: 'bell', x: 1, y: 1 }] })).toEqual({ error: expect.stringContaining('takes no items') });
  });

  it('T2.5: an insert for a prop that does not exist, or a line out of range, is refused', () => {
    expect(solve([{ ...LIGHT_FIX, actor: 'smoke' }])).toEqual({ error: 'insert 1: there is no actor "smoke" (actors: visitor, jump-scare, fog machine, exit light).' });
    expect(solve([{ ...LIGHT_FIX, line: 4 }])).toEqual({ error: 'insert 1: line 4 is out of range for exit light (1 to 3).' });
  });
});

describe('scare-cue: explain', () => {
  it('T4.1: with no inserts the shortest failing walk is explained with the bell, the prop and the line', () => {
    const result = ok(explain());
    expect(result.outcome).toBe('failed');
    expect([result.property, result.bell]).toEqual(['S2', 2]);
    expect(result.sentences).toEqual([
      'Bell 2: the jump-scare ran line 1 of its spec, \u201cWHEN a visitor is near, THE jump-scare SHALL trigger.\u201d That broke S2: THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.',
      'The shortest walk that does it takes 2 bells.',
      'Only the first true line of a prop runs. To change what a prop does at that moment, put a rule above the line that ran.',
    ]);
    expect(result.summary).toBe(`S2 broke at bell 2. ${(result.sentences as string[])[0]}`);
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'violation', tick: 2, property: 'S2' }));
    expect((result.moves as unknown[]).length).toBe(2);
    expect(result.failed).toEqual([{ property: 'S1', bell: 5 }, { property: 'S2', bell: 2 }]);
  });

  it('T4.1: with the jump-scare fix the next failure is S1 at bell 5, blamed on the exit light', () => {
    const result = ok(explain([JUMP_FIX]));
    expect([result.property, result.bell]).toEqual(['S1', 5]);
    expect((result.sentences as string[])[0]).toBe(
      'Bell 5: the exit light ran line 1 of its spec, \u201cWHEN the fog is on, THE exit light SHALL turn off.\u201d That broke S1: THE fog machine SHALL NOT be on WHILE the exit light is off.',
    );
  });

  it('T4.5: a fix inserted under a line that is true first gets the shadowed sentence, with "(your rule)"', () => {
    const result = ok(explain([JUMP_FIX, { ...LIGHT_FIX, line: 2 }]));
    expect(result.sentences).toContain('Line 2 of the exit light (your rule) never fired: line 1 was true first, so it shadowed it at bell 5.');
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'shadowed', actor: 'exit light', tick: 5 }));
  });

  it('T4.3: with both fixes there is no failing trace, and the tool says so without inventing one', () => {
    const result = ok(explain([LIGHT_FIX, JUMP_FIX]));
    expect(result.outcome).toBe('no failure');
    expect(result.summary).toBe('Safe: no walk breaks a safety rule with these rules, so there is no failing trace.');
    for (const key of ['sentences', 'bell', 'moves', 'findings', 'property']) expect(result).not.toHaveProperty(key);
  });

  it('T4.6: the bell and the number of moves are the recording\'s', () => {
    for (const inserts of [[], [JUMP_FIX], [DECOY], [LIGHT_FIX]]) {
      const result = ok(explain(inserts));
      expect((result.moves as unknown[]).length).toBe(result.bell);
      expect((result.sentences as string[])[1]).toBe(`The shortest walk that does it takes ${result.bell} bells.`);
    }
  });

  it('T4.4: the sentences are the ones the app shows its users', async () => {
    const { explainOutcome } = await import('scare-cue/src/wording');
    const { checkInserts } = await import('scare-cue/src/check');
    const { buildWithRules } = await import('scare-cue/src/level');
    expect(buildWithRules().actors).toHaveLength(4);
    const direct = explainOutcome(checkInserts([]))!;
    expect(ok(explain()).sentences).toEqual(direct.sentences);
  });
});
