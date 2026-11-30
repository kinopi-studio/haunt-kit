import { createWorld, insertLine, loadSpec, parseGrid } from 'haunt-kit';
import type { BlankSpec, ItemInit, Registry, Rule, World } from 'haunt-kit';
import night1Spec from '../specs/night-1.md?raw';
import night2Spec from '../specs/night-2.md?raw';
import night3Spec from '../specs/night-3.md?raw';
import night4Spec from '../specs/night-4.md?raw';
import night5Spec from '../specs/night-5.md?raw';
import prologueSpec from '../specs/prologue.md?raw';
import { HORIZON, LEGEND, TURN_ORDER, createRegistry } from './vocab';
import type { PlacedItem } from './vocab';

export interface LevelDef {
  id: string;
  name: string;
  /** Map rows. `#` wall, `.` floor, `B` bed and girl, `W` window, `w` wisp, `s` shade, `n` snuffer, `c` lit candle. */
  rows: string[];
  /** The character specs, as EARS sentences. */
  specText: string;
  /** What the player must place on free tiles, one entry per item. Same entries are interchangeable. */
  items: PlacedItem[];
  /** Cards the player may insert into a spec, each once at most. A card is a rule without an actor. */
  cards: Rule[];
  /**
   * Blank cards: the cards the player writes. Each entry says which words that card offers (`BlankSpec`: registered conditions, the numbers
   * they take, and registered actions). Blank card `j` is card `cards.length + j` in every list of cards. Only the levels of `levels-ink.ts` have any.
   */
  blanks?: BlankSpec[];
  /** Set on a challenge, and on a level written in ink: the night or challenge it varies, its short title and the one sentence that says its constraint. */
  challenge?: { of: string; title: string; rule: string };
  /** True on a night or a challenge written in ink (`levels-ink.ts`). Its `challenge` field says what it varies, as a challenge does. */
  ink?: true;
  /** Set on a night that a player drew (level-editor): its share code. Such a night is not in `LEVELS` and keeps nothing in `Progress`. */
  drawn?: { code: string };
}

export const PROLOGUE: LevelDef = {
  id: 'prologue',
  name: 'Prologue',
  rows: ['#########', '#B..#...#', '#...#...#', '#.......#', '#...#...#', '#...#..w#', '#########'],
  specText: prologueSpec,
  items: ['salt'],
  cards: [],
};

export const NIGHT_1: LevelDef = {
  id: 'night1',
  name: 'Night I',
  rows: ['#########', '#w......#', '#.......#', '#.......#', '#...B...#', '#.......#', '#......w#', '#########'],
  specText: night1Spec,
  items: ['bell'],
  cards: [
    { kw: 'IF', cond: 'bell_near', act: 'stay' },
    { kw: 'IF', cond: 'bell_near', act: 'stay' },
  ],
};

export const NIGHT_2: LevelDef = {
  id: 'night2',
  name: 'Night II',
  rows: ['#########', '#....W..#', '#....s..#', '#.......#', '#.......#', '#....B..#', '#.......#', '#########'],
  specText: night2Spec,
  items: ['bell'],
  cards: [
    // Sends the girl back to her bed from the fifth bell. `has struck` stays true, so it only works above her first line.
    { kw: 'WHEN', cond: 'tick_after', act: 'toward_bed', n: 5 },
    // A bell is heard within 2 steps. The shade is 3 steps from the bed, so it is awake from the first bell.
    { kw: 'IF', cond: 'bell_near', act: 'stay' },
  ],
};

export const NIGHT_3: LevelDef = {
  id: 'night3',
  name: 'Night III',
  rows: ['#########', '#n......#', '#.....w.#', '#.......#', '#.......#', '#.......#', '#...B...#', '#########'],
  specText: night3Spec,
  items: ['candle'],
  cards: [
    // Keeps the snuffer's hands off a lit candle. It only works above the snuffer's first line.
    { kw: 'IF', cond: 'candle_near', act: 'stay' },
    // The wrong card: it lets the wisp walk on when a candle is near.
    { kw: 'IF', cond: 'candle_near', act: 'toward_girl' },
  ],
};

export const NIGHT_4: LevelDef = {
  id: 'night4',
  name: 'Night IV',
  rows: ['#########', '#...B...#', '#.......#', '#.......#', '#...w...#', '#.......#', '#.......#', '#.......#', '#########'],
  specText: night4Spec,
  items: ['bell'],
  cards: [{ kw: 'IF', cond: 'bell_near', act: 'away_girl' }],
};

export const NIGHT_5: LevelDef = {
  id: 'night5',
  name: 'Night V',
  rows: ['#########', '#...B...#', '#s......#', '#.c..w..#', '#.......#', '#.......#', '#.......#', '#.....n.#', '#########'],
  specText: night5Spec,
  items: ['bell'],
  cards: [
    // Pushes the wisp away from the girl while the bell is near. It only works above the wisp's first line.
    { kw: 'IF', cond: 'bell_near', act: 'away_girl' },
    // Keeps the snuffer's hands off the candle that holds the shade. It only works above the snuffer's first line.
    { kw: 'IF', cond: 'candle_near', act: 'stay' },
  ],
};

export const LEVELS: readonly LevelDef[] = [PROLOGUE, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, NIGHT_5];

/** A card a player put into an actor's spec. `at` is the 0-based line index; `actor` is an actor id such as `wisp-2`. */
export interface CardInsert {
  actor: string;
  at: number;
  rule: Rule;
  /** True for the line of a blank card: a card that the player wrote. */
  written?: boolean;
}

/**
 * Builds a level's world: the map, the specs, the placed items, and the cards inserted in the given order.
 * Throws when the spec text has errors.
 */
export function buildWorld(
  level: LevelDef,
  placement: ItemInit[] = [],
  cards: CardInsert[] = [],
  registry: Registry = createRegistry(),
): World {
  const { spec, errors } = loadSpec(level.specText, registry);
  if (errors.length > 0) {
    throw new Error(`${level.name} spec has errors:\n${errors.map((e) => `  line ${e.line}: ${e.message}`).join('\n')}`);
  }
  const world = createWorld({
    grid: parseGrid(level.rows, LEGEND),
    spec,
    registry,
    horizon: HORIZON,
    turnOrder: TURN_ORDER,
    items: placement,
  });
  for (const card of cards) insertLine(world, card.actor, card.at, card.rule, 'card', card.written === true);
  return world;
}
