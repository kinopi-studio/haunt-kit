# Design Document: full-game

## Overview

Everything here is app code in `apps/midnight-ward`, plus one function in the kit's solver, one agent file and one power folder. No rule of the engine changes.

```
packages/haunt-kit/src/solver/solutions.ts   listSolutions (G9.1)
apps/midnight-ward/
  specs/night-2.md, night-3.md               the character specs (EARS)
  src/levels.ts                              NIGHT_2, NIGHT_3 in LEVELS
  src/content.ts                             theme lines, lessons, journal pages, the five ideas
  src/coach.ts                               HINTS for the two new nights
  src/pieces.ts                              pieces of a plan, the minimum from the solver (G5.3)
  src/seals.ts                               seals of a run, the reasons (G5.2 to G5.6)
  src/hint.ts                                the three hints (G6)
  src/storage.ts                             seals, hinted, journal seen
  src/screens/{levels,play,title,ending}.ts  the screens
  src/render/sprites.ts                      shade, snuffer, window, clock, candle smoke
  src/sound/{voices,cues}.ts, night-sound.ts snuff, clock, footsteps
.kiro/agents/level-designer.json             G10.1, G10.2
powers/haunt-kit/                            G10.3, G10.4: plugin.json, mcp.json, skills/, server/ (one file), README.md
scripts/build-power.mjs                      copies the built server and the steering into the power
```

## The two levels

Both are written as EARS in `specs/night-*.md` and use only words that `vocab.ts` already registers: `the clock has struck n`, `the girl is near`, `a lit candle is near`, `snuff the candle`, `walk toward the window`, `walk back to bed`. The tuning loop is: change the layout or the cards, run `pnpm verify`, read the counts. The counts printed are the solver's. A level is accepted when fewer than 15% of setups survive, at least 2 do, and the empty board loses.

- **Night II, boundaries.** The girl's first line sends her to the window once the clock has struck 3. `has struck` is true from that bell on, so a card that sends her back to bed at bell 5 only works above that line. The shade moves only while the girl is within 3 steps. The bed, the shade and the window share column 5 (task 14.1, designed by the level-designer agent), so the bed is exactly 3 steps from the shade: it wakes at the first bell, and the girl cannot keep it asleep by staying in bed. The player's way out is the bell card in the shade (a bell is heard within 2 steps, so the shade stands still) and the clock card in the girl (she is back in bed before she reaches the window). Two ideas, both about where a condition turns true. The price: all 10 surviving setups have the same 3 pieces, so on this night any win earns Lean and Clean spec.
- **Night III, side effects.** The wisp stays still only while a lit candle is near. The snuffer's line 1 puts that candle out, and then the wisp's line 2 runs. A card above the snuffer's line 1 can keep the candle alive. One action changes what another actor's condition says.

## Minimum pieces and the solution list (G5.3, G9.1)

`listSolutions` runs the same loop as `findSolutions` and keeps every surviving choice. `pieces.ts` calls it for each way to place fewer of the level's items (every count of every item type, 0 up to the level's number), with all cards optional, and takes the smallest `items + cards`. The solution set of the whole level (all items placed) is still what `solveLevel` counts, so `n of m possible setups` stays what it was. The result is cached per level.

A player's pieces are `plan.items.length + usedCards(plan).size`.

## Seals (G5)

`sealsOf(run, minimum)` returns `{ survive, lean, clean }`, each `{ earned, why }`. It reads only the run (`NightRun`: outcome, plan, line stats with their origin) and the minimum. `Progress.sealsFor(id)` keeps the union of what was earned, as a list of seal names per level. Rendering: a wax seal is an inline SVG disc with a mark (a bell for Survive, a feather for Lean, a quill for Clean spec); unearned is the outline at low opacity, always with the label as text.

## The hint (G6)

`hintFor(level, plan, step)` is a pure function:

1. Run the plan (`runNight`). If it wins: every step says the setup survives. Otherwise step 1 says `At bell N something reaches her` from the recording's violation tick.
2. Step 2 takes the violation from `explain` and names ghost, line number and text, the same finding the first sentence of the loss text and `explain_failure` give.
3. Step 3 reads the surviving setups of the level (all item counts), picks the one with the most pieces in common with the plan, and names the first of its pieces that the plan lacks. An item gives a tile (the board marks it, as the coach does); a card gives an actor and a slot (the book pulses the slot). If the plan holds a piece the setup does not, that piece is named first as one to take back.

The play screen keeps the step count for the current plan and resets it when the plan changes. `Progress.markHinted(id)` is called on the first hint.

## Journal and ending (G7)

`content.ts` has `JOURNAL[levelId]` (two or three lines each) and `IDEAS` (the five ideas, each with its night). The journal is an overlay (`role="dialog"`) mounted by the play screen over the board when `!progress.journalSeen(id)` and the level has a page. The ending is a screen at `#/ending`. `route.ts` gains `{ screen: 'ending' }`.

## Art (G3)

New functions in `render/sprites.ts` follow the ghost drawing there: a body path with a gradient, hollow eyes, a hem, the faint own light.

- `drawShade`: a tall narrow body (about 1.5 times a wisp), a long tapering hem of two tails, a darker violet-teal gradient, no hood, and long thin arms hanging down.
- `drawSnuffer`: a short, bent body leaning forward, a small head, and a long snuffer hook (a rod with a bell-shaped cap) held out in front.
- `drawWindowTarget`: on the floor tile of the window marker, a moonlit window frame laid on the wall edge and a pale square of light on the floor, so that it reads as the place she walks to.
- `drawClock`: on the back wall, a round brass clock with twelve ticks and one hand that points at the bell of the frame.
- `drawCandle` gets the snuffed state: grey wax, no flame, and a smoke thread that sways as a function of time, still under reduced motion.

## Sound (G4)

Three voices in `sound/voices.ts` (snuff, clock, footstep) and three cue kinds in `sound/cues.ts`. `night-sound.ts` reads the recording: a snuff is a candle whose `lit` went from true to false between two frames; the clock is the first bell at which a line with a `tick_after` or `tick_is` condition ran; a footstep is an actor of kind `girl` whose tile changed.

## Fit

New UI sits in places the layout already has: the `Ask the ghost` button in the plan dock, the hint text in the coach slot's place (`.hint`, one or two lines), the seals in the dawn outcome box and the level-select folios, the journal and the ending as full-window overlays on their own screens. The fit harness (`scripts/screenshots.mjs`) checks them at 1280x720 and 1920x1080.

## Testing

Each requirement id gets a test whose name starts with it. A spec test (`full-game-spec.test.ts`) checks that every id has one, as `sound-spec.test.ts` does. Counts are never typed into a test unless the same test also reads them from the solver.
