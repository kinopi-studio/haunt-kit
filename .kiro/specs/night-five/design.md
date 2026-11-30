# Design Document: night-five

## Overview

App code in `apps/midnight-ward`, plus words in the MCP descriptions and the agent file. No rule of the engine, no kit file and no word of the vocabulary changes.

```
apps/midnight-ward/
  specs/night-5.md                  the character specs of Night V (EARS)
  src/levels.ts                     NIGHT_5 in LEVELS; LevelDef gets the optional `challenge` field
  src/levels-challenges.ts          CHALLENGES (six variants as data), `findLevel`, `challengeOf`
  src/content.ts                    Night V's numeral, concept, lesson, diary page, sixth idea; the info of each challenge
  src/solve.ts                      `isHarder(base, challenge)`: the one definition of "harder"
  src/storage.ts                    `mw.challenges`: the challenges beaten
  src/app.ts, route.ts              `Services.challenges`; a challenge id is a valid night route
  src/screens/{levels,play,ending}.ts   the challenge seal, the challenge heading and dawn, the six ideas
  src/screens/{glyphs,icons}.ts     the challenge mark, the lock stroke, Night V's page drawing
scripts/verify-levels.ts            rows and checks for Night V and every challenge
packages/haunt-kit-mcp/src          the level lists in the tool descriptions, the adapter finds challenges
docs/kiro-notes.md                  Finding 4
```

## Night V

The room is the nine-wide map of Night IV grown to three ghosts. The girl (top, column 4) sleeps. Everything below was found with the solver, and the layout is the one whose numbers `pnpm verify` prints.

```
#########
#...B...#      girl            (4,1)
#s......#      shade           (1,2)  four steps from her
#.c..w..#      lit candle (2,3), wisp (5,3) three steps from her
#.......#
#.......#
#.......#
#.....n.#      snuffer         (6,7)  eight steps from the candle
#########
```

Specs (`specs/night-5.md`, words of `vocab.ts` only):

- **The girl** stays still.
- **The snuffer**: when a lit candle is near, snuff it; otherwise move toward the candle.
- **The shade**: while a lit candle is near, stay still; when the clock has struck 9, move toward the girl; otherwise stay still.
- **The wisp**: the three lines of Night IV (girl near: toward; bell near: away; else toward), and at bell 6 the wisp writes the first line again at line 1.

Items: one bell. Cards: `IF the bell is near, THEN move away from the girl` (card 0) and `IF a lit candle is near, THEN stay still` (card 1).

Why each idea is needed (all checked by tests, with numbers read from the solver):

| Idea | Where it bites |
|---|---|
| Order | Both cards work only at line 1 of their spec: below the first true line they never fire. |
| Boundary | The shade is four steps away and wakes with `has struck 9`, so it moves at bells 9, 10, 11 and 12 and reaches her at bell 12. A reader who takes `has struck 9` as "after bell 9" sees three moves, skips the candle and loses. With `has struck 10` the same night needs one piece fewer. The bell is heard within 2 steps and the girl within 3. |
| Side effect | The snuffer puts out the candle that holds the shade. The wisp's bell has nothing to do with it, but the shade's line 1 listens to the snuffer's action. Card 1 keeps the snuffer's hands off the candle. |
| Contradiction and self-rewrite | The wisp's lines 1 and 2 are both true near the bell, and line 1 wins. Card 0 must be above line 1. At bell 6 the wisp writes a new line 1, which pushes card 0 to line 2: a wisp that was left within three steps of her walks on from bell 6. |

The search space is one bell on about 45 tiles and two cards in 14 slots: about 9,000 setups, about 40 ms. The fewest pieces are 3 (the bell and both cards), so every surviving setup uses everything. There are 9 surviving setups, all with card 0 at line 1 of the wisp and card 1 at line 1 of the snuffer, and only the tile of the bell varies. A test states these properties and reads the numbers from the solver.

Shortcut check. Cards that freeze (`stay`) exist only as card 1, and it freezes the snuffer only near a lit candle. There is no card that makes the shade or the wisp stand still without the candle or the bell, and the solver confirms that no setup of fewer than 3 pieces survives.

Ablations (tests, each a copy of the level with one idea removed): the shade waking at bell 10 makes 2 pieces enough; with no rewrite, more setups survive; moving the snuffer's card below its first line loses.

## The hint, the seals and the ending

Nothing is written per level. `hintFor`, `levelSetups` and `sealsOf` read the level. The ending's `IDEAS` list gets a sixth entry for `night5`, `The whole spec`, with a line that names the ideas it combines. The ending needs `night5` cleared. The title's `Continue` already follows the level list.

## Challenges

A challenge is a `LevelDef` made from its base night by a small function (`variant`), so that its room cannot drift from the base: the map differs by one ghost's tile or one added ghost, the spec by one inserted line, the cards by one more card.

| Night | The challenge | The data |
|---|---|---|
| Prologue | A second wisp waits in the doorway. | a wisp on the gap tile |
| Night I | A third wisp. | a third wisp and a third card |
| Night II | A second shade sleeps beside her bed. | a shade beside the bed and a third card |
| Night III | The wisp stops listening at bell 3. | a first line in the wisp's spec: `WHEN the clock has struck 3, THE wisp SHALL move toward the girl.` |
| Night IV | A second wisp. | a wisp on the left |
| Night V | The wisp wakes beside her bed. | the wisp one step from the girl |

The numbers of each are printed by `pnpm verify`; the definition of harder is `isHarder` in `solve.ts`: the fewest pieces are more, or both the survival rate and the number of surviving setups are lower. A rate alone is not enough, because an added slot makes the total larger and the rate smaller without making the night harder.

`CHALLENGES` is separate from `LEVELS`, so that every test and screen that walks the nights is unchanged. `Services.challenges` carries it, `findLevel(id)` looks in both, and the route accepts both. A locked challenge shows the level select.

Progress: `Progress.challengeBeaten(id)`, `markChallengeBeaten(id)` and `challengeOpen(baseId)` (the base night is cleared). Seals use the existing `earnSeals` under the challenge's id. `markCleared` is not called for a challenge, so `Continue`, the ending and the next-night button read the nights only.

## The screens

- **Level select.** Six pages in one row from 1240 px (three below, one on a phone). Each `li` holds the folio link and the challenge seal as a sibling, placed at the right end of the row of the three seals, so that no link sits inside a link. The seal is drawn in `glyphs.ts`: a small four-pointed star in a ring (open and beaten) with a dashed ring and a lock stroke (locked). Beaten is lit wax like the other seals. Names and captions as in N4.3. A locked seal is a `span` with `role="img"` and `tabindex="0"`; the others are links.
- **Play.** The heading is `Night I` and the title of the challenge, with the challenge mark; the line under it is the rule. The dawn offers `Back to the nights`. No journal, no coach, no guide.
- **Ending.** Six ideas; the intro says six nights.

## Verify

`verify-levels.ts` keeps the rows it prints. After the rows of the nights it adds the rows of the challenges, named `<Night> challenge`. The failures it adds: Night V outside the targets, an unused card, a challenge with no solution, one whose empty board survives, one that is not harder. Its time stays under 3 seconds for everything.

## Testing

Every requirement id has a test whose name starts with it (`night-five-spec.test.ts` checks that, as `full-game-spec.test.ts` does). Numbers are never typed into a test unless the same test reads them from the solver. The screens are tested through the logic and the style rules, and a browser check is made by the screenshots script.
