# Design Document: level-editor

## Overview

App code in `apps/midnight-ward`, plus one script and its check. Nothing under `packages/haunt-kit` changes, no word of the vocabulary changes, and the app gains no rule evaluation, search or linting: every number is the kit's solver through `solve.ts` and `pieces.ts`.

```
apps/midnight-ward/
  src/drawing.ts          the Drawing, the templates, the card set, validation, drawing -> LevelDef, level -> drawing
  src/share.ts            the share code: encode, decode (validating), the links
  src/analysis.ts         the cap, the counts, the targets and the verdict lines
  src/pieces.ts           + setupBudget (counts setups without building a world), forgetSetups
  src/levels.ts           LevelDef gets the optional `drawn: { code }`
  src/content.ts          levelInfo and nightTitle know a drawn night; the folio words
  src/route.ts            `draw` and `drawn` routes
  src/app.ts              Screens gets `draw` and `drawn`
  src/screens/editor.ts   mountEditor (the screen), mountDrawn (a shared link: the note or the play screen)
  src/screens/play.ts     `mountLevel`; a drawn night writes nothing to Progress and leads back to the drawing
  src/screens/glyphs.ts   pencil, wall, bed, window, wisp, shade, snuffer, share, taller, shorter
  src/screens/{levels,ending}.ts   the `Draw a night` link
  src/styles.css          the editor
scripts/editor-check.mjs  the Playwright check (draw, count, share, open)
scripts/screenshots.mjs   the editor and a shared night
```

## The drawing

```ts
interface Drawing {
  rows: string[];                     // 9 wide, 7..9 tall, `#` border; `.` `#` `B` `W` `w` `s` `n` `c` inside
  templates: { girl: number; wisp: number; shade: number; snuffer: number };
  items: { bell: number; salt: number; candle: number };
  cards: number[];                    // indexes into CARD_SET, in the order the player gets them
}
```

The rows are the rows of a `LevelDef` (the legend of `vocab.ts`), so a drawing needs no translation to reach the engine and every existing level is already one. `normalize` sets the template of a kind that has no ghost to 0, so that one drawing has one code.

**Templates.** `TEMPLATES[kind]` is a list of `{ name, note, lines }`. The lines are copied from the spec files of the nights (`specs/night-*.md`) and the Night III challenge. A test reads those files and checks that every line of every template is there. The wisp has four (`Follows her` from Night I, `Held by a candle` from Night III, `Two minds and a rewrite` from Night IV and V, `Deaf to the candle from bell 3` from the Night III challenge), the shade two (Night II, Night V), the snuffer two (Night III, Night V), the girl two (`Sleeps`, `Leaves for the window at bell 3`, from Night II). A drawing's spec text is `## The <kind>` followed by the lines, for the girl and each kind on the board. Ghosts of one kind share the template because the engine gives every actor of a kind the spec of its kind. The user story asks that each ghost chooses a template; with this engine that holds per kind, and the editor says so under the list (`all wisps share this page`).

**Cards.** `CARD_SET` is a frozen list of the five distinct cards of the existing nights (`bell near, stay`; `candle near, stay`; `bell near, away from the girl`; `clock has struck 5, back to bed`; `candle near, toward the girl`). It is a literal and not derived, so that a share code of version 1 means the same thing for ever. A test checks that every card of `LEVELS` and `CHALLENGES` is in it. A drawing lists cards by index and keeps their order, so that Night III's cards stay `[stay, toward the girl]` and the solver's card indexes match the built-in level.

**Limits** (`LIMITS`): width 9; height 7 to 9; 3 ghosts; 1 bed; 1 window; 2 candles on the map; 3 items in all, each type at most 3; 3 cards. `checkDrawing(d)` returns the problems as sentences; a drawing is complete when there are none. The problems that are not limits, `Draw her bed first.` and `Add a ghost: a night needs one.` and `Her page leaves for the window: draw the window.`, are what the editor shows in place of a count.

**To a level.** `levelOf(d)` returns `{ id: 'drawn:<code>', name: 'A drawn night', rows, specText, items, cards, drawn: { code } }`. The items list is bells, then salt, then candles. `drawingOfLevel(level)` goes the other way for the built-in levels: it reads the rows, counts the items, finds each kind's template by comparing the parsed rules of the level's spec with the parsed rules of each template, and finds each card in `CARD_SET`. It returns `null` if the level cannot be expressed. Tests use it for all six nights and six challenges.

## The share code

`v1.` plus URL-safe base64 (no padding) of these bytes, the bits packed most significant first:

| Bits | Field |
|---|---|
| 2 | height minus 7 (3 is invalid) |
| 3 each | the interior tiles, row by row, 7 per row: floor, wall, bed, window, wisp, shade, snuffer, candle |
| 2 each | the template of the girl, the wisp, the shade, the snuffer |
| 2 each | bells, salt, candles |
| 2 | the number of cards, then 3 bits per card |
| 0 to 7 | padding, zero |
| 8 | the check byte: CRC-8 (polynomial 0x07) of every byte before it |

The longest code is 2 + 147 + 8 + 6 + 2 + 9 = 174 bits, 22 bytes with the check byte 23, 31 characters, 34 with the prefix. `decodeDrawing(code)` returns `{ ok: true, drawing } | { ok: false, reason }` and never throws. It checks the prefix, the alphabet, the length (the exact length that the height implies, so that no string with trailing characters passes), the check byte, the ranges of every field, then `checkDrawing`, and last that `encodeDrawing(drawing) === code` (this one test rejects padding that is not zero and any other second spelling of a drawing). `encodeDrawing` throws for a drawing that is not complete: the editor only calls it for a complete one.

Links: `#/drawn/<code>` plays, `#/draw/<code>` edits, `#/draw` is the empty room. `route.ts` passes the code on as it is. The screens decode it.

## The analysis

```ts
type Analysis =
  | { kind: 'incomplete'; need: string }
  | { kind: 'over'; setups: number }                       // more than the cap
  | { kind: 'counted'; level; solutions; total; minimum; empty; unusedCards: number[] };
```

`analyse(drawing)` does this, in this order, and stops at the first that applies:

1. `checkDrawing` is not empty: `incomplete`, no solver.
2. `setupBudget(level, SETUP_CAP)` in `pieces.ts` counts what `levelSetups` would run: for every number of items it walks the kit's `boardChoices(...).choices()` and counts them without building a world, and stops at the cap. Over: `over`.
3. `levelSetups(level)` (the kit's `listSolutions` for every number of items) gives the surviving setups and the fewest pieces. The count of surviving setups with every item placed is `solutions`, and the number of choices with every item placed (from step 2) is `total`. This is the pair `solveLevel` returns, and a test compares the two for all twelve built-in levels, so that the editor runs the search once and not twice. `emptyBoard(level)` gives the empty board. A card is unused when no surviving setup holds it.

`SETUP_CAP` is 60,000 setups in all across the item counts. Measured in a test run, a drawing of 30,090 setups was solved in 75 ms (about 2.5 microseconds a setup) and one over the cap was refused in 10 ms, so the cap is about a sixth of a second of work. Night I's challenge (36,518 setups, 138 ms in `pnpm verify`) is under it.

`forgetSetups(id)` drops a level from the cache of `levelSetups`. The editor calls it for the level it analysed before, so one drawn level at most is kept (and the play screen opened from `Play it` finds it cached).

**The verdict** (`verdictOf(analysis)`) is `{ held: number; lines: { id, ok, text }[] }` for the four targets, in the order of the agent's prompt:

| Target | Holds when | Text when it holds | Text when missed |
|---|---|---|---|
| `empty` | the empty board ends `violated` | The empty board loses | With nothing placed she is already safe. |
| `some` | `solutions >= 2` | At least 2 setups survive | No setup survives. / Only 1 setup survives, it should be at least 2. |
| `rate` | `solutions * 100 < total * 15` | Under 15% survive | 40.2% of the setups survive, it should be under 15%. |
| `cards` | every card is used (true with no cards) | Every card is used | The card “IF …, THEN …” is used by no surviving setup. (and how many more) |

`TARGET = { minSolutions: 2, maxPercent: 15 }` is exported and the limit is the one in `scripts/verify-levels.ts` (`TARGETS` for Nights II and III) and in the agent's prompt; a test reads all three.

## The play screen

`levelOf(d)` has `drawn: { code }`. In `play.ts`, `mountLevel(root, services, level)` is the body of `mountPlay` after it has found the level, and `mountDrawn` (in `editor.ts`) decodes the code, checks the cap with `setupBudget`, and calls it. For a level with `drawn` the screen:

- shows `Drawn by a player` as the numeral of the heading, the template names of its ghosts as the concept, and the line `Someone drew this night. Read its pages, then keep her safe.`;
- writes nothing to `Progress` (cleared, seals, hinted, coach, guide, journal), and still shows the seals of the run on the dawn page;
- has the back link `Back to the drawing` (`#/draw/<code>`) and the dawn button `Back to the drawing`.

`hasCoach`, `hasGuide` and `JOURNAL` read the level id, so a drawn night has none of them.

## The editor screen

One `main.draw` with a header bar (back link `Back to the nights`, the heading `Draw a night`, the sound toggles), and three groups:

- **The room.** A small header with the ink controls `Taller`, `Shorter` and `Clear the room`, then the room: a frame of ink walls (the border, not tiles you can change) round 7 columns of tile buttons. A tile is a `button` with `data-x`, `data-y`, a picture and an accessible name (`Column 3, row 2, wall`). The whole room is one tab stop (roving `tabindex`), arrow keys move, `Enter` and `Space` place, dragging over tiles paints walls and floor. Under the room, the **dock** (sticky at the bottom on a phone) holds the eight tools as icon buttons: wall, floor, bed, window, candle, wisp, shade, snuffer, each `aria-pressed`, each with a caption.
- **The count.** A ledger on paper: the count line, the fewest pieces, the four target lines, a line that says how many hold, then `Play it` (brass, the one primary object) and `Share` (ink). While the 250 ms wait runs the ledger is dimmed and `aria-busy`.
- **The pieces.** The templates of the ghost kinds on the board (a select for each, with the lines of the chosen page under it in rule text), the items (an icon, a tally and two small ink controls), the cards (each card of the set as a slip with a tally of how many of it the player gets).

Layout. At 1180 px and up, three columns (room, count, pieces) with the dock under the room. From 861 to 1180, two columns with the count over the pieces. Under 861 one column: room, count, pieces, and the dock sticks to the bottom of the window. The room box is `overflow: auto`, so that a very narrow window scrolls the room and not the page. The tile is `clamp(40px, ..., 64px)`; 44 px for a coarse pointer.

State and timing. The editor holds one `Drawing`. Every change calls `touch()`: it redraws the room and the pieces at once, marks the count stale, and restarts a 250 ms timer (`setTimeout`). When the timer fires, `analyse` runs, the ledger is drawn, `forgetSetups` drops the previous level, and a drawing that is complete is written to the address bar with `history.replaceState` (`#/draw/<code>`). The first analysis of a drawing opened from a link runs at once.

`Share` writes the code into a read-only field in a small slip under the ledger (so that it can be selected and read), calls `navigator.clipboard.writeText` if it exists (failure is ignored), and says `Link copied` or `Link ready` in the live region and in a whisper.

## Interface rules

The editor uses the classes of the game where they exist (`.bar`, `.ink`, `.btn.primary`, `.slip`, `.num`, `[data-tip]`) and adds `.draw*` classes. No bordered box on a secondary action; the tool buttons are glyphs with an amber underline for the one in hand, as the tools of the play screen are. The labels are serif; the figures (`12`, `2,145`, tallies) are `.num`. The targets are an ink tick (`GLYPH.tick`) with the name in the line, and a missed target has a small dashed ring in place of the tick and the sentence; the state is never colour alone.

## Testing

Every requirement id has a test whose name starts with it, and `level-editor-spec.test.ts` checks that, as `night-five-spec.test.ts` does, and that every task is ticked. Numbers in a test come from the solver in the same test. The property tests use fast-check for the code round trip and for decode never throwing. The screens are tested with happy-dom and fake timers (the debounce, the cap message, Play it enabled or not, Share, the keyboard, the style rules), the browser is used by `scripts/editor-check.mjs` and by the screenshots.
