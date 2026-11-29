# Requirements Document: full-game

## Introduction

Midnight Ward is live and polished, but it has three levels (the Prologue, Night I and Night IV) and nothing to do after the third. Nights II and III exist only as test fixtures. This spec makes it a complete game of five nights with something to earn, a way out of a stuck night and an ending, and it uses two Kiro features the project has not used yet: a custom agent and a power.

It builds on `midnight-ward`, `art-pass`, `sound-pass`, `ui-polish`, `solver` and `rule-engine`. It does not change the rule engine's semantics. Where the new nights need a condition or an action, the app's vocabulary file gets it (as Scare Cue does). One small addition to the kit's solver (G9.1) is the only change under `packages/haunt-kit`, and every number `pnpm verify` printed before stays the same.

Terms:

- **Night**: a level of Midnight Ward. The game has five: the Prologue, I, II, III and IV.
- **Piece**: one item on the board or one card in a spec. The pieces of a setup are its items plus its cards.
- **Seal**: a wax seal a night can earn: **Survive**, **Lean** or **Clean spec**.
- **Minimum pieces**: the fewest pieces of any setup of the night that survives, found by the solver.
- **Hint**: one of up to three progressive answers from the `Ask the ghost` button.
- **Journal page**: two or three lines from the girl's diary, shown before a night.
- **Ending**: the page shown after Night IV is won.
- **Surviving setup**: a choice of items on tiles and cards at lines for which the night ends `complete`.

Requirement ids (`G1.1`, `G1.2`, ...) are used as test-name prefixes, for example `G5.3: the minimum pieces come from the solver`. Requirements about what a person sees are tested through the logic and the style rules that decide it, and the task that closes the spec records a check in a browser.

## Requirements

### Requirement 1: Scope and steering

**User Story:** As a maintainer, I want the steering files to say what the product is now, so that later work does not undo it.

#### Acceptance Criteria

- **G1.1** THE file `.kiro/steering/product.md` SHALL say that Nights II and III are in scope, that the game is five nights with seals, a hint and an ending, and SHALL keep its honesty rules and non-goals (no accounts, leaderboards, backend or analytics).
- **G1.2** THE steering files `structure.md` and `ghost-grammar.md` SHALL name `.kiro/agents/`, `powers/haunt-kit/` and the Night II and III vocabulary (`the clock has struck n`, `snuff the candle`, `walk toward the window`).

### Requirement 2: Nights II and III are levels

**User Story:** As a player, I want two more nights that each teach one new idea, so that I learn to see boundaries and side effects in a spec.

#### Acceptance Criteria

- **G2.1** THE level list SHALL be, in this order: Prologue, Night I, Night II, Night III, Night IV. THE fixtures file `test/fixtures/extra-levels.ts` SHALL be gone, and every test that used it SHALL read the real levels.
- **G2.2** NIGHT II SHALL teach boundaries. ITS girl SHALL walk toward the window once the clock has struck 3, ITS shade SHALL react only when the girl is near (within 3 steps), and ITS cards SHALL let the player act on a clock boundary and on a distance boundary.
- **G2.3** NIGHT III SHALL teach side effects. ITS snuffer SHALL snuff a lit candle that is near, ITS wisp SHALL stay still only while a lit candle is near, and ITS cards SHALL let the player change which lines run when the candle goes out.
- **G2.4** EACH of Nights II and III SHALL have at least one card, so that the player edits a spec and does more than place items. EACH SHALL have a theme line and a lesson (`content.ts`), a coach in the existing style, a spec file under `apps/midnight-ward/specs/`, and an ink drawing on its level-select page.
- **G2.5** THE game SHALL use only the vocabulary of `vocab.ts`. IF a condition or an action is missing, THEN it SHALL be added to `vocab.ts` and to `ghost-grammar.md`, and `packages/haunt-kit` SHALL NOT gain a Midnight Ward word.
- **G2.6** EACH of Nights II and III SHALL be tuned with the solver: fewer than 15% of all setups survive, at least 2 survive, and the empty board loses. THE numbers SHALL be those `solveLevel` returns, and no test or source file SHALL state a count that the solver did not return.
- **G2.7** `pnpm verify` SHALL list Nights II and III with their real counts and an empty board that is violated, and the oracle tests SHALL cover both with counts returned by the solver. Every line `pnpm verify` printed for the other levels and for Scare Cue SHALL stay the same.
- **G2.8** THE verify-and-repair hook, the MCP server's tool descriptions and the `solve_level` and `explain_failure` level lists SHALL know the new levels.

### Requirement 3: New drawings

**User Story:** As a judge watching the video, I want each new actor and prop to read at a glance in the same ink style, so that the new nights look like part of the same game.

#### Acceptance Criteria

- **G3.1** THE shade SHALL be a tall, thin ghost, darker than the wisps, with a silhouette no other character shares.
- **G3.2** THE snuffer SHALL be a small, hunched ghost that carries a long snuffer hook, with a silhouette no other character shares.
- **G3.3** THE window SHALL be drawn on the board as a target tile the girl walks to, in every level that has a `W` on its map, and SHALL be recognisable as a window from the floor view.
- **G3.4** A CLOCK FACE SHALL hang on the back wall of every level whose specs use the clock, and its hand SHALL show the bell of the frame that is shown (a function of the world's tick).
- **G3.5** A CANDLE item SHALL be drawn lit (with a flame and a pool of light) or snuffed (no flame, no light, and a thread of smoke that rises while motion is allowed), according to its state in the frame shown.
- **G3.6** EVERY drawing SHALL be code and follow `game-feel.md`: one line weight, the ink-pact palette, no `Math.random` and no clock under `render/`.
- **G3.7** THE tray icons and the spec book SHALL show the new items and actors with their names (`Candle`, `Shade`, `Snuffer`) and SHALL NOT rely on colour alone.

### Requirement 4: New sounds

**User Story:** As a judge watching the video, I want the new events to be heard, so that the snuff, the clock and her steps carry the tension like the bells do.

#### Acceptance Criteria

- **G4.1** WHEN a snuffer snuffs a candle, THE game SHALL play a short snuff (a hiss with a soft thud) panned to the candle's column.
- **G4.2** WHEN the clock has struck n, at the bell where its line first runs, THE game SHALL play a clock sound (a dry tick and a low wooden chime) that differs from the bell's toll.
- **G4.3** WHEN the girl moves to another tile, THE game SHALL play one soft footstep, panned to her column, and none when she stays.
- **G4.4** THE cues SHALL be a pure function of the recording and the cursor, like the other night cues, and SHALL play only on a step forward.
- **G4.5** EVERY peak of `node scripts/audio-preview.mjs` SHALL stay under -1 dBFS, and the planning and night levels SHALL stay in their targets (S6.3, S6.4). THE preview SHALL include a Night II clip and a Night III clip.

### Requirement 5: Seals

**User Story:** As a player, I want more to aim for than surviving, so that I have a reason to replay a night.

#### Acceptance Criteria

- **G5.1** THE game SHALL keep, per night, which seals the player has earned, in `localStorage` through `src/storage.ts`. A seal once earned stays earned. A missing or failing `localStorage` SHALL NOT break the game.
- **G5.2** THE seal **Survive** SHALL be earned when the night ends with the girl safe at dawn.
- **G5.3** THE seal **Lean** SHALL be earned when a won night used as many pieces as the minimum pieces of that night. THE minimum SHALL be computed from the solver's surviving setups (`listSolutions`, with every number of items from none up to the level's list), in the same session, and SHALL NOT be written into the source.
- **G5.4** THE seal **Clean spec** SHALL be earned when a night is won and every line the player inserted fired at least once. A night with no inserted line SHALL earn it.
- **G5.5** THE level select SHALL show, for every night, its three seals as wax seals (earned: lit with its mark; not earned: a faint outline) with a text label for each (`Survive`, `Lean`, `Clean spec`) and `fewest pieces: N` for that night, with N from the solver. THE dawn screen SHALL show the same three seals.
- **G5.6** THE dawn screen SHALL say which seals the player earned in this run. FOR each seal not earned it SHALL give one line of why, from the run: `Lean: you used 3 pieces; 2 is possible.` and `Clean spec: your card at line 2 of Wisp I never fired.`
- **G5.7** EVERY night SHALL stay replayable at any time. No night SHALL be locked, and winning again SHALL NOT remove a seal.

### Requirement 6: Ask the ghost

**User Story:** As a player who is stuck, I want a nudge that does not give the answer away at once, so that I can still solve it myself.

#### Acceptance Criteria

- **G6.1** THE play screen SHALL have an `Ask the ghost` button in the plan phase that gives up to three hints, one more each time it is used, and then says that there are no more. THE hints SHALL be read by screen readers.
- **G6.2** THE first hint SHALL say at which bell things go wrong for the setup on the board, by running it. WHEN the setup already survives, THE hint SHALL say so.
- **G6.3** THE second hint SHALL name the line responsible: the ghost, the line number and its text, from `explain` (the data `explain_failure` returns).
- **G6.4** THE third hint SHALL point at one piece of a surviving setup that is not yet on the board (a tile on the board, or a slot in a spec), chosen from the solver's solutions as the one that shares the most pieces with the board.
- **G6.5** THE hints SHALL be built from the solver and the explanation. No hint text SHALL be written per level.
- **G6.6** USING a hint SHALL mark the night `hinted` in `localStorage`, shown on the level select as `hinted`. IT SHALL NOT take away a seal or stop one being earned.
- **G6.7** THE hint SHALL be the same for the same board (it is a function of the level and the plan), and SHALL restart from the first when the plan changes.

### Requirement 7: Journal, ending and Continue

**User Story:** As a player, I want a story around the puzzles and a proper end, so that finishing feels like finishing.

#### Acceptance Criteria

- **G7.1** BEFORE each of Nights I to IV, THE game SHALL show one page from the girl's diary of two or three lines, setting the mood and hinting at the idea of that night. THE Prologue SHALL have none.
- **G7.2** THE page SHALL be shown only the first time the player opens that night, SHALL be dismissed by a click, Enter, Space or Escape, and SHALL be remembered in `localStorage`.
- **G7.3** WHEN Night IV is won, THE dawn screen SHALL offer `Read the last page`, which opens the ending. THE ending SHALL be a screen at `#/ending`, reachable at any time after Night IV has been cleared, and SHALL list the five ideas (condition and action, rule order and shadowing, boundaries, side effects, contradiction and change) with the seals earned for each night.
- **G7.4** THE ending SHALL link to Scare Cue with the words `Now check a real haunted house` and to the repository, and SHALL have a way back to the nights.
- **G7.5** THE title screen SHALL show `Continue` as well as `Begin` once a night has been cleared. `Continue` SHALL open the first night that has not been cleared, or the level select when all are.

### Requirement 8: Fast to the first board

**User Story:** As a judge with little time, I want to be playing in two clicks, so that I see the game before I lose interest.

#### Acceptance Criteria

- **G8.1** FROM the title, THE first playable board (the Prologue) SHALL be reached in two clicks: `Begin`, then the Prologue. THE journal pages SHALL NOT stand in the way of it.
- **G8.2** EVERY night SHALL be reachable from the level select in one click at any time, and from the URL hash.

### Requirement 9: The kit's solver

**User Story:** As a developer of a kit app, I want the list of surviving setups and not only their number, so that I can find the smallest one and give a hint.

#### Acceptance Criteria

- **G9.1** THE kit SHALL export `listSolutions(generator, registry, property)` that returns what `findSolutions` returns and also `all`, every surviving choice in generator order. FOR the same arguments `solutions`, `total` and `firstSolution` SHALL equal those of `findSolutions`, and `all.length` SHALL equal `solutions`.
- **G9.2** THE kit SHALL NOT contain any Midnight Ward word, and `findSolutions` and every number of `pnpm verify` SHALL be unchanged.

### Requirement 10: Kiro features

**User Story:** As a judge of a Kiro contest, I want to see custom agents and powers used for a real purpose, so that I can see how Kiro helped build this.

#### Acceptance Criteria

- **G10.1** THE file `.kiro/agents/level-designer.json` SHALL be a Kiro CLI custom agent that follows the current schema of the configuration reference, and SHALL pass `kiro-cli agent validate`.
- **G10.2** THE agent's prompt SHALL hold the level rules and the difficulty target of G2.6. ITS tools SHALL allow only reading files, writing `apps/midnight-ward/src/levels*` and the level content (`content.ts`, `specs/`), running `pnpm verify` and the midnight-ward tests, and the haunt-kit MCP tools `solve_level` and `explain_failure`. IT SHALL NOT be able to write under `packages/`. ITS resources SHALL include `ghost-grammar.md` and the levels file.
- **G10.3** THE directory `powers/haunt-kit/` SHALL be an installable Kiro power in the format the docs recommend for new powers (Agent Plugins, as of the docs read on the day of the work): a `plugin.json` manifest (`$schema`, name, version, description, author, keywords), an `mcp.json` that starts the haunt-kit MCP server from a file inside the power, and `skills/` with the ghost grammar (the steering file, as a skill) and the loop of checking a spec. The power SHALL carry the server as one file, so that it runs from any folder.
- **G10.4** THE power's keywords SHALL include `EARS`, `ghost`, `haunted house` and `spec order`. ITS README SHALL give the install steps.
- **G10.5** A test SHALL check that the manifest and `mcp.json` are valid against the Agent Plugins schemas, that the server file `mcp.json` names exists and answers `tools/list` and `solve_level` over stdio with the counts the app's solver gives, that the grammar skill equals the steering file, and that every word of the vocabulary it lists is registered.
- **G10.6** THE file `docs/kiro-notes.md` SHALL have one factual section each for the custom agent, the power, and what was learned from hooks firing only on the agent's edits, with no marketing language. THE README, under `How we used Kiro`, SHALL describe the agent and the power.

### Requirement 11: Evidence and checks

**User Story:** As a judge, I want the screenshots to be real and the old checks to hold, so that I can trust the finished game.

#### Acceptance Criteria

- **G11.1** EVERY existing test SHALL keep passing, with an old test changed only where a requirement here replaces its text, and the change named in the commit.
- **G11.2** THE fit checks of `ui-polish` (P1.1, P1.2, P3.1, P3.2) SHALL also hold for Nights II and III and for the new screens (journal, ending, level select) at 1280x720 and 1920x1080.
- **G11.3** THE screenshots in `docs/screenshots` and `manifest.json` SHALL be retaken from the committed code and SHALL show the new nights, the dawn screen with seals, a hint, the journal, the ending and the level select.
- **G11.4** THE workspace SHALL have at least one test whose name starts with each requirement id in this file, checked by a test.
- **G11.5** `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/audio-preview.mjs` SHALL pass.

### Requirement 12: The level-designer agent works in a real run

**User Story:** As the maintainer who runs the level-designer agent, I want its shell to run what it is meant to run and its MCP server to see the source, so that the agent can design a night with the solver's real numbers.

The first real run (its transcript was not kept in the repository; `docs/kiro-notes.md` summarises it) found two faults. Its shell calls failed with `Blocked by a permission rule (deny shell matching "*")`: the first call was a compound command, and the agent took the message for a block on the whole shell. And `solve_level` kept returning the old count after the agent edited `levels.ts`, because the server ran the built `dist/server.js`, which has the levels compiled in.

#### Acceptance Criteria

- **G12.1** THE agent's shell permissions SHALL allow exactly `pnpm verify`, `pnpm --filter midnight-ward test`, `git status` and `git diff`, and deny every other command. A command line with a pipe, `&&`, `||` or `;` SHALL count as a command for each part (the docs split compound commands), so it is allowed only when every part is on the list. A test SHALL model that and run the real file's rules through it.
- **G12.2** THE agent's prompt SHALL tell it to run each allowed command as its own call with no pipe, no `&&`, no `;` and no extra argument, and SHALL say that a block message naming `deny shell matching "*"` means the command is not on the list and does not mean the shell is off.
- **G12.3** THE agent's `haunt-kit` MCP server SHALL answer from the current source files: after a change to a level, `solve_level` and `explain_failure` SHALL use it with no rebuild and no restart. THE workspace `.kiro/settings/mcp.json` SHALL start the same server, because the hook's agent edits the same files.
- **G12.4** THE built server (`packages/haunt-kit-mcp/dist/server.js`) and the power's bundled copy SHALL keep working and SHALL keep giving the solver's counts.
- **G12.5** THE file `docs/kiro-notes.md` SHALL record both faults: what failed, the cause, the fix and how each was proved, with no claim that was not run.

### Requirement 13: Screen fixes from the screenshot review

**User Story:** As a player at 1280x720, I want every line of the spec and every button the same on every night, so that nothing is cut off or changes size.

#### Acceptance Criteria

- **G13.1** ON the dawn of Night II at 1280x720, THE last line of every spec page SHALL be reachable: the page may scroll inside its column and, when it scrolls, SHALL show a fade at the cut edge and a small `more` mark that goes away at the end; or the dawn block SHALL be compact enough that the page does not scroll.
- **G13.2** THE wax-seal button (`Ring midnight`) SHALL have the same box and the same font on every night, and a font no smaller than the other buttons'. It SHALL NOT share a class with the seals of a seal row, whose rules (11 px mono, a grid) are for those. `Ask the ghost` SHALL sit at the left of the bar.
- **G13.3** ON the level select, a seal caption SHALL not touch the mark of its state. THE state SHALL show in the seal, and the text mark (earned or not) SHALL stay in the page for assistive technology.

### Requirement 14: Night II as the level-designer agent redesigned it

**User Story:** As a player of Night II, I want no setup that wins by keeping the girl in her bed, so that every winning setup uses both cards and the clock.

The second real run of the level-designer agent (`kiro-cli --agent-engine v3 --agent level-designer`, committed as 58d01c6) removed a shortcut. In the hand-tuned Night II, 14 of the 111 surviving setups were two pieces: the bell near the bed and the bell card at line 1 of the girl, so that she never left her bed and the shade never woke. The agent moved the bed, the shade and the window into one column, so the bed is 3 steps from the shade and the girl wakes it at the first bell, and it changed the return card to `has struck 5`. No character rule changed. Ten of 1,599 setups survive and the fewest pieces are 3.

#### Acceptance Criteria

- **G14.1** NIGHT II SHALL be the agent's: the bed, the shade and the window in column 5, the return card `WHEN the clock has struck 5, THE girl SHALL walk back to bed`, the solver's count 10 of 1,599, the fewest pieces 3, and every surviving setup SHALL use both cards (the clock card at line 1 of the girl and the bell card at line 1 of the shade). Every text of the game that names the bell of the return card (the coach, the preview) SHALL say 5.
- **G14.2** EVERY test and document that states Night II's counts or its clock cues SHALL state the solver's numbers of G14.1 (the clock cues are at bells 3 and 5). WHERE a test needed a night with a minimum of 2 pieces or a winning setup in which a card never fires, THE test SHALL read a night that has that property, found with the solver (Night III: fewest pieces 2, 3-piece wins, wins with a dead card), and SHALL keep its intent and its assertions. THE README verify table SHALL equal the lines `pnpm verify` prints.
- **G14.3** ON Night II, every win SHALL earn all three seals, because every surviving setup has 3 pieces, the fewest, and both cards fire. THE notes and the README SHALL name this as the price of the redesign: Lean and Clean spec no longer separate a good Night II from a lucky one.
- **G14.4** THE file `docs/kiro-notes.md` SHALL record the second run as a third finding: what the agent did, the counts before and after (111 of 1,599 and 2 pieces, 10 of 1,599 and 3 pieces), the tradeoff of G14.3, and what was not shown.
- **G14.5** THE screenshots of Night II (planning, hint, dawn) and of the level select SHALL be retaken on the committed code, with the dawn showing three earned seals, and each SHALL be looked at.
