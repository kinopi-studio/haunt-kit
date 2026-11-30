import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Registry, lintRules, witnesses } from '../src/index';
import type { Conflict, LintRule, LintSemantics, Rule } from '../src/index';

/**
 * A toy vocabulary for the lint module: triggers are letters. `a` and `b` are independent; `ab` needs both, so it implies each of them.
 * `p` is a state that `ab` also implies. Responses: `on` and `off` exclude each other, `go` and `stop` negate each other, `hum` is neutral.
 */
const IMPLIES: Record<string, string[]> = { a: ['a'], b: ['b'], ab: ['ab', 'a', 'b', 'p'], p: ['p'], c: ['c'] };
const CONFLICTS: Record<string, Conflict> = { 'on|off': 'excludes', 'go|stop': 'negates' };
const PATTERN: Record<string, string> = { a: 'a holds', b: 'b holds', ab: 'a and b hold', p: 'p holds', c: 'c holds' };

function toy(): { registry: Registry; semantics: LintSemantics } {
  const registry = new Registry();
  for (const id of Object.keys(IMPLIES)) {
    registry.addCondition({ id, pattern: PATTERN[id]!, test: (ctx) => witnesses(ctx.world).some((w) => IMPLIES[w]?.includes(id)) });
  }
  for (const id of ['on', 'off', 'go', 'stop', 'hum', 'hum2']) registry.addAction({ id, pattern: `do ${id}`, run: () => {} });
  const semantics: LintSemantics = {
    conflict: (x, y) => (x === y ? 'same' : (CONFLICTS[`${x}|${y}`] ?? CONFLICTS[`${y}|${x}`] ?? null)),
  };
  return { registry, semantics };
}

const rule = (cond: string, act: string): Rule => ({ kw: cond === 'always' ? '' : 'WHEN', cond, act });
let nextLine = 1;
const at = (cond: string, act: string, group = 'g', actor = 'x'): LintRule => ({ line: nextLine++ * 2, actor, group, rule: rule(cond, act) });
const lint = (rules: LintRule[]) => {
  const { registry, semantics } = toy();
  return lintRules(rules, registry, semantics);
};
const brief = (rules: LintRule[]) => lint(rules).map((f) => `${f.kind} ${f.line}<-${f.otherLine}`);

describe('lint: shadowed', () => {
  it('L3.3: a lower rule that implies the upper one and says the opposite is shadowed, with the sentence naming both lines', () => {
    const rules = [at('a', 'on'), at('ab', 'off')];
    const [finding, ...rest] = lint(rules);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ kind: 'shadowed', severity: 'error', line: rules[1]!.line, otherLine: rules[0]!.line, actor: 'x', group: 'g' });
    expect(finding!.sentence).toBe(`Line ${rules[1]!.line} never takes effect: line ${rules[0]!.line} is true whenever line ${rules[1]!.line} is, and says the opposite.`);
  });

  it('L3.3: the same trigger and a negating response is shadowed too, and the topmost rule that shadows it is named', () => {
    const rules = [at('c', 'hum'), at('a', 'go'), at('a', 'hum2'), at('a', 'stop')];
    expect(brief(rules).filter((x) => x.startsWith('shadowed'))).toEqual([`shadowed ${rules[3]!.line}<-${rules[1]!.line}`]);
  });

  it('L3.3: an unconditional rule above a conditional one with the same response says the later adds nothing', () => {
    const rules = [at('always', 'hum'), at('a', 'hum')];
    expect(lint(rules)[0]!.sentence).toBe(`Line ${rules[1]!.line} adds nothing: line ${rules[0]!.line} always applies and already says the same.`);
  });

  it('L3.3: a conditional rule with the same response and a plain trigger is not shadowed (the response is only the same)', () => {
    expect(brief([at('a', 'hum'), at('ab', 'hum')])).toEqual([]);
  });

  it('L3.3: the more specific rule above the more general one is not shadowed', () => {
    expect(brief([at('ab', 'off'), at('a', 'on')]).filter((x) => x.startsWith('shadowed'))).toEqual([]);
  });

  it('L3.3: rules of another group or another actor never shadow a rule', () => {
    expect(brief([at('a', 'on', 'g1'), at('a', 'off', 'g2')]).filter((x) => x.startsWith('shadowed'))).toEqual([]);
    expect(brief([at('a', 'on', 'g', 'x'), at('a', 'off', 'g', 'y')])).toEqual([]);
  });

  it('L3.3: a lower unconditional rule that conflicts with an unconditional one above it is shadowed', () => {
    expect(brief([at('always', 'on'), at('always', 'off')])).toHaveLength(1);
  });
});

describe('lint: contradictions', () => {
  it('L4.4: two rules whose triggers imply each other one way and whose responses exclude each other contradict, in any groups', () => {
    const rules = [at('a', 'on', 'g1'), at('ab', 'off', 'g2')];
    const [finding] = lint(rules);
    expect(finding).toMatchObject({ kind: 'contradiction', severity: 'error', line: rules[1]!.line, otherLine: rules[0]!.line });
    expect(finding!.sentence).toBe(
      `Line ${rules[1]!.line} contradicts line ${rules[0]!.line}: whenever line ${rules[1]!.line} applies, line ${rules[0]!.line} applies too, and they say opposite things.`,
    );
  });

  it('L4.4: the more specific rule written first, in the same list, is a contradiction and not a shadowed rule, and the sentence reads the other way', () => {
    const rules = [at('ab', 'off'), at('a', 'on')];
    const [finding, ...rest] = lint(rules);
    expect(rest).toEqual([]);
    expect(finding!.kind).toBe('contradiction');
    expect(finding!.sentence).toContain(`whenever line ${rules[0]!.line} applies, line ${rules[1]!.line} applies too`);
  });

  it('L4.4: two rules with the same trigger say that they apply under the same trigger', () => {
    const rules = [at('a', 'on', 'g1'), at('a', 'off', 'g2')];
    expect(lint(rules)[0]!.sentence).toContain('the two apply under the same trigger');
  });

  it('L4.4: independent triggers do not contradict, and neither do a response and itself', () => {
    expect(brief([at('a', 'on', 'g1'), at('b', 'off', 'g2')])).toEqual([]);
    expect(brief([at('a', 'on', 'g1'), at('a', 'on', 'g2')])).toEqual([]);
    expect(brief([at('a', 'on', 'g1'), at('a', 'hum', 'g2')])).toEqual([]);
  });

  it('L4.4: a pair that is reported as shadowed is not reported again as a contradiction', () => {
    expect(brief([at('a', 'go'), at('a', 'stop')])).toEqual([expect.stringMatching(/^shadowed/)]);
  });

  it('L4.4: a rule that is shadowed in its own list is not also said to contradict another rule of that list', () => {
    const rules = [at('a', 'on'), at('b', 'on'), at('ab', 'off')];
    expect(brief(rules)).toEqual([`shadowed ${rules[2]!.line}<-${rules[0]!.line}`]);
  });
});

describe('lint: repeated triggers', () => {
  it('L5.2: the same condition twice in one list, with responses that do not conflict, is a repeated trigger naming the line above', () => {
    const rules = [at('a', 'hum'), at('b', 'hum'), at('a', 'hum2')];
    const [finding, ...rest] = lint(rules);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ kind: 'repeated-trigger', severity: 'warning', line: rules[2]!.line, otherLine: rules[0]!.line });
    expect(finding!.sentence).toBe(`Line ${rules[2]!.line} repeats the trigger of line ${rules[0]!.line}.`);
  });

  it('L5.2: it is not reported across lists or for an unconditional rule, nor when the rule is already shadowed', () => {
    expect(brief([at('a', 'hum', 'g1'), at('a', 'hum2', 'g2')])).toEqual([]);
    expect(brief([at('always', 'hum'), at('always', 'hum2')])).toEqual([]);
    expect(brief([at('a', 'on'), at('a', 'off')]).map((x) => x.split(' ')[0])).toEqual(['shadowed']);
  });
});

describe('lint: one finding per cause', () => {
  it('L5.2: a rule that is already shadowed is not also said to repeat a trigger', () => {
    const rules = [at('a', 'hum2'), at('always', 'hum'), at('a', 'hum')];
    expect(brief(rules)).toEqual([`shadowed ${rules[2]!.line}<-${rules[1]!.line}`]);
  });
});

describe('lint: the module', () => {
  it('L3.3: the result is deterministic, the inputs are not changed, and every line named is a line that was given', () => {
    const rules = [at('a', 'on', 'g1'), at('ab', 'off', 'g2'), at('a', 'go'), at('ab', 'stop'), at('c', 'hum'), at('c', 'hum2')];
    const copy = JSON.parse(JSON.stringify(rules)) as LintRule[];
    const first = lint(rules);
    expect(lint(rules)).toEqual(first);
    expect(rules).toEqual(copy);
    const lines = new Set(rules.map((r) => r.line));
    for (const f of first) {
      expect(lines.has(f.line)).toBe(true);
      expect(lines.has(f.otherLine)).toBe(true);
    }
  });

  it('L4.4: a property: whatever the rules, linting does not throw and names only given lines', () => {
    const cond = fc.constantFrom('always', 'a', 'b', 'ab', 'p', 'c');
    const act = fc.constantFrom('on', 'off', 'go', 'stop', 'hum', 'hum2');
    const one = fc.record({ cond, act, group: fc.constantFrom('g1', 'g2'), actor: fc.constantFrom('x', 'y') });
    fc.assert(
      fc.property(fc.array(one, { maxLength: 12 }), (list) => {
        const rules = list.map((r, i) => ({ line: i + 1, actor: r.actor, group: r.group, rule: rule(r.cond, r.act) }));
        const { registry, semantics } = toy();
        for (const f of lintRules(rules, registry, semantics)) {
          expect(f.otherLine).toBeLessThan(f.line);
          expect(rules[f.line - 1]!.actor).toBe(f.actor);
          expect(rules[f.otherLine - 1]!.actor).toBe(f.actor);
        }
      }),
    );
  });

  it('L8.1: the module imports only grammar, registry, world, engine and trace, uses no random, clock or DOM, and knows no vocabulary', () => {
    const dir = join(import.meta.dirname, '../src/lint');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      const text = readFileSync(join(dir, file), 'utf8');
      for (const m of text.matchAll(/from '(\.\.?\/[^']+)'/g)) {
        expect(m[1]!, `${file} imports ${m[1]}`).toMatch(/^(\.\/[a-z]+|\.\.\/(grammar|registry|world|engine|trace)(\/[a-z]+)?)$/);
      }
      expect(text, file).not.toMatch(/Math\.random|\bDate\b|\bdocument\b|\bwindow\b|\bperformance\b/);
      expect(text, file).not.toMatch(/\b(ghost|girl|wisp|shade|snuffer|candle|salt|bell|visitor|fog|requirement|criterion|criteria)s?\b/i);
    }
  });

  it('L8.1: the kit exports lintRules and witnesses from its entry point', async () => {
    const kit = await import('../src/index');
    expect(typeof kit.lintRules).toBe('function');
    expect(typeof kit.witnesses).toBe('function');
    expect(kit.WITNESS_PREFIX).toBe('witness:');
  });
});
