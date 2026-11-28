import { loadSpec, openSteps, printRule, recordMoves } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import propsSpec from '../specs/props.md?raw';
import { CARDS, PRESETS, PROPS, SAMPLE_WALK, buildWithRules, checkRules, checkScareCue, registry } from '../src/level';
import type { RuleInsert } from '../src/level';
import { createRegistry, VISITOR } from '../src/vocab';

const rule = (id: string): RuleInsert['rule'] => CARDS.find((c) => c.id === id)!.rule;
const fixes: RuleInsert[] = [
  { actor: 'exit light', at: 0, rule: rule('exit-light-fix') },
  { actor: 'jump-scare', at: 0, rule: rule('jump-scare-fix') },
];

describe('Scare Cue level glue', () => {
  it('C3.9: with the default rules the check is unsafe, S2 fails at bell 2 and S1 at bell 5', () => {
    const result = checkRules();
    expect(result.verdict).toBe('unsafe');
    if (result.verdict !== 'unsafe') return;
    expect(result.counterexamples.map((c) => [c.property, c.tick])).toEqual([['S2', 2], ['S1', 5]]);
    expect(result.shortest.property).toBe('S2');
  });

  it('C3.9: both fixes at line 1 are safe, with 4,008,562 paths checked and 92% still scared', () => {
    const result = checkRules(fixes);
    expect(result.verdict).toBe('safe');
    expect(result.paths).toBe(4_008_562);
    expect(Math.round((100 * result.goalPaths) / result.paths)).toBe(92);
  });

  it('C3.9: the decoy alone leaves the check unsafe', () => {
    const decoy = PRESETS.find((p) => p.role === 'decoy')!;
    const result = checkRules([{ actor: decoy.actor, at: 0, rule: decoy.rule }]);
    expect(result.verdict).toBe('unsafe');
    if (result.verdict !== 'unsafe') return;
    expect(new Set(result.counterexamples.map((c) => c.property))).toEqual(new Set(['S1', 'S2']));
  });

  it('C9.2: the default rules and the three presets load, print and validate under the Scare Cue registry', () => {
    const fresh = createRegistry();
    const loaded = loadSpec(propsSpec, fresh);
    expect(loaded.errors).toEqual([]);
    for (const [actor, rules] of Object.entries(loaded.spec.actors)) {
      for (const r of rules) expect(printRule(actor, r, fresh)).toMatch(/^(THE|WHEN|IF) /);
    }
    for (const preset of PRESETS) expect(printRule(preset.actor, preset.rule, registry), preset.id).toBe(preset.text);
    expect(PRESETS.map((p) => p.id)).toEqual(CARDS.map((c) => c.id));
  });

  it('C9.2: the order of the lines of each prop is that of props.md', () => {
    const world = buildWithRules();
    const loaded = loadSpec(propsSpec, createRegistry());
    for (const prop of PROPS) {
      const lines = world.actors.find((a) => a.id === prop.id)!.lines.map((l) => l.rule);
      expect(lines, prop.id).toEqual(loaded.spec.actors[prop.id]);
      expect(world.actors.find((a) => a.id === prop.id)!.lines.every((l) => l.origin === 'spec')).toBe(true);
    }
    expect(PROPS.map((p) => p.id)).toEqual(['jump-scare', 'fog machine', 'exit light']);
  });

  it('C9.3: each preset inserted at each line of its prop gives the verdict the solver gives for the same world', () => {
    for (const preset of PRESETS) {
      const length = buildWithRules().actors.find((a) => a.id === preset.actor)!.lines.length;
      for (let at = 0; at <= length; at++) {
        const inserts: RuleInsert[] = [{ actor: preset.actor, at, rule: preset.rule }];
        const viaRules = checkRules(inserts);
        const viaCards = checkScareCue([{ card: CARDS.indexOf(preset), at }]);
        expect(viaRules, `${preset.id} at ${at}`).toEqual(viaCards);
        expect(buildWithRules(inserts).actors.find((a) => a.id === preset.actor)!.lines[at]!.origin).toBe('card');
      }
    }
  });

  it('C9.3: inserts apply one after another, each at its index at that moment', () => {
    const world = buildWithRules([
      { actor: 'exit light', at: 0, rule: rule('exit-light-fix') },
      { actor: 'exit light', at: 0, rule: rule('fog-machine-decoy') },
    ]);
    const lines = world.actors.find((a) => a.id === 'exit light')!.lines;
    expect(lines.map((l) => l.origin)).toEqual(['card', 'card', 'spec', 'spec']);
    expect(lines[0]!.rule).toEqual(rule('fog-machine-decoy'));
    expect(lines[1]!.rule).toEqual(rule('exit-light-fix'));
  });

  it('C3.6: every step of the sample walk is a legal move, and with both fixes the walk completes the visit', () => {
    const world = buildWithRules(fixes);
    expect(SAMPLE_WALK).toHaveLength(12);
    let at = world.actors.find((a) => a.id === VISITOR)!.pos;
    for (const step of SAMPLE_WALK) {
      expect(openSteps(world, at).some((p) => p.x === step.x && p.y === step.y), `${at.x},${at.y} to ${step.x},${step.y}`).toBe(true);
      at = step;
    }
    const recording = recordMoves(world, registry, VISITOR, SAMPLE_WALK);
    expect(recording.status).toBe('complete');
    expect(recording.traces).toHaveLength(12);
  });
});
