import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, NIGHT_5, PROLOGUE } from './levels';
import type { LevelDef } from './levels';

/**
 * A challenge is its night with one constraint, written as data: a ghost more or nearer (a letter on the map), one more line already in
 * a ghost's spec, or a card more for it. It is built from the night, so its room cannot drift from the night's. Each has the numbers
 * that `pnpm verify` prints: at least one setup survives, the empty board loses, and it is harder than its night (`isHarder`).
 */

/** The map with one tile changed. */
function setTile(rows: readonly string[], x: number, y: number, tile: string): string[] {
  return rows.map((row, j) => (j === y ? row.slice(0, x) + tile + row.slice(x + 1) : row));
}

/** The spec with a line written as the first line of the section whose heading is `heading`. */
function withFirstLine(spec: string, heading: string, line: string): string {
  const lines = spec.split('\n');
  const at = lines.indexOf(heading);
  if (at < 0) throw new Error(`the spec has no section "${heading}"`);
  let first = at + 1;
  while (lines[first] === '') first++;
  lines.splice(first, 0, line);
  return lines.join('\n');
}

export const challengeId = (nightId: string): string => `${nightId}-challenge`;

function challenge(base: LevelDef, title: string, rule: string, change: Partial<Pick<LevelDef, 'rows' | 'specText' | 'cards'>>): LevelDef {
  return { ...base, id: challengeId(base.id), name: `${base.name} challenge`, ...change, challenge: { of: base.id, title, rule } };
}

export const CHALLENGES: readonly LevelDef[] = [
  // A wisp stands in the gap of the wall, so the salt cannot go there.
  challenge(PROLOGUE, 'A second wisp waits in the doorway', 'A second wisp already stands in the gap of the wall, where the salt cannot go. Read where each wisp would walk.', {
    rows: setTile(PROLOGUE.rows, 4, 3, 'w'),
  }),
  // The same spec for three wisps, and a third card: each wisp has a page of its own.
  challenge(NIGHT_1, 'A third wisp', 'A third wisp walks in from the north-east. You have a third card, and each wisp has a spec of its own.', {
    rows: setTile(NIGHT_1.rows, 7, 1, 'w'),
    cards: [...NIGHT_1.cards, NIGHT_1.cards[0]!],
  }),
  // A shade sleeps beside the bed. One bell has to be heard by both shades.
  challenge(NIGHT_2, 'A second shade sleeps beside her bed', 'A second shade sleeps beside her bed, awake from the first bell. You have a third card, and one bell must be heard by both shades.', {
    rows: setTile(NIGHT_2.rows, 4, 5, 's'),
    cards: [...NIGHT_2.cards, NIGHT_2.cards[1]!],
  }),
  // One more line in the wisp's spec, above the line that the candle holds.
  challenge(NIGHT_3, 'The wisp stops listening at bell 3', 'The wisp has one more line in its spec: from the third bell it walks to her whatever it sees. A line that comes later cannot hold it.', {
    specText: withFirstLine(NIGHT_3.specText, '## The wisp', 'WHEN the clock has struck 3, THE wisp SHALL move toward the girl.'),
  }),
  // A second wisp on the left, with the same spec and the same one card.
  challenge(NIGHT_4, 'A second wisp', 'A second wisp comes from the left, with the same spec as the first. You still have one bell and one card.', {
    rows: setTile(NIGHT_4.rows, 1, 3, 'w'),
  }),
  // The wisp starts one step from her bed.
  challenge(NIGHT_5, 'The wisp wakes beside her bed', 'The wisp starts one step from her bed, not three. The same cards, and the same clock.', {
    rows: setTile(setTile(NIGHT_5.rows, 5, 3, '.'), 4, 2, 'w'),
  }),
];

/** Every level the game can open: the nights, then their challenges. */
export const ALL_LEVELS: readonly LevelDef[] = [...LEVELS, ...CHALLENGES];

/** A night or a challenge by its id. */
export const findLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id);

/** The challenge of a night, if it has one. */
export const challengeOf = (nightId: string): LevelDef | undefined => CHALLENGES.find((c) => c.challenge?.of === nightId);

/** The night a challenge varies. */
export const baseOf = (level: LevelDef): LevelDef | undefined => (level.challenge ? LEVELS.find((l) => l.id === level.challenge!.of) : undefined);
