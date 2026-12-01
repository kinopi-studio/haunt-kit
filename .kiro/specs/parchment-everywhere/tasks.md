# Implementation Plan: parchment-everywhere

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level, a rule, a solve count, the sound or the engine. `apps/*` contain no rule evaluation, search or lint. Where a test pinned old text or a class, change it to check the behaviour by name and role and keep the check. Retake the screenshots once per look pass, not per task.

- [x] 1.1 The spec and the steering
  - `.kiro/specs/parchment-everywhere/` (requirements, design, tasks); `game-feel.md`: Scare Cue's exemption narrows to the monitor, the banned tells apply to all three apps.
  - _Requirements: PE7.5_

- [x] 2.1 One paper layer
  - `packages/haunt-kit/src/ui/paper/` (rng, parchment, install, wax, quill, glyphs, theme); Midnight Ward's modules re-export them; the tests that read their source read the kit's.
  - Tests: `paper-layer` (exports, no game word, no random, no clock, same seed same picture, the theme's desk and marks equal Midnight Ward's, the theme is scoped to `hk-paper`).
  - _Requirements: PE1.1, PE1.2, PE1.3, PE1.4, PE1.5_

- [x] 3.1 Midnight Ward: the replay
  - `styles.css` (the lit wash, the brass rule with twelve ticks, the wax-drop thumb, ink underline of play), `render/sprites.ts` + `render/labels.ts` (the tags with a thread).
  - Tests: `parchment-everywhere-replay`: lit wash and ink, other marks keep glyph and name, the rule picture has twelve ticks, the scrubber is still a range with its aria values and keyboard, reduced motion, the tags are wavy with a thread and no gradient.
  - _Requirements: PE2.1, PE2.2, PE2.3, PE2.4, PE2.5_

- [x] 4.1 Midnight Ward: the editor
  - `styles.css`, `screens/editor.ts`: the frame without stripes, plus and minus, the tool row on a strip.
  - Tests: `parchment-everywhere-editor`.
  - _Requirements: PE3.1, PE3.2, PE3.3_

- [ ] 5.1 Ink words and the paper theme in the kit
  - `ui/paper/ink-choice.ts`, `ui/paper/theme.ts` (the theme, the stamp, the ledger, the book on paper), `SpecBook` subtitle and slots for the apps.
  - Tests: `parchment-everywhere-choice` (listbox roles, keyboard, Escape, tap, flip).
  - _Requirements: PE1.4, PE4.3_

- [ ] 6.1 Scare Cue: the notebook
  - `app.ts`, `view/*`, `styles.css`, `index.html`: the bench, the bezel, the card with ink words, the caret in the margin, the preset cards, the stamp, the ink actions, the ledger entries, the report sheet, the tutorial slip, the titles of the pages.
  - Tests: the old tests check behaviour by name and role (words in place of selects); `parchment-everywhere-scare-cue`.
  - _Requirements: PE4.1, PE4.2, PE4.3, PE4.4, PE4.5, PE4.6, PE4.7, PE4.8, PE4.9, PE4.10, PE4.11_

- [ ] 7.1 Spec Lint: the clerk's desk
  - `app.ts`, `view.ts`, `styles.css`: the sheet, the marginal notes, the legend, the summary line, the ink actions.
  - Tests: `parchment-everywhere-spec-lint`.
  - _Requirements: PE5.1, PE5.2, PE5.3, PE5.4, PE5.5_

- [ ] 8.1 The tells cannot come back
  - `apps/midnight-ward/test/parchment-everywhere-tells.test.ts`: the seven tells over the three apps and the theme, with fixtures that prove it bites.
  - _Requirements: PE6.1, PE6.2, PE6.3_

- [ ] 9.1 Look at it, fix it, look again
  - `pnpm build`, `pnpm screenshots`: all three apps at the three sizes, two passes with the question `does this look like parchment and ink in a real workshop, or a generated web UI?`; list what still looked generated, fix it, retake; update `manifest.json`; fill the before and after list in the design.
  - _Requirements: PE7.2, PE7.4, PE7.5_

- [ ] 10.1 Final checks
  - `test/parchment-everywhere-coverage.test.ts`: every id has a test, every task is ticked; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` pass; devlog entry.
  - _Requirements: PE7.1, PE7.3_
