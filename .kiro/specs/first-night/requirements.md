# Requirements Document: first-night

## Introduction

A real first-time player opened the Prologue and did not know how to play. The board and the spec book are finished, but nothing on the screen says what the game is: there is no goal, no loop, no explanation of the right-hand pages, and "Pick up the salt" does not say that you tap the salt and then a tile, which tiles, or where the ghost will walk. The interior wall of the Prologue also reads as a table or a box. Judges are first-time players too, often with a minute to spare, so the first minute of the game has to teach by itself.

This spec adds a guided first night (the Prologue), a goal line on every night, a faint picture of where each ghost will walk, plainer affordances for what can be tapped and where, a hover that shows what "near" reaches, a wall that reads as a wall, and one extra first-visit step for Night I. It changes no level, no rule, no solve count and nothing in the engine or the solver. It builds on `full-game` (levels, seals, hint, coach) and `ui-craft` (the Interface rules in `game-feel.md`).

Terms:

- **Guide**: the guided first night, a short sequence of steps on the Prologue (and one step on Night I). It is separate from the older **coach** (`coach.ts`), which keeps its notes on Night I, II and III.
- **Step**: one thing the guide says. A step has a **spotlight** (one thing is lit and everything else dims a little), an **aim** (an ink arrow and a glow at the exact place to tap), a **sentence** on a slip of paper, and a **wait** for the player's action. A step never advances on a timer.
- **Footprints**: faint ink prints on the floor that show where a ghost will walk, computed by running the real engine (`runNight`) on the plan on the board.
- **Whisper**: a one-line gentle note shown after a tap that did nothing.
- **Sizes under test**: 1920x1080, 1280x720 and 375x812.

Requirement ids (`F1.1`, `F1.2`, ...) are scoped by this spec folder. Each id has at least one test whose name starts with it (`F2.3: ...`), except where a requirement says it is checked by a look at a screenshot.

## Requirements

### Requirement 1: The goal is always on the page

**User Story:** As a first-time player, I want to read what I must do before I touch anything, so that the board has a purpose.

#### Acceptance Criteria

- **F1.1** ON every night THE play screen SHALL show a goal line, `Keep her safe until the twelfth bell.`, in italic IM Fell English, with the bell track (the twelve bells) beside it, in the same row above the board. It SHALL stay visible while planning, during the replay and after the outcome.
- **F1.2** ON the Prologue and Night I THE line under the heading SHALL say the loop in two short sentences: `If a ghost reaches her, she is gone. Plan, ring midnight, watch, fix it and ring again.` The other nights keep their lesson line.
- **F1.3** THE goal line SHALL follow the Interface rules: serif, no monospace, no box, no uppercase label. It SHALL wrap under the bells on a narrow window instead of being cut off.
- **F1.4** THE fit checks SHALL pass at 1920x1080, 1280x720 and 375x812 with the goal line in place: no page scroll on desktop, the clock keeps the left and right edges of the board.

### Requirement 2: A guided first night

**User Story:** As a first-time player, I want to be shown what to tap, one thing at a time, so that I can play the Prologue without any other help.

#### Acceptance Criteria

- **F2.1** THE Prologue SHALL open with the guide when it has not been finished or skipped. THE steps SHALL come in this order, and each SHALL spotlight the thing named, say the sentence, and wait for the player's action:
  1. **spec** spotlights the wisp's spec page and says `This is the wisp's spec. Every bell, it does this line.` It waits for a tap on that page.
  2. **ring** spotlights `Ring midnight` and says `Ring midnight with nothing placed, and watch.` It waits for the ring.
  3. **lost** (after the night is lost) spotlights the loss note and `Try again`. It says that the note names the line that did it, and that you fix the plan and ring again. It waits for `Try again`.
  4. **salt** spotlights the salt tool and says `Salt blocks a ghost. Tap the salt.` It waits for the tap.
  5. **tile** spotlights the board and says `Now tap a glowing tile.` It waits for a tap on a tile.
  6. **again** spotlights `Ring midnight` and says `Ring midnight again.` It waits for the ring.
  7. **dawn** (after the night is won) spotlights the seals and says in one sentence what each of the three seals means, in the order they are drawn: `Dawn. The three seals, left to right: she lived to the dawn, you used the fewest pieces, and every line you added did something.` It aims at the way on (`Go to Night I`).
- **F2.2** THE guide SHALL NOT advance on a timer. While the night replays, a note without a spotlight says `Watch. Each bell, the wisp does its line.`
- **F2.3** THE first ring SHALL be allowed to lose: the replay and the loss explanation are the lesson. THE loss explanation SHALL name the line that ran (the existing `lossText`), and the guide SHALL point at it. A second loss in the guide SHALL say `Not there. Follow the footprints, and put the salt where they pass through the gap.`
- **F2.4** THE step **tile** SHALL make every free tile glow, and the tile where the salt blocks the only way through (`HINTS.prologue`, tile 4, 3) SHALL glow strongest. A test SHALL run the engine to show that the strongest tile wins the Prologue and that the wisp's path passes through it.
- **F2.5** THE guide SHALL follow the state of the board and never trap the player. A step is a function of the level, the phase, the plan, the selection and what the player has done. A player who rings with the salt placed, or who taps the salt before the first ring, is moved to the step that fits.
- **F2.6** THE guide SHALL be skippable at every step with an ink button `I know how to play`, SHALL be remembered in `localStorage` (`mw.guide`) once it has been finished (the dawn step has been shown) or skipped, and SHALL be replayable: on the Prologue and Night I, the `Show tutorial` button of the bar starts it again.
- **F2.7** THE older coach of the Prologue SHALL not show while the guide is on, and finishing or skipping the guide SHALL mark the coach of the Prologue done.
- **F2.8** THE guide SHALL leave the levels, the cards, the solver counts and `pnpm verify` unchanged.

### Requirement 3: A spotlight and an aim

**User Story:** As a first-time player, I want my eye drawn to the one thing to tap, so that I do not have to search the screen.

#### Acceptance Criteria

- **F3.1** A STEP with a spotlight SHALL dim everything except the spotlighted thing and the sentence's slip, slightly (the dim is at most 0.6 opaque ink), with a soft edge. THE dim SHALL not catch pointer events: every control stays usable.
- **F3.2** THE aim SHALL be an ink arrow and a glow ring at the place to tap. For a control it is the control's centre. For a tile it is the tile's centre on the board. THE aim element SHALL carry `data-guide-aim` so that a script can find it.
- **F3.3** THE spotlight and the aim SHALL follow the thing they mark when the window is resized or scrolled and when the plan changes, and the thing SHALL be scrolled into view on a narrow window.
- **F3.4** UNDER `prefers-reduced-motion` THE arrow SHALL not move and the glow SHALL not pulse: static highlights only.
- **F3.5** THE sentence SHALL be on the tutorial slip under the board (the slip of `ui-craft`), as wide as the board, with its text in the live region. It SHALL carry `I know how to play` as an ink button and no other box.
- **F3.6** EVERY new label SHALL follow the Interface rules of `game-feel.md`: serif, monospace only for numbers, no bordered box on a secondary action, an accessible name on every icon, the amber focus ring, targets of at least 36 px. `test/ui-craft*.test.ts` SHALL still pass.

### Requirement 4: The ghost's intent while planning

**User Story:** As a player, I want to see where each ghost will walk with the plan I have now, so that I can reason about where to put things.

#### Acceptance Criteria

- **F4.1** WHILE planning, on every night, THE floor SHALL show faint ink footprints for each ghost's next 3 moves. They SHALL be computed by running the real engine on the plan on the board (`runNight`), not by a second movement rule.
- **F4.2** THE footprints SHALL update at once when an item is placed, moved or taken back and when a card is inserted or taken out.
- **F4.3** A trail SHALL stop where the ghost would stop: after the first bell in which a ghost that has started to move does not move, and a small ink bar SHALL cross the last print when that happens before the trail ends.
- **F4.4** ON the Prologue THE trail SHALL show the whole path (every move up to the end of the night or the girl's tile).
- **F4.5** THE footprints SHALL show nothing that the rules do not already say: they are the engine's run of the plan on the board, three moves long. They SHALL not mark a winning setup, and they SHALL not be shown during the night or at the outcome.
- **F4.6** THE footprints SHALL be drawn in the floor marks layer, after the light, so that the dark never hides them, and SHALL not be drawn in the replay.

### Requirement 5: Interaction affordances

**User Story:** As a first-time player, I want the board and the book to show me what I can do next, so that I never have to guess.

#### Acceptance Criteria

- **F5.1** WHEN an item is selected, EVERY free tile SHALL glow, and the pointer SHALL carry a small picture of the item while it is over the board.
- **F5.2** WHEN a card is selected, EVERY insertion slot in EVERY spec page SHALL show an ink caret with the italic words `insert here`.
- **F5.3** A TAP that does nothing SHALL give a whisper, one gentle line under the board, in the live region, that goes away by itself: a wall, the girl or a ghost's tile when an item is selected (`Salt goes on bare floor.`); a floor tile with nothing selected and something left to place (`Pick something from the tray first.`); the board with a card selected (`A card goes into a spec. Tap a line in a spec page.`); a spec page with an item selected (`That page takes cards. Tap a tile on the board.`).
- **F5.4** HOVERING or focusing a condition word of a rule (`near`, `adjacent`) in the spec book SHALL draw that word's range on the board: the 2-step diamond around each placed bell for `the bell is near`, around each lit candle for `a lit candle is near`, the 3-step diamond around the girl for `the girl is near`. THE words SHALL be reached by the keyboard, and the range SHALL go away when the pointer or focus leaves. The kit SHALL provide the hover as an optional feature of `SpecBook` that changes nothing when it is not used.

### Requirement 6: A wall reads as a wall

**User Story:** As a first-time player, I want an interior wall to look like a wall with a gap, so that I can see the way through.

#### Acceptance Criteria

- **F6.1** AN interior wall SHALL be drawn as a slab with a visible thickness (thinner than a tile, the same as the outer walls), with the same plaster face and the same top as the outer walls, not as a block the size of a tile with a table-like top.
- **F6.2** WHERE a wall has a gap (the Prologue's tile 4, 3) THE gap SHALL read as an opening: bare floor between two wall ends, each end finished with the wall's top and its end face, with a dark ambient occlusion where the wall meets the floor.
- **F6.3** THE other nights' interior walls (there are none today) and the outer walls SHALL be drawn as before. `walls.test.ts` and the art tests SHALL still pass.

### Requirement 7: Night I's first visit

**User Story:** As a player who has just learned to place salt, I want one step that explains cards, so that I know that a card is a new line.

#### Acceptance Criteria

- **F7.1** ON Night I's first visit, when the bell is placed and the coach would say `Take a card`, THE guide SHALL spotlight the first card with the sentence `A card is a new line. Tap a card, then tap where it goes in a spec. Lines higher up win.` and, once a card is selected, SHALL spotlight the spec pages with the open slots and aim at the first slot the coach wants. It SHALL finish when the first card has been inserted or the guide is skipped.
- **F7.2** THE other steps of Night I and the notes of Nights II and III SHALL stay as they were (the coach), with the aim arrow added on Night I's steps.

### Requirement 8: Verification

**User Story:** As the author, I want proof that a stranger can win the Prologue, so that the first minute works.

#### Acceptance Criteria

- **F8.1** `scripts/new-player.mjs` SHALL start Chromium from a clean `localStorage` at the title, click `Begin`, then click only the element that each step spotlights (the `data-guide-aim` element), and reach a Prologue win in at most 8 clicks counted from the title, with no other knowledge. The 8 are `Begin`, the first page of the nights, the wisp's page, `Ring midnight`, `Try again`, the salt, a tile and `Ring midnight` again. It SHALL then start Night I and follow its first-visit steps to a win. It SHALL print the step list and the click count, and exit with an error when it cannot.
- **F8.2** A TEST (`test/new-player.test.ts`) SHALL run the script's logic against the built app when a browser is available, and SHALL check the step order and the click limit from the pure functions of the guide otherwise.
- **F8.3** SCREENSHOTS of each guided step at 1280x720 and 375x812 SHALL be taken, looked at as a first-time player ("do I know what to do next from this screen alone?"), fixed where unclear, and saved in `docs/screenshots` with `manifest.json` updated.
- **F8.4** `pnpm build`, `pnpm test`, `pnpm verify` (same numbers as before), `pnpm perf` and `node scripts/new-player.mjs` SHALL pass, and the fit checks at 1280x720, 1920x1080 and 375 px SHALL pass.
