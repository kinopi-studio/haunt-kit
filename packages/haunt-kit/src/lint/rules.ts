import { ALWAYS } from '../grammar/types';
import type { Registry } from '../registry/registry';
import { tick } from '../engine/tick';
import { createWorld } from '../world/create';
import { parseGrid } from '../world/grid';
import { WITNESS_PREFIX } from './witness';
import { contradictionSentence, repeatedSentence, shadowedSentence } from './sentences';
import type { Conflict, LintFinding, LintRule, LintSemantics } from './types';

const KIND = 'a';
const OPPOSED: ReadonlySet<Conflict | null> = new Set<Conflict | null>(['negates', 'excludes']);

/**
 * Whether `upper` and `lower` are both true in a world where only `witness`'s trigger is assumed to hold.
 * The two rules are put in an actor's spec, in that order, and the kit engine takes one turn: the first true
 * line fires, and a true line below it is recorded as shadowed. That is the rule of the game, and it is the test here.
 */
function bothTrue(upper: LintRule, lower: LintRule, witness: LintRule, registry: Registry): boolean {
  const cond = witness.rule.cond;
  const world = createWorld({
    grid: parseGrid(['a'], { a: { actor: KIND } }),
    spec: { actors: { [KIND]: [upper.rule, lower.rule] }, events: [], safety: [] },
    registry,
    horizon: 1,
    items: cond === ALWAYS ? [] : [{ type: `${WITNESS_PREFIX}${cond}`, pos: { x: 0, y: 0 } }],
  });
  const turn = tick(world, registry)?.turns[0];
  return turn !== undefined && turn.fired === 0 && turn.shadowed.includes(1);
}

/**
 * Finds the rules that can never take effect, the rules that contradict each other, and the triggers that are repeated.
 * `rules` is in source order. The result is in the order of the lower rule of each finding, and a rule is shadowed at most once.
 * It changes none of its inputs.
 */
export function lintRules(rules: readonly LintRule[], registry: Registry, semantics: LintSemantics): LintFinding[] {
  const findings: LintFinding[] = [];
  const byActor = new Map<string, number[]>();
  rules.forEach((r, i) => byActor.set(r.actor, [...(byActor.get(r.actor) ?? []), i]));

  for (const indexes of byActor.values()) {
    const taken = new Set<string>();
    for (let b = 0; b < indexes.length; b++) {
      const lower = rules[indexes[b]!]!;
      const here: LintFinding[] = [];

      // 1. Shadowed: the topmost rule above, in the same group, that is true whenever this one is and conflicts with it.
      for (let a = 0; a < b; a++) {
        const upper = rules[indexes[a]!]!;
        if (upper.group !== lower.group) continue;
        const conflict = semantics.conflict(upper.rule.act, lower.rule.act);
        const unconditionalSame = conflict === 'same' && upper.rule.cond === ALWAYS && lower.rule.cond !== ALWAYS;
        if (!OPPOSED.has(conflict) && !unconditionalSame) continue;
        if (!bothTrue(upper, lower, lower, registry)) continue;
        taken.add(`${a}:${b}`);
        here.push({
          kind: 'shadowed',
          severity: 'error',
          line: lower.line,
          otherLine: upper.line,
          actor: lower.actor,
          group: lower.group,
          sentence: shadowedSentence(lower.line, upper.line, conflict === 'same'),
        });
        break;
      }

      // 2. Contradiction: any rule above, in any group, whose trigger and this one's imply each other one way or both.
      for (let a = 0; a < b; a++) {
        const upper = rules[indexes[a]!]!;
        if (taken.has(`${a}:${b}`)) continue;
        // A rule that is already shadowed in its own list has been said to never take effect: that is the whole story there.
        if (here.length > 0 && upper.group === lower.group) continue;
        if (!OPPOSED.has(semantics.conflict(upper.rule.act, lower.rule.act))) continue;
        const lowerImpliesUpper = bothTrue(upper, lower, lower, registry);
        const upperImpliesLower = bothTrue(upper, lower, upper, registry);
        if (!lowerImpliesUpper && !upperImpliesLower) continue;
        taken.add(`${a}:${b}`);
        here.push({
          kind: 'contradiction',
          severity: 'error',
          line: lower.line,
          otherLine: upper.line,
          actor: lower.actor,
          group: lower.group,
          sentence: contradictionSentence(lower.line, upper.line, lowerImpliesUpper, upperImpliesLower),
        });
      }

      // 3. Repeated trigger: the same condition twice in one group, when the rule is not already said to be shadowed or to contradict the one above.
      if (lower.rule.cond !== ALWAYS && !here.some((f) => f.kind === 'shadowed')) {
        for (let a = 0; a < b; a++) {
          const upper = rules[indexes[a]!]!;
          if (upper.group !== lower.group || upper.rule.cond !== lower.rule.cond || taken.has(`${a}:${b}`)) continue;
          here.push({
            kind: 'repeated-trigger',
            severity: 'warning',
            line: lower.line,
            otherLine: upper.line,
            actor: lower.actor,
            group: lower.group,
            sentence: repeatedSentence(lower.line, upper.line),
          });
          break;
        }
      }
      findings.push(...here);
    }
  }
  return findings;
}
