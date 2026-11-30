# Requirements Document: level-editor

## Introduction

Midnight Ward has six nights and their challenges, all drawn by hand and tuned with the solver. This spec lets the player do the same: a screen called **Draw a night** where they draw a room, choose its ghosts, items and cards, and watch the kit's solver say how hard the night is while they draw. They can play the night they drew, and share it as a link.

It builds on `full-game`, `night-five`, `ui-craft`, `solver` and `rule-engine`. It does not change the rule engine, the kit, the vocabulary or the meaning of any word. A drawn night is a `LevelDef` like the others, built from the rows of a map and from spec text that already exists in the nights, so the play screen, the spec book, the replay, the explanation, the hints and the seals work on it as they are. The counts come from the kit's solver (`boardChoices`, `listSolutions`, `findSolutions`) through the glue that `solve.ts` and `pieces.ts` already hold. The app gains no search code.

Terms:

- **Drawing**: what the editor holds: the rows of the map, the spec template of each ghost kind and of the girl, the items, and the cards.
- **Template**: one character spec taken from the existing nights, such as `Two minds and a rewrite` (the wisp of Night IV). A template belongs to one kind (the girl, a wisp, a shade, a snuffer). Ghosts of one kind share one template, as the wisps of Night I share one spec, and each ghost gets its own copy of the lines.
- **Card set**: the cards of the existing nights, each listed once, in a fixed order. A drawing holds a list of them (the same card may be listed twice, as in Night I).
- **Share code**: the compact, versioned text that holds a drawing, such as `v1.Zm9v...`.
- **Setups**: every way to place the items and insert the cards of a drawn night, as `solveLevel` counts them.
- **Cap**: the most setups the editor will run the solver on (`SETUP_CAP`). Above it the editor says `too many setups to count` and runs nothing.
- **Targets**: the difficulty targets of the `level-designer` agent: the empty board loses, at least 2 setups survive, under 15% survive, every card is used by a surviving setup.
- **Fewest pieces**, **seal**, **hint**, **folio** are as in `full-game`.

Requirement ids (`E1.1`, `E1.2`, ...) are used as test-name prefixes, for example `E3.2: the count is the solver's`. Every number in a test or in a document comes from a solver run of the same session.

## Requirements

### Requirement 1: What can be drawn

**User Story:** As a player who has finished the nights, I want to build a room of my own from the pieces I know, so that I can see what the solver makes of it.

#### Acceptance Criteria

- **E1.1** THE room SHALL be 9 tiles wide and 7, 8 or 9 tiles tall, the size of the existing nights, with a wall on the whole border. The player SHALL be able to make it one row taller or shorter.
- **E1.2** THE player SHALL be able to place on the interior walls (which may leave gaps), floor, exactly one bed (the girl), at most one window, at most two lit candles, and at most three ghosts, each a wisp, a shade or a snuffer. Placing a piece on a tile SHALL replace what was there, and placing the bed SHALL move it.
- **E1.3** EACH kind of ghost on the board, and the girl, SHALL have a template chosen from the list for its kind. The list SHALL be the specs of the existing nights: every line of every template SHALL be a line of a night's spec file or of a challenge's spec. THE girl has two (`Sleeps`, `Leaves for the window at bell 3`), the wisp four, the shade two, the snuffer two. A ghost kind with no ghost on the board SHALL show no template.
- **E1.4** THE player SHALL choose how many bells, salt and candles they will get, three in all at most, each type at most three.
- **E1.5** THE player SHALL choose which cards they will get from the card set, at most three in all, and the same card MAY be chosen more than once. Every card of every built-in night and challenge SHALL be in the card set.
- **E1.6** A drawing SHALL become a `LevelDef` whose spec text is made of its templates only, so that it uses only words that `vocab.ts` registers and the parser accepts every line. A drawing is complete when it has one bed and at least one ghost, and, when the girl's template leaves for the window, a window. A drawing that is not complete SHALL say what is missing, in a sentence.
- **E1.7** EVERY built-in night and every challenge SHALL be expressible as a drawing: `drawingOfLevel` SHALL give a drawing whose level has the same rows, items and cards (in the same order) and the same spec rules, and the solver SHALL return the same counts and the same fewest pieces for it.

### Requirement 2: The share code

**User Story:** As a player, I want to send a night to a friend as a link, so that they can play what I drew.

#### Acceptance Criteria

- **E2.1** THE share code SHALL be compact: at most 40 characters for any drawing, in the URL-safe alphabet (letters, digits, `-`, `_`) after a prefix.
- **E2.2** THE code SHALL start with its version, `v1.`. A code of another version SHALL be rejected with a reason that names the version.
- **E2.3** `decodeDrawing(encodeDrawing(d))` SHALL equal `d` for every complete drawing (property test with fast-check), and every drawing SHALL have exactly one code.
- **E2.4** DECODING SHALL validate: a code that is the wrong length, has a character outside the alphabet, fails its check byte, names a template or card that does not exist, has padding that is not zero, or holds a drawing that is not complete or breaks a limit of E1 SHALL be rejected with a short reason. Decoding never throws, whatever the string.
- **E2.5** EVERY built-in night, encoded and decoded, SHALL play identically: the same outcome for the setups of the solver, the same `n of m`, the same fewest pieces.
- **E2.6** THE link to play a drawn night SHALL be `#/drawn/<code>` and the link to open it in the editor `#/draw/<code>`. A hash with a code that does not decode SHALL show a gentle note (a sentence that says the link could not be read, and one way on), never an error screen and never a blank page.
- **E2.7** A drawn night that is over the cap SHALL NOT be played from a link: the note says that it has too many setups for the ward to check, and offers to open it in the editor.

### Requirement 3: The solver beside the room

**User Story:** As a player drawing a night, I want to see at once how hard it is, so that I can tune it as the level designer does.

#### Acceptance Criteria

- **E3.1** THE editor SHALL run the solver after every change of the drawing, 250 ms after the last change (debounced), and SHALL show that a count is on its way while it waits. A change that comes before the 250 ms are over SHALL cancel the run.
- **E3.2** THE count SHALL read `12 of 2,145 setups survive` (`1 of 29 setups survives`, `No setup of 29 survives`), with the figures in monospace, and it SHALL be the number `solveLevel` returns for the drawn level.
- **E3.3** THE editor SHALL not run the solver when the setups are over `SETUP_CAP`. IT SHALL count them without building a world, and show `too many setups to count` with a sentence on how to bring them under (take a piece away).
- **E3.4** THE fewest pieces SHALL show as piece icons with the name `fewest pieces: N`, from `levelSetups`.
- **E3.5** THE verdict SHALL list the four targets. A target that holds SHALL show as an ink tick and its name (`The empty board loses`, `At least 2 setups survive`, `Under 15% survive`, `Every card is used`). A target that is missed SHALL show as a sentence that names the number (`Only 1 setup survives, it should be at least 2.`). A line over them SHALL say how many targets hold. The tick SHALL be a picture with a text for assistive technology, and a target SHALL never rely on colour alone.
- **E3.6** FOR the nights and challenges of the game the targets SHALL be the ones `pnpm verify` and the agent's prompt state: the same limit (15%) and the same minimum (2). A test SHALL read both and compare.
- **E3.7** WHEN the drawing is not complete, THE panel SHALL say what is missing and run no solver. WHEN it is complete and counted, `Play it` SHALL be enabled. In every other case it SHALL be disabled.
- **E3.8** THE analysis of every built-in night, drawn and analysed, SHALL show the same `n of m` and the same fewest pieces as `pnpm verify`.
- **E3.9** THE analysis SHALL stay within the time budget: a drawing at the cap SHALL be analysed in under one second on the machine that runs the tests, and a level that was analysed SHALL leave one entry in the cache of `levelSetups` (the old one is forgotten).

### Requirement 4: Playing and sharing

**User Story:** As a player, I want to play my night in the real game and send it on.

#### Acceptance Criteria

- **E4.1** `Play it` SHALL open `#/drawn/<code>` in the normal play screen: the spec book, the replay, the explanation, the hints and the seals work as on any night.
- **E4.2** THE play screen of a drawn night SHALL carry the folio `Drawn by a player` in its heading, with a line under it that says someone drew the night and a line about its ghosts, and no diary page, coach or guide.
- **E4.3** A DRAWN night SHALL keep nothing: it is not cleared, earns no stored seal, marks no hint, and is not in `LEVELS`, `CHALLENGES` or the level select.
- **E4.4** THE back link of a drawn night SHALL return to the drawing (`#/draw/<code>`), and its dawn SHALL offer `Back to the drawing`.
- **E4.5** `Share` SHALL show the link (`#/drawn/<code>` on the address of the page) in a field that can be selected, copy it when the browser allows, and say so in one whisper. THE address bar SHALL then hold `#/draw/<code>`, so that a reload keeps the drawing.
- **E4.6** A SHARED link SHALL open straight into play, with no step in between.

### Requirement 5: Where it is

**User Story:** As a player who has finished the game, I want to find the editor from the places I would look.

#### Acceptance Criteria

- **E5.1** THE level select SHALL have an ink link `Draw a night` after the pages of the nights.
- **E5.2** THE ending SHALL have the same link.
- **E5.3** THE six pages of the level select and the ending SHALL stay inside the window at 1280x720 and 1920x1080, and fit one column at 375 px.
- **E5.4** THE route `#/draw` SHALL open the editor on a room with nothing in it but the walls, and `#/draw/<code>` the editor with that drawing.

### Requirement 6: The Interface rules

**User Story:** As a player, I want the editor to look like the rest of the game.

#### Acceptance Criteria

- **E6.1** THE screen SHALL follow the Interface rules of `game-feel.md`: the one primary object is `Play it`; `Share`, `Clear the room` and the room size controls are ink, with no bordered box; every label is in the serif and only figures are in monospace; no `key: value` label; no caption word beside an icon that says it.
- **E6.2** EVERY icon-only control SHALL be drawn in `screens/glyphs.ts` with the one line weight, have an accessible name and a `data-tip` caption, and use a target of at least 36 px (44 px for touch).
- **E6.3** AT 375 px the page SHALL fit one column, the drawing tools SHALL be in the sticky dock, and the room SHALL scroll inside its own box when it is wider than the window. AT 1280x720 and 1920x1080 the editor SHALL show the room, the dock, the count and the verdict without scrolling the page.
- **E6.4** THE editor SHALL be usable with the keyboard alone: the room is one tab stop with the arrow keys moving over its tiles, `Enter` or `Space` places the chosen tool, the tools are buttons in reading order, and the focus ring is the amber ring. A tile announces its column, row and content.
- **E6.5** UNDER `prefers-reduced-motion` nothing in the editor SHALL move.
- **E6.6** A note about the run (count updated, link copied) SHALL reach assistive technology through a polite live region.

### Requirement 7: Evidence

**User Story:** As a judge who only watches the video, I want to see the editor work.

#### Acceptance Criteria

- **E7.1** A Playwright check (`scripts/editor-check.mjs`) SHALL draw a small night in the browser, see the count change, share it and open the link, and fail on a console error.
- **E7.2** THE screenshots script SHALL save the editor at 1280x720 and 375x812 with a verdict, and a shared night in play, and check their fit.
- **E7.3** THE README section that lists what the project contains SHALL name the editor, and every number in it SHALL come from a run of the same session.
- **E7.4** `docs/kiro-notes.md` SHALL gain a section only if something about Kiro was learned.
- **E7.5** `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` SHALL pass, the tests that existed SHALL pass unchanged, and `pnpm verify` SHALL print the same numbers for the existing levels.
