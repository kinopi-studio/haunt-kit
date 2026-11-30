# Design Document: first-night

## Overview

Six additions to Midnight Ward and one optional feature in the kit. No engine, level, solver, sound or vocabulary change. Everything is drawn in CSS, inline SVG or the canvas: no image file.

```
guide.ts      pure: which step, what it says, what it spotlights, where it aims   (new)
intent.ts     pure: ghost footprints from a NightRun                                (new)
glow.ts       pure: which tiles glow for a selected item, which strongest           (new)
screens/spotlight.ts   DOM: the dim, the aim and the slip text, positioned from rects   (new)
render/floor.ts, scene.ts   marks: glowing tiles, footprints, range diamonds from a word
render/walls.ts             interior walls as slabs
storage.ts    `mw.guide`: the levels whose guide is finished or skipped
screens/play.ts   wiring
packages/haunt-kit/src/ui/book.ts   optional `terms`: hoverable condition words
```

## The guide (F2)

`guideStep(level, input)` is a function of the level, `phase` (`plan`, `night`, `won`, `lost`), the plan, the selection and two facts the screen keeps: `read` (the wisp's page has been tapped, or the player has gone on without it) and `losses` (how many nights the guide has seen lost). It returns `null` when the level has no guide.

| id | When | Spotlight | Aim | Sentence |
|---|---|---|---|---|
| `spec` | plan, `!read`, `losses == 0`, nothing placed or selected | the wisp's page | the page | `This is the wisp's spec. Every bell, it does this line.` |
| `ring` | plan, `read`, `losses == 0`, nothing placed or selected | `Ring midnight` | the button | `Ring midnight with nothing placed, and watch.` |
| `watch` | night | none | none | `Watch. Each bell, the wisp does its line.` |
| `lost` | lost | the loss note | `Try again` | `The note names the line that did it. Fix the plan, then ring again.` (second loss: `Not there. Follow the footprints, and put the salt where they pass through the gap.`) |
| `salt` | plan, `losses > 0` or items placed, nothing selected, salt left | the salt tool | the tool | `Salt blocks a ghost. Tap the salt.` |
| `tile` | plan, salt selected | the board | the strongest tile | `Now tap a glowing tile.` |
| `again` | plan, salt placed | `Ring midnight` | the button | `Ring midnight again.` |
| `dawn` | won | the whole outcome (the seals and the way on) | `Go to Night I`, the arrow from below so that it does not cover the note | `Dawn. The three seals, left to right: she lived to the dawn, you used the fewest pieces, and every line you added did something.` |

The first matching row wins, in the order of the table. A player who picks the salt up before the first ring, or who rings with a plan, lands on the row that fits: `spec` and `ring` only apply while the plan is empty and nothing has been lost. The guide is finished when the `dawn` step has been shown, or when `I know how to play` is pressed; both write the level id to `mw.guide`. `Show tutorial` removes the id and starts the guide at `spec`.

Night I has one step, `cards`, that sits in front of the coach's `Take a card` and `slot` steps while no card has been inserted: with no card selected it spotlights the first card, with a card selected it spotlights the book (every open slot shows its caret) and aims at the slot the coach wants. It is in `guide.ts` as `cardsStep(level, input, coachStep)`; the coach decides the aim, the guide adds the sentence and the spotlight.

### Which tile glows (F2.4)

`glowTiles(level, plan, type)` returns the free tiles (they glow dimly) and, for the Prologue, the strongest tile: `HINTS.prologue.items[0]`. A test runs `runNight` with the salt on every free tile, checks that the strongest tile wins, that every winning tile lies on the path of the unblocked wisp, and that no losing tile is the strongest. On other nights no tile is strongest: the guide must not give a solution that the player is meant to find.

## The spotlight (F3)

`Spotlight` (in `screens/spotlight.ts`) owns one fixed layer, `pointer-events: none`, appended to the page root:

- an SVG with a full-window rect in ink at 0.5 opacity and a `mask` that cuts a rounded, blurred hole around the spotlit element's rect and around the slip. The hole is recomputed by `update()`.
- the aim: a `div[data-guide-aim]` with a ring (a static glow, pulsing only without reduced motion) and an ink arrow (inline SVG, `currentColor`) that points at it from the side with the most room. For a tile the screen asks the scene for the tile's centre in client pixels (`SceneApi.tilePoint`).
- `update()` runs on `resize`, on `scroll` (capture, so inner scrolls count), after each `refresh`, and from the `ResizeObserver`s the screen already has. The target is brought into view with `scrollIntoView` when it is outside the window, once per step.

The slip is the existing tutorial slip (`.coach`), so that the layout, the 640 px width and the screenshot checks stay as they are. Under a guide step it shows the sentence, and `I know how to play` replaces the fold-away cross. The dawn step says what the three seals mean in one sentence, in the order of the icons in the ledger beside it.

## Footprints (F4)

`footprints(run, limit)` reads `run.recording.frames`: for each actor that is not the girl, the sequence of positions at bells 0, 1, 2, ... It keeps the moves (a change of position), stops after the first bell in which a ghost that has already moved stays where it is (and then reports `blocked: true`), and stops after `limit` moves (3 on every night, `Infinity` on the Prologue). The screen runs `runNight` on every `refresh` while planning (the engine is deterministic and takes about a millisecond) and passes the result to the scene as a mark.

The floor draws, in the marks surface (after the light), two small ovals per print, turned along the direction of the move, in pale ghost teal at 0.55 opacity, fading by 20% for each print. A blocked trail ends with a short bar across the last print. The scene draws no footprints in the night or at the outcome, so a replay shows the ghost itself.

## Affordances (F5)

- **Glow:** `marks.glow: Tile[]` and `marks.strong: Tile | null`. The floor draws a soft amber fill on each glow tile and a stronger ring and fill on the strong one. A selected item makes every free tile a glow tile.
- **Carry:** a `div.carry` fixed to the page follows the pointer over the canvas while an item is selected, showing the item's icon at 70% size, `pointer-events: none`, `aria-hidden`. It is not shown for touch pointers.
- **Carets:** the slot glyph of the book becomes an ink caret, and the slot button shows the italic words `insert here` beside it. The slot buttons already exist and only while a card is selected.
- **Whisper:** `div.whisper[role=status]` under the board, one line of italic ink, replaced by the next one, removed after 3.5 seconds (a timer that removes a note, not one that advances the guide). Reduced motion: no fade.
- **Terms (kit):** `SpecBook` takes `options.terms: { words: string[]; onTerm(term: { word; actor; lineId } | null) }`. In each line's text the words are wrapped in `span.hk-term[tabindex=0]` (the text content is unchanged). Mouse enter and focus call `onTerm`, leave and blur call it with `null`. Without the option the DOM is as before. The app maps the line's rule condition to a range: `bell_near` to the 2-step diamond around every bell, `candle_near` around every lit candle, `girl_near` around the girl at 3. This reuses `RangeMark`.

## The wall (F6)

An interior wall block is drawn as a slab of `WALL_THICKNESS` centred on its tile line (`slab()` takes an `inner` direction). Side faces are the same plaster picture as the outer walls, the top is the cap colour of the outer walls with the same lit edge, and a run of blocks joins into one slab. The end of a run (next to the gap) gets an end face. Ambient occlusion under the wall is painted in the floor base (`paintAmbientOcclusion` already darkens beside walls). The gap tile is plain floor, with the light that comes through it.

Only the picture changes. `isWall` and every collision stay whole-tile, so the engine, hit testing and the solver are untouched.

## Goal line (F1)

The clock row (`.clock`) becomes a row of the goal line and the twelve bells. The goal is one italic span, the bells keep their markup. The row wraps on a narrow window. The line under the heading (`.lesson`) shows `PLAY_LESSON[level.id]` when there is one (Prologue and Night I) and the level's lesson otherwise.

## Testing

| What | Where |
|---|---|
| Step order, text, aim, spotlight, no timer | `test/guide.test.ts` (pure) |
| The strongest tile wins, path through it | `test/guide.test.ts` (engine) |
| Footprints: 3 moves, stop where blocked, whole path on the Prologue, follow the plan | `test/intent.test.ts` |
| Play screen wiring: spotlight, skip, replay, storage, carets, whispers, carry | `test/play-guide.test.ts` (happy-dom) |
| Terms hover in the kit | `packages/haunt-kit/test/book-terms.test.ts` |
| Walls | `test/walls.test.ts` |
| A stranger wins the Prologue in at most 8 clicks | `scripts/new-player.mjs`, `test/new-player.test.ts` |
| Every F id has a test | `test/first-night-ids.test.ts` |

`testServices` marks the guides as finished (like the diary), so that older tests keep the behaviour they test. A test of the guide passes `guide: true`.
