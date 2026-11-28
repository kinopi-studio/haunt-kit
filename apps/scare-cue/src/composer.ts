import { ALWAYS, printRule, validateRule } from 'haunt-kit';
import type { Registry, Rule } from 'haunt-kit';
import { PROPS } from './level';
import type { CardDef } from './level';
import { lineCount } from './rules';
import type { Rules } from './rules';

/** What the dropdowns of the composer hold. `at` is the 0-based line the rule would take. */
export interface ComposerState {
  actor: string;
  kw: 'WHEN' | 'IF';
  cond: string;
  act: string;
  at: number;
}

export interface Option {
  value: string;
  label: string;
}

export interface ComposerOptions {
  props: Option[];
  keywords: Option[];
  conditions: Option[];
  actions: Option[];
}

/** The choices of every dropdown except the line, read from the registry. */
export function composerOptions(registry: Registry): ComposerOptions {
  return {
    props: PROPS.map((p) => ({ value: p.id, label: p.name })),
    keywords: [
      { value: 'WHEN', label: 'WHEN' },
      { value: 'IF', label: 'IF' },
    ],
    conditions: [{ value: ALWAYS, label: 'always' }, ...registry.conditions().map((c) => ({ value: c.id, label: c.pattern }))],
    actions: registry.actions().map((a) => ({ value: a.id, label: a.pattern })),
  };
}

/** The state the composer starts with: the first of every list, at line 1. */
export function initialComposer(registry: Registry): ComposerState {
  const options = composerOptions(registry);
  return {
    actor: options.props[0]!.value,
    kw: 'WHEN',
    cond: options.conditions[1]?.value ?? ALWAYS,
    act: options.actions[0]!.value,
    at: 0,
  };
}

/**
 * The rule the dropdowns describe. `always` makes the ubiquitous form, whatever the keyword says.
 * Throws when the kit does not accept the rule, which the dropdowns cannot produce.
 */
export function composeRule(state: ComposerState, registry: Registry): Rule {
  const rule: Rule = state.cond === ALWAYS ? { kw: '', cond: ALWAYS, act: state.act } : { kw: state.kw, cond: state.cond, act: state.act };
  const problem = validateRule(rule, registry);
  if (problem) throw new Error(`the composer built a rule the kit does not accept: ${problem}`);
  return rule;
}

/** The sentence the composer would insert, printed by the kit. */
export function previewText(state: ComposerState, registry: Registry): string {
  return printRule(state.actor, composeRule(state, registry), registry);
}

/** The lines a rule can be inserted at in a prop's spec as it stands: `1` to `n + 1`. The value is the 0-based index. */
export function lineChoices(rules: Rules, actor: string): Option[] {
  return Array.from({ length: lineCount(rules, actor) + 1 }, (_, at) => ({ value: String(at), label: String(at + 1) }));
}

/** Keeps the line inside `0..n` for the current spec of the chosen prop. */
export function clampLine(state: ComposerState, rules: Rules): ComposerState {
  const at = Math.max(0, Math.min(state.at, lineCount(rules, state.actor)));
  return at === state.at ? state : { ...state, at };
}

/** The dropdowns of a preset, at line 1. */
export function presetState(preset: CardDef): ComposerState {
  return {
    actor: preset.actor,
    kw: preset.rule.kw === 'IF' ? 'IF' : 'WHEN',
    cond: preset.rule.cond,
    act: preset.rule.act,
    at: 0,
  };
}

/** True when the state describes the rule of a preset (the line does not matter). */
export function matchesPreset(state: ComposerState, preset: CardDef): boolean {
  return state.actor === preset.actor && state.cond === preset.rule.cond && state.act === preset.rule.act && (preset.rule.kw === '' || state.kw === preset.rule.kw);
}
