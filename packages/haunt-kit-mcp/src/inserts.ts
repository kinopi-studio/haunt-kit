import { parseSentence } from 'haunt-kit';
import type { Registry, Rule, World } from 'haunt-kit';
import type { RawInsert } from './schemas';

/** An insert that fits the world: the actor id, the 0-based line at the time of insertion, and the rule. */
export interface ResolvedInsert {
  actor: string;
  at: number;
  rule: Rule;
}

export type ResolveResult = { ok: true; inserts: ResolvedInsert[] } | { ok: false; error: string };

const fail = (error: string): ResolveResult => ({ ok: false, error });

/**
 * Turns the caller's inserts into rules. Each insert is checked against the spec as it stands after the
 * inserts before it, so line numbers mean what the caller sees. The first problem is returned, with the
 * number of the insert (1-based, as in the list).
 */
export function resolveInserts(world: World, registry: Registry, inserts: readonly RawInsert[]): ResolveResult {
  const lengths = new Map(world.actors.map((a) => [a.id, a.lines.length]));
  const kinds = new Map(world.actors.map((a) => [a.id, a.kind]));
  const out: ResolvedInsert[] = [];
  for (const [i, insert] of inserts.entries()) {
    const label = `insert ${i + 1}`;
    const length = lengths.get(insert.actor);
    if (length === undefined) {
      return fail(`${label}: there is no actor "${insert.actor}" (actors: ${world.actors.map((a) => a.id).join(', ')}).`);
    }
    if (!Number.isInteger(insert.line) || insert.line < 1 || insert.line > length + 1) {
      return fail(`${label}: line ${insert.line} is out of range for ${insert.actor} (1 to ${length + 1}).`);
    }
    const parsed = parseSentence(insert.rule, registry);
    if (!parsed.ok) return fail(`${label}: ${parsed.error.message} (column ${parsed.error.column}).`);
    const sentence = parsed.value;
    if (sentence.type === 'write') return fail(`${label}: a rewrite sentence ("SHALL write") cannot be inserted. Give one rule.`);
    if (sentence.type === 'safety') return fail(`${label}: a safety rule cannot be inserted into a spec. Give one rule.`);
    const kind = kinds.get(insert.actor)!;
    if (sentence.actor !== kind) {
      return fail(`${label}: the sentence is for "${sentence.actor}", but ${insert.actor} is a "${kind}". Write the sentence for "${kind}".`);
    }
    out.push({ actor: insert.actor, at: insert.line - 1, rule: sentence.rule });
    lengths.set(insert.actor, length + 1);
  }
  return { ok: true, inserts: out };
}
