# Implementation Plan: rule-forge

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The engine stays pure: the app adds only vocabulary, levels, rendering and sound, and the kit gains only what is not about a game. Every number comes from a solver run of the same session. The tests that existed pass; only the lists that pin the rows of `pnpm verify` and the number of specs gain the new entries.

- [x] 1.1 The spec
  - `requirements.md`, `design.md` and `tasks.md` of `.kiro/specs/rule-forge`, and the count of specs in the lists that pin it.

- [x] 2.1 The kit writes and solves a blank card
  - `grammar/compose.ts`, `blanks` in `boardChoices`, the `written` flag of a line (`Line`, `insertLine`, `cloneWorld`, the book's class and ink).
  - Tests: the offer is checked against the registry, the choices and rules, print and parse round trip for both apps' registries and random offers, the solver's count equals a hand-written brute force on a toy level, `written` survives clones and recordings, a level with no blank card is unchanged, the kit files hold no game word.
  - _Requirements: W1.1, W1.2, W1.3, W1.4, W2.1, W2.2, W2.3, W2.5_

- [x] 3.1 Two levels in ink, and the plan that holds words
  - `levels-ink.ts`, `Plan.inks`, `cardRule`, `writeCard`, `Setup.cards[].rule`, the blanks in `solve.ts` and `pieces.ts`, the hint, the coach, the analysis and the wording, the verify rows and checks, the README table and the lists that pin the rows.
  - Tests: the two levels differ from their bases only where they say, the offers are registered and small, the solver's counts equal a brute force on `night4-challenge-ink`, the targets (a solution, the empty board loses, the printed line survives, another survives, one never does), every surviving setup makes a plan that wins, the fewest pieces count a blank card as one, the verify rows and failures, time.
  - _Requirements: W2.2, W2.4, W3.1, W3.2, W3.3, W3.4, W3.5_

- [x] 4.1 The explanation, the marks and the hint for a written line
  - Written lines in the explanation, the seals, the marks and the hint (words to write, then the line).
  - Tests: never fired and shadowed written lines, the Clean spec seal, the loss text, the hint of every plan of `night4-challenge-ink` points at a card, a slot, a tile or the ring, and for a blank card names the words.
  - _Requirements: W4.6, W4.7_

- [x] 5.1 The card being inked
  - `forge.ts`, `screens/ink.ts`, the blank card in the tray, the slips, the quill, the book's ink, the styles.
  - Tests: the model of a slip, a tap on a word, the number slip, `Escape` and a tap outside, the quill and the keyboard, a placed card rewritten at once, the book's class, the Interface rules and the style rules (no select, no box, targets, contrast of the ink, reduced motion).
  - _Requirements: W4.1, W4.2, W4.3, W4.4, W4.5, W4.9_

- [x] 6.1 The first time
  - The guide's `ink` step.
  - Tests: it is on once, it points at a word, it waits for a tap, it is skippable, remembered and brought back, the dim and the pointer events.
  - _Requirements: W4.8_

- [x] 7.1 Where the ink levels are
  - `services.inks`, the route, the lock, the ink seal on the pages of Night IV and Night V, the quill glyph, the heading and the dawn, `challengeOpen`, the MCP tools, descriptions and the agent file.
  - Tests: the three states with their names and captions, links and focus, a locked address, storage with a failing `localStorage`, seals under their own id, the dawn button, the tools for both ids.
  - _Requirements: W5.1, W5.2, W5.3, W5.4, W5.5, W5.6_

- [x] 8.1 Blank cards in the editor
  - `BLANK_OFFERS`, `Drawing.blanks`, the limits, `levelOf`, `setupBudget`, the analysis, the share tail, the slips of the editor, a drawn night with a blank card in play.
  - Tests: the limits, the code of a drawing with no blank card is what it was, the round trip (fast-check), at most 40 characters, bad codes, the count equals `solveLevel`, the cap, the built-in nights still expressible, the ink levels not.
  - _Requirements: W6.1, W6.2, W6.3, W6.4, W6.5_

- [x] 9.1 The screenshots, the README and the final checks
  - A blank card being written at 1280x720 and 375x812 and a dawn after a written line fired, with the fit checks; the README section; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs`.
  - _Requirements: W7.1, W7.2, W7.3, W7.4_
  - Record. The kit's solver gained `blanks` and a level gained a plan that holds words; the numbers are those of `pnpm verify`: Night V in ink 27 of 34,936 setups survive (2 of 4 written lines), the fewest pieces are 3; Night IV challenge in ink 5 of 3,726 (2 of 8 written lines), the fewest are 2. Every old row is the same. A level with one more printed card would multiply the search by about 16 (Night V: 9,196 setups); a blank card of 4 rules multiplies it by about 3.8, which is why the offers are small. Night V in ink is solved in about 150 ms and the other in about 15 ms, and `pnpm verify` runs the search of an ink level once (the fewest-pieces search holds the solver's count too), which a test compares with `solveLevel`.
  - **Still to improve.** A blank card is met late: only after Night V, or a beaten Night IV challenge, or in the editor. The slip says which words can be written but not what the solver thinks of them: the player learns that `salt is adjacent` never fires only after the night is run. Only two levels have a blank card, and each costs 15 to 150 ms of search more; the other challenges could take one if the level select asked for the fewest pieces in idle time. The words of a slip are not read aloud as a sentence for assistive technology until one is chosen (the card is announced as a whole). A drawn night chooses among three offers of the editor, and the ink levels' offers cannot be drawn. The quill is a small picture that a player may take for a leaf until its caption is read. Night V in ink has no sound of its own, and the pen has no scratch.
