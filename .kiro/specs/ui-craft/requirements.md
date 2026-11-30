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

## Direction added by the player: pictures say it, labels go

The player's second verdict was that many small labels repeat what a picture already shows: the names under wax seals that show a sun, a leaf and a tick, `1 left` beside an icon, `Bell` beside twelve bells, `Cleared` beside a stamp. Requirements 11 to 16 remove every secondary label that a picture can say, replace it with an icon drawn in the same ink and engraving style, and keep an accessible name and a caption on hover and focus. A label stays only where the meaning would be lost without it (the rule text, the story, a loss explanation, the dawn message, the name of a night, the primary actions).

Terms added:

- **Icon**: a small inline SVG drawn in `screens/glyphs.ts` (or in the seal set of `screens/icons.ts`): one line weight, round ends, `currentColor` ink. It is decoration (`aria-hidden`).
- **Caption**: the small serif tooltip on paper that names an icon on hover and on keyboard focus (`data-tip`).
- **Pips**: small circles in a row, solid for what is there and an outline for what is not.

These requirements replace the visible words of earlier ones: U1.6 (the line under the tray, and `in a spec`), U3.4 (the dark caption chip of the toggles), U4.2 (the words of the tutorial toggle), U4.4 (`Hint 2 of 3`), U4.5 and U5.1 (the words of the dock buttons and back links), U5.6 (the replay words), U7.1 (`Cleared`, `Not yet cleared`, `hinted`), U7.2 (`as few as 3 pieces`) and U7.3 (seal names). Their ids keep their tests; the tests now check the accessible name and the icon.

### Requirement 11: One icon set, named, with a caption

**User Story:** As a player, I want pictures that mean one thing everywhere, so that I read the screen without reading words, and as a player who cannot see them, I want the same information by name.

#### Acceptance Criteria

- **U11.1** `apps/midnight-ward/src/screens/glyphs.ts` SHALL draw every icon as inline SVG in `currentColor` with one line weight (`STROKE`, on a 24 unit grid, round ends and joins). The seal marks of `icons.ts` SHALL be drawn with the same helper and weight. THE tally marks and the pips SHALL draw a 1.5 px line. NO emoji, icon font or image file SHALL be used for an icon.
- **U11.2** EVERY icon SHALL be `aria-hidden`. EVERY control or status that shows an icon and no visible word SHALL have an accessible name (`aria-label` or visually hidden text) that carries the words the label used to say, for example `Lean seal, earned`, `fewest pieces: 3`, `Bell, 1 left`.
- **U11.3** ON hover and on keyboard focus EVERY icon-only control SHALL show its meaning as a caption in IM Fell English italic, in ink on paper. The caption SHALL be drawn from a `data-tip` attribute, SHALL NOT be part of the accessible name, SHALL NOT move the layout, SHALL stay inside the window, and its fade SHALL be off under `prefers-reduced-motion`. THE caption of the Sound and Music toggles SHALL use it as well.
- **U11.4** A state that is shown by colour SHALL also differ in shape: an earned seal is filled wax with its mark and a seal not earned is a dashed outline; a lit bell of the clock is solid and an unlit one an outline; a cleared night is a stamped wax tick and a night not cleared an empty dashed seal; a piece left in the tray is a solid pip and a piece placed an outline pip.

### Requirement 12: Seals, stamps, pieces and hints on the level select, the dawn and the ending

**User Story:** As a player, I want to read my progress from the seals themselves.

#### Acceptance Criteria

- **U12.1** A seal (in a folio, in the ledger of a dawn and in the ending) SHALL show its wax and its mark and no caption word. Its accessible name SHALL be visually hidden text, `Survive seal, earned` or `Clean spec seal, not earned`. A caption with the same words SHALL show on hover; where the seal is not inside a link (the dawn and the ending) it SHALL be reachable by the keyboard (`tabindex="0"`) and show the caption on focus; on a folio the focus of the page SHALL show one caption for the row (`2 of 3 seals`).
- **U12.2** A folio SHALL show its state as a stamp in the corner: filled gold wax with a tick when cleared, an empty dashed seal when not. The words `Cleared` and `Not yet cleared` SHALL be visually hidden text of the page. THE small label `Before` of the prologue SHALL not be drawn (its row stays so that the numerals line up): the page already says `Prologue`.
- **U12.3** THE fewest pieces SHALL be drawn as that many small piece icons in a folio and in the ledger of a dawn, as one element with `role="img"` and the name `fewest pieces: 3` (`1`), and a caption `as few as 3 pieces`.
- **U12.4** A night for which the hint was used SHALL show a small ghost icon with the name `hinted` and a caption `hinted`.
- **U12.5** IN the ledger the reason a seal was missed SHALL stay a sentence. Its lead words (`Lean missed.`) SHALL be replaced by the dashed seal mark and the visually hidden words `Lean seal missed.`.
- **U12.6** THE ending SHALL show no idea number (the night names the idea and the list is ordered), and its seals SHALL follow U12.1.

### Requirement 13: The play screen says it with pictures

**User Story:** As a player, I want the bar, the tray and the dock to be pictures I can understand at a glance.

#### Acceptance Criteria

- **U13.1** THE back links (title, level select, ending, play) SHALL be an arrow icon with no word. Their names SHALL be `Back to the title`, `Back to the nights` and `Back to the nights`, and each SHALL show a caption.
- **U13.2** THE tutorial slip's fold control SHALL be the cross icon (name `Fold away the tutorial`, id `coach-hide`). THE toggle `coach-toggle` SHALL be the tutorial icon (name `Show tutorial`).
- **U13.3** THE clock SHALL not carry the word `Bell`. Its twelve bells SHALL be solid when rung and an outline when not. THE bell she was caught at SHALL be crossed through and carry the caption `Caught at bell 7`; at dawn THE sunrise SHALL end the track with the caption `Dawn`. Planning and the night in progress SHALL show no icon of their own (a pencil for planning was not clear without its caption). THE state SHALL stay in the element `.clock-state` as visually hidden text (`Planning`, `Bell 4 of 12`, `Dawn`, `Caught at bell 7`).
- **U13.4** AN item of the tray SHALL be its icon and pips, one for each piece the level gives (solid for a piece left, an outline for one placed), and no word. Its name SHALL be `Bell, 1 left` (`Bell, 0 left` once placed) and its caption the item's name. THE behaviour of selecting, dragging and disabling SHALL not change.
- **U13.5** A card placed in a spec SHALL carry a tick icon with the name `in a spec` instead of the words. THE line of words under the tray (`tap a card, then choose a line`) SHALL not be drawn: a picture of it was not clear without its caption, the tutorial says it, and once a card is in hand the open lines of the spec pages say it. It SHALL be said once for assistive technology (visually hidden text, which each card names with `aria-describedby`).
- **U13.6** `Clear board` SHALL be the eraser icon, `Back to planning` the turn-back arrow, `Ask the ghost` the ghost-with-a-question icon with three pips for the hints given. Their names SHALL be `Clear board`, `Back to planning`, `Ask the ghost` (`Ask the ghost again, 1 of 3 hints given`, `No more hints`). `Ring midnight` SHALL keep its words: its seal shows a bell and so does an item of the tray, so the picture alone would be read as the item.
- **U13.7** THE heading of the hint slip SHALL be the ghost icon and three pips, one solid for each hint given, with the name `Hint 2 of 3`. The hint's own words stay.
- **U13.8** THE dawn flash over the board SHALL be the large sunrise icon and no word.

### Requirement 14: The replay bar and the spec book (the kit gains an option)

**User Story:** As a maintainer, I want the kit's components to take icons from an app without a fork, so that Scare Cue stays as it is.

#### Acceptance Criteria

- **U14.1** `ReplayBar` SHALL take an optional `glyphs` option and `SpecBook` an optional `options.glyphs`. WITHOUT them THE DOM, the text and the accessible names SHALL be the same as before. Scare Cue SHALL not use them, and its tests and screenshots SHALL pass unchanged.
- **U14.2** WITH the glyphs THE replay controls SHALL be icons (to start, step back, play, pause, replay, step forward, to end), each a button whose name and caption are the old word (`Go to the start`, `Play`, `Pause`, `Replay`). THE position text SHALL stay as visually hidden status text; the speed SHALL stay the number `×1` or `×2`.
- **U14.3** WITH the glyphs THE open line of a spec page SHALL be a plus icon named `Insert at line 2`, THE remove control of a card a cross icon named `Remove the card on line 1`, and the tally of a line that fired the tally marks with the name `fired 3 times`. THE badge `her spec` or `its spec` of Midnight Ward SHALL be visually hidden text of the page heading.
- **U14.4** THE cue that the spec book has more pages below SHALL be a chevron and no word.

### Requirement 15: The diary

#### Acceptance Criteria

- **U15.1** THE `Skip` of the diary page SHALL be the cross icon with the name `Skip` and a caption, and SHALL do what it did. `Turn the page` and `Her diary, Night III` SHALL stay as words.

### Requirement 16: What stays a word, and the evidence

#### Acceptance Criteria

- **U16.1** THE words that stay SHALL be the ones listed in the design's table of kept labels: the title menu and its tagline, blurb and credit; headings and sublines; the name of a night, its idea and its lesson; the rule text and the notes of the spec book; the story text of the diary and the ending; the loss explanation, the reasons of a missed seal and the dawn message; the words of the tutorial and the hint; the primary actions; the chips of the board. A test SHALL read the visible text of every screen and fail if a removed label is back.
- **U16.2** THE Midnight Ward screenshots SHALL be retaken and looked at for two questions (is a label still saying what an icon says, is an icon unclear without its caption), what is found SHALL be fixed, the fit checks at 1280x720, 1920x1080 and 375x812 SHALL pass, and `pnpm build`, `pnpm test`, `pnpm verify` and `pnpm perf` SHALL pass.

## Found in the screenshots (first-night, task 11.1): a caption that stays, and labels on the board

`first-night-prologue-tile-*.png` showed two things that the rules above already forbid. The caption `Salt, 1 left` stayed on the page after the salt was selected, and at 375 px it was half hidden behind the tutorial slip. The board's own labels (`girl`, the wisp numerals `I` and `II`, the line tags `L1`) were drawn on the canvas in the monospace face inside a bordered box, which U1.1 forbids for the DOM and which nobody had applied to the canvas.

### Requirement 17: A caption goes away, and never sits under anything

**User Story:** As a player on a phone, I want a caption to go away when I have chosen the tool, so that it does not hang over the board and cover the tutorial.

#### Acceptance Criteria

- **U17.1** A caption SHALL show on `:focus-visible`, and on `:hover` only where the primary pointer can hover (`@media (hover: hover)`). A tap on a touch screen, which leaves `:hover` on the control, SHALL NOT keep its caption on the page.
- **U17.2** WHEN a tool of the tray is selected (`aria-pressed="true"`) ITS caption SHALL be hidden, however the pointer or the focus got there. Its accessible name (`Salt, 1 left`) SHALL not change.
- **U17.3** A caption SHALL never sit under the tutorial slip or another layer: the side column (the tray, the outcome, the spec pages) SHALL be a layer above the slip, and the caption of a tool SHALL be set under the tool, lined up with its left edge (`data-tip-pos="down start"`), not above it where the board and the slip lie.
- **U17.4** WHEN a caption would leave the visible part of the window (the window less the sticky dock) where its control puts it, THE page SHALL flip it above or below the control or line it up with the other edge (`data-tip-fit`), and the stylesheet SHALL draw `data-tip-fit` over `data-tip-pos`. The choice SHALL be a pure function of the control's rectangle, the size of the caption and the visible area. The seal rows keep their own rules.

### Requirement 18: The labels on the board are written, not boxed

**User Story:** As a player, I want the names on the board to look written in ink on paper, so that the room does not read as a debug overlay.

#### Acceptance Criteria

- **U18.1** EVERY label drawn on the canvas (the girl's name, a ghost's numeral, a line tag) SHALL be a small paper tag: a paper fill with a soft shadow, ink text (`#2a2118`, 4.5:1 on each paper) and no stroke or outline.
- **U18.2** A word (`girl`, the numerals `I` and `II`) SHALL be set in IM Fell English SC, never in a monospace face. Its size SHALL be at least 12 px, so that it is readable on a 375 px screen.
- **U18.3** A figure (`L1`) SHALL stay in the monospace face, on the same kind of paper tag, at least 10 px. WHERE a tag carries a numeral and a line number (two ghosts on one tile), THE numeral SHALL be drawn in the serif and the figure in the monospace, with no `·` between them.
- **U18.4** THE tags SHALL still never overlap one another or a face (A10.3), and a tag SHALL not fade or move differently than before.
- **U18.5** THE screenshots of Night I's planning, the Prologue's tile step, and a loss SHALL be retaken at 1280x720 and 375x812 and looked at: is `girl` readable at 375 px, does any caption stay or hide behind a layer.

