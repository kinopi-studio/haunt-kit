import type { Registry } from '../registry/registry';
import { printRule } from './print';
import type { Rule } from './types';
import { validateRule } from './validate';

/**
 * What a blank card offers: the words a player may write on it. Both lists name registered phrases, so a blank card can only ever hold a
 * sentence that the registry's own vocabulary prints and parses. A condition whose phrase has `{n}` lists the numbers it offers.
 */
export interface BlankSpec {
  conds: { cond: string; ns?: readonly number[] }[];
  acts: readonly string[];
}

/** One way of writing a blank card: a condition (with its number, when its phrase has one) and an action. */
export interface BlankChoice {
  cond: string;
  n?: number;
  act: string;
}

/** The most rules one blank card may offer. A blank card is solved like a card with this many faces, so the set stays small. */
export const MAX_BLANK_CHOICES = 24;

/** Returns a sentence that says what is wrong with a blank card's offer, or `null`. Only registered phrases may be offered. */
export function checkBlank(spec: BlankSpec, registry: Registry): string | null {
  if (spec.conds.length === 0 || spec.acts.length === 0) return 'a blank card needs at least one condition and one action';
  const seen = new Set<string>();
  for (const { cond, ns } of spec.conds) {
    if (!registry.condition(cond)) return `condition "${cond}" is not registered`;
    const wantsN = registry.conditionHasParam(cond);
    if (wantsN && (ns === undefined || ns.length === 0)) return `condition "${cond}" needs the numbers it offers`;
    if (!wantsN && ns !== undefined && ns.length > 0) return `condition "${cond}" takes no number`;
    for (const n of wantsN ? ns! : [undefined]) {
      const key = `${cond}:${n ?? ''}`;
      if (seen.has(key)) return `condition "${cond}" is offered twice`;
      seen.add(key);
      const problem = validateRule({ kw: 'IF', cond, act: spec.acts[0]!, ...(n === undefined ? {} : { n }) }, registry);
      if (problem) return problem;
    }
  }
  for (const act of spec.acts) if (!registry.action(act)) return `action "${act}" is not registered`;
  if (new Set(spec.acts).size !== spec.acts.length) return 'an action is offered twice';
  const count = blankChoices(spec).length;
  if (count > MAX_BLANK_CHOICES) return `a blank card offers ${count} rules, at most ${MAX_BLANK_CHOICES}`;
  return null;
}

/** Every choice a blank card offers, in a fixed order: by condition as listed, then its numbers as listed, then the action as listed. */
export function blankChoices(spec: BlankSpec): BlankChoice[] {
  const choices: BlankChoice[] = [];
  for (const { cond, ns } of spec.conds) {
    for (const n of ns && ns.length > 0 ? ns : [undefined]) {
      for (const act of spec.acts) choices.push(n === undefined ? { cond, act } : { cond, n, act });
    }
  }
  return choices;
}

/** The rule a choice writes. It is the `IF` form, so that every condition reads the same way. Throws for a choice the registry does not accept. */
export function ruleOfChoice(choice: BlankChoice, registry: Registry): Rule {
  const rule: Rule = { kw: 'IF', cond: choice.cond, act: choice.act, ...(choice.n === undefined ? {} : { n: choice.n }) };
  const problem = validateRule(rule, registry);
  if (problem) throw new Error(`cannot write the rule: ${problem}`);
  return rule;
}

/** The rules of a blank card, one for each choice, in the order of `blankChoices`. Throws when the offer names a phrase that is not registered. */
export function blankRules(spec: BlankSpec, registry: Registry): Rule[] {
  const problem = checkBlank(spec, registry);
  if (problem) throw new Error(`the blank card cannot be offered: ${problem}`);
  return blankChoices(spec).map((c) => ruleOfChoice(c, registry));
}

/** The choice that a rule is, or `null` for a rule a blank card cannot hold (not the `IF` form, or the ubiquitous form). */
export function choiceOfRule(rule: Rule): BlankChoice | null {
  if (rule.kw !== 'IF') return null;
  return rule.n === undefined ? { cond: rule.cond, act: rule.act } : { cond: rule.cond, n: rule.n, act: rule.act };
}

/** The sentence of a choice for an actor, printed by the kit: the same text that a printed card of the same words has. */
export function printChoice(actor: string, choice: BlankChoice, registry: Registry): string {
  return printRule(actor, ruleOfChoice(choice, registry), registry);
}

/** The phrase of a condition with its number written in, or with `{n}` left in for a phrase that still waits for it. */
export function conditionPhrase(registry: Registry, cond: string, n?: number): string {
  const def = registry.condition(cond);
  if (!def) throw new Error(`condition "${cond}" is not registered`);
  return n === undefined ? def.pattern : def.pattern.replace('{n}', String(n));
}

/** The phrase of an action. */
export function actionPhrase(registry: Registry, act: string): string {
  const def = registry.action(act);
  if (!def) throw new Error(`action "${act}" is not registered`);
  return def.pattern;
}
