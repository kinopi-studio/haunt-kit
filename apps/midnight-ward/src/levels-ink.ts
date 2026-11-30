import { NIGHT_5 } from './levels';
import type { LevelDef } from './levels';
import { CHALLENGES } from './levels-challenges';

/**
 * The levels with a blank card, written as data (rule-forge). Each is a night or a challenge with one printed card left blank: the same room,
 * the same specs, and one card that the player writes from a short list of words the night's vocabulary registers (`BlankSpec`). They are not in
 * `LEVELS` or `CHALLENGES`, so every list and every number of the nights stays what it was. A blank card is solved like any other card: the
 * solver enumerates every rule it could hold (W2), so each offer is small.
 */

export const inkId = (baseId: string): string => `${baseId}-ink`;

function inked(base: LevelDef, title: string, rule: string, change: Pick<LevelDef, 'cards' | 'blanks'>): LevelDef {
  return { ...base, id: inkId(base.id), name: `${base.name} in ink`, ...change, ink: true, challenge: { of: base.id, title, rule } };
}

const NIGHT_4_CHALLENGE = CHALLENGES.find((c) => c.id === 'night4-challenge')!;

export const INK_LEVELS: readonly LevelDef[] = [
  // The snuffer's card is blank. The wisp's card stays printed. Words: the candle or salt (there is none in this room: a line that waits for it never fires).
  inked(NIGHT_5, 'The second card is blank', 'Her second card is blank. Write the line that keeps the snuffer\u2019s hands off the candle, and choose where it goes. There is no salt in this room.', {
    cards: [NIGHT_5.cards[0]!],
    blanks: [{ conds: [{ cond: 'candle_near' }, { cond: 'salt_adjacent' }], acts: ['stay', 'away_girl'] }],
  }),
  // The one printed card of the challenge is blank. The words include a clock with two bells to choose from, and the girl, as a second way.
  inked(NIGHT_4_CHALLENGE, 'The only card is blank', 'Two wisps and no printed card. Write the line yourself: the bell, the girl or the clock, and the bell it waits for.', {
    cards: [],
    blanks: [{ conds: [{ cond: 'bell_near' }, { cond: 'girl_near' }, { cond: 'tick_after', ns: [5, 6] }], acts: ['stay', 'away_girl'] }],
  }),
];

/** The ink level of a night or a challenge, if it has one. */
export const inkOf = (baseId: string): LevelDef | undefined => INK_LEVELS.find((l) => l.challenge?.of === baseId);

/** The night or challenge that an ink level varies. */
export const inkBaseOf = (level: LevelDef): LevelDef | undefined => (level.ink ? [NIGHT_5, ...CHALLENGES].find((l) => l.id === level.challenge?.of) : undefined);
