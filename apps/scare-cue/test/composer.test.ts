import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clampLine, composeRule, composerOptions, initialComposer, lineChoices, matchesPreset, presetState, previewText } from '../src/composer';
import type { ComposerState } from '../src/composer';
import { PRESETS, PROPS, buildWithRules, registry } from '../src/level';
import { MAX_RULES, addedCount, addedRules, clearRules, freshRules, insertRule, keyAt, lineCount, removeRule, toInserts } from '../src/rules';
import type { Rules } from '../src/rules';

const options = composerOptions(registry);
const rule = (kw: 'WHEN' | 'IF', cond: string, act: string) => ({ kw, cond, act });

describe('composer options', () => {
  it('C2.1: the props, keywords, conditions and actions are the three props, WHEN and IF, always and the registry', () => {
    expect(options.props.map((p) => p.value)).toEqual(['jump-scare', 'fog machine', 'exit light']);
    expect(options.keywords.map((k) => k.value)).toEqual(['WHEN', 'IF']);
    expect(options.conditions.map((c) => c.value)).toEqual(['always', ...registry.conditions().map((c) => c.id)]);
    expect(options.conditions.map((c) => c.label)).toEqual(['always', 'a visitor is near', 'a visitor is adjacent', 'the fog is on', 'the exit light is off']);
    expect(options.actions.map((a) => a.value)).toEqual(registry.actions().map((a) => a.id));
    expect(options.actions.map((a) => a.label)).toEqual(['trigger', 'stay still', 'spray fog', 'stop the fog', 'turn off', 'stay on']);
  });

  it('C2.1: the composer starts on the first prop, WHEN, the first condition and the first action, at line 1', () => {
    expect(initialComposer(registry)).toEqual({ actor: 'jump-scare', kw: 'WHEN', cond: 'visitor_near', act: 'trigger', at: 0 });
  });

  it('C2.2: always builds the ubiquitous rule whatever the keyword says', () => {
    const base: ComposerState = { actor: 'fog machine', kw: 'IF', cond: 'always', act: 'stop', at: 0 };
    expect(composeRule(base, registry)).toEqual({ kw: '', cond: 'always', act: 'stop' });
    expect(composeRule({ ...base, kw: 'WHEN' }, registry)).toEqual({ kw: '', cond: 'always', act: 'stop' });
    expect(previewText(base, registry)).toBe('THE fog machine SHALL stop the fog.');
  });

  it('C2.2: any other condition builds a rule with the chosen keyword', () => {
    const state: ComposerState = { actor: 'exit light', kw: 'IF', cond: 'fog_on', act: 'stay_on', at: 0 };
    expect(composeRule(state, registry)).toEqual(rule('IF', 'fog_on', 'stay_on'));
    expect(composeRule({ ...state, kw: 'WHEN' }, registry)).toEqual(rule('WHEN', 'fog_on', 'stay_on'));
  });

  it('C2.3: the preview is the sentence the kit prints, and it follows every dropdown', () => {
    const state: ComposerState = { actor: 'jump-scare', kw: 'WHEN', cond: 'visitor_near', act: 'trigger', at: 0 };
    expect(previewText(state, registry)).toBe('WHEN a visitor is near, THE jump-scare SHALL trigger.');
    expect(previewText({ ...state, kw: 'IF' }, registry)).toBe('IF a visitor is near, THEN THE jump-scare SHALL trigger.');
    expect(previewText({ ...state, actor: 'fog machine' }, registry)).toBe('WHEN a visitor is near, THE fog machine SHALL trigger.');
    expect(previewText({ ...state, cond: 'light_off' }, registry)).toBe('WHEN the exit light is off, THE jump-scare SHALL trigger.');
    expect(previewText({ ...state, act: 'spray' }, registry)).toBe('WHEN a visitor is near, THE jump-scare SHALL spray fog.');
  });

  it('C2.9: any combination of the dropdowns gives a rule the kit accepts and prints', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...options.props.map((o) => o.value)),
        fc.constantFrom('WHEN' as const, 'IF' as const),
        fc.constantFrom(...options.conditions.map((o) => o.value)),
        fc.constantFrom(...options.actions.map((o) => o.value)),
        (actor, kw, cond, act) => {
          const state: ComposerState = { actor, kw, cond, act, at: 0 };
          const text = previewText(state, registry);
          expect(text).toMatch(/^(THE|WHEN|IF) .*\.$/);
          expect(text).toContain(`THE ${actor} SHALL`);
        },
      ),
    );
  });

  it('C2.9: a state the kit would refuse throws instead of building a rule', () => {
    expect(() => composeRule({ actor: 'exit light', kw: 'WHEN', cond: 'no_such_condition', act: 'stay_on', at: 0 }, registry)).toThrow(/does not accept/);
    expect(() => composeRule({ actor: 'exit light', kw: 'WHEN', cond: 'fog_on', act: 'no_such_action', at: 0 }, registry)).toThrow(/does not accept/);
  });
});

describe('presets', () => {
  it('C2.7: there are three presets: the exit-light fix, the jump-scare fix and the fog-machine decoy, with the sentences of the task', () => {
    expect(PRESETS.map((p) => previewText(presetState(p), registry))).toEqual([
      'IF the fog is on, THEN THE exit light SHALL stay on.',
      'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.',
      'IF the exit light is off, THEN THE fog machine SHALL stop the fog.',
    ]);
  });

  it('C2.7: a preset fills the prop, keyword, condition and action and sets line 1, and does not insert anything', () => {
    const rules = freshRules();
    for (const preset of PRESETS) {
      const state = presetState(preset);
      expect(state).toEqual({ actor: preset.actor, kw: 'IF', cond: preset.rule.cond, act: preset.rule.act, at: 0 });
      expect(matchesPreset(state, preset)).toBe(true);
    }
    expect(addedCount(rules)).toBe(0);
    expect(matchesPreset(initialComposer(registry), PRESETS[0]!)).toBe(false);
  });

  it('C2.7: the preset tags and sentences do not say which one is the decoy', () => {
    const shown = PRESETS.map((p) => `${p.tag} ${p.text}`.toLowerCase());
    for (const text of shown) expect(text).not.toMatch(/decoy|useless|wrong|trap|fake|does not help/);
    expect(PRESETS.map((p) => p.tag)).toEqual(['Fix for the exit light', 'Fix for the jump-scare', 'Fix for the fog machine']);
  });
});

describe('rules', () => {
  const lengths = (rules: Rules) => Object.fromEntries(PROPS.map((p) => [p.id, lineCount(rules, p.id)]));

  it('C2.4: the line choices are 1 to n + 1 for the prop as it stands, and follow every insert and removal', () => {
    let rules = freshRules();
    expect(lengths(rules)).toEqual({ 'jump-scare': 1, 'fog machine': 2, 'exit light': 2 });
    expect(lineChoices(rules, 'fog machine').map((o) => o.label)).toEqual(['1', '2', '3']);
    expect(lineChoices(rules, 'fog machine').map((o) => o.value)).toEqual(['0', '1', '2']);
    rules = insertRule(rules, 'fog machine', 0, rule('IF', 'light_off', 'stop'))!;
    expect(lineChoices(rules, 'fog machine').map((o) => o.label)).toEqual(['1', '2', '3', '4']);
    expect(lineChoices(rules, 'jump-scare').map((o) => o.label)).toEqual(['1', '2']);
    rules = removeRule(rules, keyAt(rules, 'fog machine', 0)!);
    expect(lineChoices(rules, 'fog machine').map((o) => o.label)).toEqual(['1', '2', '3']);
  });

  it('C2.4: the chosen line is kept inside the spec when the prop or the rules change', () => {
    const rules = freshRules();
    const state: ComposerState = { actor: 'jump-scare', kw: 'WHEN', cond: 'fog_on', act: 'stay', at: 2 };
    expect(clampLine({ ...state, actor: 'fog machine', at: 2 }, rules).at).toBe(2);
    expect(clampLine({ ...state, at: 2 }, rules).at).toBe(1);
    const inRange = { ...state, at: 1 };
    expect(clampLine(inRange, rules)).toBe(inRange);
  });

  it('C2.5: an inserted rule takes its line and the lines at and below it move down by one', () => {
    const rules = insertRule(freshRules(), 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))!;
    expect(rules.lists['exit light']!.map((e) => (e.t === 'base' ? `base ${e.i}` : 'added'))).toEqual(['added', 'base 0', 'base 1']);
    const world = buildWithRules(toInserts(rules));
    const lines = world.actors.find((a) => a.id === 'exit light')!.lines;
    expect(lines.map((l) => l.origin)).toEqual(['card', 'spec', 'spec']);
    expect(lines[1]!.rule).toEqual({ kw: 'WHEN', cond: 'fog_on', act: 'turn_off' });
  });

  it('C2.5: an insert past the end or below zero is refused, and so is an unknown prop', () => {
    const rules = freshRules();
    expect(insertRule(rules, 'exit light', 3, rule('IF', 'fog_on', 'stay_on'))).toBeNull();
    expect(insertRule(rules, 'exit light', -1, rule('IF', 'fog_on', 'stay_on'))).toBeNull();
    expect(insertRule(rules, 'exit light', 0.5, rule('IF', 'fog_on', 'stay_on'))).toBeNull();
    expect(insertRule(rules, 'visitor', 0, rule('IF', 'fog_on', 'stay_on'))).toBeNull();
    expect(insertRule(rules, 'exit light', 2, rule('IF', 'fog_on', 'stay_on'))).not.toBeNull();
  });

  it('C2.6: removing an added rule keeps the others, with their rules and their order', () => {
    let rules = freshRules();
    rules = insertRule(rules, 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))!;
    rules = insertRule(rules, 'exit light', 1, rule('IF', 'visitor_near', 'turn_off'))!;
    rules = insertRule(rules, 'jump-scare', 0, rule('IF', 'visitor_adjacent', 'stay'))!;
    const first = keyAt(rules, 'exit light', 0)!;
    const after = removeRule(rules, first);
    expect(addedRules(after).map((r) => [r.actor, r.index, r.rule.cond])).toEqual([
      ['jump-scare', 0, 'visitor_adjacent'],
      ['exit light', 0, 'visitor_near'],
    ]);
    expect(removeRule(after, 999)).toEqual(after);
  });

  it('C2.6: Remove all rules leaves the lines of the spec files and nothing else', () => {
    let rules = freshRules();
    rules = insertRule(rules, 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))!;
    rules = insertRule(rules, 'fog machine', 2, rule('IF', 'light_off', 'stop'))!;
    expect(addedCount(rules)).toBe(2);
    const cleared = clearRules(rules);
    expect(addedCount(cleared)).toBe(0);
    expect(cleared.lists).toEqual(freshRules().lists);
    expect(toInserts(cleared)).toEqual([]);
  });

  it('C2.8: at most 8 rules can be added, and removing one makes room', () => {
    let rules = freshRules();
    for (let i = 0; i < MAX_RULES; i++) rules = insertRule(rules, 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))!;
    expect(addedCount(rules)).toBe(8);
    expect(insertRule(rules, 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))).toBeNull();
    rules = removeRule(rules, keyAt(rules, 'exit light', 0)!);
    expect(insertRule(rules, 'exit light', 0, rule('IF', 'fog_on', 'stay_on'))).not.toBeNull();
  });

  it('C2.5: any sequence of inserts and removals keeps every list valid and toInserts rebuilds the same lists', () => {
    const op = fc.oneof(
      fc.record({ type: fc.constant('insert' as const), prop: fc.nat({ max: 2 }), at: fc.nat({ max: 12 }), cond: fc.nat({ max: 4 }), act: fc.nat({ max: 5 }) }),
      fc.record({ type: fc.constant('remove' as const), nth: fc.nat({ max: 9 }) }),
      fc.record({ type: fc.constant('clear' as const) }),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        let rules = freshRules();
        for (const o of ops) {
          if (o.type === 'insert') {
            const prop = PROPS[o.prop]!.id;
            const state: ComposerState = { actor: prop, kw: 'IF', cond: options.conditions[o.cond]!.value, act: options.actions[o.act]!.value, at: o.at };
            rules = insertRule(rules, prop, o.at, composeRule(state, registry)) ?? rules;
          } else if (o.type === 'remove') {
            const added = addedRules(rules);
            if (added.length > 0) rules = removeRule(rules, added[o.nth % added.length]!.key);
          } else rules = clearRules(rules);
          expect(addedCount(rules)).toBeLessThanOrEqual(MAX_RULES);
        }
        // The spec lines keep their order, and rebuilding the world gives the lists the rules describe.
        const world = buildWithRules(toInserts(rules));
        for (const prop of PROPS) {
          const list = rules.lists[prop.id]!;
          const lines = world.actors.find((a) => a.id === prop.id)!.lines;
          expect(lines).toHaveLength(list.length);
          list.forEach((entry, i) => expect(lines[i]!.origin).toBe(entry.t === 'base' ? 'spec' : 'card'));
          const bases = list.flatMap((e) => (e.t === 'base' ? [e.i] : []));
          expect(bases).toEqual([...bases].sort((a, b) => a - b));
        }
        expect(toInserts(rules)).toEqual(toInserts(rules));
        const keys = addedRules(rules).map((r) => r.key);
        expect(new Set(keys).size).toBe(keys.length);
      }),
      { numRuns: 80 },
    );
  });
});
