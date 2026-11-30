# Requirements Document: ui-craft

## Introduction

A player's verdict on Midnight Ward's interface was "it looks AI-made". The scene art is good. The chrome around it is what reads as generated: small uppercase monospace labels with wide letter-spacing and `·` separators, a bordered rectangle around every control, settings that weigh as much as the main action, labels written like config (`Sound: on`, `SPECS/WISP.MD`, `TAP, THEN PICK A LINE`) and uniform spacing, so nothing groups.

This spec changes the chrome of Midnight Ward and nothing else. It does not change the room (the canvas scene), a rule, a level, a solve count, the sound, or the engine. Scare Cue keeps its CCTV monospace look on purpose, because there monospace is diegetic.

The direction takes its principles from well-reviewed indie games with an object-based interface: the interface belongs to the world. A menu is a few words in a book. A tutorial is a slip of paper. A message is an entry in a ledger. Hierarchy comes from type size, ink colour and position, not from borders. Nothing is copied from any game's layout or assets.

Terms:

- **Tell**: a visual habit that marks an interface as generated. The list is in `game-feel.md` (section Interface, "Banned tells").
- **Ink button**: a button with no box. Its text or glyph is the control. An underline (or a faint plate) appears on hover and focus.
- **Slip**: a small piece of paper (paper texture, deckled edge, small tilt, shadow) with a note in ink. The tutorial is a parchment slip with dark ink. The hint is a slip with teal ink.
- **Ledger entry**: the outcome of a night written on a ruled paper page in ink.
- **Number**: a figure that is the content of the text: a line number, a `×5` count, a bell count, `10 of 1,599`, `3 left`.
- **Sizes under test**: 1920x1080, 1280x720 and, for the stacked layout, 375x812.

Requirement ids (`U1.1`, `U1.2`, ...) are scoped by the spec folder (the `spec-book-ui` spec also has ids that start with `U`; the tests of this spec are all in files named `ui-craft*.test.ts`, in `apps/midnight-ward/test` and `packages/haunt-kit/test`). They are used as test-name prefixes, for example `U1.2: monospace is used only for numbers`. Many requirements describe what a person sees. Their tests check the logic and the style rules that decide it, and the last task records a look at every screenshot taken in a real browser.

## Requirements

### Requirement 1: Type that is not a dashboard

**User Story:** As a player, I want the labels to look written, not generated, so that the interface feels like part of the haunted room.

#### Acceptance Criteria

- **U1.1** IN `apps/midnight-ward/src/styles.css` THE `IBM Plex Mono` font (`var(--font-mono)`) SHALL be used only by rules whose content is a number: line numbers, tallies (`×5`), counts (`3 left`, `.num`), the replay speed (`×1`) and the position in the replay. Every other label SHALL use IM Fell English (roman, italic) or IM Fell English SC (small caps).
- **U1.2** THE stylesheet SHALL contain no `text-transform: uppercase` and no `letter-spacing` above `.02em`, except on the numbers of U1.1 and on the `h1` of the title.
- **U1.3** NO visible text of Midnight Ward SHALL use `·` (U+00B7) as a separator, or an uppercase eyebrow label above a heading (`A HAUNT KIT GAME`, `THE LAST PAGE`, `RULE ORDER`).
- **U1.4** NO label SHALL be written as `key: value` (`Sound: on`, `fewest pieces: 2`). A state is a word or a sentence (`sound off`, `as few as 2 pieces`).
- **U1.5** NO heading SHALL be a file path. A spec page SHALL be titled by the character's name (`Wisp II`) with `her spec` or `its spec` in italic serif beside it.
- **U1.6** A card in the tray SHALL NOT carry an instruction on every card. One short italic line (`tap a card, then choose a line`) SHALL appear under the tray while a card is unplaced and none has been selected, and the cards SHALL carry only their rule text (and `in a spec` once placed).
- **U1.7** THE document SHALL load `IM Fell English SC` next to the fonts it already loads, and every rule that names the small-caps face SHALL list `var(--font-rule)` as its fallback.

### Requirement 2: The title is a page in a book

**User Story:** As a judge watching the first seconds of the video, I want the title to feel designed, so that I read the game as finished.

#### Acceptance Criteria

- **U2.1** THE title menu SHALL be a list of words set in IM Fell English: `Begin`, `Continue` (only after a night is cleared) and `The nights`. They SHALL have no border, no background and no box shadow.
- **U2.2** `Begin` SHALL be the strongest item (largest size, brightest ink, a candle halo). The other items SHALL be one step smaller and dimmer. The menu SHALL be the only primary object on the title.
- **U2.3** WHEN the pointer is over an item or an item has focus, A small candle flame SHALL appear beside it (drawn in CSS or SVG, no image file), and its word SHALL warm to amber. The flame SHALL flicker, and SHALL stand still under `prefers-reduced-motion`.
- **U2.4** `Begin` and `Continue` SHALL behave as before (tolls, unlocks the audio, route to the nights or to the first night not cleared). `The nights` SHALL route to the level select. Every item SHALL be a `button` that the keyboard reaches in reading order.
- **U2.5** THE title SHALL carry no eyebrow label. `A Haunt Kit game` MAY stay as a small italic credit at the lower left.
- **U2.6** THE title blurb and tagline SHALL use `text-wrap: balance`, so that no line holds a single word (`bells.`) at 1920x1080, 1280x720 or 375x812.

### Requirement 3: Settings recede

**User Story:** As a player, I want sound and music to be there when I look for them and not before, so that the main action stands alone.

#### Acceptance Criteria

- **U3.1** Sound and Music SHALL be two glyph toggles (a speaker and a music note), each at most 24 px of glyph in a target of at least 36 px (44 px for a coarse pointer), in the top right corner of the title, the level select, the play screen and the ending. They SHALL have no border and no background at rest.
- **U3.2** WHEN a toggle is off, ITS glyph SHALL be drawn crossed through by a diagonal ink stroke. WHEN on, it SHALL not be crossed through.
- **U3.3** EACH toggle SHALL be a `button` with `aria-pressed` (true while the setting is on) and the accessible name `Sound` or `Music`, which does not change with the state.
- **U3.4** ON hover and on keyboard focus EACH toggle SHALL show a caption in IM Fell English that names the state (`sound on`, `sound off`, `music on`, `music off`). The caption SHALL not be part of the accessible name, SHALL not move the layout, and SHALL stay inside the window.
- **U3.5** THE settings SHALL keep their `localStorage` persistence and the behaviour of the old buttons: the click unlocks the audio, the music toggle works while the sound is off, and both follow a change made on another screen.
- **U3.6** THE glyph, its caption and its focus ring SHALL meet WCAG 2.2 AA: a glyph contrast of at least 3:1 against the desk or the title picture, a caption contrast of at least 4.5:1, and a focus ring of at least 2 px.

### Requirement 4: Paper, not panels

**User Story:** As a player, I want the tutorial and the ghost's hint to feel like notes on my desk, so that they do not read as app panels.

#### Acceptance Criteria

- **U4.1** THE tutorial SHALL be a slip: paper surface, deckled edge, a tilt of at most 1.2 degrees, italic IM Fell English, dark ink. It SHALL NOT be a full-width bordered bar. On desktop it SHALL sit under the board, tucked against its lower edge, as wide as the board and at most 640 px.
- **U4.2** THE slip SHALL have a `×` control (accessible name `Fold away the tutorial`, id `coach-hide`). WHEN the tutorial is folded away, THE bar SHALL show an ink button `Show tutorial` (id `coach-toggle`). The coach behaviour (steps, pulses, the dawn step) SHALL not change.
- **U4.3** THE slip SHALL carry no tag line (`TUTORIAL · NIGHT I`). It SHALL begin with its text.
- **U4.4** THE hint of `Ask the ghost` SHALL be a slip in the same style with teal ink (contrast at least 4.5:1 on the paper), above the tray. Its small heading (`Hint 2 of 3`) SHALL be in italic serif, with the numbers in monospace.
- **U4.5** `Ask the ghost` SHALL be an ink button in teal ink, at the left of the dock.
- **U4.6** THE loss and the dawn SHALL be a ledger entry: a ruled paper page with the headline written large in ink (blood red ink for a loss, dark gold ink for dawn), the sentences in ink on the ruled lines, the seals as wax, and the action under them. THE headline of a loss SHALL NOT be a filled red box. Blood red SHALL stay failure-only.
- **U4.7** THE diary page before a night SHALL be titled `Her diary, Night III` in small caps (no `·`, no monospace), and its `Skip` SHALL be an ink button.

### Requirement 5: Secondary actions are ink

**User Story:** As a player, I want one obvious action per screen, so that I know what to press.

#### Acceptance Criteria

- **U5.1** `Clear board`, `Back to planning`, `Show tutorial`, `Skip`, the back links (`Nights`, `Title`, `The nights`), `Read the code on GitHub` and the controls of the replay bar SHALL be ink buttons: no border, no filled plate at rest.
- **U5.2** ON hover and on focus an ink button SHALL show an ink underline that grows from the left (hover bleed), and a faint plate on keyboard focus. THE focus ring (an amber outline of at least 2 px at an offset of at least 2 px) SHALL stay visible on every control, on every background.
- **U5.3** WHILE pressed, an ink button SHALL darken and move down 1 px. WHILE pressed, the wax and brass buttons SHALL move down 1 px.
- **U5.4** THE only controls with a plate SHALL be the primary actions: `Ring midnight` (a wax seal on a brass plate) on the play screen, `Try again` and `Go to Night III` in a ledger entry, `Now check a real haunted house` on the ending, and the diary's `Turn the page`.
- **U5.5** THE item chips of the tray SHALL have no border. An item is an icon and its name. A selected item SHALL be marked by an amber underline and a glow, not by a box.
- **U5.6** THE replay bar of the dock SHALL be ink glyphs and words with a thin scrubber (a 2 px line and an amber thumb). `Replay` and `Pause` SHALL be an ink word with an amber underline.

### Requirement 6: Rhythm

**User Story:** As a reader, I want related things to sit together and unrelated things apart, so that the screen has a shape.

#### Acceptance Criteria

- **U6.1** THE headings and sublines (`h1`, `h2`, the tagline, the sublines, the headline of a ledger entry) SHALL use `text-wrap: balance`. The body text (lessons, sentences, notes, blurbs, slips) SHALL use `text-wrap: pretty`.
- **U6.2** THE play screen SHALL use a spacing scale of 4, 8, 16 and 32 px. Controls of one group (the two settings, the replay glyphs) SHALL be 4 to 8 px apart, and groups SHALL be at least 16 px apart.
- **U6.3** ON the play screen, THE heading, the lesson line and the back link SHALL share the left edge of the page, and the clock SHALL share the left and right edges of the board's frame, and the tutorial slip SHALL be as wide as the board up to 640 px (centred under a wider board), within 2 px at 1920x1080 and 1280x720. THE left edge of the title menu words SHALL be the left edge of the heading `Midnight Ward` within 2 px.
- **U6.4** THE one-sentence lesson SHALL be one italic line with no left border.

### Requirement 7: The level select and the ending

**User Story:** As a player, I want the pages of the nights to read as folios of a book, not as cards of a dashboard.

#### Acceptance Criteria

- **U7.1** THE folio labels (`Night`, `Before`) SHALL be small caps in IM Fell English SC. THE state SHALL be an italic sentence-case phrase (`✓ Cleared`, `Not yet cleared`). THE hint note SHALL be an italic word with no border.
- **U7.2** THE fewest pieces SHALL read `as few as 3 pieces` (`1 piece`), with the number in monospace, in a folio and in a ledger entry.
- **U7.3** THE seal names SHALL be IM Fell English at 12 px or more, and the earned and missed states SHALL keep their wax, their dashed outline and their words for assistive technology.
- **U7.4** THE ending SHALL carry no eyebrow label. Its idea strips SHALL name the night in small caps. Its two actions SHALL be one primary object and one ink link.

### Requirement 8: Craft and care

**User Story:** As a player with a motion setting or a keyboard, I want the same game, so that nothing depends on how I play.

#### Acceptance Criteria

- **U8.1** UNDER `prefers-reduced-motion: reduce` THE flame of the menu, the underline growth, the transitions of the ink buttons and the caption fade SHALL be off, and every state SHALL still be shown.
- **U8.2** EVERY control SHALL keep a target of at least 36 px (44 px for a coarse pointer), and the sticky dock on the 375 px layout SHALL NOT cover a tool, a card or the tutorial slip.
- **U8.3** THE rule text and every control label SHALL meet WCAG AA (4.5:1 for text, 3:1 for a glyph or a ring) against the surface they sit on, measured by a test from the colours in the stylesheet.
- **U8.4** THE paper of a slip, a ledger entry and a card SHALL use the paper texture and ink colours of `game-feel.md`, and no new colour outside the palette except tints of it.

### Requirement 9: The kit gets a theming hook, Scare Cue does not change

**User Story:** As a maintainer of the kit, I want an app to restyle the labels of the shared components without a fork, so that both apps keep their own look.

#### Acceptance Criteria

- **U9.1** THE kit's spec book and replay bar styles SHALL read their label font, case, tracking, size and style, the note font and the replay font from CSS variables (`--hk-label-font`, `--hk-label-case`, `--hk-label-track`, `--hk-label-size`, `--hk-label-style`, `--hk-note-font`, `--hk-ui-font`), each with a default that equals the value used before.
- **U9.2** WITHOUT these variables THE computed look of the book and the replay bar SHALL be the same as before. Scare Cue SHALL not set them, its stylesheet SHALL not change, and its tests and screenshots SHALL still pass.
- **U9.3** Midnight Ward SHALL set them on the play screen, and its spec pages SHALL be titled by name with `her spec` or `its spec` as the badge (U1.5).

### Requirement 10: Nothing else moved

#### Acceptance Criteria

- **U10.1** `pnpm verify` SHALL print the same numbers as before this spec (levels, solve counts, fewest pieces, coverage).
- **U10.2** THE screenshot checks at 1280x720 and 1920x1080 (fit, no page scroll, the board hugs its frame, the book is reachable) and the 375x812 layout SHALL pass, with the sound button check updated to the glyph toggle.
- **U10.3** EVERY test that pinned old label text SHALL be updated to the new accessible name, text or state and SHALL keep the behaviour check.
- **U10.4** EVERY screenshot of Midnight Ward SHALL be retaken, reviewed with the list of banned tells, fixed and retaken at least twice, and `docs/screenshots/manifest.json` updated.
