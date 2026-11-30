import { ALWAYS, createWorld, parseGrid } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { readRequirements } from '../src/read';
import { OPPOSITES, areOpposites, atomsOf, conflictOf, createVocabulary, impliesTrigger, responseOf, triggerOf } from '../src/vocab';
import type { Trigger } from '../src/vocab';
import type { Clause } from '../src/types';

const clause = (keyword: Clause['keyword'], text: string): Clause => ({ keyword, text });
const event = (...atoms: string[]): Trigger => ({ kind: 'event', atoms });
const state = (...atoms: string[]): Trigger => ({ kind: 'state', atoms });
const vocabOf = (text: string) => {
  const reading = readRequirements(text);
  return { reading, vocab: createVocabulary(reading.criteria) };
};

describe('the requirements vocabulary', () => {
  it('L2.1: one condition for each distinct trigger and one action for each distinct response, equal phrases sharing an id, in a kit Registry', () => {
    const { vocab } = vocabOf(
      [
        '- WHEN the user clicks Save, THE editor SHALL save the file.',
        '- WHEN The user clicks `Save`, THE editor SHALL save the file.',
        '- WHEN the user clicks Save, THE editor SHALL NOT save the file.',
        '- THE editor SHALL be fast.',
        '- WHILE the user clicks Save, THE editor SHALL be fast.',
      ].join('\n'),
    );
    expect(vocab.rules.map((r) => [r.rule.kw, r.rule.cond, r.rule.act])).toEqual([
      ['WHEN', 't1', 'r1'],
      ['WHEN', 't1', 'r1'],
      ['WHEN', 't1', 'r2'],
      ['', ALWAYS, 'r3'],
      ['WHEN', 't2', 'r3'],
    ]);
    expect(vocab.registry.conditions().map((c) => c.id)).toEqual(['t1', 't2']);
    expect(vocab.registry.actions().map((a) => a.id)).toEqual(['r1', 'r2', 'r3']);
    expect(vocab.registry.matchCondition('user clicks save')?.def.id).toBe('t1');
    // The registry takes only plain words, so a pattern is unique even when two phrases read the same.
    expect(new Set(vocab.registry.conditions().map((c) => c.pattern)).size).toBe(2);
  });

  it('L2.1: phrases with symbols, other scripts or nothing else still register, with patterns the registry accepts', () => {
    const { vocab } = vocabOf('- WHEN `a/b` > 3 (x), THE 系统 SHALL do #1.\n- WHEN ???, THE x SHALL ***.');
    expect(vocab.rules).toHaveLength(2);
    expect(vocab.registry.conditions().length).toBeGreaterThanOrEqual(1);
  });

  it('L2.2: a trigger is split into atoms at "and" outside quotes and code, and a trigger with "or" stays one atom', () => {
    expect(atomsOf('the door is open and the alarm is armed')).toEqual(['door is open', 'alarm is armed']);
    expect(atomsOf('the user types `x and y` and presses Enter')).toEqual(['user types x and y', 'presses enter']);
    expect(atomsOf('the door is open or the alarm is armed')).toEqual(['door is open or alarm is armed']);
    expect(atomsOf('The door is open and THE door is open')).toEqual(['door is open']);
    expect(triggerOf([clause('WHILE', 'p and q'), clause('WHEN', 'r')])).toEqual({ kind: 'event', atoms: ['p', 'q', 'r'] });
    expect(triggerOf([clause('WHERE', 'x'), clause('WHILE', 'y')])).toEqual({ kind: 'state', atoms: ['x', 'y'] });
    expect(triggerOf([])).toBeNull();
  });

  it('L2.3: the implication table, case by case', () => {
    // anything implies the unconditional trigger, which implies only itself
    expect(impliesTrigger(event('a'), null)).toBe(true);
    expect(impliesTrigger(null, null)).toBe(true);
    expect(impliesTrigger(null, event('a'))).toBe(false);
    expect(impliesTrigger(null, state('a'))).toBe(false);
    // the same phrase, and a phrase with fewer conjuncts
    expect(impliesTrigger(event('a'), event('a'))).toBe(true);
    expect(impliesTrigger(event('a', 'b'), event('a'))).toBe(true);
    expect(impliesTrigger(event('a'), event('a', 'b'))).toBe(false);
    expect(impliesTrigger(event('a', 'c'), event('a', 'b'))).toBe(false);
    // a state follows from an event inside it, and from a bigger state
    expect(impliesTrigger(event('door is open', 'user presses stop'), state('door is open'))).toBe(true);
    expect(impliesTrigger(state('a', 'b'), state('a'))).toBe(true);
    expect(impliesTrigger(state('a'), state('b'))).toBe(false);
    // a state never makes an event happen
    expect(impliesTrigger(state('a', 'b'), event('a'))).toBe(false);
  });

  it('L2.4: SHALL against SHALL NOT with the same words negates; one word against its opposite excludes; the same words are the same', () => {
    const r = (text: string, negated = false) => responseOf(negated, text);
    expect(conflictOf(r('show the menu'), r('Show the menu.', true))).toBe('negates');
    expect(conflictOf(r('show the menu'), r('hide the menu'))).toBe('excludes');
    expect(conflictOf(r('be enabled'), r('be disabled'))).toBe('excludes');
    expect(conflictOf(r('switch on the lamp'), r('switch off the lamp'))).toBe('excludes');
    expect(conflictOf(r('open the door'), r('close the door'))).toBe('excludes');
    expect(conflictOf(r('show the menu'), r('show the menu'))).toBe('same');
    expect(conflictOf(r('show the menu', true), r('show the menu', true))).toBe('same');
    // not conflicts
    expect(conflictOf(r('show the menu'), r('hide the toolbar'))).toBeNull();
    expect(conflictOf(r('show the menu'), r('hide the menu in red'))).toBeNull();
    expect(conflictOf(r('show the menu', true), r('hide the menu'))).toBeNull();
    expect(conflictOf(r('show the menu', true), r('hide the menu', true))).toBeNull();
    expect(conflictOf(r('show the menu'), r('show the toolbar'))).toBeNull();
    expect(conflictOf(r(''), r('show'))).toBeNull();
  });

  it('L2.4: every pair is matched in its inflected forms, in both directions, and no word is its own opposite', () => {
    const named = OPPOSITES.map(([left]) => left[0]);
    for (const wanted of ['enable', 'show', 'open', 'on']) expect(named).toContain(wanted);
    for (const [left, right] of OPPOSITES) {
      for (const x of left) for (const y of right) {
        expect(areOpposites(x, y), `${x} / ${y}`).toBe(true);
        expect(areOpposites(y, x), `${y} / ${x}`).toBe(true);
      }
      for (const x of left) for (const y of left) expect(areOpposites(x, y), `${x} / ${y}`).toBe(false);
    }
    expect(areOpposites('enabled', 'disabled')).toBe(true);
    expect(areOpposites('shown', 'hidden')).toBe(true);
    expect(areOpposites('visible', 'hidden')).toBe(true);
  });

  it('L2.5: a condition is true in a witness world exactly when the witness trigger implies it', () => {
    const { vocab } = vocabOf(['- WHEN alpha and beta, THE x SHALL p.', '- WHEN alpha, THE x SHALL q.', '- WHEN beta and gamma, THE x SHALL r.', '- WHILE alpha, THE x SHALL s.'].join('\n'));
    const [ab, a, bc, wa] = vocab.rules.map((r) => r.rule.cond);
    const holds = (witness: string, cond: string): boolean => {
      const world = createWorld({
        grid: parseGrid(['a'], { a: { actor: 'a' } }),
        spec: { actors: { a: [] }, events: [], safety: [] },
        registry: vocab.registry,
        horizon: 1,
        items: [{ type: `witness:${witness}`, pos: { x: 0, y: 0 } }],
      });
      return vocab.registry.condition(cond)!.test({ world, actor: world.actors[0]! }, 0);
    };
    expect(holds(ab!, a!)).toBe(true);
    expect(holds(ab!, wa!)).toBe(true);
    expect(holds(ab!, bc!)).toBe(false);
    expect(holds(a!, ab!)).toBe(false);
    expect(holds(wa!, a!)).toBe(false);
    expect(holds(a!, a!)).toBe(true);
  });
});
