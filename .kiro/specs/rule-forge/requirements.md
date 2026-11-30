# Requirements Document: rule-forge

## Introduction

Midnight Ward's cards are printed. This spec lets the player write a line of their own: a **blank card**, whose condition and action the player composes from the words of the night's vocabulary, shown as a card being inked: `IF [the bell is near], THEN THE ghost SHALL [stay still].` Each bracketed choice is a word in the card that can be tapped. The solver enumerates what a blank card could say, so a night with a blank card has a count like any other, and the explanation, the hints, the replay and the marks for lines that never fired or are shadowed work for a written line exactly as for a printed one.

It builds on `full-game`, `night-five`, `level-editor`, `first-night`, `ui-craft`, `solver` and `rule-engine`. The kit gains what is not about ghosts (which words a blank card may offer, how the solver lists its rules, a flag on a line that the player wrote). The app adds levels, rendering and wording. No word of the vocabulary changes, and no meaning of any word.

Terms:

- **Blank card**: a card with no printed rule. It offers a short list of conditions (a condition whose phrase has `{n}` also lists the numbers it offers) and a short list of actions, all registered in the night's registry, and always reads in the `IF ... THEN` form.
- **Offer** (`BlankSpec`): what one blank card offers. Its **choices** are every condition (with each of its numbers) paired with every action, and its **rules** are those choices as kit rules.
- **Written line**: the rule on a blank card once it is in a spec. Its origin is `card`, and it carries the flag `written`.
- **Ink level**: a night or a challenge with one printed card left blank (`night5-ink`, `night4-challenge-ink`). It is a level of its own, with its own numbers, and is not in `LEVELS` or `CHALLENGES`.
- **Player's ink**: the colour and slant in which a written line is set, `#27407a` on parchment, italic.
- **Setup**: every way to place the items, insert the cards and write the blank cards, as `solveLevel` counts them. A blank card left out is one setup, not one for each rule it could have held.
- **Fewest pieces**, **seal**, **hint**, **folio**, **share code** and **cap** are as in `full-game` and `level-editor`.

Requirement ids (`W1.1`, `W1.2`, ...) are used as test-name prefixes, for example `W2.2: the count is the brute force`. Every number in a test or in a document comes from a solver run in the same session.

## Requirements

### Requirement 1: The kit offers words, not ghosts

**User Story:** As a developer who builds on the kit, I want a blank card that can only say what my registry can print and parse, so that a player's line is always a line of my spec language.

#### Acceptance Criteria

- **W1.1** THE kit SHALL export `BlankSpec`, `checkBlank`, `blankChoices`, `blankRules`, `ruleOfChoice` and `choiceOfRule` from `packages/haunt-kit`, and `checkBlank` SHALL reject an offer that names a condition or an action the registry does not hold, a number for a phrase with no `{n}`, a phrase with `{n}` and no numbers, an empty list, a repeated word, and more than `MAX_BLANK_CHOICES` (24) choices.
- **W1.2** `blankChoices` SHALL list every condition (with each of its numbers, in the order given) paired with every action, in a fixed order, and `blankRules` SHALL turn each into the `IF` form that `validateRule` accepts.
- **W1.3** EVERY rule that a blank card can hold SHALL print and parse back to itself: for the registries of Midnight Ward and of Scare Cue, and for random offers (property test), `parseSentence(printRule(actor, rule))` SHALL give the same rule.
- **W1.4** THE kit files of this feature SHALL contain no word of a game and SHALL import only from the grammar and the registry.

### Requirement 2: The solver enumerates a blank card

**User Story:** As a level designer, I want the counts of a night with a blank card to be the solver's, so that I can tune it like any other night.

#### Acceptance Criteria

- **W2.1** `boardChoices` SHALL take `blanks`, one list of rules per blank card, and SHALL number the blank cards after the printed ones. A blank card SHALL be left out, or inserted once at any line of any actor with any of its rules, and a choice that inserts it SHALL carry `written`, the index of the rule. A blank card left out SHALL be one choice.
- **W2.2** THE count of `findSolutions` with a blank card SHALL equal a brute force that is written without `boardChoices`: for every rule of the card, every tile and every line, build the world, run it and count. This SHALL hold on a small toy level of the kit and on a level of Midnight Ward.
- **W2.3** THE line that a blank card makes SHALL have origin `card` and the flag `written`. `cloneWorld` and every frame of a recording SHALL keep the flag, and the lines of a printed card and of the spec SHALL not have it.
- **W2.4** `levelSetups` SHALL return, for a level with a blank card, every surviving setup with the rule written on the card, and the fewest pieces SHALL count a used blank card as one piece. A plan made from a setup (`planOfSetup`) SHALL win.
- **W2.5** A level with no blank card SHALL be unchanged: the same choices in the same order, the same counts, the same setups, and no `written` key on any of them.

### Requirement 3: Levels with a blank card

**User Story:** As a player who has survived a night, I want to meet it again with one card blank, so that I have to decide what the line says as well as where it goes.

#### Acceptance Criteria

- **W3.1** THERE SHALL be two ink levels in `levels-ink.ts`: `night5-ink` (`Night V in ink`) and `night4-challenge-ink` (`Night IV challenge in ink`). Each SHALL be its base with one printed card replaced by a blank one, SHALL carry `ink: true` and the field `challenge: { of, title, rule }`, and SHALL differ from its base only in its cards, its `blanks` and its names.
- **W3.2** EACH offer SHALL hold only phrases that `vocab.ts` registers, at most 8 rules, and one condition that takes a number (`the clock has struck n`) in at least one ink level. `LEVELS` and `CHALLENGES` SHALL hold no blank card and keep their lists.
- **W3.3** EACH ink level SHALL be tuned with the solver: at least 2 setups survive, the empty board loses, the printed card that the blank one replaced is among the surviving lines, at least one other written line survives, and at least one offered line survives in no setup (a line that cannot work here).
- **W3.4** `pnpm verify` SHALL print two rows for each ink level (`solutions` and `fewest pieces`, the second naming how many written lines survive of how many are offered), SHALL fail for an ink level with no solution, a won empty board, no surviving written line or all of them, and every row it printed before SHALL stay the same.
- **W3.5** THE new rows SHALL cost little: every ink level SHALL be solved in under 400 ms (the best of three runs, about 150 ms on an idle laptop), and `pnpm verify` SHALL still finish in under 3 seconds.

### Requirement 4: Writing a card

**User Story:** As a player, I want to write the line in the card itself by tapping its words, so that it feels like inking a card and not like filling in a form.

#### Acceptance Criteria

- **W4.1** A blank card SHALL be in the tray with the others as a card that reads `IF the bell is near, THEN THE ghost SHALL stay still.`, in the player's ink, with each choosable phrase set apart as a word (an ink underline, no box, no `select`). Before the player writes anything the card says the first words of its offer.
- **W4.2** TAPPING a word SHALL open a small slip beside it that lists only the phrases the offer holds for that place (the conditions, or the actions), each as a word. Choosing one SHALL close the slip and rewrite the card. A condition whose phrase has `{n}` SHALL show a second small slip of numbers, the numbers of the offer, as small figures. `Escape` and a tap outside SHALL close a slip, and nothing SHALL be written by closing it.
- **W4.3** A QUILL control beside the card, named `Write the line`, SHALL open the same choices for a keyboard or a screen reader: the condition, the number and the action are reached in reading order, the focus returns to the control, and each word SHALL have an accessible name that says what it is (`Condition: the bell is near`).
- **W4.4** THE card SHALL be picked up, placed and taken out like any card (a tap and then a line, a drag, `×`), and writing a card that is already in a spec SHALL rewrite its line there at once, in the spec book and in the preview of the board.
- **W4.5** THE written line SHALL be shown in the spec book in the player's ink (the class `hk-written`, italic, `#27407a`) with the same marks as a printed card, and SHALL stay readable on every mark (`lit`, `false`, `shadowed`, `gold`, `ash`, `struck`).
- **W4.6** THE explanation (`explain`), the loss text, the replay and the marks for a line that never fired and for a shadowed line SHALL treat a written line as a printed card: a written line that never fires gives the `never fired` sentence and the ash mark and costs the Clean spec seal, and a shadowed one gives the mould mark and the sentence naming the line above.
- **W4.7** THE hint SHALL still point at a line: for any plan on an ink level, step 3 SHALL name a piece of the closest surviving setup, and for a blank card it SHALL give the words to write (`Write “IF a lit candle is near, THEN THE ghost SHALL stay still.” on the blank card and put it at line 1 of the snuffer.`) with a target on the card, and then on the line.
- **W4.8** THE first time a blank card appears, ONE guided step in the manner of `first-night` SHALL light the blank card, point at one of its words, say `Write the line yourself. Tap a word to change it.`, and wait for the player to tap a word. It SHALL dim at most 0.6, SHALL take no pointer event, SHALL not advance on a timer, SHALL be skippable with `I know how to play`, SHALL be remembered in `localStorage` (`mw.guide`, under the id `ink`), and SHALL come back with `Show tutorial`.
- **W4.9** THE card SHALL follow the Interface rules of `game-feel.md`: words in IM Fell English, no `key: value`, no uppercase eyebrow, no bordered box on a word, a target of at least 36 px (44 px for touch), the amber focus ring, a `data-tip` caption on the quill, motion off under `prefers-reduced-motion`, and at 375 px the slip SHALL stay inside the window.

### Requirement 5: Where the ink levels are

**User Story:** As a player, I want to find the nights written in ink where I look for challenges.

#### Acceptance Criteria

- **W5.1** AN ink level SHALL be locked until its base is survived (a night cleared, or a challenge beaten). WHEN a locked ink level is opened by its address, THE game SHALL show the level select.
- **W5.2** THE pages of Night IV and Night V in the level select SHALL show a small ink seal beside the challenge seal, a picture of a quill with no caption word, a target of at least 36 px (44 px on touch), the amber focus ring and three states that differ in shape (locked: dashed, with a lock stroke; open: an outline; beaten: lit wax), with the accessible names `Ink, locked until Night V is survived`, `Ink, not yet beaten` and `Ink seal, earned`, and a `data-tip` caption.
- **W5.3** AN open or beaten ink seal SHALL be a link to the ink level, and a locked one SHALL not be a link and SHALL take the focus.
- **W5.4** THE game SHALL keep which ink levels are beaten with the challenges (`mw.challenges`), keep the seals of an ink level under its own id, and not count it as its night cleared. A missing or failing `localStorage` SHALL NOT break the game.
- **W5.5** AN ink level SHALL be played on the screen of a night with its seals, hint, replay and dawn, SHALL have no diary page, coach or tutorial but the one step of W4.8, SHALL carry the heading of its night, a quill mark and the title, and its dawn SHALL offer `Back to the nights`.
- **W5.6** THE MCP tools `solve_level` and `explain_failure`, their descriptions and the agent file of `level-designer` SHALL know `night5-ink` and `night4-challenge-ink`, and `solve_level` SHALL report their counts.

### Requirement 6: Blank cards in the level editor

**User Story:** As a player who draws a night, I want to give it a blank card, and to send it on.

#### Acceptance Criteria

- **W6.1** A DRAWING SHALL hold at most 2 blank cards, each one of three offers (`BLANK_OFFERS`, each of at most 8 rules and all registered), and the editor SHALL show them with the cards: a small slip for each offer with a tally, and a limit that matches the cards' (three cards in all, printed and blank).
- **W6.2** THE level of a drawing SHALL carry its blank cards, and the count, the fewest pieces, the targets and the cap SHALL include them: `setupBudget` SHALL count the setups of a blank card without building a world, and a drawing over the cap SHALL say so as before.
- **W6.3** THE share code SHALL carry the blank cards: a drawing with none SHALL have the code it had (byte for byte, `v1.`), a drawing with some SHALL still be at most 40 characters, and `decodeDrawing(encodeDrawing(d))` SHALL equal `d` for every complete drawing (property test). A code that holds a blank offer that does not exist SHALL be rejected with a reason, and decoding SHALL never throw.
- **W6.4** EVERY built-in night and challenge SHALL still be expressible as a drawing with the same counts. The ink levels SHALL not be (their blank offers are not the editor's three), and `drawingOfLevel` SHALL return `null` for them.
- **W6.5** A DRAWN night with a blank card SHALL play on the play screen like an ink level: the tray, the slip, the guide step, the hint and the replay SHALL work, and nothing SHALL be kept in the progress.

### Requirement 7: Evidence

**User Story:** As a judge who only watches the video, I want to see a blank card being written and a written line save her.

#### Acceptance Criteria

- **W7.1** THE screenshots script SHALL take a blank card being written (the slip of words open) at 1280x720 and at 375x812, and a dawn after a written line fired, and the fit checks at 1280x720, 1920x1080 and 375 px SHALL pass for them and for every existing screen.
- **W7.2** THE README section that lists what the project contains SHALL name the blank card, the two ink levels, the kit's offer and the editor's blank cards, and every number in it SHALL come from `pnpm verify` or a test of the same session. The verify table of the README SHALL show the new rows.
- **W7.3** `docs/devlog.md` or the README SHALL say what could be improved.
- **W7.4** `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` SHALL pass, the tests that existed SHALL pass (only the lists that pin the rows of `pnpm verify` and the number of specs may gain the new entries), and `pnpm verify` SHALL print the same numbers for the existing levels.
