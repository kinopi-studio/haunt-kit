# Implementation Plan: night-five

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The engine stays pure: the app adds only vocabulary, levels, rendering and sound, and nothing under `packages/haunt-kit` changes. Every number comes from a solver run of the same session. The pinned counts of earlier tests change only where a level was added to a list.

- [x] 1.1 The spec
  - `requirements.md`, `design.md` and `tasks.md` of `.kiro/specs/night-five`.

- [x] 2.1 Night V is a level
  - `specs/night-5.md`, `NIGHT_5` in `LEVELS`, the words in `content.ts` (numeral, concept, lesson, diary page, sixth idea), the page drawing, the places that list the levels (tests with a pinned list, the MCP descriptions, the ending's gate and its six ideas), the verify rows and checks for Night V.
  - Tests: the list, the ghosts and the vocabulary, the targets (under 10%, at least 2, the empty board loses, fewest 3 or 4), every card used and placeable dead, the properties of every fewest-piece setup, the ablations, a brute-force count equal to the solver's, the three hints, the seals, the diary page.
  - _Requirements: N1.1, N1.2, N1.3, N1.4, N1.5, N1.6, N1.7, N1.8, N1.9, N2.1, N2.2, N2.3_

- [x] 3.1 The ending and the way on
  - The dawn of Night IV offers Night V and the dawn of Night V the last page, the ending needs Night V cleared and lists six ideas, the level select shows six pages.
  - Tests: the buttons, the gate, the six ideas with their seals, the title's `Continue`, a layout rule for six pages.
  - _Requirements: N2.4, N2.5, N2.6_

- [x] 4.1 The challenges as data
  - `levels-challenges.ts`, the `challenge` field, `isHarder`, the info of each challenge in `content.ts`, `Services.challenges`, the route, the verify rows and checks.
  - Tests: six challenges with the right ids, each differs from its base only where the constraint is, at least 1 survives, the empty board loses, harder than the base, brute force equals the solver, only registered words.
  - _Requirements: N3.1, N3.2, N3.3, N3.4_

- [x] 4.2 Playing a challenge and keeping progress
  - `Progress` for challenges, the guard for a locked challenge, the heading, the rule line and the dawn of a challenge, seals under its own id.
  - Tests: storage with a failing `localStorage`, unlock by the base night, a locked address shows the level select, beaten stays beaten, `Continue` and the ending ignore a beaten challenge, seals of the base night unchanged, the dawn button.
  - _Requirements: N3.5, N3.6, N4.1, N4.5, N4.6, N4.7_

- [x] 4.3 The challenge seal on the level select
  - The glyphs, the seal on every page with its three states, names and captions, the link or the focusable picture, the six-column layout.
  - Tests: names and captions of the three states, links and focus, the Interface rules (no caption word, no `key: value`), a target of at least 36 px in the style rules.
  - _Requirements: N4.2, N4.3, N4.4, N4.8_

- [x] 5.1 The MCP tools and the agent file know the new levels
  - The level lists in `schemas.ts` and `server.ts`, the adapter finds challenges, the power's built server, the agent's prompt and its test.
  - Tests: `solve_level` and `explain_failure` for `night5` and a challenge, the descriptions, the agent file.
  - _Requirements: N2.8, N5.3_

- [x] 6.1 The agent is run for real
  - `kiro-cli chat --agent-engine v3 --agent level-designer --no-interactive --trust-all-tools` on Night V and a challenge, and Finding 4 in `docs/kiro-notes.md`.
  - _Requirements: N5.1, N5.2_

- [x] 7.1 The screenshots, the README and the final checks
  - Screenshots of Night V planning, Night V at dawn, the level select with the challenge seals, one challenge and the ending, with the fit checks; the README section; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs`.
  - _Requirements: N2.6, N2.7, N6.1, N6.2, N6.3, N6.4_
  - Record. The shots were taken on the committed tree by `pnpm screenshots` with no problem (the manifest), and only the screenshots that this work changes were kept: the level select, the level select with progress, the ending, Night V in planning and at dawn, and a challenge. The others were restored from the commit before. At 1280x720 the four spec pages of Night V do not all fit beside the board, and the book scrolls inside its column (its cue shows); the fit check asks that the first page is whole and that the book is reachable.
  - **Still to improve.** The challenge seal sits at the end of the row of the three seals and, when locked, looks like a fourth missed seal until its caption is read: a place or a shape of its own would separate it. Night V has 3 pieces (a bell and two cards): a night of 4 pieces would need a third card, which multiplies the search by about 16, too slow for the level select, which asks the solver for the fewest pieces of every night when it opens; moving that search to idle time would allow it. The challenges of Nights I and II add a ghost and a card, which raises the fewest pieces but asks less of a deeper read than the challenges of Nights III and V, which change a line or a start. Night V has no clip in `scripts/audio-preview.mjs` and no sound of its own. The agent was used to check Night V and a challenge, not to tune one, and two of its first tool calls failed for a reason the log does not give.
