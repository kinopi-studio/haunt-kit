import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/check';
import { CARDS } from '../src/level';
import { freshRules, insertRule } from '../src/rules';
import type { Rules } from '../src/rules';
import { TEACHING, explainOutcome, propName } from '../src/wording';

const rule = (id: string) => CARDS.find((c) => c.id === id)!.rule;
const withRules = (...entries: [string, number, string][]): Rules => {
  let rules = freshRules();
  for (const [actor, at, id] of entries) rules = insertRule(rules, actor, at, rule(id))!;
  return rules;
};
const explained = (rules: Rules) => explainOutcome(runCheck(rules))!;

describe('explanation of a failed check', () => {
  it('C3.4: S2 at bell 2 names the bell, the jump-scare, line 1 and its text, and the safety rule it broke', () => {
    const text = explained(freshRules());
    expect(text.headline).toBe('S2 broke at bell 2.');
    expect(text.sentences).toEqual([
      'Bell 2: the jump-scare ran line 1 of its spec, \u201cWHEN a visitor is near, THE jump-scare SHALL trigger.\u201d That broke S2: THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.',
      'The shortest walk that does it takes 2 bells.',
      TEACHING,
    ]);
    expect([text.property, text.bell]).toEqual(['S2', 2]);
  });

  it('C3.4: S1 at bell 5 names the exit light, because it is the exit light that turned off while the fog was on', () => {
    const text = explained(withRules(['jump-scare', 0, 'jump-scare-fix']));
    expect(text.headline).toBe('S1 broke at bell 5.');
    expect(text.sentences[0]).toBe(
      'Bell 5: the exit light ran line 1 of its spec, \u201cWHEN the fog is on, THE exit light SHALL turn off.\u201d That broke S1: THE fog machine SHALL NOT be on WHILE the exit light is off.',
    );
    expect(text.sentences[1]).toBe('The shortest walk that does it takes 5 bells.');
  });

  it('C3.4: a fix under a line that is true first gets the kit\'s shadowed sentence, with "(your rule)" and numbers from the recording', () => {
    const text = explained(withRules(['jump-scare', 0, 'jump-scare-fix'], ['exit light', 1, 'exit-light-fix']));
    expect(text.sentences).toContain('Line 2 of the exit light (your rule) never fired: line 1 was true first, so it shadowed it at bell 5.');
    expect(text.shadowed).toEqual([expect.objectContaining({ actor: 'exit light', index: 1, by: 0 })]);
    expect(text.blamed).toEqual(expect.objectContaining({ actor: 'exit light', index: 0 }));
  });

  it('C3.4: a rule of the prop that broke, which was never true on the walk, gets the kit\'s never-true sentence, and one on another prop does not', () => {
    const text = explained(withRules(['exit light', 0, 'exit-light-fix'], ['fog machine', 0, 'fog-machine-decoy']));
    // The walk fails at S2 on the jump-scare. The decoy sits on the fog machine, which never took a turn before the failure.
    expect(text.property).toBe('S2');
    expect(text.sentences.some((s) => s.includes('(your rule)'))).toBe(false);
    // The same rule on the exit light, which is the prop that broke S1 on that walk, is reported.
    let rules = withRules(['jump-scare', 0, 'jump-scare-fix']);
    rules = insertRule(rules, 'exit light', 0, rule('jump-scare-fix'))!;
    const own = explained(rules);
    expect(own.property).toBe('S1');
    expect(own.sentences).toContain('Line 1 of the exit light (your rule) never fired: \u201ca visitor is adjacent\u201d was never true when it was checked.');
  });

  it('C3.4: the line it blames is the line that ran, by id, so the book can strike it', () => {
    const outcome = runCheck(freshRules());
    const text = explainOutcome(outcome)!;
    const last = outcome.footage.recording.frames.at(-1)!;
    const actor = last.actors.find((a) => a.id === text.blamed!.actor)!;
    expect(actor.lines.find((l) => l.id === text.blamed!.lineId)).toBeDefined();
    expect(actor.lines[text.blamed!.index]!.id).toBe(text.blamed!.lineId);
  });

  it('C3.8: the bell and the length of the walk are the recording\'s, whatever the rules', () => {
    for (const rules of [freshRules(), withRules(['jump-scare', 0, 'jump-scare-fix']), withRules(['fog machine', 0, 'fog-machine-decoy'])]) {
      const outcome = runCheck(rules);
      const text = explainOutcome(outcome)!;
      const bells = outcome.footage.recording.traces.length;
      expect(text.bell).toBe(bells);
      expect(text.sentences[0]).toContain(`Bell ${bells}:`);
      expect(text.sentences[1]).toBe(`The shortest walk that does it takes ${bells} bells.`);
    }
  });

  it('C3.4: a safe check has no explanation', () => {
    expect(explainOutcome(runCheck(withRules(['exit light', 0, 'exit-light-fix'], ['jump-scare', 0, 'jump-scare-fix'])))).toBeNull();
  });

  it('C3.4: props are named with "the" inside a sentence', () => {
    expect(['jump-scare', 'fog machine', 'exit light', 'visitor'].map(propName)).toEqual(['the jump-scare', 'the fog machine', 'the exit light', 'visitor']);
  });
});
