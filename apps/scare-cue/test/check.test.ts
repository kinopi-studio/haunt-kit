import { describe, expect, it } from 'vitest';
import { SHORT_NAMES, propertyText, runCheck } from '../src/check';
import { CARDS, checkRules, registry } from '../src/level';
import { freshRules, insertRule } from '../src/rules';
import type { Rules } from '../src/rules';

const rule = (id: string) => CARDS.find((c) => c.id === id)!.rule;
const withRules = (...entries: [string, number, string][]): Rules => {
  let rules = freshRules();
  for (const [actor, at, id] of entries) rules = insertRule(rules, actor, at, rule(id))!;
  return rules;
};
const both = () => withRules(['exit light', 0, 'exit-light-fix'], ['jump-scare', 0, 'jump-scare-fix']);

describe('runCheck', () => {
  it('C3.3: with the default rules the check is unsafe, S2 is violated at bell 2 and S1 at bell 5', () => {
    const outcome = runCheck(freshRules());
    expect(outcome.verdict).toBe('unsafe');
    expect(outcome.properties.map((p) => [p.id, p.state, p.bell])).toEqual([
      ['S1', 'violated', 5],
      ['S2', 'violated', 2],
    ]);
    expect(outcome.coveragePct).toBeNull();
  });

  it('C3.2: the footage of an unsafe check is the shortest counterexample, ending violated at its bell', () => {
    const outcome = runCheck(freshRules());
    const { recording, kind } = outcome.footage;
    expect(kind).toBe('counterexample');
    expect(recording.status).toBe('violated');
    expect(recording.traces).toHaveLength(2);
    expect(recording.traces.at(-1)!.violation?.property).toBe('S2');
    if (outcome.result.verdict !== 'unsafe') throw new Error('expected unsafe');
    expect(recording.traces).toEqual(outcome.result.shortest.trace);
    expect(outcome.moves).toEqual(outcome.result.shortest.moves);
  });

  it('C3.3: the safety panel text is the sentence registered for each property, with a short name', () => {
    const outcome = runCheck(freshRules());
    expect(outcome.properties[0]!.text).toBe('THE fog machine SHALL NOT be on WHILE the exit light is off.');
    expect(outcome.properties[1]!.text).toBe('THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.');
    expect(outcome.properties.map((p) => p.short)).toEqual([SHORT_NAMES.S1, SHORT_NAMES.S2]);
    expect(propertyText('S1')).toBe(registry.property('S1')!.description);
  });

  it('C3.6: both fixes at line 1 are safe, both properties hold, and the coverage is goalPaths over paths', () => {
    const outcome = runCheck(both());
    expect(outcome.verdict).toBe('safe');
    expect(outcome.properties.map((p) => p.state)).toEqual(['holds', 'holds']);
    expect(outcome.properties.every((p) => p.bell === null)).toBe(true);
    if (outcome.result.verdict !== 'safe') throw new Error('expected safe');
    expect(outcome.result.paths).toBe(4_008_562);
    expect(outcome.coveragePct).toBe(Math.round((100 * outcome.result.goalPaths) / outcome.result.paths));
    expect(outcome.coveragePct).toBe(92);
    expect(outcome.footage.kind).toBe('sample');
    expect(outcome.footage.recording.status).toBe('complete');
    expect(outcome.footage.recording.traces).toHaveLength(12);
    expect(outcome.moves).toEqual([]);
  });

  it('C3.3: with one fix the other property is still violated and the fixed one has no failure found', () => {
    const jumpOnly = runCheck(withRules(['jump-scare', 0, 'jump-scare-fix']));
    expect(jumpOnly.verdict).toBe('unsafe');
    expect(jumpOnly.properties.map((p) => [p.id, p.state, p.bell])).toEqual([
      ['S1', 'violated', 5],
      ['S2', 'open', null],
    ]);
    const lightOnly = runCheck(withRules(['exit light', 0, 'exit-light-fix']));
    expect(lightOnly.properties.map((p) => [p.id, p.state])).toEqual([
      ['S1', 'open'],
      ['S2', 'violated'],
    ]);
  });

  it('C3.9: the decoy alone leaves the check unsafe', () => {
    const outcome = runCheck(withRules(['fog machine', 0, 'fog-machine-decoy']));
    expect(outcome.verdict).toBe('unsafe');
    expect(outcome.properties.every((p) => p.state === 'violated')).toBe(true);
  });

  it('C3.9: both fixes at line 2 are still unsafe, because the line above them runs first', () => {
    const outcome = runCheck(withRules(['exit light', 1, 'exit-light-fix'], ['jump-scare', 1, 'jump-scare-fix']));
    expect(outcome.verdict).toBe('unsafe');
  });

  it('C3.8: every number of the outcome is a value the kit returned for the same rules', () => {
    for (const rules of [freshRules(), both(), withRules(['jump-scare', 0, 'jump-scare-fix'])]) {
      const outcome = runCheck(rules);
      const direct = checkRules(outcome.inserts);
      expect(outcome.result).toEqual(direct);
      if (direct.verdict === 'unsafe') {
        const ticks = new Map(direct.counterexamples.map((c) => [c.property, c.tick]));
        for (const p of outcome.properties) expect(p.bell).toBe(ticks.get(p.id) ?? null);
      } else {
        expect(outcome.coveragePct).toBe(Math.round((100 * direct.goalPaths) / direct.paths));
      }
    }
  });

  it('C3.7: a new rule makes a new outcome and leaves the old one as it was', () => {
    const first = runCheck(freshRules());
    const snapshot = JSON.stringify(first.footage.recording);
    const second = runCheck(both());
    expect(second.verdict).toBe('safe');
    expect(first.verdict).toBe('unsafe');
    expect(JSON.stringify(first.footage.recording)).toBe(snapshot);
    expect(runCheck(freshRules()).result).toEqual(first.result);
  });
});
