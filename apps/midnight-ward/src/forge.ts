import { actionPhrase, conditionPhrase } from 'haunt-kit';
import type { Rule } from 'haunt-kit';
import type { LevelDef } from './levels';
import { cardRule, isBlankCard, offeredRules, writeCard } from './plan';
import type { Plan } from './plan';
import { createRegistry } from './vocab';

/**
 * The model of a blank card being inked: which words each part of the sentence offers, and what choosing one writes. It holds no DOM and no
 * state: the plan holds the words (`Plan.inks`), the screen holds which slip is open. The offer is the level's (`BlankSpec`, through `offeredRules`),
 * and every phrase is the registry's own, so a slip can only list what the night's vocabulary registers.
 */

/** The parts of `IF <condition> <number>, THEN THE ghost SHALL <action>.` that a player can change. */
export type Part = 'cond' | 'n' | 'act';

export interface Word {
  /** What choosing it sends back: a condition id, a number, an action id. */
  key: string;
  /** What is printed on the slip. A number is its figure. */
  text: string;
  /** True for the word that the card says now. */
  on: boolean;
}

export interface Slip {
  part: Part;
  /** The small serif line over the words: `the condition`, `the number`, `the action`. */
  title: string;
  words: Word[];
}

export const PART_TITLE: Record<Part, string> = { cond: 'the condition', n: 'the number', act: 'the action' };

const registry = createRegistry();

/** The rule a blank card says in a plan. */
export function writtenRule(level: LevelDef, plan: Plan, card: number): Rule {
  return cardRule(level, plan, card);
}

/** The parts the card has now: the condition and the action, and the number when the condition's phrase has `{n}`. */
export function partsOf(level: LevelDef, plan: Plan, card: number): Part[] {
  return writtenRule(level, plan, card).n === undefined ? ['cond', 'act'] : ['cond', 'n', 'act'];
}

/** The sentence of a blank card cut at its words: the text before the condition's phrase, its words, and so on, for the screen to set. */
export interface Piece {
  /** `word` is a part that can be tapped, `text` is the printed frame (`IF`, `THEN THE ghost SHALL`). */
  kind: 'text' | 'word';
  part?: Part;
  text: string;
}

export function pieces(level: LevelDef, plan: Plan, card: number): Piece[] {
  const rule = writtenRule(level, plan, card);
  const pattern = conditionPhrase(registry, rule.cond);
  const [before, after] = pattern.split('{n}');
  const out: Piece[] = [{ kind: 'text', text: 'IF ' }];
  if (rule.n === undefined) out.push({ kind: 'word', part: 'cond', text: pattern });
  else {
    out.push({ kind: 'word', part: 'cond', text: before!.trim() }, { kind: 'text', text: ' ' }, { kind: 'word', part: 'n', text: String(rule.n) });
    if (after!.trim() !== '') out.push({ kind: 'text', text: ' ' }, { kind: 'word', part: 'cond', text: after!.trim() });
  }
  out.push({ kind: 'text', text: ', THEN THE ghost SHALL ' }, { kind: 'word', part: 'act', text: actionPhrase(registry, rule.act) }, { kind: 'text', text: '.' });
  return out;
}

/** The slip of one part: only the words that the offer holds, in the order of the offer. `null` for a number the card does not have. */
export function slipOf(level: LevelDef, plan: Plan, card: number, part: Part): Slip | null {
  if (!isBlankCard(level, card)) return null;
  const now = writtenRule(level, plan, card);
  const offer = offeredRules(level)[card - level.cards.length]!;
  const words: Word[] = [];
  if (part === 'cond') {
    for (const cond of new Set(offer.map((r) => r.cond))) {
      const pattern = conditionPhrase(registry, cond);
      words.push({ key: cond, text: pattern.includes('{n}') ? pattern.replace('{n}', '').replace(/\s+/g, ' ').trim() : pattern, on: cond === now.cond });
    }
  } else if (part === 'n') {
    if (now.n === undefined) return null;
    for (const n of new Set(offer.filter((r) => r.cond === now.cond).map((r) => r.n!))) words.push({ key: String(n), text: String(n), on: n === now.n });
  } else {
    for (const act of new Set(offer.map((r) => r.act))) words.push({ key: act, text: actionPhrase(registry, act), on: act === now.act });
  }
  return { part, title: PART_TITLE[part], words };
}

/**
 * The plan with the card rewritten: `key` is a word of the slip of `part`. A condition with a number keeps the card's number when the new
 * condition offers it (else its first), and a condition with none drops it. Returns `null` for a word the offer does not hold.
 */
export function chooseWord(level: LevelDef, plan: Plan, card: number, part: Part, key: string): Plan | null {
  if (!isBlankCard(level, card)) return null;
  const now = writtenRule(level, plan, card);
  const offer = offeredRules(level)[card - level.cards.length]!;
  let want: Rule | undefined;
  if (part === 'act') want = offer.find((r) => r.cond === now.cond && r.n === now.n && r.act === key);
  else if (part === 'n') want = offer.find((r) => r.cond === now.cond && String(r.n) === key && r.act === now.act);
  else {
    const same = offer.filter((r) => r.cond === key && r.act === now.act);
    want = same.find((r) => r.n === now.n) ?? same[0];
  }
  return want ? writeCard(level, plan, card, want) : null;
}

/** The sentence of a blank card as plain text, for an accessible name. */
export function sentenceOf(level: LevelDef, plan: Plan, card: number): string {
  return pieces(level, plan, card).map((p) => p.text).join('');
}
