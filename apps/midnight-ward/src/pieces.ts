import { boardChoices, listSolutions, parseGrid } from 'haunt-kit';
import type { BoardChoice, Rule } from 'haunt-kit';
import { buildWorld } from './levels';
import type { LevelDef } from './levels';
import { cardRule, freshPlan, insertCard, isBlankCard, offeredRules, placeItem, usedCards, writeCard } from './plan';
import type { Plan } from './plan';
import { GIRL_SAFE, blankRulesOf, solveLevel } from './solve';
import type { Standing } from './solve';
import { LEGEND, createRegistry, makeItem } from './vocab';
import type { PlacedItem } from './vocab';

/** A surviving setup in the terms of the plan: items on tiles and cards at lines. */
export interface Setup {
  items: { type: PlacedItem; x: number; y: number }[];
  /**
   * `at` is the card's final 0-based line in the actor's list once every card is in. `rule` is set for a blank card only: the line written on it.
   * Card `i` of a level is its printed card `i`, and from `level.cards.length` on, its blank cards.
   */
  cards: { card: number; actor: string; at: number; rule?: Rule }[];
  pieces: number;
}

/** The pieces of a plan: the items on the board plus the cards in the specs. */
export function piecesOfPlan(plan: Plan): number {
  return plan.items.length + usedCards(plan).size;
}

/** Every way to choose how many of each item type to place, as item lists in the level's order. */
function itemSubsets(level: LevelDef): PlacedItem[][] {
  const types = [...new Set(level.items)];
  let subsets: PlacedItem[][] = [[]];
  for (const type of types) {
    const most = level.items.filter((t) => t === type).length;
    const next: PlacedItem[][] = [];
    for (const subset of subsets) for (let n = 0; n <= most; n++) next.push([...subset, ...Array<PlacedItem>(n).fill(type)]);
    subsets = next;
  }
  return subsets;
}

/** Applies the cards of a choice in card order, as the solver does, and returns the plan they make. */
function planOf(level: LevelDef, items: Setup['items'], choice: BoardChoice): Plan {
  let plan = freshPlan(level);
  for (const item of items) plan = placeItem(level, plan, item.type, item.x, item.y) ?? plan;
  const offered = offeredRules(level);
  choice.cards.forEach((card, index) => {
    if (!card) return;
    if (isBlankCard(level, index)) {
      const j = index - level.cards.length;
      plan = { ...plan, inks: (plan.inks ?? []).map((ink, k) => (k === j ? offered[j]![card.written ?? 0]! : ink)) };
    }
    plan = insertCard(level, plan, index, card.actor, card.at) ?? plan;
  });
  return plan;
}

/** Where each card of a plan is, by its final line. */
function cardsOf(level: LevelDef, plan: Plan): Setup['cards'] {
  const cards: Setup['cards'] = [];
  for (const [actor, list] of Object.entries(plan.lists)) {
    list.forEach((entry, at) => {
      if (entry.t !== 'card') return;
      cards.push(isBlankCard(level, entry.c) ? { card: entry.c, actor, at, rule: cardRule(level, plan, entry.c) } : { card: entry.c, actor, at });
    });
  }
  return cards.sort((a, b) => a.card - b.card);
}

export interface LevelSetups {
  /** Every setup that keeps the girl safe, for every number of items from none up to the level's list. */
  setups: Setup[];
  /** The fewest pieces of any of them. */
  minimum: number;
}

const found = new Map<string, LevelSetups>();

/** Drops a level from the cache of `levelSetups`. A level the player drew is forgotten when the drawing changes. */
export function forgetSetups(id: string): void {
  found.delete(id);
}

/** How many levels `levelSetups` holds in its cache. */
export const cachedLevels = (): number => found.size;

/** The number of setups a level has, counted for the search that `levelSetups` makes. */
export interface Budget {
  /** Setups of every number of items, counted up to one more than the cap. This is the work `levelSetups` would do. */
  count: number;
  /** Setups with every item placed: the `total` that `solveLevel` returns. Only exact when `over` is false. */
  full: number;
  /** True when `count` passed the cap: nothing was run, and the count stopped there. */
  over: boolean;
}

/**
 * Counts the setups of a level the way `levelSetups` would walk them, without building a world or running the engine: it only counts what the
 * kit's `boardChoices` lists, and stops one past `cap`. It is how the editor knows that a drawing is too big before it asks the solver.
 */
export function setupBudget(level: LevelDef, cap: number): Budget {
  const registry = createRegistry();
  const free = parseGrid(level.rows, LEGEND).free;
  let count = 0;
  let full = 0;
  for (const items of itemSubsets(level)) {
    const generator = boardChoices({
      base: buildWorld(level, [], [], registry),
      tiles: free,
      items: items.map((type) => ({ type, make: (pos) => makeItem(type, pos.x, pos.y) })),
      cards: level.cards,
      blanks: blankRulesOf(level, registry),
    });
    let here = 0;
    for (const _choice of generator.choices()) {
      void _choice;
      here++;
      if (count + here > cap) return { count: cap + 1, full, over: true };
    }
    count += here;
    if (items.length === level.items.length) full = here;
  }
  return { count, full, over: false };
}

/**
 * Every surviving setup of a level, found by the kit's solver (`listSolutions`), and the fewest pieces among them.
 * The solver's count for the level (`solveLevel`) places every item. A player may place fewer, so the search here also
 * runs with fewer items. Cached per level, because the dawn screen, the level select and the hint all read it.
 */
export function levelSetups(level: LevelDef): LevelSetups {
  const cached = found.get(level.id);
  if (cached) return cached;
  const registry = createRegistry();
  const free = parseGrid(level.rows, LEGEND).free;
  const setups: Setup[] = [];
  for (const items of itemSubsets(level)) {
    const generator = boardChoices({
      base: buildWorld(level, [], [], registry),
      tiles: free,
      items: items.map((type) => ({ type, make: (pos) => makeItem(type, pos.x, pos.y) })),
      cards: level.cards,
      blanks: blankRulesOf(level, registry),
    });
    for (const choice of listSolutions(generator, registry, GIRL_SAFE).all) {
      const placed = choice.tiles.map((tile, k) => ({ type: items[k]!, x: free[tile]!.x, y: free[tile]!.y }));
      const plan = planOf(level, placed, choice);
      setups.push({ items: placed, cards: cardsOf(level, plan), pieces: piecesOfPlan(plan) });
    }
  }
  const result = { setups, minimum: setups.length > 0 ? Math.min(...setups.map((s) => s.pieces)) : 0 };
  found.set(level.id, result);
  return result;
}

/** The fewest pieces of any surviving setup of the level, from the solver. */
export function minimumPieces(level: LevelDef): number {
  return levelSetups(level).minimum;
}

/** The plan a setup makes: the same plan a player has when they put those pieces down. */
export function planOfSetup(level: LevelDef, setup: Setup): Plan {
  let plan = freshPlan(level);
  for (const item of setup.items) plan = placeItem(level, plan, item.type, item.x, item.y) ?? plan;
  // Cards go in by ascending final line within an actor, so that each ends at its position.
  const ordered = [...setup.cards].sort((a, b) => (a.actor === b.actor ? a.at - b.at : 0));
  for (const card of ordered) {
    if (card.rule) plan = writeCard(level, plan, card.card, card.rule) ?? plan;
    plan = insertCard(level, plan, card.card, card.actor, card.at) ?? plan;
  }
  return plan;
}

/** How hard a level is, from the solver: the surviving setups of all setups, and the fewest pieces among them. */
export function standing(level: LevelDef): Standing {
  const { solutions, total } = solveLevel(level);
  return { solutions, total, minimum: minimumPieces(level) };
}
