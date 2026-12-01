import { explain, printRule } from 'haunt-kit';
import type { Registry } from 'haunt-kit';
import { makeNames } from './content';
import type { LevelDef } from './levels';
import { runNight } from './night';
import { levelSetups } from './pieces';
import type { Setup } from './pieces';
import { cardPlace, cardRule, isBlankCard, levelActors, pieceAt, sameRule } from './plan';
import type { Plan } from './plan';
import { ITEM_LABEL } from './screens/icons';
import { createRegistry } from './vocab';
import type { PlacedItem } from './vocab';

/** The most hints a night gives. */
export const MAX_HINTS = 3;

/** Where the hint points. The screen turns it into a chalked tile, a pulsing card or the bell. */
export type HintTarget =
  /** A tile of the board. `take` is true when the item on it should be picked up; otherwise `item` is the item to put there. */
  | { kind: 'tile'; x: number; y: number; item: PlacedItem; take: boolean }
  | { kind: 'card'; index: number; actor: string; at: number }
  | { kind: 'remove'; actor: string; at: number }
  | { kind: 'ring' }
  | null;

export interface Hint {
  /** 1 to `MAX_HINTS`. */
  step: number;
  text: string;
  target: HintTarget;
}

const same = (a: Setup['items'][number], b: Setup['items'][number]): boolean => a.type === b.type && a.x === b.x && a.y === b.y;

/** The pieces of a plan in the terms of a setup, with each card at its final line and a blank card with the words written on it. */
function setupOfPlan(level: LevelDef, plan: Plan): Pick<Setup, 'items' | 'cards'> {
  const cards: Setup['cards'] = [];
  for (const [actor, list] of Object.entries(plan.lists)) {
    list.forEach((entry, at) => {
      if (entry.t !== 'card') return;
      cards.push(isBlankCard(level, entry.c) ? { card: entry.c, actor, at, rule: cardRule(level, plan, entry.c) } : { card: entry.c, actor, at });
    });
  }
  return { items: plan.items.map((p) => ({ ...p })), cards: cards.sort((a, b) => a.card - b.card) };
}

/** The same card in the same place: a blank card must also hold the same words. */
const sameCard = (x: Setup['cards'][number], y: Setup['cards'][number]): boolean =>
  y.card === x.card && y.actor === x.actor && y.at === x.at && (x.rule === undefined || y.rule === undefined || sameRule(x.rule, y.rule));

/** How many pieces two setups share: items on the same tile, and cards in the same spec at the same line (with the same words, for a blank card). */
function shared(a: Pick<Setup, 'items' | 'cards'>, b: Pick<Setup, 'items' | 'cards'>): number {
  return (
    a.items.filter((x) => b.items.some((y) => same(x, y))).length +
    a.cards.filter((x) => b.cards.some((y) => sameCard(x, y))).length
  );
}

/**
 * The surviving setup that the plan is closest to: the one that shares the most pieces with it, then the one with the
 * fewest pieces of its own, then the first the solver found.
 */
export function closestSetup(level: LevelDef, plan: Plan): Setup | null {
  const mine = setupOfPlan(level, plan);
  let best: Setup | null = null;
  let bestShared = -1;
  for (const setup of levelSetups(level).setups) {
    const score = shared(mine, setup);
    if (score > bestShared || (score === bestShared && best !== null && setup.pieces < best.pieces)) {
      best = setup;
      bestShared = score;
    }
  }
  return best;
}

/**
 * Hint `step` (1 to 3) for the plan on the board. It is a function of the level and the plan only. It runs the plan
 * (the first hint names the bell, the second the line) and reads the solver's surviving setups (the third names a piece).
 * No text here belongs to a level.
 */
export function hintFor(level: LevelDef, plan: Plan, step: number, registry: Registry = createRegistry()): Hint {
  const at = Math.max(1, Math.min(MAX_HINTS, Math.floor(step)));
  const run = runNight(level, plan, registry);
  const names = makeNames(levelActors(level));

  if (run.outcome === 'won') {
    const text = [
      'This setup already keeps her safe for all twelve bells.',
      'Every line she needs is in place: nothing reaches her. Read the gold lines after dawn to see which ones ran.',
      'Ring midnight to see it through.',
    ][at - 1]!;
    return { step: at, text, target: at === 3 ? { kind: 'ring' } : null };
  }

  if (at === 1) {
    return { step: 1, text: `Something reaches her at bell ${run.bells}. Everything before that bell is safe.`, target: null };
  }

  if (at === 2) {
    const explanation = explain(run.recording, registry, { actorName: names.name, tickWord: 'bell', originNote: { card: 'your card' } });
    const violation = explanation.findings.find((f) => f.kind === 'violation');
    if (violation?.kind === 'violation' && violation.line) {
      const ghost = violation.actors[0] ?? violation.turnActor;
      const line = violation.line;
      const who = names.title(violation.turnActor);
      const text =
        violation.turnActor === ghost
          ? `${who} is running line ${line.index + 1}: \u201c${line.text}\u201d That is the line that reaches her.`
          : `${who} is running line ${line.index + 1}: \u201c${line.text}\u201d It walks her into ${names.name(ghost)}.`;
      return { step: 2, text, target: null };
    }
    return { step: 2, text: 'No single line did it: she was caught by what the specs do together.', target: null };
  }

  const best = closestSetup(level, plan);
  if (!best) return { step: 3, text: 'The solver finds no setup that keeps her safe on this night.', target: null };
  const mine = setupOfPlan(level, plan);

  // A piece of the board that the setup does not use gets in the way first: take it back.
  const extraItem = mine.items.find((p) => !best.items.some((s) => same(p, s)) && !best.items.some((s) => s.type === p.type && !mine.items.some((m) => same(m, s))));
  if (extraItem) {
    return {
      step: 3,
      text: `A surviving setup has no ${(ITEM_LABEL[extraItem.type] ?? extraItem.type).toLowerCase()} at column ${extraItem.x + 1}, row ${extraItem.y + 1}. Pick it up.`,
      target: { kind: 'tile', x: extraItem.x, y: extraItem.y, item: extraItem.type, take: true },
    };
  }

  const missingItem = best.items.find((s) => !mine.items.some((p) => same(p, s)));
  if (missingItem) {
    const label = (ITEM_LABEL[missingItem.type] ?? missingItem.type).toLowerCase();
    const moved = mine.items.some((p) => p.type === missingItem.type && !best.items.some((s) => same(p, s)));
    return {
      step: 3,
      text: `${moved ? 'Move the' : 'Put the'} ${label} on the chalked tile: column ${missingItem.x + 1}, row ${missingItem.y + 1}. A surviving setup has it there.`,
      target: { kind: 'tile', x: missingItem.x, y: missingItem.y, item: missingItem.type, take: false },
    };
  }

  const missingCard = best.cards.find((s) => !mine.cards.some((c) => sameCard(s, c)));
  if (missingCard) {
    const rule = missingCard.rule ?? level.cards[missingCard.card]!;
    const placed = cardPlace(plan, missingCard.card);
    const where = `line ${missingCard.at + 1} of ${names.title(missingCard.actor)}`;
    const quoted = `\u201c${printRule('ghost', rule, registry)}\u201d`;
    // A blank card is written before it is placed: the words come first, the line after.
    const blankText = isBlankCard(level, missingCard.card)
      ? sameRule(cardRule(level, plan, missingCard.card), rule)
        ? `${placed ? 'Move' : 'Take'} the blank card ${placed ? 'to' : 'and put it at'} ${where}. A surviving setup has it there.`
        : `Write ${quoted} on the blank card and put it at ${where}. A surviving setup has it there.`
      : null;
    return {
      step: 3,
      text: blankText ?? `${placed ? 'Move' : 'Take'} the card ${quoted} ${placed ? 'to' : 'and put it at'} ${where}. A surviving setup has it there.`,
      target: { kind: 'card', index: missingCard.card, actor: missingCard.actor, at: missingCard.at },
    };
  }

  // Every piece of that setup is on the board, so the board holds more than the setup does: a card or item in the way.
  const extraCard = mine.cards.find((c) => !best.cards.some((s) => s.card === c.card && s.actor === c.actor && s.at === c.at));
  if (extraCard) {
    return {
      step: 3,
      text: `A surviving setup does not have the card at line ${extraCard.at + 1} of ${names.title(extraCard.actor)}. Take it out with \u00d7.`,
      target: { kind: 'remove', actor: extraCard.actor, at: extraCard.at },
    };
  }
  const stray = plan.items.find((p) => pieceAt(plan, p.x, p.y) && !best.items.some((s) => same(p, s)));
  return { step: 3, text: 'Everything of the closest surviving setup is on the board. Ring midnight and read the night.', target: stray ? { kind: 'tile', x: stray.x, y: stray.y, item: stray.type, take: true } : { kind: 'ring' } };
}
