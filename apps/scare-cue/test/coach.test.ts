import { describe, expect, it } from 'vitest';
import { FIX_FOR, coachStep } from '../src/coach';
import type { CoachInput } from '../src/coach';
import { initialComposer, presetState } from '../src/composer';
import { CARDS, PRESETS, registry } from '../src/level';
import { addedRules, freshRules, insertRule, keyAt } from '../src/rules';
import type { Rules } from '../src/rules';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const withRule = (rules: Rules, id: string, at: number): Rules => insertRule(rules, preset(id).actor, at, preset(id).rule)!;
const base = (): CoachInput => ({ phase: 'start', lastFailed: null, rules: freshRules(), composer: initialComposer(registry), shadowedKey: null });
const target = (input: CoachInput) => coachStep(input).target;

describe('coach', () => {
  it('C7.1: before any check the coach points at the check button', () => {
    expect(target(base())).toEqual({ kind: 'check' });
    expect(coachStep(base()).text).toContain('Check all visitor paths');
  });

  it('C7.1: after an unsafe result with S2 first it points at the jump-scare preset, and with S1 first at the exit-light preset', () => {
    expect(target({ ...base(), phase: 'unsafe', lastFailed: 'S2' })).toEqual({ kind: 'preset', id: 'jump-scare-fix' });
    expect(target({ ...base(), phase: 'unsafe', lastFailed: 'S1' })).toEqual({ kind: 'preset', id: 'exit-light-fix' });
    expect(FIX_FOR).toEqual({ S1: 'exit-light-fix', S2: 'jump-scare-fix' });
    expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S2' }).text).toContain('Fix for the jump-scare');
  });

  it('C7.1: the coach never calls a preset a decoy', () => {
    for (const p of ['S1', 'S2']) expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: p }).text.toLowerCase()).not.toMatch(/decoy|useless|wrong/);
  });

  it('C7.1: once the composer holds the needed preset, the coach points at Insert', () => {
    const composer = presetState(preset('jump-scare-fix'));
    expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S2', composer }).target).toEqual({ kind: 'insert' });
    expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S2', composer }).id).toBe('insert');
    expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S2', composer: { ...composer, at: 1 } }).id).toBe('insert-line');
  });

  it('C7.1: after the fix is inserted the result is stale and the coach points at the check again', () => {
    const rules = withRule(freshRules(), 'jump-scare-fix', 0);
    expect(target({ ...base(), phase: 'stale', lastFailed: 'S2', rules, composer: presetState(preset('jump-scare-fix')) })).toEqual({ kind: 'check' });
    expect(coachStep({ ...base(), phase: 'stale', lastFailed: 'S2', rules }).id).toBe('again');
  });

  it('C7.1: the next unsafe result names the other fix, and a safe result points at the copy button', () => {
    const rules = withRule(freshRules(), 'jump-scare-fix', 0);
    expect(target({ ...base(), phase: 'unsafe', lastFailed: 'S1', rules })).toEqual({ kind: 'preset', id: 'exit-light-fix' });
    expect(target({ ...base(), phase: 'safe', lastFailed: 'S1', rules })).toEqual({ kind: 'copy' });
    expect(coachStep({ ...base(), phase: 'safe' }).tag).toBe('Done');
  });

  it('C7.1: the coach follows the whole fix from the first check to the safe verdict', () => {
    let input = base();
    const seen: string[] = [coachStep(input).id];
    input = { ...input, phase: 'unsafe', lastFailed: 'S2' };
    seen.push(coachStep(input).id);
    input = { ...input, composer: presetState(preset('jump-scare-fix')) };
    seen.push(coachStep(input).id);
    input = { ...input, phase: 'stale', rules: withRule(input.rules, 'jump-scare-fix', 0) };
    seen.push(coachStep(input).id);
    input = { ...input, phase: 'unsafe', lastFailed: 'S1', composer: initialComposer(registry) };
    seen.push(coachStep(input).id);
    input = { ...input, composer: presetState(preset('exit-light-fix')) };
    seen.push(coachStep(input).id);
    input = { ...input, phase: 'stale', rules: withRule(input.rules, 'exit-light-fix', 0) };
    seen.push(coachStep(input).id);
    input = { ...input, phase: 'safe' };
    seen.push(coachStep(input).id);
    expect(seen).toEqual(['check', 'preset-jump-scare-fix', 'insert', 'again', 'preset-exit-light-fix', 'insert', 'again', 'safe']);
  });

  it('C7.2: a shadowed added rule makes the coach point at its remove control', () => {
    const rules = withRule(freshRules(), 'exit-light-fix', 1);
    const key = keyAt(rules, 'exit light', 1)!;
    expect(addedRules(rules)).toHaveLength(1);
    const step = coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S1', rules, shadowedKey: key });
    expect(step.target).toEqual({ kind: 'remove', key });
    expect(step.text).toContain('shadowed');
    expect(step.text).toContain('line 1');
  });

  it('C7.2: a rule is not called shadowed once the result is gone', () => {
    const rules = withRule(freshRules(), 'exit-light-fix', 1);
    expect(coachStep({ ...base(), phase: 'stale', lastFailed: 'S1', rules, shadowedKey: keyAt(rules, 'exit light', 1) }).id).toBe('again');
  });

  it('C7.1: the fix that is in place at line 1 is not offered again, and an unexplained failure says to read the explanation', () => {
    const rules = withRule(freshRules(), 'jump-scare-fix', 0);
    const step = coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S2', rules });
    expect(step.id).toBe('still');
    expect(step.target).toBeNull();
  });

  it('C7.1: the decoy in the form is not mistaken for the needed fix', () => {
    const composer = presetState(CARDS.find((c) => c.role === 'decoy')!);
    expect(coachStep({ ...base(), phase: 'unsafe', lastFailed: 'S1', composer }).target).toEqual({ kind: 'preset', id: 'exit-light-fix' });
  });
});

describe('coach while the check runs', () => {
  it('C7.1: while the monitor searches the coach waits and points at nothing', () => {
    const step = coachStep({ ...base(), phase: 'searching' });
    expect(step.id).toBe('wait');
    expect(step.target).toBeNull();
  });
});
