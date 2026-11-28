import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/check';
import { CARDS } from '../src/level';
import { reportText } from '../src/report';
import { freshRules, insertRule } from '../src/rules';
import type { Rules } from '../src/rules';

const rule = (id: string) => CARDS.find((c) => c.id === id)!.rule;
const withRules = (...entries: [string, number, string][]): Rules => {
  let rules = freshRules();
  for (const [actor, at, id] of entries) rules = insertRule(rules, actor, at, rule(id))!;
  return rules;
};
const both = () => withRules(['exit light', 0, 'exit-light-fix'], ['jump-scare', 0, 'jump-scare-fix']);

describe('safety report', () => {
  it('C4.1: the report of a safe check lists the paths, both rules, the scare coverage and the rules as written', () => {
    const outcome = runCheck(both());
    if (outcome.result.verdict !== 'safe') throw new Error('expected safe');
    const paths = outcome.result.paths.toLocaleString('en-US');
    expect(paths).toBe('4,008,562');
    expect(reportText(outcome)).toBe(
      [
        'SCARE CUE SAFETY REPORT',
        'Garage haunt, 12 bells per visit',
        '',
        'Result: SAFE',
        `Paths checked: ${paths} (every move or stand-still of the visitor at every bell)`,
        `Scare coverage: ${outcome.coveragePct}% of paths get at least one jump-scare`,
        '',
        'Safety rules',
        '  S1  holds  THE fog machine SHALL NOT be on WHILE the exit light is off.',
        '  S2  holds  THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.',
        '',
        'Rules as checked',
        '  The jump-scare (specs/props.md)',
        '    1  IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.   (added)',
        '    2  WHEN a visitor is near, THE jump-scare SHALL trigger.',
        '  The fog machine (specs/props.md)',
        '    1  WHEN a visitor is near, THE fog machine SHALL spray fog.',
        '    2  THE fog machine SHALL stop the fog.',
        '  The exit light (specs/props.md)',
        '    1  IF the fog is on, THEN THE exit light SHALL stay on.   (added)',
        '    2  WHEN the fog is on, THE exit light SHALL turn off.',
        '    3  THE exit light SHALL stay on.',
      ].join('\n'),
    );
    expect(outcome.coveragePct).toBe(92);
  });

  it('C4.1: the report of an unsafe check says UNSAFE, the states searched, and which rule failed at which bell', () => {
    const outcome = runCheck(withRules(['jump-scare', 0, 'jump-scare-fix']));
    if (outcome.result.verdict !== 'unsafe') throw new Error('expected unsafe');
    const text = reportText(outcome);
    expect(text).toContain('Result: UNSAFE');
    expect(text).toContain(`States searched: ${outcome.result.states.toLocaleString('en-US')}`);
    expect(text).toContain('Shortest failing walk: S1 at bell 5');
    expect(text).toContain('  S1  violated at bell 5  THE fog machine SHALL NOT be on WHILE the exit light is off.');
    expect(text).toContain('  S2  no failure found    THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.');
    expect(text).not.toContain('Scare coverage');
    expect(text).not.toContain('Paths checked');
  });

  it('C4.1: the added rules are marked and every prop is numbered from 1', () => {
    const text = reportText(runCheck(withRules(['exit light', 2, 'exit-light-fix'], ['fog machine', 0, 'fog-machine-decoy'])));
    expect(text).toContain('    1  IF the exit light is off, THEN THE fog machine SHALL stop the fog.   (added)');
    expect(text).toContain('    3  IF the fog is on, THEN THE exit light SHALL stay on.   (added)');
    expect(text.match(/\(added\)/g)).toHaveLength(2);
    for (const heading of ['The jump-scare', 'The fog machine', 'The exit light']) expect(text).toContain(`  ${heading} (specs/props.md)`);
  });

  it('C4.2: the report has no markup and is the same text when built twice from the same outcome', () => {
    for (const rules of [freshRules(), both()]) {
      const outcome = runCheck(rules);
      const text = reportText(outcome);
      expect(reportText(outcome)).toBe(text);
      expect(reportText(runCheck(rules))).toBe(text);
      expect(text).not.toMatch(/[<>`*#|]|&[a-z]+;/);
      expect(text).not.toMatch(/\t/);
    }
  });

  it('C4.2: every number in the report is one of the outcome\'s', () => {
    for (const rules of [freshRules(), both()]) {
      const outcome = runCheck(rules);
      const text = reportText(outcome);
      const allowed = new Set<string>(['12', '1', '2', '3', '4', '5']);
      const r = outcome.result;
      allowed.add(r.verdict === 'safe' ? r.paths.toLocaleString('en-US') : r.states.toLocaleString('en-US'));
      if (outcome.coveragePct !== null) allowed.add(String(outcome.coveragePct));
      for (const p of outcome.properties) if (p.bell !== null) allowed.add(String(p.bell));
      const numbers = text.replace(/\bS[12]\b/g, '').match(/\d[\d,]*/g) ?? [];
      for (const n of numbers) expect(allowed.has(n), n).toBe(true);
    }
  });
});
