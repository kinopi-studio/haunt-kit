# Implementation Plan: level-editor

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The engine stays pure: the app adds only vocabulary, levels, rendering and sound, and nothing under `packages/haunt-kit` changes. Every number comes from a solver run of the same session. The tests that existed pass unchanged, and `pnpm verify` prints the same numbers for the existing levels.

- [x] 1.1 The spec
  - `requirements.md`, `design.md` and `tasks.md` of `.kiro/specs/level-editor`.

- [x] 2.1 The drawing
  - `drawing.ts`: the `Drawing`, `LIMITS`, `TEMPLATES`, `CARD_SET`, `checkDrawing`, `normalize`, `levelOf`, `drawingOfLevel`. `LevelDef.drawn`.
  - Tests: the limits, every template line is in a spec file, every card of every level is in the set, the spec text is accepted by the parser with the vocabulary of `vocab.ts`, the problems are sentences, all six nights and six challenges are expressible with the same rows, items, cards and rules, and the same solver counts.
  - _Requirements: E1.1, E1.2, E1.3, E1.4, E1.5, E1.6, E1.7_

- [x] 3.1 The share code
  - `share.ts`: `encodeDrawing`, `decodeDrawing`, the links, and the `draw` and `drawn` routes.
  - Tests: round trip (fast-check), one code for one drawing, at most 40 characters, the version, every kind of invalid code is rejected with a reason, decoding never throws (fast-check on random strings and on mutated codes), the built-in nights play identically after a round trip, the routes.
  - _Requirements: E2.1, E2.2, E2.3, E2.4, E2.5, E2.6_

- [x] 4.1 The analysis
  - `analysis.ts`, `setupBudget` and `forgetSetups` in `pieces.ts`.
  - Tests: the count is `solveLevel`'s for all twelve levels, the fewest pieces are `levelSetups`', over the cap nothing runs, incomplete drawings say what is missing, the four targets and their lines against hand-made and real numbers, the targets equal those of `pnpm verify` and the agent's prompt, the time at the cap, the cache keeps one entry.
  - _Requirements: E3.2, E3.3, E3.4, E3.5, E3.6, E3.7, E3.8, E3.9_

- [x] 5.1 Playing a drawn night
  - `mountLevel` in `play.ts`, `mountDrawn` with the gentle note, `Screens.draw` and `Screens.drawn`, the heading and the folio, nothing written to `Progress`, the back link and the dawn button.
  - Tests: a drawn link opens in play with the folio, a broken or over-cap link shows the note and no error, nothing is stored, the dawn button, the level lists are unchanged.
  - _Requirements: E2.6, E2.7, E4.1, E4.2, E4.3, E4.4, E4.6_

- [x] 6.1 The editor screen
  - `screens/editor.ts`, the glyphs, the styles: the room, the dock, the ledger, the pieces, the debounce, `Play it`, `Share`.
  - Tests: placing and replacing, the bed moves, the limits, the debounce and its cancel, the count line, the cap message, `Play it` enabled or not, `Share`, the keyboard, the accessible names, the style rules of the Interface.
  - _Requirements: E1.1, E1.2, E1.3, E1.4, E1.5, E3.1, E3.7, E4.1, E4.5, E5.4, E6.1, E6.2, E6.4, E6.5, E6.6_

- [ ] 7.1 The way in
  - The `Draw a night` link on the level select and the ending, `main.ts`.
  - Tests: the link in both, its name and target, the visible text rules, the six pages unchanged.
  - _Requirements: E5.1, E5.2, E5.3_

- [ ] 8.1 The browser check, the screenshots and the fit checks
  - `scripts/editor-check.mjs` (draw, count, share, open the link), the editor at 1280x720 and 375x812 with a verdict and a shared night in play in `scripts/screenshots.mjs`, with their fit checks.
  - _Requirements: E6.3, E7.1, E7.2_

- [ ] 9.1 The README and the final checks
  - The README section, a section of `docs/kiro-notes.md` only if something about Kiro was learned, `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs`.
  - Tests: the coverage test of the spec (`level-editor-spec.test.ts`).
  - _Requirements: E7.3, E7.4, E7.5_
