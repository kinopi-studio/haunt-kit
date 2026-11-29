# Implementation Plan: full-game

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change the rule engine's semantics. `pnpm verify` must print the same lines and counts as before for every level that exists today. Where a requirement replaces older test text, change the old test to match and say so in the commit body.

- [x] 1.1 Steering and spec
  - `.kiro/steering/product.md` says Nights II and III are in scope, five nights, seals, a hint and an ending. `.kiro/specs/full-game/{requirements,design,tasks}.md`.
  - _Requirements: G1.1_

- [x] 2.1 The kit lists surviving setups
  - `listSolutions` in `packages/haunt-kit/src/solver`, exported from the kit, with requirement S2.5 and its tests in the solver spec (the solver spec owns `findSolutions`).
  - Tests: equals `findSolutions` in `solutions`, `total` and `firstSolution`; `all.length` equals `solutions`; every item of `all` ends `complete`; the order is the generator's; the kit has no Midnight Ward word.
  - _Requirements: G9.1, G9.2, S2.5_

- [x] 3.1 Nights II and III become levels
  - `specs/night-2.md`, `specs/night-3.md`, `NIGHT_2` and `NIGHT_3` in `levels.ts` with cards, `LEVELS` in order, the fixtures file removed, the oracle tests and the MCP tests read the real levels, `scripts/verify-levels.ts` lists them. The layouts are tuned with the solver. The oracle numbers for the changed levels are the solver's, recorded in a fixture that names how it was made.
  - Tuned counts (the solver's, from `pnpm verify`): Night II 111 of 1,599 setups survive, Night III 237 of 4,251; the fewest pieces are 2 for each. (Night II changed in task 14.1: 10 of 1,599, fewest pieces 3.) `pieces.ts` (the minimum from `listSolutions`) lands here because `pnpm verify` prints it.
  - Tests: the order of `LEVELS`; fewer than 15% survive and at least 2, for both; the empty board loses; each card is used by a surviving setup and can be placed where it never fires; counts equal a plain-loop search and a second run of the solver; `pnpm verify` lists both nights and the fewest pieces of every night.
  - _Requirements: G2.1, G2.2, G2.3, G2.4, G2.5, G2.6, G2.7, G8.2_

- [x] 3.2 Content, coach, pages and tools
  - `content.ts` theme lines and lessons, the coach for both nights, the ink drawing of each page, the hook and the MCP descriptions know the new levels, `ghost-grammar.md` and `structure.md` updated.
  - Tests: every level has content, a coach where the level has cards, a page drawing; the coach's setup wins; the MCP lists five levels and `solve_level` counts equal `solveLevel`.
  - _Requirements: G1.2, G2.4, G2.8_

- [x] 4.1 The shade and the snuffer
  - `drawShade`, `drawSnuffer`, their silhouettes and lights, the numerals and labels.
  - Tests: the silhouette bounds differ from every other actor's; the shade is taller than a wisp and darker; drawing is deterministic and uses no random source.
  - _Requirements: G3.1, G3.2, G3.6, G3.7_

- [x] 4.2 The window, the clock and the candle
  - `drawWindowTarget`, `drawClock`, the snuffed candle with smoke; the tray icon.
  - Tests: the window is drawn on a `W` tile only; the clock is drawn only for a level that uses the clock and its hand angle is a function of the tick; the candle draws a flame when lit and smoke when not, no smoke under reduced motion; no `Math.random`.
  - _Requirements: G3.3, G3.4, G3.5, G3.6_

- [x] 5.1 Sounds for the snuff, the clock and her steps
  - Voices, cues, night cues from the recording, the previews.
  - Tests: one snuff cue when a candle goes out and none otherwise; the clock cue at the first bell of a clock line; a footstep when the girl's tile changes; nothing on a jump; the preview clips for Night II and III.
  - _Requirements: G4.1, G4.2, G4.3, G4.4_

- [x] 6.1 Pieces and the minimum
  - `pieces.ts`: pieces of a plan, `levelSolutions` and `minimumPieces` from `listSolutions` over every item count.
  - Tests: the minimum is the smallest pieces of a surviving setup found by a brute-force check of the plans of each level; it never exceeds the pieces of the first solution; it is cached.
  - _Requirements: G5.3_

- [x] 6.2 Seals
  - `seals.ts`, the storage of seals and `hinted`, the dawn screen and the level select with wax seals and `fewest pieces: N`.
  - Tests: each seal earned and missed on real runs of each level, with the reason line; seals persist, a seal is never lost; a throwing storage; the dawn lists the earned seals; the level select shows labels as text.
  - _Requirements: G5.1, G5.2, G5.4, G5.5, G5.6, G5.7_

- [x] 7.1 The hint
  - `hint.ts` and the `Ask the ghost` button, the board mark and the slot pulse, `hinted` on the level select.
  - Tests: step 1 names the bell of the violation; step 2 names the ghost, line and text that `explain` gives; step 3 names a piece that completes a surviving setup, so that putting it in brings the plan one piece closer; a winning plan says so; no per-level text; the same board gives the same hint; the plan changing restarts it; a hint does not remove a seal.
  - _Requirements: G6.1, G6.2, G6.3, G6.4, G6.5, G6.6, G6.7_

- [x] 8.1 The journal
  - Pages in `content.ts`, the overlay, remembered in storage.
  - Tests: Nights I to IV have two or three lines and the Prologue none; shown once; Escape, Enter, Space and a click dismiss it; a failing storage shows it again but does not break; the Prologue is reached in two clicks.
  - _Requirements: G7.1, G7.2, G8.1_

- [x] 8.2 The ending and Continue
  - `#/ending` screen, `Read the last page` on the Night IV dawn, `Continue` on the title.
  - Tests: the five ideas in order with their seals; the two links; Continue goes to the first night not cleared; the ending route parses.
  - _Requirements: G7.3, G7.4, G7.5_

- [x] 9.1 The level-designer agent
  - `.kiro/agents/level-designer.json`, validated with the CLI.
  - Tests: the file parses; its tools and `toolsSettings` allow what G10.2 lists and nothing under `packages/`; its resources exist.
  - _Requirements: G10.1, G10.2_

- [x] 9.2 The power
  - `powers/haunt-kit/` with `plugin.json` (the format the docs recommend for new powers; the legacy `POWER.md` is not used), `mcp.json`, `skills/ghost-grammar` (the steering, generated by `scripts/build-power.mjs`), `skills/check-a-spec`, a README, and the MCP server as one file.
  - Tests: the manifest and `mcp.json` against the schemas, keywords, the server answers over stdio and its counts equal the solver's, the skill equals the steering, every word of the vocabulary it lists is registered.
  - _Requirements: G10.3, G10.4, G10.5_

- [x] 9.3 Notes and README
  - `docs/kiro-notes.md`, the README section `How we used Kiro`, the new nights, seals, hint and ending.
  - _Requirements: G10.6_

- [x] 10.1 Fit checks and screenshots
  - The harness covers Nights II and III, the dawn with seals, a hint, the journal, the ending, the level select, at 1280x720 and 1920x1080; the screenshots are retaken and each is reviewed; `manifest.json` is updated.
  - _Requirements: G11.2, G11.3_

- [x] 10.2 Audio preview and close
  - `node scripts/audio-preview.mjs` passes with the new clips; the spec test that every id has a test; all five commands pass on a clean tree.
  - _Requirements: G4.5, G11.1, G11.4, G11.5_
  - Final run of the five commands on the committed code (before task 14.1 changed Night II; its counts below are the old ones): `pnpm build`, `pnpm test` (kit 468, Scare Cue 251, Midnight Ward 760, MCP 94), `pnpm verify` (12 checks in 0.24 s: Night II 111 of 1,599, Night III 237 of 4,251, fewest pieces 1, 3, 2, 2, 2 for the Prologue and Nights I to IV), `pnpm perf` (60.3 frames per second at 1920x1080) and `node scripts/audio-preview.mjs` (every peak under -1 dBFS: the worst is -3.7; night RMS -19.0, -18.8, -19.5 and -18.8 for the clips of Nights I to III; the sting under reduced motion 4.6 dB softer).

- [x] 11.1 The agent's shell rules
  - Found in the first real run of the agent (its transcript was not kept in the repository; `docs/kiro-notes.md` summarises it): every shell call failed with `deny shell matching "*"`. Reproduced in a clone of the repository with the real agent: `pnpm verify` and `pnpm --filter midnight-ward test` ran when called alone, and `git status`, `git diff` and `ls` were blocked. A call that had a second part (`pnpm verify && cat file`, `pnpm verify | tail -3`) was blocked by the second part, as the docs say: compound commands are split and each part is judged alone. The agent had made such a call first and read the catch-all message as "the shell is off".
  - `.kiro/agents/level-designer.json`: the shell allows exactly `pnpm verify`, `pnpm --filter midnight-ward test`, `git status` and `git diff` (the old `exec vitest run` entry is gone); the catch-all deny keeps an `exclude` of the same four, so no command is both allowed and denied (the docs: deny wins over allow, with no precedence between scopes). The prompt has a section `How you run commands`.
  - Tests: `level-designer-agent.test.ts` models the split of compound commands and runs the real rules through it (G12.1, G12.2). The old shell test of G10.2 is replaced by them.
  - _Requirements: G12.1, G12.2_

- [x] 11.2 The MCP server reads the source
  - Found in the same run: the agent moved the shade in `levels.ts` and `solve_level` still returned 111 of 1,599, because `dist/server.js` has the levels bundled in. (The counts of this task are Night II before task 14.1.)
  - Options tried or weighed. `node --experimental-strip-types` cannot start this code (`node packages/haunt-kit-mcp/src/main.ts` fails on the extensionless `./server` import, and the specs are Vite `?raw` imports). `tsx` has the same two limits and would be a new dependency. A fast rebuild after every edit would put `pnpm build` in the agent's shell, which is also a way to write anywhere in `packages/`. Chosen: a launcher, `scripts/mcp-live.mjs`, that loads `packages/haunt-kit-mcp/src` through Vite (the loader of `pnpm verify` and of the tests) and loads it again on every call; `createServer` takes its handlers as an optional argument, and `src/live.ts` passes the reloading ones. No dependency is added, nothing is built, and a spec edit is followed too.
  - The agent's `mcpServers` and `.kiro/settings/mcp.json` start the launcher. `dist/server.js` and the power's copy of it are unchanged in behaviour (the power's copy is refreshed because `server.ts` changed).
  - Proved in a clone of the repository, in one server process: Night II 111 of 1,599, the shade moved from row 2 to row 4: 119 of 1,599 (the number `pnpm verify` prints for the same edit), reverted: 111. The built server in the same sequence stayed at 111. A change to the girl's line in `night-2.md` moved the loss from bell 6 to bell 9. Each call takes about 80 ms and the start about 340 ms.
  - Tests: `live-server.test.ts` does the same edit in a scratch copy of the workspace and compares with the solver's own count (G12.3), and checks the power's server (G12.4). The test T1.5 of `server.test.ts` and the MCP test of G10.2 name the launcher instead of the built file.
  - _Requirements: G12.3, G12.4_

- [x] 12.1 The dawn of Night II: the spec book says when it scrolls
  - Found in the screenshot review: at 1280x720 the dawn's spec pages were cut at the bottom edge (Shade line 3). The book already scrolls inside its column on a wide screen, with nothing to say so. Measured at the dawn: 369 px of pages in 298 px, so 71 px are below the edge. Kept the scroll and added the cue the request allowed, because the outcome above it has no line that could go without losing a tested one.
  - `play.ts`: `updateMore()` sets `data-more` on the book (true while more than `MORE_SLACK` = 4 px lie below the edge), on mount, on a change of the pages, on scroll, and when the book or the window changes size. `styles.css`: while `data-more` is true a sticky `::after` pins a fade and `MORE ▾` to the bottom of the visible part (`content` with an empty alternative text, so it is not read out); at the end of the book it goes, so the last line is never under it. The Night II dawn in a browser: at the top the cue shows, scrolled to the end the last line ends at y 600 and the book at 660, and the cue is gone.
  - `scripts/screenshots.mjs` has `bookReachable` for the dawn: it fails unless a scrolling book shows the cue, the last line is inside the book at the end, and the cue is gone there.
  - Tests: `screen-fixes.test.ts` (G13.1).
  - _Requirements: G13.1_

- [x] 12.2 The seal button is the same on every night
  - The review saw `Ring midnight` in a smaller font on Night III. Measured in a browser on all five nights at 1280x720 and 1920x1080, the button was the same on every night (166x48 px, 11 px), so the size did not depend on the night or on how many buttons share the row. The fault was in the class: the button had the class `seal`, the name of a seal in a row of wax seals, and took that rule's 11 px mono font and grid. It was small next to the 16 px buttons on every night and looked smallest with three in the row.
  - `play.ts`: the class is `ring-seal`. `styles.css`: `.btn.ring-seal` sets its own 17 px font and keeps its plate; `.dock-plan .ask` has `margin-right: auto`, so `Ask the ghost` is at the left of the bar and the two buttons that act on the board are at the right. After: 180x48 px, 17 px, on all five nights at both sizes.
  - `scripts/screenshots.mjs` has `ringSameOnEveryNight`: it fails when the box or the font of the button differs between nights, or when it is smaller than `Clear board`.
  - Tests: `screen-fixes.test.ts` (G13.2). The A7.1 test of `buttons.test.ts` names the new class (its text changed: `btn primary ring-seal`, and the `:active` rule's selector).
  - _Requirements: G13.2_

- [x] 12.3 The level select captions
  - Found in the screenshot review: "Survive✓", "Lean–". Measured at 1280x720 and 1920x1080: the name of each seal ended at the pixel its tick began (Survive: name to x 96, tick from x 96). Chosen the second option of the request: the state shows in the seal. In a folio the wax is over the name and the tick is not drawn (`display: none`); the wax carries the state, lit and filled when earned and a dashed outline when not, which is not a difference of colour alone. The tick span stays in the page, and so do the words `earned` and `not earned` as screen-reader text. The dawn and the ending keep their own layouts.
  - `scripts/screenshots.mjs` has `sealCaptionsClear` for the level select (both the plain and the progress screens): it fails when a caption is within 3 px of its tick, the next caption or the next seal's wax.
  - Tests: `screen-fixes.test.ts` (G13.3). The G5.5 test of `seals.test.ts` is unchanged and passes.
  - _Requirements: G13.3_

- [x] 13.1 Notes on the first real run
  - `docs/kiro-notes.md` has a section for the first real run with the two findings (the shell, the stale server): what failed, the cause, the fix, the proof and what was not shown, from runs in a clone and in a throwaway project. The README names the live launcher and the four shell commands; the agent section of the notes says four.
  - Tests: G12.5.
  - _Requirements: G12.5_

- [x] 13.2 Screenshots retaken
  - `pnpm screenshots` on the committed code (the manifest names commit 42ba395, `dirty: false`) with the browser checks of tasks 12.1 to 12.3 in it: 0 problems at 1920x1080, 1280x720 and 375x812. The first run of the new caption check flagged 20 captions: the folios are tilted, and the bounding boxes of a wax and its caption overlap by 1 px with a 3 px gap in the layout. The check now allows 4 px for the tilt (a `vibe:` commit); the layout was not changed for it.
  - Looked at: the Night II dawn at 1280x720 (the fade and `MORE` over Shade line 3), Night III planning at 1920x1080 (the button, Ask the ghost at the left), the level select with progress at 1920x1080 (the captions), and, before the change, the same screens from `/tmp` shots taken from the previous code.
  - _Requirements: G11.3_

- [x] 14.1 Adopt the level-designer agent's Night II
  - The agent (`kiro-cli --agent-engine v3 --agent level-designer`) removed the stay-in-bed shortcut in its second real run, committed as 58d01c6: the bed, the shade and the window share column 5 (the bed is 3 steps from the shade, so the shade wakes at the first bell) and the return card is `has struck 5`. The solver: 10 of 1,599 survive (it was 111 of 1,599), the fewest pieces are 3 (it was 2). Of the old 111, 14 were two pieces (a bell near the bed and the bell card at line 1 of the girl, so she never left); now all 10 use both cards. The agent may not edit tests, so 10 Midnight Ward tests failed on the old literals: A9.1, G2.7, G2.6, G4.2 (clock cues now [3, 5]), G6.3, G6.6, G5.3, G5.4/G5.6 and G5.5/G5.6. Four tests of the MCP package failed too (the two built servers were stale; two live-server edits named the old layout), and a fifth, the G12.5 log check, because it read a raw log of the first run, which is ignored by git and absent from a clone.
  - Changed: the literals (10 of 1,599, fewest pieces 3, clock cues [3, 5]). Tests that needed a night with a minimum of 2 pieces or a winning setup with a dead card now read Night III (fewest pieces 2, 3-piece wins, wins with a dead card, all found with the solver): G5.3 (Lean missed), G5.4/G5.6 (a card that never fired, the reason lines), G5.5/G5.6 (the dawn), G5.1/G5.7 (a later worse win keeps the seals) and G6.6 (a win after a hint, with `minimumPieces` in place of a typed 2). G6.3 (a card of the player runs the fatal line) used the clock card in the shade, which the shade now never gets to run; it uses the wrong candle card at line 1 of the wisp on Night III. No assertion was removed or loosened: each keeps its expectations on the night it moved to. The coach says bell 5 and that the bed is 3 steps from the shade; the audio preview's comments say fifth. The live-server tests edit the new layout (the shade one column left: 160 of 1,599) and the shade's waking line of `night-2.md` (the loss moves from bell 3 to bell 5), since an edit of the return card no longer changes an empty board. The G12.5 test no longer reads a log (transcripts of the agent runs are not kept in the repository; the notes summarise them). `pnpm build` and `node scripts/build-power.mjs` refresh the two bundled servers.
  - Tests: `night2-redesign.test.ts` (G14.1 layout and card, 10 of 1,599, fewest pieces 3, both cards in every setup, the shortcut loses, the coach says 5; G14.2 Night III has what the moved tests need, the README table equals `pnpm verify`; G14.3 every win on Night II earns three seals). The README has the tradeoff and the verify table with the new numbers; design.md describes Night II.
  - _Requirements: G14.1, G14.2, G14.3_

- [x] 14.2 Notes on the second run
  - `docs/kiro-notes.md`: the section is now `The real runs of the agent: three findings`, with the third finding: the stay-in-bed shortcut (14 of the 111 surviving setups were two pieces), what the agent changed (`58d01c6`), the table of counts before and after (111 of 1,599 and fewest pieces 2; 10 of 1,599 and fewest pieces 3), the tradeoff (any win on Night II earns Survive, Lean and Clean spec), the cost to the repository (the tests that failed, and why four of the five MCP failures and one older one were separate), and what was not shown (the transcript was not kept, the hook was not checked, the layout was not compared with others). Every other place in the notes that gives 111 of 1,599 says it is the level before the redesign, and the "Not done" paragraph of the agent section says it was true at the time. The README's agent bullet names the second run. The G12.5 test reads the new heading and checks the third finding's heading too.
  - Tests: G14.4 in `night2-redesign.test.ts`.
  - _Requirements: G14.4, G12.5_

- [x] 14.3 Screenshots of the new Night II
  - `scripts/screenshots.mjs` knew the old Night II: its dawn expected two earned seals and a missed-seal line, and the level-select progress counted 8 earned seals. Now the Night II dawn expects three earned seals and no missed-seal line, the progress fixture gives Night II all three seals (9 earned), and the check of the missed-seal reasons and of the reachable spec book moved to a Night III dawn (a candle, the right card and the wrong card under it: Survive earned, Lean and Clean spec missed). The first run of the new check failed on my own setup (the card I put in the girl's spec did fire, so only Lean was missed); the setup now puts the wrong card under the right one in the snuffer's spec. The not-found message printed `[object Object]` for the view and now names it.
  - `pnpm screenshots` on the committed code (the manifest names commit a2a6351, `dirty: false`): 0 problems at 1920x1080, 1280x720 and 375x812.
  - Looked at: Night II planning at 1920x1080 (bed, shade and window in one column, the tutorial line says the bed is 3 steps from the shade, the two cards say bell 5 and stay still), the hint at 1920x1080 (`column 5, row 2`, counted from 1, is the tile left of the window, one of the 10 setups), the dawn at 1920x1080 and 1280x720 (10 of 1,599, fewest pieces 3, the three seals lit, `Seals earned tonight: Survive, Lean and Clean spec.`, the girl's line 1 at `has struck 5`, the shade's own two lines struck out because the player's card shadows them; at 1280x720 the book scrolls and shows `MORE`), the level select at 1920x1080 with and without progress (Night II: fewest pieces 3, three lit seals, `HINTED`). Not looked at: the 375x812 images and the ones of the other nights, which the check passed and which changed only by rendering noise.
  - Tests: G14.5 in `night2-redesign.test.ts`.
  - _Requirements: G14.5_

