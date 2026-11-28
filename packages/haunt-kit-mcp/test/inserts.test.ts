import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { NIGHT_1, NIGHT_4 } from 'midnight-ward/src/levels';
import { buildWorld } from 'midnight-ward/src/levels';
import { createRegistry } from 'midnight-ward/src/vocab';
import { buildWithRules, registry as scareRegistry } from 'scare-cue/src/level';
import { resolveInserts } from '../src/inserts';

const registry = createRegistry();
const night1 = () => buildWorld(NIGHT_1, [], [], registry);
const STAY = 'IF the bell is near, THEN THE wisp SHALL stay still.';

describe('resolveInserts', () => {
  it('T2.2: a valid list resolves to rules with 0-based lines, in order', () => {
    const result = resolveInserts(night1(), registry, [
      { actor: 'wisp', line: 1, rule: STAY },
      { actor: 'wisp-2', line: 2, rule: 'IF the bell is near, THEN THE wisp SHALL stay still.' },
    ]);
    expect(result).toEqual({
      ok: true,
      inserts: [
        { actor: 'wisp', at: 0, rule: { kw: 'IF', cond: 'bell_near', act: 'stay' } },
        { actor: 'wisp-2', at: 1, rule: { kw: 'IF', cond: 'bell_near', act: 'stay' } },
      ],
    });
  });

  it('T2.2: the line is 1-based and counts the inserts before it: a spec of one line takes 1 or 2, then 1 to 3, then 1 to 4', () => {
    const rule = (line: number) => ({ actor: 'wisp', line, rule: STAY });
    expect(resolveInserts(night1(), registry, [rule(2)]).ok).toBe(true);
    expect(resolveInserts(night1(), registry, [rule(3)])).toEqual({ ok: false, error: 'insert 1: line 3 is out of range for wisp (1 to 2).' });
    expect(resolveInserts(night1(), registry, [rule(2), rule(3)]).ok).toBe(true);
    expect(resolveInserts(night1(), registry, [rule(1), rule(1), rule(5)])).toEqual({ ok: false, error: 'insert 3: line 5 is out of range for wisp (1 to 4).' });
  });

  it('T2.5: a line of 0, a negative line or a fraction is out of range', () => {
    for (const line of [0, -1, 1.5, Number.NaN]) {
      const result = resolveInserts(night1(), registry, [{ actor: 'wisp', line, rule: STAY }]);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/^insert 1: line .* is out of range for wisp \(1 to 2\)\.$/);
    }
  });

  it('T2.5: an actor that does not exist is named, with the actors there are', () => {
    expect(resolveInserts(night1(), registry, [{ actor: 'ghost', line: 1, rule: STAY }])).toEqual({
      ok: false,
      error: 'insert 1: there is no actor "ghost" (actors: girl, wisp, wisp-2).',
    });
  });

  it('T2.4: a sentence that does not parse gives the parser\'s message and column, and the number of the insert', () => {
    const result = resolveInserts(night1(), registry, [
      { actor: 'wisp', line: 1, rule: STAY },
      { actor: 'wisp', line: 1, rule: 'IF the moon is full, THEN THE wisp SHALL stay still.' },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^insert 2: unknown condition "the moon is full" \(column \d+\)\.$/);
    }
  });

  it('T2.4: text that is not a sentence at all is an error too', () => {
    const result = resolveInserts(night1(), registry, [{ actor: 'wisp', line: 1, rule: 'stay still.' }]);
    expect(result).toEqual({ ok: false, error: 'insert 1: a sentence starts with THE, WHEN or IF (column 1).' });
  });

  it('T2.5: a sentence for another kind of actor is refused, and says which kind the actor is', () => {
    const result = resolveInserts(night1(), registry, [{ actor: 'wisp', line: 1, rule: 'IF the bell is near, THEN THE girl SHALL stay still.' }]);
    expect(result).toEqual({
      ok: false,
      error: 'insert 1: the sentence is for "girl", but wisp is a "wisp". Write the sentence for "wisp".',
    });
  });

  it('T2.5: a rewrite sentence is refused', () => {
    const world = buildWorld(NIGHT_4, [], [], registry);
    const result = resolveInserts(world, registry, [
      { actor: 'wisp', line: 1, rule: 'WHEN the clock strikes 6, THE wisp SHALL write "THE wisp SHALL stay still." at line 1.' },
    ]);
    expect(result).toEqual({ ok: false, error: 'insert 1: a rewrite sentence ("SHALL write") cannot be inserted. Give one rule.' });
  });

  it('T2.5: a safety sentence is refused', () => {
    const world = buildWithRules();
    const result = resolveInserts(world, scareRegistry, [{ actor: 'fog machine', line: 1, rule: 'THE fog machine SHALL NOT be on WHILE the exit light is off.' }]);
    expect(result).toEqual({ ok: false, error: 'insert 1: a safety rule cannot be inserted into a spec. Give one rule.' });
  });

  it('T2.2: the rules resolve under the vocabulary of the app, and the same sentence fails under the other app', () => {
    const scare = buildWithRules();
    expect(resolveInserts(scare, scareRegistry, [{ actor: 'exit light', line: 1, rule: 'IF the fog is on, THEN THE exit light SHALL stay on.' }]).ok).toBe(true);
    expect(resolveInserts(night1(), registry, [{ actor: 'wisp', line: 1, rule: 'IF the fog is on, THEN THE wisp SHALL stay on.' }]).ok).toBe(false);
  });

  it('T2.2: any list of valid inserts resolves, with every line inside the spec as it stands', () => {
    const lines = fc.array(fc.nat({ max: 40 }), { maxLength: 12 });
    fc.assert(
      fc.property(lines, (picks) => {
        const world = night1();
        let length = 1;
        const inserts = picks.map((p) => {
          const line = (p % (length + 1)) + 1;
          length++;
          return { actor: 'wisp', line, rule: STAY };
        });
        const result = resolveInserts(world, registry, inserts);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        let size = 1;
        for (const r of result.inserts) {
          expect(r.at).toBeGreaterThanOrEqual(0);
          expect(r.at).toBeLessThanOrEqual(size);
          size++;
        }
      }),
    );
  });

  it('T2.2: resolving does not change the world', () => {
    const world = night1();
    const before = JSON.stringify(world);
    resolveInserts(world, registry, [{ actor: 'wisp', line: 1, rule: STAY }]);
    expect(JSON.stringify(world)).toBe(before);
  });
});
