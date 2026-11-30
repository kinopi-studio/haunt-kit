// The requirements vocabulary: what the words of a requirements file mean to the kit. Triggers are conditions and responses are actions,
// registered in a kit Registry (one id for each distinct phrase). Two small approximations live here, and the design document names them:
// when one trigger implies another (`impliesTrigger`), and when two responses conflict (`conflictOf`).
import { ALWAYS, Registry, witnesses } from 'haunt-kit';
import type { Conflict, LintRule, LintSemantics, Rule } from 'haunt-kit';
import { maskSpans, normalizeText } from './text';
import type { Clause, Criterion } from './types';

/** An event happens (WHEN, IF). A state lasts (WHILE, WHERE). A trigger with any event clause is an event. */
export type TriggerKind = 'event' | 'state';

export interface Trigger {
  kind: TriggerKind;
  /** The AND-conjuncts, normalised, without duplicates. */
  atoms: string[];
}

export interface Response {
  negated: boolean;
  /** The normalised words. */
  words: string[];
}

/** Splits at `and` outside code and quotes. A text with `or` stays whole: it is one atom that only matches itself. */
export function atomsOf(text: string): string[] {
  const masked = maskSpans(text);
  const parts = /\bor\b/i.test(masked) ? [text] : splitAt(text, masked, /\s+and\s+/gi);
  return [...new Set(parts.map(normalizeText).filter((atom) => atom !== ''))];
}

function splitAt(text: string, masked: string, separator: RegExp): string[] {
  const parts: string[] = [];
  let from = 0;
  for (const match of masked.matchAll(separator)) {
    parts.push(text.slice(from, match.index));
    from = match.index + match[0].length;
  }
  parts.push(text.slice(from));
  return parts;
}

/** The trigger of a criterion's clauses, or `null` when it has none (it is unconditional). */
export function triggerOf(clauses: readonly Clause[]): Trigger | null {
  if (clauses.length === 0) return null;
  const atoms = [...new Set(clauses.flatMap((c) => atomsOf(c.text)))].sort();
  if (atoms.length === 0) return null;
  const event = clauses.some((c) => c.keyword === 'WHEN' || c.keyword === 'IF');
  return { kind: event ? 'event' : 'state', atoms };
}

/**
 * Whether `a` implies `b`: whenever `a` is true, `b` is. `null` is the unconditional trigger.
 * - Anything implies the unconditional trigger, and the unconditional trigger implies only itself.
 * - A state `b` follows from `a` when every atom of `b` is an atom of `a` (the same phrase, fewer conjuncts, or an event inside the state).
 * - An event `b` follows from `a` only when `a` is an event too, with every atom of `b` among its atoms.
 * No synonyms, no negation, no numbers, no reading of `or`.
 */
export function impliesTrigger(a: Trigger | null, b: Trigger | null): boolean {
  if (b === null) return true;
  if (a === null) return false;
  if (b.kind === 'event' && a.kind !== 'event') return false;
  return b.atoms.every((atom) => a.atoms.includes(atom));
}

/** Pairs of opposite words, with their inflected forms. A word may be in two pairs (`hidden`). */
export const OPPOSITES: readonly (readonly [readonly string[], readonly string[]])[] = [
  [['enable', 'enables', 'enabled', 'enabling'], ['disable', 'disables', 'disabled', 'disabling']],
  [['show', 'shows', 'shown', 'showing'], ['hide', 'hides', 'hidden', 'hiding']],
  [['open', 'opens', 'opened', 'opening'], ['close', 'closes', 'closed', 'closing']],
  [['on'], ['off']],
  [['visible'], ['hidden']],
  [['lock', 'locks', 'locked', 'locking'], ['unlock', 'unlocks', 'unlocked', 'unlocking']],
  [['start', 'starts', 'started', 'starting'], ['stop', 'stops', 'stopped', 'stopping']],
  [['allow', 'allows', 'allowed', 'allowing'], ['deny', 'denies', 'denied', 'denying']],
  [['accept', 'accepts', 'accepted', 'accepting'], ['reject', 'rejects', 'rejected', 'rejecting']],
  [['grant', 'grants', 'granted', 'granting'], ['revoke', 'revokes', 'revoked', 'revoking']],
  [['increase', 'increases', 'increased', 'increasing'], ['decrease', 'decreases', 'decreased', 'decreasing']],
  [['add', 'adds', 'added', 'adding'], ['remove', 'removes', 'removed', 'removing']],
];

export const areOpposites = (x: string, y: string): boolean =>
  OPPOSITES.some(([left, right]) => (left.includes(x) && right.includes(y)) || (left.includes(y) && right.includes(x)));

export function responseOf(negated: boolean, text: string): Response {
  return { negated, words: normalizeText(text).split(' ').filter((w) => w !== '') };
}

/**
 * How two responses relate. `negates`: the same words, one SHALL and one SHALL NOT. `excludes`: both SHALL, the same words except one
 * word and its opposite. `same`: the same words and the same polarity. Otherwise `null`.
 */
export function conflictOf(a: Response, b: Response): Conflict | null {
  if (a.words.length === 0 || b.words.length === 0) return null;
  const sameWords = a.words.length === b.words.length && a.words.every((w, i) => w === b.words[i]);
  if (sameWords) return a.negated === b.negated ? 'same' : 'negates';
  if (a.negated || b.negated || a.words.length !== b.words.length) return null;
  const differ = a.words.flatMap((w, i) => (w === b.words[i] ? [] : [i]));
  return differ.length === 1 && areOpposites(a.words[differ[0]!]!, b.words[differ[0]!]!) ? 'excludes' : null;
}

export interface Vocabulary {
  registry: Registry;
  semantics: LintSemantics;
  /** One lint rule for each criterion, in the order given. */
  rules: LintRule[];
}

/** The words of a phrase that a registry pattern accepts: lower case letters, digits, apostrophes and hyphens. */
const slug = (text: string): string =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9'-]/g, '').replace(/^[^a-z0-9]+/, ''))
    .filter((w) => w !== '')
    .join(' ');

/**
 * Registers the triggers and the responses of `criteria` in a new kit Registry and returns it with the lint rules and the semantics.
 * Equal phrases share one id. A condition's test says "true when the witness's trigger implies mine" (the kit's witness world).
 */
export function createVocabulary(criteria: readonly Criterion[]): Vocabulary {
  const registry = new Registry();
  const triggers = new Map<string, { id: string; trigger: Trigger }>();
  const triggerById = new Map<string, Trigger>();
  const responses = new Map<string, { id: string; response: Response }>();
  const responseById = new Map<string, Response>();
  const patterns = new Set<string>();
  const pattern = (text: string, id: string): string => {
    const base = slug(text) || 'phrase';
    const taken = patterns.has(base);
    const out = taken ? `${base} ${id}` : base;
    patterns.add(out);
    return out;
  };

  const rules: LintRule[] = criteria.map((criterion) => {
    const trigger = triggerOf(criterion.clauses);
    let cond = ALWAYS;
    if (trigger) {
      const key = `${trigger.kind}\n${trigger.atoms.join('\n')}`;
      let known = triggers.get(key);
      if (!known) {
        const id = `t${triggers.size + 1}`;
        known = { id, trigger };
        triggers.set(key, known);
        triggerById.set(id, trigger);
        registry.addCondition({
          id,
          pattern: pattern(trigger.atoms.join(' and '), id),
          test: (ctx) => witnesses(ctx.world).some((w) => impliesTrigger(triggerById.get(w) ?? null, trigger)),
        });
      }
      cond = known.id;
    }

    const response = responseOf(criterion.negated, criterion.response);
    const rkey = `${response.negated ? 'not ' : ''}${response.words.join(' ')}`;
    let act = responses.get(rkey);
    if (!act) {
      const id = `r${responses.size + 1}`;
      act = { id, response };
      responses.set(rkey, act);
      responseById.set(id, response);
      registry.addAction({ id, pattern: pattern(rkey, id), run: () => {} });
    }

    const rule: Rule = { kw: cond === ALWAYS ? '' : 'WHEN', cond, act: act.id };
    return { line: criterion.line, actor: criterion.system, group: criterion.requirement, rule };
  });

  const semantics: LintSemantics = {
    conflict: (a, b) => {
      const x = responseById.get(a);
      const y = responseById.get(b);
      return x && y ? conflictOf(x, y) : null;
    },
  };
  return { registry, semantics, rules };
}
