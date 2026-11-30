# Implementation Plan: first-night

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level, a rule, a solve count, the sound or the engine. Where an older test pinned a layout that this spec changes on purpose, change the test and keep its behaviour check. `testServices` marks the guides as finished unless a test asks for one.

- [x] 1.1 The spec
  - `.kiro/specs/first-night/requirements.md`, `design.md`, `tasks.md`.
  - _Requirements: all_

- [x] 2.1 The goal line and the loop line
  - `content.ts` (`GOAL`, `PLAY_LESSON`), `screens/play.ts` (the clock row holds the goal and the bells), `styles.css` (a row that wraps).
  - Tests: the goal is on every night in every phase, the bells stay, the Prologue and Night I lessons say the loop, the others keep their lesson, no monospace.
  - _Requirements: F1.1, F1.2, F1.3, F1.4_

- [x] 3.1 The interior wall is a wall
  - `render/walls.ts`, `render/geometry.ts`: interior blocks drawn as slabs with the plaster face and the cap of the outer walls, end faces at the gap; `scripts` look at the Prologue at three sizes.
  - Tests: `walls.test.ts` (slab geometry for interior and outer blocks, the end of a run, collisions untouched).
  - _Requirements: F6.1, F6.2, F6.3_

- [x] 4.1 Footprints
  - `intent.ts` (new), `render/floor.ts`, `render/scene.ts` (`marks.steps`), `screens/play.ts` (runs the plan on every refresh while planning).
  - Tests: `intent.test.ts`: 3 moves, stop where blocked with the bar, the whole path on the Prologue, updates with the plan, none in the night.
  - _Requirements: F4.1, F4.2, F4.3, F4.4, F4.5, F4.6_

- [x] 5.1 Glow, the carried item, carets and whispers
  - `glow.ts` (new), `render/floor.ts` (`glow`, `strong`), `screens/play.ts` (the carried item, whispers), `screens/glyphs.ts` (the caret), `styles.css`.
  - Tests: every free tile glows with an item selected, the carry follows a mouse and not a touch, every slot of every page has a caret and `insert here`, each wrong tap gives its whisper, the whisper goes away.
  - _Requirements: F5.1, F5.2, F5.3_

- [x] 6.1 Hover a condition word, see its range
  - `packages/haunt-kit/src/ui/book.ts` (optional `terms`), `render/scene.ts` (`marks.range`), `screens/play.ts`.
  - Tests: kit: without the option the DOM is as before, with it the words are focusable spans and `textContent` is unchanged, enter, leave, focus and blur; app: the diamond for bell, candle and girl.
  - _Requirements: F5.4_

- [x] 7.1 The guide's logic and memory
  - `guide.ts`, `glow.ts` (`strongTile`), `storage.ts` (`mw.guide`), `test/fixtures/services.ts`.
  - Tests: `guide.test.ts`: every row of the table, the order, no timer in the source, the strongest tile wins and the path passes through it, the second-loss sentence, storage.
  - _Requirements: F2.1, F2.2, F2.3, F2.4, F2.5, F2.6, F2.8_

- [x] 8.1 The spotlight and the guided Prologue
  - `screens/spotlight.ts` (new), `screens/play.ts`, `render/scene.ts` (`tilePoint`), `styles.css`.
  - Tests: `play-guide.test.ts`: the steps in order on the real screen with the stub scene, skip, replay with `Show tutorial`, the coach is off while the guide is on, `data-guide-aim`, reduced motion, nothing blocks a click, the guide is remembered.
  - _Requirements: F2.1, F2.2, F2.5, F2.6, F2.7, F3.1, F3.2, F3.3, F3.4, F3.5, F3.6_

- [x] 9.1 Night I's card step
  - `guide.ts` (`cardsStep`), `screens/play.ts`: the arrow on Night I's coach steps, the card step before `Take a card`.
  - Tests: the card step with no card, with a card selected, after the first insert; the other coach steps unchanged.
  - _Requirements: F7.1, F7.2_

- [x] 10.1 A stranger plays
  - `scripts/new-player.mjs`, `test/new-player.test.ts`, `test/first-night-ids.test.ts`: the script builds the app, starts from a clean browser, clicks only the aim, and prints the steps and the click count.
  - _Requirements: F8.1, F8.2_

- [ ] 11.1 Look at it as a first-time player
  - `scripts/screenshots.mjs` takes each guided step at 1280x720 and 375x812; ask for each: do I know what to do next from this screen alone; fix; save in `docs/screenshots`, update `manifest.json`; `game-feel.md` gets the guide rules; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` pass; the fit checks pass.
  - _Requirements: F8.3, F8.4_
