# Requirements Document: night-five

## Introduction

Midnight Ward has five nights and an ending. This spec adds a sixth night and a second life for every night. **Night V, "The whole spec"**, comes after Night IV and before the ending: one room in which order, a boundary, a side effect, a contradiction and a self-rewrite all matter at once, for the last night before the girl is discharged at dawn. Every night from the Prologue to Night V also gets a **challenge**: the same room with one constraint that forces a deeper read, unlocked once the night is survived.

It builds on `full-game`, `first-night`, `ui-craft`, `solver` and `rule-engine`. It does not change the rule engine, the kit or the semantics of any word. It uses the vocabulary of `vocab.ts` as it is. Nothing under `packages/haunt-kit` changes. The levels, specs and words live where the other nights live (`levels.ts`, `specs/`, `content.ts`), and the challenges are data in `levels-challenges.ts`, so that the `level-designer` agent may edit them.

Terms:

- **Night V**: the level `night5`, named `Night V`, the idea `The whole spec`.
- **Challenge**: a level variant of a night, with its own id (`night1-challenge`), its own solver numbers and its own seals. Its `challenge` field names the night it varies, a short title and one sentence that says the constraint.
- **Base night**: the night a challenge varies.
- **Piece**, **seal**, **fewest pieces**, **surviving setup**, **hint**, **journal page** and **ending** are as in `full-game`.
- **Survival rate**: surviving setups divided by all setups, as `solveLevel` counts them.
- **Harder**: a challenge is harder than its base night when its fewest pieces are more, or when its survival rate and its number of surviving setups are both lower.

Requirement ids (`N1.1`, `N1.2`, ...) are used as test-name prefixes, for example `N1.2: the empty board loses`. Every number in a test or in a document comes from a solver run in the same session.

## Requirements

### Requirement 1: Night V is tuned with the solver

**User Story:** As a player who has finished Night IV, I want a last night that uses everything I have learned, so that finishing the game feels earned.

#### Acceptance Criteria

- **N1.1** THE level list SHALL be, in this order: Prologue, Night I, Night II, Night III, Night IV, Night V, and `LEVELS` SHALL hold no challenge.
- **N1.2** NIGHT V SHALL have two or three ghosts, one item and cards, a spec file `specs/night-5.md` that the parser accepts, and no word that `vocab.ts` does not register.
- **N1.3** FEWER than 10% of all setups of Night V SHALL survive, at least 2 SHALL survive, and the empty board SHALL lose.
- **N1.4** THE fewest pieces of Night V SHALL be 3 or 4, from `levelSetups`, and no source or test file SHALL state a count that the solver did not return.
- **N1.5** EVERY card of Night V SHALL be used by at least one surviving setup, and SHALL be placeable where it never fires.
- **N1.6** EVERY surviving setup with the fewest pieces SHALL contain each of its cards at the line the idea needs (above the first line of the spec it is written for), and no surviving setup SHALL freeze a ghost for the whole night without using the idea of that ghost's spec.
- **N1.7** NIGHT V SHALL need at least three of the earlier ideas together. WHEN an idea is taken out of the level (the boundary of the shade moved by one bell, the rewrite removed), THE solver SHALL show that the night changed: the fewest pieces fall, or the surviving setups grow.
- **N1.8** `pnpm verify` SHALL print the rows of Night V (`solutions` and `fewest pieces`) and SHALL fail when Night V is outside N1.3 or N1.4 or when a card is unused, and every row it printed for the earlier levels and for Scare Cue SHALL stay the same.
- **N1.9** IF a condition or an action is missing for the night, THEN it SHALL be added to the app's `vocab.ts` with tests and to `ghost-grammar.md`, and `packages/haunt-kit` SHALL gain no Midnight Ward word. Night V as designed needs none.

### Requirement 2: Night V in the game

**User Story:** As a player, I want the last night to have a place in the game like every other night, so that it does not feel bolted on.

#### Acceptance Criteria

- **N2.1** NIGHT V SHALL have a numeral, a concept (`The whole spec`), a lesson line, a diary page of two or three lines about the last night before she is discharged at dawn, and an ink drawing on its page of the level select.
- **N2.2** NIGHT V SHALL have the hint of the other nights: `Ask the ghost` gives up to three hints built from the solver, the third pointing at a piece of a surviving setup. NO hint text SHALL be written for Night V.
- **N2.3** NIGHT V SHALL earn the three seals Survive, Lean and Clean spec, with the fewest pieces from the solver, shown on its page of the level select and on its dawn screen.
- **N2.4** WHEN Night IV is won, THE dawn screen SHALL offer `Go to Night V`. WHEN Night V is won, THE dawn screen SHALL offer `Read the last page`.
- **N2.5** THE ending SHALL be reachable once Night V has been cleared, SHALL list six ideas with the seals of each night, and its sixth idea SHALL say how the last night combines the others.
- **N2.6** THE level select SHALL show six pages with none locked, and every page SHALL stay inside the window at 1280x720 and 1920x1080 and fit one column at 375 px.
- **N2.7** THE Prologue SHALL still be won by the new-player script in 8 clicks from the title.
- **N2.8** THE kit's MCP tools `solve_level` and `explain_failure` SHALL know `night5` and every challenge id, and their descriptions SHALL list them.

### Requirement 3: A challenge for every night

**User Story:** As a player who has survived a night, I want the same room with one rule changed, so that I have to read its specs again more closely.

#### Acceptance Criteria

- **N3.1** THERE SHALL be one challenge for each of the Prologue and Nights I to V, six in all, each a `LevelDef` in `levels-challenges.ts` with the field `challenge: { of, title, rule }` and an id of the form `<night id>-challenge`.
- **N3.2** EACH challenge SHALL be the room of its base night with one constraint: a ghost more or nearer, one more line already in a ghost's spec, or a card more for it. IT SHALL use only the words of `vocab.ts`, and its map SHALL differ from its base night only where the constraint is.
- **N3.3** EACH challenge SHALL be tuned with the solver: at least 1 setup survives, the empty board loses, and the challenge is harder than its base night.
- **N3.4** `pnpm verify` SHALL print the rows of every challenge (`solutions` and `fewest pieces`, named `Night I challenge`) and SHALL fail when a challenge has no solution, when its empty board does not lose, or when it is not harder than its base night.
- **N3.5** A CHALLENGE SHALL be played on the same screen as a night, with its seals, its hint, its replay and its dawn, and SHALL have no diary page, no coach and no guide.
- **N3.6** ITS heading SHALL name the night and the challenge title, the line under the heading SHALL say the constraint, and WHEN it is won THE dawn screen SHALL offer `Back to the nights`.

### Requirement 4: The challenge seal and its progress

**User Story:** As a player, I want to see which challenges I may try and which I have beaten, so that I know what is left.

#### Acceptance Criteria

- **N4.1** A CHALLENGE SHALL be locked until its base night is cleared. WHEN a locked challenge is opened by its address, THE game SHALL show the level select.
- **N4.2** THE level select SHALL show a small challenge seal on the page of every night: a picture with no caption word, a target of at least 36 px (44 px on touch), the amber focus ring, and a state that does not rely on colour alone (locked: a dashed outline with a lock stroke, open: an outline, beaten: lit wax with the mark).
- **N4.3** EACH challenge seal SHALL have an accessible name (`Challenge, locked until Night I is survived`, `Challenge, not yet beaten`, `Challenge seal, earned`) and a caption on hover and focus in the `data-tip` of the other icons.
- **N4.4** AN open or beaten challenge seal SHALL be a link to the challenge. A locked one SHALL not be a link and SHALL still take the focus so that its caption is read.
- **N4.5** THE game SHALL keep, in `localStorage` through `src/storage.ts`, which challenges are beaten. A challenge beaten stays beaten. A missing or failing `localStorage` SHALL NOT break the game.
- **N4.6** THE seals a challenge earns (Survive, Lean, Clean spec) SHALL be kept under its own id and SHALL NOT change the seals of its base night.
- **N4.7** WHEN a challenge is won, THE challenge SHALL NOT count as the night cleared for `Continue`, the ending or the next night.
- **N4.8** THE challenge seals SHALL follow the Interface rules of `game-feel.md`: no `key: value` label, no caption word beside an icon that says it, an icon drawn in `screens/glyphs.ts` with the one line weight, and a test that reads the visible text of the level select.

### Requirement 5: The custom agent is run for real

**User Story:** As a judge of a Kiro contest, I want to see the level-designer agent used on this work, so that I can see what it found.

#### Acceptance Criteria

- **N5.1** THE agent `level-designer` SHALL be run with `kiro-cli chat --agent-engine v3 --agent level-designer --no-interactive --trust-all-tools` on Night V or on a challenge against the targets of N1.3 to N1.5 or N3.3, and `docs/kiro-notes.md` SHALL record as Finding 4 what it was asked, what it found or changed, and the numbers it returned, with no local path.
- **N5.2** IF the agent cannot run in the environment, THEN the notes SHALL say so and the targets SHALL be checked with `pnpm verify`.
- **N5.3** THE agent's prompt and tool list SHALL name the new levels, its permissions SHALL still allow writes only to `levels*`, `content.ts` and `specs/`, and a test SHALL check the agent file against the new level ids.

### Requirement 6: Evidence

**User Story:** As a judge who only watches the video, I want to see the last night, the challenges and the ending, so that they count.

#### Acceptance Criteria

- **N6.1** THE screenshots script SHALL take Night V in planning, Night V at dawn, the level select with the challenge seals, one challenge, and the ending, and the fit checks at 1280x720, 1920x1080 and 375 px SHALL pass for the new screens.
- **N6.2** THE README section that lists what the project contains SHALL name Night V, the six challenges and the agent run, and every number in it SHALL come from `pnpm verify` or a test run of the same session.
- **N6.3** THE devlog or the notes SHALL say what could be improved.
- **N6.4** `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` SHALL pass.
