# Requirements Document: ui-polish

## Introduction

This spec is a polish pass found by playtesting the live site. Both apps work, but at the sizes the demo video is recorded in (1920x1080 and 1280x720) the Midnight Ward play screen is taller than the window, the girl is hard to tell from the ghosts, the sound button does not say what it will do, and Scare Cue keeps its monitor, its Check button and its composer on different screens. It changes layout, one sprite, one button and the audio graph. It does not change a rule, a level, a solve count, the kit's engine or its spec book, and it adds no feature.

It builds on the `midnight-ward`, `spec-book-ui` and `scare-cue` specs. Where a requirement here replaces one there, the replaced text is named, and the older tests are changed to match.

Terms:

- **Desktop**: a window at least 861 px wide. Everything below is the **stacked layout** (one column, the page scrolls).
- **Fits**: an element is fully inside the window, with no page scrolling needed to see it.
- **Side column**: the column right of the board in the Midnight Ward play screen. It holds the tray, the outcome text and the spec pages.
- **Sizes under test**: 1920x1080, 1280x720 and, for the stacked layout, 375x812.
- **Label**: the small chip under a character on the board: `I` and `II` for ghosts of one kind, `girl` for the girl.

Requirement ids (`P1.1`, `P1.2`, ...) are used as test-name prefixes, for example `P4.2: the sound setting is kept in localStorage`. Many requirements describe what a person sees. Their tests check the logic and the style rules that decide it, and the task that closes the spec records a check in a real browser (`pnpm screenshots`) at the sizes under test.

## Requirements

### Requirement 1: The Midnight Ward play screen fits the window

**User Story:** As a judge watching the video, I want to see the board, the tray, the rule cards and the spec book at once, so that I can follow what the player does without the page moving.

#### Acceptance Criteria

- **P1.1** ON desktop THE play screen SHALL be as tall as the window and SHALL NOT scroll the page, in the plan phase, while a night replays and after it ends, with the tutorial visible, at 1920x1080 and 1280x720. WHEN the window is under 600 px tall, THE screen SHALL keep a height of 600 px and the page MAY scroll.
- **P1.2** IN the plan phase at the sizes under test, THE board, every item button, every card, every spec page, `Clear board` and `Ring midnight` SHALL fit, on the Prologue, Night I and Night IV.
- **P1.3** THE board canvas SHALL be sized to the space left by the other parts: `fitBoard(boxWidth, boxHeight, aspect)` SHALL return the largest size with the dollhouse's aspect that fits both the width and the height, never below 160 px wide, and `Scene.resize(width, maxHeight)` SHALL use it. WHEN no height is given, THE scene SHALL size itself as before (M8.7).
- **P1.4** ON desktop THE one-sentence lesson SHALL take one line, and THE tutorial SHALL take at most two lines, with its tag, text and `Hide tutorial` in one row.
- **P1.5** THE tray (items and cards) SHALL stand in the side column above the spec pages. THE spec pages SHALL stay in the side column and, only when they are taller than the space left, SHALL scroll inside it.
- **P1.6** AT 860 px and narrower THE layout SHALL stay one column in this order: board, tray, outcome, spec pages, with the dock fixed to the bottom (M11.3), and AT 375 px THE page SHALL NOT scroll sideways.

### Requirement 2: The girl is easy to find

**User Story:** As a first-time player, I want to see which figure is the girl, so that I know whom the ghosts are after.

#### Acceptance Criteria

- **P2.1** THE girl SHALL be drawn as an upright figure on every level, in bed or not. THE flat sleeper drawn into the floor texture SHALL NOT be used.
- **P2.2** THE girl SHALL be a small figure in a nightgown with dark hair, holding a candle whose flame is amber, with a warm amber glow around her. THE ghosts SHALL stay teal teardrops and the items SHALL stay as they are, so that no two of them have the same shape or colour.
- **P2.3** THE scene SHALL draw a label `girl` under the girl, in the style of the ghosts' numerals, on every level and at every cursor, and SHALL NOT draw it for a ghost.
- **P2.4** WHERE a level has a bed, THE girl SHALL stand on the bed tile when she is there, drawn after the bed so that she is in front of it, and the bed SHALL stay visible under her.

### Requirement 3: The night and the outcome stay beside the book

**User Story:** As a developer starting out with Kiro specs, I want to read the explanation of my loss while I see the board and the spec book, so that I can match each sentence to a line.

#### Acceptance Criteria

- **P3.1** ON desktop at the sizes under test, WHILE a night replays and at its last bell, THE board, the replay bar and every spec page SHALL fit together.
- **P3.2** WHEN a night has ended, THE outcome (headline, sentences and its button) SHALL stand in the side column above the spec pages, in the place of the tray, and SHALL fit at the sizes under test for the loss of Night I. THE app SHALL NOT scroll the page to bring it into view when it fits.
- **P3.3** WHILE a night is shown, THE tray SHALL be hidden on desktop. WHEN the player returns to planning, THE tray SHALL be back with the plan as it was.
- **P3.4** IF the outcome text is taller than the space for it, THEN THE outcome SHALL scroll inside its own box, and the board and the spec pages SHALL stay where they are.

### Requirement 4: The sound toggle says what it does

**User Story:** As a player, I want to know at a glance whether the sound is on, and I want it on the next time I come back as I left it.

#### Acceptance Criteria

- **P4.1** THE sound button on the title screen and on the play screen SHALL show an icon and the text `Sound: on` or `Sound: off`, and SHALL set `aria-pressed` to `true` when the sound is on. THE text and the icon SHALL change at once when the setting changes anywhere. THE accessible name SHALL contain the visible text.
- **P4.2** THE setting SHALL be kept in `localStorage` through `src/storage.ts`, SHALL be read at the next visit, and a missing `localStorage` SHALL NOT break the button.
- **P4.3** THE app SHALL create or resume the audio context on the first click, tap or key press anywhere on the page, not only on a button of the sound system, and SHALL do it again on a later gesture when the browser has suspended the context. THE app SHALL NOT create it before a gesture (M10.3).
- **P4.4** EVERY voice SHALL go through one gain node of 0.6 and then a dynamics compressor to the destination, so that the sum of a toll, a scratch and the hum does not clip.

### Requirement 5: Scare Cue fits the desktop window

**User Story:** As a home haunter, I want to press Check and see the monitor, the verdict and the composer together, so that I can fix a rule while I look at the failing walk.

#### Acceptance Criteria

- **P5.1** ON desktop at 1920x1080 and 1280x720, in standby and after a failed check with the tutorial visible, THE monitor, the Check button, the verdict and the rule composer SHALL fit, without scrolling the page.
- **P5.2** THE monitor SHALL be sized to the height left for it: `layoutFor(width, map, dpr, maxHeight)` SHALL return the largest layout that fits the width and the height, with a tile of at least 8 px. WHEN no height is given, THE layout SHALL be what it was (C5.6).
- **P5.3** ON desktop THE left column SHALL hold the monitor, the replay bar and the Check button. THE right column SHALL hold, in this order, the verdict, the composer, the spec pages, the safety panel and the report, and SHALL scroll inside itself when they are taller than the window.
- **P5.4** IN the stacked layout THE order SHALL stay: monitor, Check, verdict, composer, spec pages, safety panel, report (C8.1), and THE tutorial bar SHALL NOT cover the Check button: the bar SHALL take its own place in the page, between the monitor and the Check button, instead of floating over the page.
- **P5.5** THE composer SHALL be compact on desktop: its presets in one row, so that it fits under the verdict at 1280x720.

### Requirement 6: Evidence

**User Story:** As a judge, I want the screenshots in the README to be real, so that I can trust what I see.

#### Acceptance Criteria

- **P6.1** THE workspace SHALL have the script `pnpm screenshots`. It SHALL serve both built apps with `vite preview`, drive them with Playwright at 1920x1080, 1280x720 and 375x812, write the screenshots of Midnight Ward Night I (planning, replay, after a loss) and Scare Cue (standby, after a failed check) to `docs/screenshots/`, and exit with an error when a part named in P1.2, P3.1, P3.2, P5.1 or P5.4 is cut off or the page scrolls where it must not.
- **P6.2** THE committed screenshots SHALL be the output of the last run of that script on the committed code.
- **P6.3** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.
