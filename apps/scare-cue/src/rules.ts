import type { Rule } from 'haunt-kit';
import { PROPS, buildWithRules } from './level';
import type { RuleInsert } from './level';

/** A line of a prop's spec: a line of the spec file, or a rule the user added. */
export type Entry = { t: 'base'; i: number } | { t: 'rule'; key: number; rule: Rule };

/**
 * The rules of the three props as the user sees them: one list of entries per prop, in line order.
 * Immutable: every function returns new rules.
 */
export interface Rules {
  readonly lists: Readonly<Record<string, readonly Entry[]>>;
  /** The key the next added rule gets. Keys are never reused. */
  readonly next: number;
}

/** At most this many added rules at once. */
export const MAX_RULES = 8;

/** The rules as written in the spec files, with nothing added. */
export function freshRules(): Rules {
  const world = buildWithRules();
  const lists: Record<string, Entry[]> = {};
  for (const prop of PROPS) {
    const lines = world.actors.find((a) => a.id === prop.id)?.lines ?? [];
    lists[prop.id] = lines.map((_, i) => ({ t: 'base', i }));
  }
  return { lists, next: 1 };
}

/** The number of lines in a prop's spec now. */
export function lineCount(rules: Rules, actor: string): number {
  return rules.lists[actor]?.length ?? 0;
}

/** The number of rules the user has added. */
export function addedCount(rules: Rules): number {
  return PROPS.reduce((n, p) => n + (rules.lists[p.id] ?? []).filter((e) => e.t === 'rule').length, 0);
}

/** The added rules in the order of the props and lines. */
export function addedRules(rules: Rules): { key: number; actor: string; index: number; rule: Rule }[] {
  return PROPS.flatMap((p) =>
    (rules.lists[p.id] ?? []).flatMap((e, index) => (e.t === 'rule' ? [{ key: e.key, actor: p.id, index, rule: e.rule }] : [])),
  );
}

/**
 * Puts `rule` at 0-based line `at` of a prop's spec; the lines at and below it move down by one.
 * Returns `null` when the prop is unknown, `at` is out of range, or `MAX_RULES` rules are in.
 */
export function insertRule(rules: Rules, actor: string, at: number, rule: Rule): Rules | null {
  const list = rules.lists[actor];
  if (!list || !Number.isInteger(at) || at < 0 || at > list.length || addedCount(rules) >= MAX_RULES) return null;
  const entry: Entry = { t: 'rule', key: rules.next, rule: { ...rule } };
  return { lists: { ...rules.lists, [actor]: [...list.slice(0, at), entry, ...list.slice(at)] }, next: rules.next + 1 };
}

/** Takes an added rule out. The other entries keep their order and their rules. */
export function removeRule(rules: Rules, key: number): Rules {
  const lists: Record<string, readonly Entry[]> = {};
  for (const [actor, list] of Object.entries(rules.lists)) lists[actor] = list.filter((e) => e.t === 'base' || e.key !== key);
  return { lists, next: rules.next };
}

/** Takes every added rule out. */
export function clearRules(rules: Rules): Rules {
  const lists: Record<string, readonly Entry[]> = {};
  for (const [actor, list] of Object.entries(rules.lists)) lists[actor] = list.filter((e) => e.t === 'base');
  return { lists, next: rules.next };
}

/** The key of the added rule on a line, or `null` when the line is from the spec file. */
export function keyAt(rules: Rules, actor: string, index: number): number | null {
  const entry = rules.lists[actor]?.[index];
  return entry?.t === 'rule' ? entry.key : null;
}

/**
 * The inserts that build these rules. Each prop's added rules go in from the top, so applying the inserts
 * one after another puts every rule at its final line.
 */
export function toInserts(rules: Rules): RuleInsert[] {
  return addedRules(rules).map(({ actor, index, rule }) => ({ actor, at: index, rule }));
}
