# Haunt Kit

**A ghost that obeys its spec. Write it wrong, it catches her.**

Haunt Kit is a skeleton for characters and props that are driven by EARS rules, entered in the **Skeleton Crew** category of Kiroween 2026. The rule engine, the exhaustive solver, the tests and the spec book all read the same spec files. Three apps are built on it.

| | Live | Source |
|---|---|---|
| **Midnight Ward**, a horror puzzle game | https://kinopi-studio.github.io/haunt-kit/midnight-ward/ | `apps/midnight-ward` |
| **Scare Cue**, a safety checker for home haunters | https://kinopi-studio.github.io/haunt-kit/scare-cue/ | `apps/scare-cue` |
| **Spec Lint**, a linter for any Kiro `requirements.md` (a command line and a page) | https://kinopi-studio.github.io/haunt-kit/spec-lint/ | `apps/spec-lint` |

Demo video: TODO (link to the video once it is uploaded).

## What it is

A spec is a list of one-sentence rules per actor:

```
WHEN the bell is near, THE wisp SHALL stay still.
THE wisp SHALL move toward the girl.
```

Each bell, an actor reads its rules from the top and runs only the **first true one**. Order is meaning. A rule below a rule that is always true can never fire: it is shadowed. People who start writing Kiro specs find it hard to see this kind of fault, or two requirements that contradict each other, in a long `requirements.md`. Haunt Kit makes the fault visible: the game teaches it, the kit flags lines that never fire, and the tool checks every path against safety rules.

## The three apps

**Midnight Ward** is a puzzle game of five nights and a last one, the night before she is discharged at dawn. You place items on a 2.5D board and insert rule cards into the ghosts' specs. Twelve bells ring. The lit line is the one that ran, shadowed lines turn mouldy green, a rewrite bleeds red ink through the page, and at dawn the lines that never fired burn to ash. Each night teaches one thing about specs:

| Night | Idea | What you do |
|---|---|---|
| Prologue | condition and action | salt blocks the one wisp |
| I | rule order and shadowing | a card under an always-true line never fires |
| II | boundaries | the clock has struck 3 stays true, a bell is heard within 2 steps, and a shade guards the window |
| III | side effects | the snuffer puts out the candle that holds the wisp still |
| IV | contradiction and change | two lines are true at once, and the wisp rewrites its own spec at the sixth bell |
| V | the whole spec | three ghosts in one room: a wisp that rewrites itself, a snuffer that puts out the candle that holds a shade, and a shade that wakes at bell 9. The order of the lines, the edge of a word, a side effect and the rewrite all matter |

Night V was designed with the solver: 9 of 9,196 setups survive, the fewest pieces are 3 (a bell and two cards, each at line 1 of the spec it is written for), and the empty board loses (`pnpm verify` prints the numbers; `apps/midnight-ward/test/night-five-levels.test.ts` lists every surviving setup and takes each idea out of a copy of the level to show that the night changes). It uses only words that the earlier nights use. **Every night has a challenge**: the same room with one constraint (a second wisp in the doorway, a third wisp and a third card, a second shade beside the bed, a line more in the wisp's spec, a second wisp, a wisp that starts beside her bed). A challenge opens once its night is survived, is checked by the solver (at least one setup survives, the empty board loses, and it is harder than its night by the fewest pieces, or by a lower rate and fewer surviving setups), and has a small seal on the page of its night in the level select (locked, open, beaten). The challenges are data in `apps/midnight-ward/src/levels-challenges.ts`, and their progress is kept in `localStorage` apart from the nights.

**Draw a night** is a screen after the nights (a link under the pages of the level select, and on the ending) where the player draws a room 9 tiles wide and 7 to 9 tall: walls with gaps, the bed, a window, up to two candles and up to three ghosts, and chooses the spec page of the girl and of each kind of ghost (the specs of the existing nights, word for word), up to three items and up to three cards (the five distinct cards of the nights). Beside the room the kit's solver runs 250 ms after the last change and says how many setups survive, the fewest pieces, and whether the four targets of the `level-designer` agent hold (the empty board loses, at least 2 survive, under 15% survive, every card is used): a target that holds is an ink tick, one that is missed is a sentence with its number. Night I drawn by hand in the editor reads `12 of 2,145 setups survive`, the row `pnpm verify` prints. The search is capped at 60,000 setups counted without building a world; above it the panel says `too many setups to count`. In a test run a drawing of 30,090 setups was solved in about 75 ms and one over the cap was refused in about 10 ms. `Play it` opens the drawn night in the normal play screen (spec book, replay, hints, seals) under the folio `Drawn by a player`, and keeps nothing in the player's progress. `Share` puts the drawing in the URL hash as `#/drawn/v1.<code>`: a versioned, checked code of at most 34 characters (a round trip is a property test, every built-in night and challenge survives it with the same solver counts, and a code that cannot be read shows a gentle note). `node scripts/editor-check.mjs` draws a night in a real browser, watches the count change, shares it and opens the link.

**Write a line yourself (rule-forge).** A **blank card** is a card whose condition and action the player composes: `IF [a lit candle is near], THEN THE ghost SHALL [stay still].`, set in the player's ink with each choice a word that can be tapped (a slip of the words the offer holds opens under it; a quill beside the card opens the same words for the keyboard; a condition with a number, `the clock has struck`, gets a small slip of numbers). The words are the night's own registry, the same one Scare Cue's dropdowns read: the kit offers them (`BlankSpec`, `checkBlank` and `blankRules` in `packages/haunt-kit/src/grammar/compose.ts`, at most 24 rules a card, and a property test that every rule prints and parses back to itself), and the solver enumerates what a blank card could say (`boardChoices` takes `blanks`; a blank card left out is one setup, not one for each rule). A written line is a card in every other way: the explanation, the hints, the replay, the `never fired` and shadowed marks and the Clean spec seal read it as they read a printed one, and the spec book sets it in the player's ink. The first time a blank card appears one guided step says `Write the line yourself. Tap a word to change it.` Two levels have one, written as data in `apps/midnight-ward/src/levels-ink.ts` (the old levels and their rows are unchanged): **Night V in ink** (the snuffer's card is blank; the offer is a lit candle or salt, and stay still or move away: `pnpm verify` prints 27 of 34,936 setups survive, 2 of the 4 written lines survive, and the fewest pieces are 3, so a player may write `salt is adjacent` and read it die as a line that never fires) and **Night IV challenge in ink** (the only card is blank; the offer is the bell, the girl, or the clock at bell 5 or 6: 5 of 3,726 survive, 2 of the 8 written lines survive, the fewest pieces are 2). Each has a quill seal beside the challenge seal on the page of Night IV and Night V, and opens once its night (or challenge) is done. **Draw a night** can give a drawing up to two blank cards from three offers (three cards in all), counted by the same solver under the same cap, and the share code carries them: a drawing with none has the code it always had, one with some is at most 34 characters.

Each night has three wax seals: **Survive** (she is asleep at dawn), **Lean** (you used the fewest pieces of any setup that survives: the solver finds the minimum) and **Clean spec** (every line you inserted fired at least once). The dawn screen says which you earned, and for each you missed it gives one line of why (`Lean: you used 3 pieces; 2 is possible.`). **Ask the ghost** gives up to three hints, built from the solver and the failure explanation: the bell where it goes wrong, the line responsible, and one piece of a setup that survives. Using it marks the night `hinted` and costs no seal. Before each night from I to IV a page of the girl's diary can be read once, and after Night V an ending page lists the six ideas with the seals earned and points to Scare Cue and to Spec Lint. The dawn text says how many setups of the level survive, a number the solver found by trying all of them. Every night stays open; the title shows `Continue` once a night is cleared, and the first board is two clicks from the title. Night II has a price: its layout was redesigned by the level-designer agent to remove a two-piece shortcut (the bell by the bed and a bell card in the girl's spec, so she never leaves), and all 10 setups that survive now have the same three pieces, so on Night II any win earns Lean and Clean spec as well as Survive.

**Scare Cue** is a tool, not a game. A home haunter has three props (a jump-scare, a fog machine, an exit light) with rules, and two safety rules that must always hold. The composer builds a rule from dropdowns and inserts it at a chosen line of a prop's spec. One button checks **every walk a visitor can take**, which is over four million of them, in a few milliseconds. If a safety rule can break, the shortest failing walk is replayed bell by bell as CCTV footage, the broken rule turns red, and a plain-English explanation names the line that caused it. If everything holds, the verdict says how many paths were checked and how many still get a scare. A plain-text safety report can be copied.

**Spec Lint** is the third app, and the use the first two were pointing at: the same faults, in a real `requirements.md`. It reads the EARS acceptance criteria (`WHEN ... THE <system> SHALL ...`, `WHEN ... THEN the system SHALL ...`, `IF ... THEN ...`, `WHILE`, `WHERE`, and `THE <system> SHALL ...`), groups them by requirement and by system, and reports with the line numbers of the file: a criterion that can never take effect because an earlier one in its requirement is true whenever it is and says the opposite (`Line 14 never takes effect: line 12 is true whenever line 14 is, and says the opposite.`), two criteria for one system that apply together and say opposite things, an empty, repeated or vague trigger, `shall` or a keyword in lower case, a missing system name, and a criterion with no id among siblings that have ids. It is deterministic and has no language model. The search is the kit's: the criteria of a system are put in an actor's spec in a one-tile world, the trigger of one is assumed true, and the engine takes a turn, so the first true line wins as it does in the game. The app adds only the vocabulary (phrases as conditions and actions in a kit registry), the reading of markdown, the command line and the page. It is also the MCP tool `lint_spec` and a hook that lints a `requirements.md` when it is saved.

What it approximates, and says so: one trigger implies another only when it is the same phrase or has more AND-conjuncts (a WHILE state is implied by an event inside it), and two responses conflict only for SHALL against SHALL NOT of the same words, or the same words with one word and its opposite (show and hide, enabled and disabled, open and close, on and off, and a few more). It does not read synonyms, negated triggers, numbers or `or`. Items with SHALL that follow no EARS form (`EVERY frame the scene SHALL ...`) are counted and not judged. Run on this repository's own 21 specs it reads 655 criteria, does not read 287 items, and finds 1 real remark and no contradiction (`docs/spec-lint-report.md` judges each finding, including three false positives of the first run that led to a tighter reader). A clean result is not a proof of consistency.

```
node apps/spec-lint/cli.mjs .kiro/specs/solver/requirements.md     # text report, exit 1 when there is a finding
node apps/spec-lint/cli.mjs --json file.md                          # one JSON document
```

All numbers on the screens come from real runs of the solver. `pnpm verify` prints them (the last row is the linter on this repository's specs, a count and not an expectation; the second block is the fewest pieces of any setup that survives, which is what the Lean seal asks for; Nights II and III are tuned so that under 15% of setups survive):

```
midnight-ward  Prologue                   solutions       4 of 29       empty board: violated
midnight-ward  Night I                    solutions       12 of 2,145   empty board: violated
midnight-ward  Night II                   solutions       10 of 1,599   empty board: violated
midnight-ward  Night III                  solutions       237 of 4,251  empty board: violated
midnight-ward  Night IV                   solutions       7 of 329      empty board: violated
midnight-ward  Night V                    solutions       9 of 9,196    empty board: violated
midnight-ward  Prologue                   fewest pieces   1             4 surviving setups, with every number of items
midnight-ward  Night I                    fewest pieces   3             12 surviving setups, with every number of items
midnight-ward  Night II                   fewest pieces   3             10 surviving setups, with every number of items
midnight-ward  Night III                  fewest pieces   2             237 surviving setups, with every number of items
midnight-ward  Night IV                   fewest pieces   2             7 surviving setups, with every number of items
midnight-ward  Night V                    fewest pieces   3             9 surviving setups, with every number of items
midnight-ward  Prologue challenge         solutions       1 of 28       empty board: violated
midnight-ward  Prologue challenge         fewest pieces   1             1 surviving setups, with every number of items
midnight-ward  Night I challenge          solutions       30 of 36,518  empty board: violated
midnight-ward  Night I challenge          fewest pieces   4             30 surviving setups, with every number of items
midnight-ward  Night II challenge         solutions       4 of 36,518   empty board: violated
midnight-ward  Night II challenge         fewest pieces   4             4 surviving setups, with every number of items
midnight-ward  Night III challenge        solutions       3 of 5,109    empty board: violated
midnight-ward  Night III challenge        fewest pieces   3             3 surviving setups, with every number of items
midnight-ward  Night IV challenge         solutions       2 of 506      empty board: violated
midnight-ward  Night IV challenge         fewest pieces   2             2 surviving setups, with every number of items
midnight-ward  Night V challenge          solutions       2 of 9,196    empty board: violated
midnight-ward  Night V challenge          fewest pieces   3             2 surviving setups, with every number of items
midnight-ward  Night V in ink             solutions       27 of 34,936  empty board: violated
midnight-ward  Night V in ink             fewest pieces   3             27 surviving setups, 2 of 4 written lines survive
midnight-ward  Night IV challenge in ink  solutions       5 of 3,726    empty board: violated
midnight-ward  Night IV challenge in ink  fewest pieces   2             5 surviving setups, 2 of 8 written lines survive
scare-cue      Default rules              counterexample  unsafe        S2 at bell 2, S1 at bell 5
scare-cue      Both fixes at line 1       counterexample  safe          4,008,562 paths, 92% still scared, 163 states
spec-lint      .kiro/specs                findings        1             655 criteria read in 21 specs, 287 items not read
```

## Screenshots

Taken by `pnpm screenshots` from the built apps, at 1920x1080 (all of them), 1280x720 and 375x812 (see `docs/screenshots/`). At 1280x720 and 1920x1080 the board, the tray, the rule cards, the spec book and the buttons fit in the window without scrolling the page. The script fails when a part is cut off, and `docs/screenshots/manifest.json` names the commit it ran on.

| Midnight Ward, Night I: planning | Midnight Ward, Night I: after a loss |
|---|---|
| ![Night I, planning](docs/screenshots/midnight-ward-night1-plan-1920x1080.png) | ![Night I, she is gone](docs/screenshots/midnight-ward-night1-loss-1920x1080.png) |

| Midnight Ward, Night II: dawn, with the three seals | Midnight Ward, Night II: the third hint |
|---|---|
| ![Night II, dawn](docs/screenshots/midnight-ward-night2-dawn-1920x1080.png) | ![Night II, hint](docs/screenshots/midnight-ward-night2-hint-1920x1080.png) |

| Midnight Ward, Night III: planning | Midnight Ward, the diary page before Night III |
|---|---|
| ![Night III, planning](docs/screenshots/midnight-ward-night3-plan-1920x1080.png) | ![Diary page](docs/screenshots/midnight-ward-journal-night3-1920x1080.png) |

| Midnight Ward, Night V: planning | Midnight Ward, Night V: dawn |
|---|---|
| ![Night V, planning](docs/screenshots/midnight-ward-night5-plan-1920x1080.png) | ![Night V, dawn](docs/screenshots/midnight-ward-night5-dawn-1920x1080.png) |

| Midnight Ward, a challenge (Night III) |
|---|
| ![Night III challenge](docs/screenshots/midnight-ward-night3-challenge-1920x1080.png) |

| Midnight Ward, the nights, with seals and challenge seals | Midnight Ward, the ending, six ideas |
|---|---|
| ![The nights](docs/screenshots/midnight-ward-nights-progress-1920x1080.png) | ![The ending](docs/screenshots/midnight-ward-ending-1920x1080.png) |

| Midnight Ward, Draw a night, at 1280x720 with its verdict | Midnight Ward, a shared night in play, at 1280x720 |
|---|---|
| ![Draw a night](docs/screenshots/midnight-ward-editor-1280x720.png) | ![A shared night](docs/screenshots/midnight-ward-shared-play-1280x720.png) |

![Draw a night on a phone, 375x812](docs/screenshots/midnight-ward-editor-375x812.png)

| Midnight Ward, a blank card being written (Night V in ink, 1280x720) | Midnight Ward, the dawn after a written line fired (1280x720) |
|---|---|
| ![A blank card being written](docs/screenshots/midnight-ward-ink-writing-1280x720.png) | ![The dawn after a written line fired](docs/screenshots/midnight-ward-ink-dawn-1280x720.png) |

![A blank card being written on a phone, 375x812](docs/screenshots/midnight-ward-ink-writing-375x812.png)

| Scare Cue: standby | Scare Cue: after a failed check |
|---|---|
| ![Scare Cue, standby](docs/screenshots/scare-cue-standby-1920x1080.png) | ![Scare Cue, failed check](docs/screenshots/scare-cue-failed-check-1920x1080.png) |

| Spec Lint: the sample, with its findings under the lines |
|---|
| ![Spec Lint, the sample](docs/screenshots/spec-lint-sample-1920x1080.png) |

## How the kit is shared

`packages/haunt-kit` knows nothing about ghosts, girls or fog. An app gives it words through a registry, and the kit does the rest: parsing and printing sentences, the engine, the recording of a run, the solver, the plain-English explanation, the spec book and the replay bar.

Take the two vocabulary files side by side. `apps/midnight-ward/src/vocab.ts` (176 lines) registers conditions such as `the girl is near`, `the bell is near`, `a lit candle is near`, `it is dark`, `salt is adjacent` and `the clock strikes {n}`, actions such as `move toward the girl`, `stay still`, `snuff the candle` and `walk back to bed`, and one property: no ghost on the girl's tile. `apps/scare-cue/src/vocab.ts` (79 lines) registers `a visitor is near`, `a visitor is adjacent`, `the fog is on` and `the exit light is off`, the actions `trigger`, `stay still`, `spray fog`, `stop the fog`, `turn off` and `stay on`, and two prohibitions, `trigger` and `be on`, which `specs/safety.md` turns into the safety rules S1 and S2. Everything else that Scare Cue shows (the spec book, the replay bar, the recording, the explanation) is the same code Midnight Ward runs. Scare Cue adds a level (a 9 by 7 house), a composer, CCTV drawing and the wording of a report. It contains no rule evaluation and no search, and a test scans the source to keep it that way.

The solver is where this pays off. Midnight Ward asks it "which setups survive?" by trying every setup. Scare Cue asks it "can any visitor path break a safety rule?" over 4,008,562 paths. It does not walk the paths one by one: paths that reach the same state at the same bell are merged and counted, so the work depends on the number of states.

## Run it

Needs Node 20.11 or newer and pnpm 12.

```
pnpm install
pnpm build     # type-checks every package and builds both apps and the MCP server
pnpm test      # Vitest and fast-check, all packages
pnpm verify    # runs the solver on every level of both apps and prints a table
pnpm screenshots   # after pnpm build: Playwright screenshots and fit checks at three window sizes
node scripts/editor-check.mjs   # builds the game, draws a night in Chromium, watches the count, shares it and opens the link
node scripts/audio-preview.mjs   # renders the game's sound offline, writes WAV to out/audio-preview/, measures peak and RMS
node scripts/build-power.mjs     # after pnpm build: refreshes the server and the grammar skill inside powers/haunt-kit
```

```
pnpm --filter midnight-ward dev      # the game on a local dev server
pnpm --filter scare-cue dev          # the tool on a local dev server
pnpm --filter spec-lint dev          # the linter's page on a local dev server
node scripts/spec-lint-report.mjs    # rewrites the generated part of docs/spec-lint-report.md
pnpm --filter scare-cue preview      # serve a built app (build it first)
```

Midnight Ward's sound is made in the browser with Web Audio and loads no audio file: a mixer with three buses and a generated reverb, quiet ambience with rare off-screen events, an original music-box motif in D minor that resolves to D major at dawn, and layered effects for the bells, cards, items, ghosts and lines. There is a Sound and a Music toggle. Nobody can listen to a pull request, so `node scripts/audio-preview.mjs` renders seven clips offline in Chromium, prints the peak and RMS of each in dBFS, and fails when a peak is above -1 dBFS or a level leaves its target. The measured table is in `.kiro/specs/sound-pass/tasks.md`.

The three apps build to a static site with relative URLs, so they work under any path, such as `/haunt-kit/scare-cue/`. Mouse, touch and keyboard work down to a 375 px phone, and `prefers-reduced-motion` turns off every animation.

## Layout

```
packages/haunt-kit/       the skeleton: grammar, registry, world, engine, trace, solver, spec book and replay bar (src/ui)
packages/haunt-kit-mcp/   MCP server: solve_level, explain_failure and lint_spec, over stdio
powers/haunt-kit/         the kit as an installable Kiro power (plugin.json, mcp.json, skills, the server as one file)
apps/midnight-ward/       the game; character specs in specs/
apps/scare-cue/           the tool; prop and safety specs in specs/
apps/spec-lint/           the linter for requirements.md: reader, vocabulary, command line (cli.mjs) and page
scripts/                  pnpm verify, and the script that assembles the Pages site
.kiro/                    steering, specs, hooks, the level-designer agent and the MCP registration
docs/kiro-notes.md        what was tried with the custom agent, the power and the hooks, and what happened
reference/prototype/      a design reference written before the build; nothing imports it
```

## Deploy

`.github/workflows/pages.yml` runs on every push to `main`: `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm verify`, `pnpm build`, then it assembles one site (`/midnight-ward/`, `/scare-cue/`, `/spec-lint/` and an index page) and publishes it with GitHub Pages. The repository needs Settings, Pages, Source: GitHub Actions.

## How we used Kiro

- **Specs.** Every part was written as a spec first: `.kiro/specs/` holds 21 specs (`rule-engine`, `solver`, `spec-book-ui`, `midnight-ward`, `scare-cue`, `mcp-server`, `hooks`, `deploy`, `spec-lint` (the third app), `ui-polish` (a layout pass found by playtesting the live site), `art-pass`, `sound-pass`, `first-night`, `ui-craft`, `object-ui`, `night-five` (Night V and a challenge for every night), `level-editor` (Draw a night: the room, the live count, Play it and Share), `rule-forge` (blank cards written in ink), `parchment`, `parchment-everywhere` and `full-game` (Nights II and III, the seals, the hint, the diary and the ending, the custom agent and the power; its ids start with `S` like the solver's, so its test names read `S1.4 - ...` with no colon)). Each has EARS requirements with ids, a design and a task list. Each task is one commit named `spec(task N.N): ...`, made after the tests and the build passed. Work done by chatting is committed as `vibe: ...`. You can count both: `git log --oneline | grep -c 'spec(task'` and `git log --oneline | grep -c 'vibe:'`.
- **Steering.** `.kiro/steering/` holds the product, the tech choices, the repository structure, the look of the game and the grammar of the character specs. They keep the engine pure and deterministic, keep game words out of the kit, and say that a repair may change a level's layout but never its rules.
- **Property tests.** Vitest with fast-check. Each requirement id is the start of at least one test name (`C3.9: ...`), and a coverage test per spec fails when an id has no test or no task. Property tests check that printing and parsing a rule round-trip, that the solver's counts equal a brute-force enumeration, that any sequence of replay actions keeps the cursor in range, and that no arguments make an MCP tool throw.
- **MCP.** `packages/haunt-kit-mcp` is a stdio server with three tools. `lint_spec` lints a Kiro `requirements.md` (a path or the text) with the same code as the command line. `solve_level` runs the solver on a level (how many setups survive, or whether a house is safe). `explain_failure` replays the shortest failing trace, optionally with rules inserted, and explains it in plain English with line numbers. The tools call the kit and the apps; none reimplements engine logic. `.kiro/settings/mcp.json` registers it as `haunt-kit` through `scripts/mcp-live.mjs`, which loads the sources on every call, so an edited level is solved as edited with no build (`dist/server.js` is the same server built into one file, as the power ships it).
- **Hooks.** `.kiro/hooks/` has four. `spec-lint-on-save` lints a `requirements.md` when it is saved and reports each finding with its line number. `engine-tests` runs `pnpm test` after a task, and `engine-tests-on-save` runs the kit's tests when a kit file is saved. `verify-and-repair` is the loop: when a level or prop spec is saved, an agent calls `solve_level`, and if the solve count or the safety result changed it calls `explain_failure`, repairs only the level layout (walls, start positions, item counts), and calls `solve_level` again to confirm.
- **A custom agent.** `.kiro/agents/level-designer.json` is a Kiro CLI agent (current V3 schema) that designs and tunes Midnight Ward levels. Its prompt holds the level rules and the target difficulty (under 15% of setups survive, at least 2, the empty board loses; Night V under 10% and 3 or 4 fewest pieces; a challenge harder than its night). Its tools are read, write, shell and the two haunt-kit MCP tools. Its permissions let it write only `apps/midnight-ward/src/levels*`, `content.ts` and `specs/`, deny `packages/`, and let the shell run only `pnpm verify`, the midnight-ward tests, `git status` and `git diff`, one plain command per call. Its resources are `ghost-grammar.md` and the levels file. Start it with `kiro-cli chat --agent-engine v3 --agent level-designer`: on the default engine of the CLI tried here an agent with a `permissions` block is not found. `kiro-cli agent validate` accepts it, and accepted a nonsense file too, so a test checks the file instead. In a second run the agent redesigned Night II to remove a two-piece shortcut: before the agent redesigned it, 111 of 1,599 setups survived and the fewest pieces were 2; now 10 of 1,599 survive and the fewest are 3 (`docs/kiro-notes.md`, finding 3).
- **A power.** `powers/haunt-kit/` packages the kit for any Kiro user, in the Agent Plugins format the docs recommend for new powers: `plugin.json` with the keywords EARS, ghost, haunted house and spec order, an `mcp.json` that starts the bundled MCP server, a `ghost-grammar` skill (the steering file) and a `check-a-spec` skill (write a rule, solve, read the explanation, repair the order). Install: Powers panel, Add Custom Power, Import power from a folder, or `kiro-cli powers install powers/haunt-kit`. It was installed that way and used from an empty folder, where it answered 111 of 1,599 for Night II as it was before the agent redesigned it (the rebuilt server gives 10 of 1,599). Its README has the steps.
- **What we learned.** `docs/kiro-notes.md` is a factual record of the agent, the power and the hooks, with what was not tried. Finding 4 is a run of the agent on Night V and its challenge: it checked every target with `solve_level` and `pnpm verify`, changed nothing, and said what it could not enumerate. Another finding: the file-save hook runs when the agent saves a spec with its write tool, and not when a shell command changes the file, so `pnpm verify` stays the check for everything else.

## Design reference

`reference/prototype/` holds a playable prototype made at the start of the submission period to settle the rules, levels and look. The build does not import it. Kiro implemented the packages and apps from the specs in `.kiro/specs/`.

## License

MIT
