import { blankRules, boardChoices, findSolutions, parseGrid, run } from 'haunt-kit';
import type { BoardChoice, ChoiceGenerator, Registry, Rule, SolutionSummary, WorldStatus } from 'haunt-kit';
import { buildWorld } from './levels';
import type { LevelDef } from './levels';
import { LEGEND, createRegistry, makeItem } from './vocab';

/** The property a night must keep: no ghost on the girl's tile. */
export const GIRL_SAFE = 'girl_safe';

/** The rules each blank card of a level may hold, as the kit lists them for this registry. A level with no blank card has none. */
export function blankRulesOf(level: LevelDef, registry: Registry): Rule[][] {
  return (level.blanks ?? []).map((spec) => blankRules(spec, registry));
}

/**
 * Every choice a player has on a level: where the items go and which cards go to which spec at which line.
 * This is glue only. The enumeration is the kit's `boardChoices`.
 */
export function levelChoices(level: LevelDef, registry: Registry = createRegistry()): ChoiceGenerator<BoardChoice> {
  return boardChoices({
    base: buildWorld(level, [], [], registry),
    tiles: parseGrid(level.rows, LEGEND).free,
    items: level.items.map((type) => ({ type, make: (pos) => makeItem(type, pos.x, pos.y) })),
    cards: level.cards,
    blanks: blankRulesOf(level, registry),
  });
}

/** Runs every choice of the level and counts the ones that keep the girl safe for the whole night. */
export function solveLevel(level: LevelDef): SolutionSummary<BoardChoice> {
  const registry = createRegistry();
  return findSolutions(levelChoices(level, registry), registry, GIRL_SAFE);
}

/** How the night ends when the player places nothing and inserts no card. */
export function emptyBoard(level: LevelDef): WorldStatus {
  const registry = createRegistry();
  const world = buildWorld(level, [], [], registry);
  run(world, registry);
  return world.status;
}

/** The numbers that say how hard a level is: how many setups survive of how many, and the fewest pieces among them. */
export interface Standing {
  solutions: number;
  total: number;
  minimum: number;
}

/**
 * A challenge is harder than its night when its fewest pieces are more, or when its survival rate and its number of surviving setups
 * are both lower. A rate alone is not enough: one more slot in a spec makes the total larger and the rate smaller without making
 * the night harder.
 */
export function isHarder(base: Standing, challenge: Standing): boolean {
  if (challenge.minimum > base.minimum) return true;
  return challenge.solutions < base.solutions && challenge.solutions * base.total < base.solutions * challenge.total;
}
