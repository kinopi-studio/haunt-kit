# Requirements Document: object-ui

## Introduction

A player said again that Midnight Ward's interface "looks AI-made, especially the buttons". `ui-craft` removed the labels and the boxes. What is left still reads as generated, for four reasons:

1. **One glossy template button.** `.btn.primary` is a rounded rectangle with a gold linear gradient, an inset highlight, a hard bottom shadow and a soft drop shadow. `Ring midnight`, `Try again`, `Go to Night I`, `Play it`, `Turn the page` and the ending's action all use it. A glossy gradient pill is the stock game button of a generated mockup.
2. **Perfect geometry in a hand-made world.** Every control is a straight-edged box with the same radius. Insertion slots are dashed rectangles. The tutorial spotlight is a perfect glowing circle with a perfect arrow. The squares drawn on the floor are perfect dashed squares.
3. **A uniform icon pack.** The ghost, the `ooo` pips, the eraser, the back arrow and the editor's tool row are drawn with one even stroke on a square grid, like a free icon set and not like an engraving.
4. **Glow as emphasis.** Amber outer glows and halos mark what matters. In this world light comes only from the candle and the moon.

This spec changes the chrome of Midnight Ward and nothing else: the title, the level select, the play screen, the replay, the loss, the dawn, the diary, the editor and the ending. It changes no level, no rule, no solve count, no sound and nothing in the engine. Scare Cue and Spec Lint keep their looks. Where a kit component is involved the kit gets an optional theming variable whose default is the old value.

The direction: **every action is an object in the room or a mark made by a hand.** Principles come from well-reviewed indie games with an object-based interface (diegetic desk objects, stamps, engravings, manuscript pages). No game's layout or asset is copied.

Terms:

- **Page action**: a line of IM Fell English in ink, with a hand-drawn underline and a small manicule beside it. It is the written form of a primary action (`Try again`, `Turn the page`).
- **Stroke**: a hand-drawn mark made of one or more filled brush shapes (thick where the pen lands, thin where it lifts). It is made by `screens/hand.ts` from a seed, so the same words always give the same stroke.
- **Bell object**: the brass hand bell that is `Ring midnight`.
- **Edge**: the outline of a piece of paper: one of six clip paths (four deckled, two torn) from a seeded set.
- **Ink circle**: a loop of two or three overlapping strokes drawn round a thing to mark it.
- **Proofreader's mark**: a caret `‸` with a short ink line, the mark a proofreader makes where a word is to be inserted.
- **Engraved icon**: an icon with a thick contour, a fine inner line, slightly imperfect curves and small cross-hatching for shade.
- **Glow**: a `box-shadow`, `text-shadow` or `drop-shadow` with a blur and a warm colour that makes a thing stand out. A dark contact shadow under an object is not a glow.
- **Control**: a button, link, toggle, tool, card, slot, tile, scrubber or select that the player can operate.
- **Sizes under test**: 1920x1080, 1280x720 and 375x812.

Requirement ids (`O1.1`, `O1.2`, ...) are scoped by this spec folder. The tests of this spec are in files named `object-ui*.test.ts` in `apps/midnight-ward/test` and `packages/haunt-kit/test`. Each id has at least one test whose name starts with it, for example `O1.2: hover darkens the ink`. Many requirements describe what a person sees; their tests check the logic and the style rules that decide it, and the last task records a look at every screenshot taken in a real browser.

### What this spec supersedes

These requirements of earlier specs are replaced here, and their tests are updated to the new form (the behaviour check stays, the old class name or look goes):

- `ui-craft` U2.2 (a candle halo on `Begin`), U5.4 (a plate on the primary actions), U5.5 (an amber glow on the selected item), U11.1 (one line weight for every icon), U13.4 (pips as circles) and U17.3 (unchanged: captions keep their rule).
- `first-night` F3.2 (a glow ring at the aim), F3.4 (the ring does not pulse) and F5.2 (the words `insert here` shown on every open line while a card is in hand: the caret and the ink line stay, the words show on hover and focus).

## Requirements

### Requirement 1: Page actions are written on the page

**User Story:** As a player, I want the main action of a page to look like words that someone wrote, so that it does not look like a button from a template.

#### Acceptance Criteria

- **O1.1** THE actions `Try again`, the way on of a dawn (`Go to Night II`, `Read the last page`, `Back to the nights`, `Back to the drawing`), `Turn the page`, `Play it` and the ending's `Now check a real haunted house` SHALL be page actions: IM Fell English text in ink, a hand-drawn underline stroke under it and a manicule at its left. A page action SHALL have no background, no border, no `box-shadow`, no gradient and no `border-radius`.
- **O1.2** WHEN the pointer is over a page action or it has focus, ITS ink SHALL gain weight (dark ink on paper darkens, light ink on the desk brightens) and its underline SHALL extend. WHILE it is pressed, it SHALL move down 1 px. UNDER `prefers-reduced-motion: reduce` the extension SHALL be shown at once, without a transition.
- **O1.3** A page action SHALL keep its element (`button`, or `a` for the ending), its id (`retry`, `next`, `play-it`), its accessible name (its words), its keyboard path and an amber focus outline of at least 2 px at an offset of at least 2 px. ITS target SHALL be at least 36 px tall (44 px for a coarse pointer).
- **O1.4** EACH screen SHALL have exactly one page action as its primary. The secondary actions SHALL stay ink buttons.
- **O1.5** THE underline and the manicule SHALL come from `screens/hand.ts`: the same words give the same strokes, and the module SHALL NOT call `Math.random` or read the clock. THE strokes SHALL be filled shapes whose thickness changes along them (thick, then thin), and no two lines of a page SHALL have the same underline.
- **O1.6** THE ink of a page action SHALL be 4.5:1 against its surface, dark ink on paper (a ledger, the diary, a slip) and light ink on the desk (the ending), and its stroke 3:1.

### Requirement 2: Ring midnight is a real object

**User Story:** As a player, I want the bell I ring to be a bell on the desk, so that ringing midnight feels like an act and not like a click.

#### Acceptance Criteria

- **O2.1** `#ring` SHALL be a `button` that shows an engraved brass hand bell (an inline SVG drawn with the engraving of R6: a brass dome, a wooden handle, a clapper, hatching for shade) standing at the edge of the desk, at the right end of the dock beside the spec book. Its words `Ring midnight` SHALL be written on a small paper label under the bell, in IM Fell English. ITS accessible name SHALL be `Ring midnight`.
- **O2.2** THE bell object SHALL have no gradient pill, no `border-radius` box, no `box-shadow` and no glow. It SHALL stand on a dark contact shadow only.
- **O2.3** WHEN the pointer is over the bell object (where the pointer can hover) or it has focus, THE bell SHALL tilt by at most 6 degrees. WHILE it is pressed it SHALL swing (an animation of at most 0.6 s that rocks the bell by at most 20 degrees). Its click SHALL do what it did: ring midnight, with the existing bell sound.
- **O2.4** WHILE `#ring` is disabled, THE bell SHALL lie on its side (turned by 80 to 90 degrees) and be dimmed by opacity, with no grey filter.
- **O2.5** THE bell object SHALL be the strongest object on the play screen: its drawing SHALL be the largest control drawing on the page (at least 56 px wide and 64 px tall) and its target SHALL be at least 44 px in both directions. It SHALL keep a visible amber focus outline of at least 2 px.
- **O2.6** UNDER `prefers-reduced-motion: reduce` THE tilt and the swing SHALL be off, and the state (lying, standing) SHALL still be shown.
- **O2.7** THE bell object SHALL be the same on every night, and the guide, the coach and the hint SHALL still be able to point at it (`#ring`).
- **O2.8** THE bell and its label SHALL lie wholly inside the window with at least 8 px of margin at 1280x720, 1920x1080 and 375x812.

### Requirement 3: Hand-made shapes

**User Story:** As a player, I want paper to look torn and cut by hand, so that nothing in the chrome is a perfect box.

#### Acceptance Criteria

- **O3.1** THE stylesheet SHALL define six edges, `--edge-0` to `--edge-5`, four deckled and two torn, each a `clip-path` polygon. A test SHALL regenerate them from `screens/hand.ts` with the fixed seeds and fail when the stylesheet differs.
- **O3.2** EVERY paper in the chrome (a slip, a card, a folio, a spec page, a ledger entry, the diary page, an idea strip, a note and the editor's ledger) SHALL use one of the six edges, chosen by its position in its list (so it is fixed), and a tilt of at most 1.2 degrees.
- **O3.3** EVERY `border-radius` in the stylesheet SHALL be `0` or an irregular ellipse in the eight-value form (`a b c d / e f g h`). NO `border-radius` of one length and no `50%` SHALL remain.
- **O3.4** NO control SHALL have a dashed or dotted `border` or `outline`, except the stamp of a night not yet cleared (`.folio-stamp.empty`) and a seal not earned (`.seal.missed .wax`), which are empty seals by definition (U11.4) and are drawn as an irregular ring.
- **O3.5** THE set of edges and tilts SHALL be fixed: no `Math.random` at render time, and the same page SHALL look the same on every visit.

### Requirement 4: Proofreader's marks instead of form widgets

**User Story:** As a player, I want the places where a card can go to look like a mark in a margin, and the thing I have picked up to look circled, so that I do not meet a form.

#### Acceptance Criteria

- **O4.1** AN open line of a spec page (`.hk-slot`) SHALL be a caret `‸` in the margin and a short ink line where the card would go. It SHALL have no border, no background and no `box-shadow`. ITS accessible name SHALL stay `Insert at line N`. THE words `insert here` SHALL stay in the page, in italic, and be shown on hover and on keyboard focus only.
- **O4.2** WHILE a card is selected, EVERY open line of EVERY spec page SHALL show its caret and its ink line (the carets are the answer to `what can be tapped`, first-night F5.2). WHEN a slot is the hot target of a drag (`.hk-hot`), ITS ink line SHALL be thicker, with no fill.
- **O4.3** THE kit SHALL read the slot's border, background and hot background from `--hk-slot-border`, `--hk-slot-bg` and `--hk-slot-bg-hot`, each with a default equal to the value used before. Scare Cue SHALL NOT set them, and its look SHALL not change.
- **O4.4** A selected item of the tray (`.tool[aria-pressed="true"]`), a selected card, the control that the guide or the coach points at (`.pulse`) and a tile of the editor under the pointer SHALL be marked by an ink circle drawn round it, not by a coloured border, a box shadow or an amber fill.
- **O4.5** THE ink circle SHALL be made of at least two overlapping strokes from `screens/hand.ts`, SHALL not animate under `prefers-reduced-motion: reduce`, and SHALL be 3:1 against the surface it is drawn on.

### Requirement 5: The tutorial points like a hand

**User Story:** As a first-time player, I want the guide to circle the thing and point at it with a pen, so that it feels like a person marked my page.

#### Acceptance Criteria

- **O5.1** THE aim of a guided step (`[data-guide-aim]`) SHALL be a rough pen circle: three overlapping strokes drawn once from a seed made from the step and the place, in ink, with no glow and no `box-shadow`. UNDER `prefers-reduced-motion: reduce` it SHALL be drawn at once and SHALL not change.
- **O5.2** THE arrow SHALL be a hand-drawn curved arrow with a brush weight (thick at the tail, thin at the head), in ink, drawn from a seed. It SHALL come from above, or from below when there is no room above (`arrowSide`), as before.
- **O5.3** THE guide layer SHALL keep taking no pointer event, SHALL keep its soft holes in a dim of at most 0.6 opaque ink, and SHALL keep `data-guide-aim` on exactly one element, so that `scripts/new-player.mjs` still finds it.
- **O5.4** THE pen circle and the arrow SHALL be visible on the dark desk and on paper: a thin dark under-stroke SHALL sit below the ink stroke.
- **O5.5** THE pen circle SHALL NOT lie on the words of the control it points at, and nor SHALL the arrow. It goes round the bell for Ring midnight, and round the whole action (hand and words) for a page action; for a card whose words run to its edge it goes round the card. `scripts/screenshots.mjs` SHALL check this at every guided step at the three window sizes.

### Requirement 6: Engraved icons

**User Story:** As a player, I want the pictures to look cut into a plate, so that they do not look like a free icon set.

#### Acceptance Criteria

- **O6.1** EVERY icon of `screens/glyphs.ts` and the seal marks of `screens/icons.ts` SHALL be drawn with at least two line weights: a thick contour and a fine inner line. THE larger icons (the ghost, the bell, the eraser, the tutorial slip, the sunrise, the feather, the piece, the lock, the quill, the candle, the bed, the window) SHALL also carry at least three cross-hatching lines for shade.
- **O6.2** THE curves of an icon SHALL be slightly imperfect: the coordinates of its paths SHALL be moved by a seeded offset of at most 0.3 units (the same for the same icon every time). EACH icon SHALL still be `currentColor`, round-ended, `aria-hidden`, `focusable="false"` and on a 24 unit grid, at the same size as before.
- **O6.3** THE `ooo` pips SHALL be replaced: the hints given by the ghost SHALL be three tiny drawn candles (a lit candle with a flame is a hint given, an unlit stub a hint to come), and the items left in the tray SHALL be tally strokes (a solid stroke is a piece left, a struck-through outline a piece placed). THEY SHALL differ by shape and not only by colour, and the names (`Bell, 1 left`, `Hint 2 of 3`) SHALL not change.
- **O6.4** THE editor's `more` and `less` controls of an item, a card and a blank card SHALL be a small ink tick (more) and an ink strike (less), cut as engraved icons. THEY SHALL stay buttons with their names (`Take away the card ...`), keyboard operable, with a target of at least 36 px.
- **O6.5** THE bells of the clock SHALL be engraved (a thick contour, fine inner lines, hatching) and a lit bell SHALL be filled ink-gold without a glow.
- **O6.6** THE speaker and the note of the settings toggles SHALL be redrawn in the same engraving and SHALL keep their cross-through stroke, their names `Sound` and `Music` and `aria-pressed`.

### Requirement 7: No glow except light

**User Story:** As a player, I want light in the room to come from the candle and the moon, so that nothing else shines.

#### Acceptance Criteria

- **O7.1** NO rule for a control or a highlight SHALL have a glow: a `box-shadow`, `text-shadow` or `drop-shadow` that has a blur radius and a warm (amber, gold or cream) colour. THE only warm light left SHALL be the lamp of the desk, the candle halo of the title's name, the flame beside a menu word and the scene on the canvas.
- **O7.2** NO control SHALL have a `linear-gradient` in its own declarations. The underline of an ink button SHALL be a mask, and paper SHALL come from `--paper-surface`.
- **O7.3** THE emphasis of a primary object SHALL come from ink weight, size, position and the single bell object. `Begin` SHALL stay the largest and brightest word of the title, with no halo.
- **O7.4** EVERY control SHALL keep a visible focus indicator (WCAG 2.2): an amber outline of at least 2 px at an offset of at least 2 px, which is not a glow.
- **O7.5** THE thumb of the replay scrubber SHALL be a small irregular ink drop with no glow and no `box-shadow` ring.

### Requirement 8: The marks on the floor are drawn by hand

**User Story:** As a player, I want the squares that the board shows me to look chalked or inked, so that the room is as hand-made as the page.

#### Acceptance Criteria

- **O8.1** THE free tiles that an item in hand may go to, the range of `near` and `adjacent`, the tile of the coach and the tile under the pointer or the keyboard SHALL NOT be drawn as dashed or perfectly straight squares. EACH SHALL be a small hand-drawn mark (a rough loop or four corner ticks) with a seeded wobble of at most 0.08 tile, the same for the same tile every frame.
- **O8.2** THE marks SHALL not depend on colour alone: the tile of the coach, the tile under the pointer and the strongest tile SHALL be heavier strokes than the others.
- **O8.3** THE marks SHALL stay in the plan marks layer (after the light), SHALL call neither `Math.random` nor the clock, and SHALL keep the engine and the footprints unchanged.

### Requirement 9: Nothing else moved, and the tells cannot come back

#### Acceptance Criteria

- **O9.1** EVERY existing test SHALL pass. A test that pinned an old class name, an old look or old text SHALL be updated to check the behaviour by name and role. No behaviour check SHALL be dropped.
- **O9.2** `test/ui-craft.test.ts` (or a new test) SHALL fail the build on any of these in Midnight Ward: a `linear-gradient` in a control's rule, a dashed or dotted border on a slot or any control, a warm blur shadow on a control or a highlight, a `border-radius` that is not irregular, a gradient pill button, and an icon in `glyphs.ts` drawn with one line weight.
- **O9.3** `game-feel.md` SHALL state the rules of this spec in its Interface section and SHALL add to the banned tells: gradient pill buttons, uniform border-radius boxes, dashed rectangles as drop targets, glow halos as emphasis and even-stroke icon packs.
- **O9.4** THE new-player script (`node scripts/new-player.mjs`) SHALL still win the Prologue in 8 clicks from the title. THE fit checks at 1280x720, 1920x1080 and 375x812 SHALL pass. `pnpm verify` SHALL print the same solve counts and fewest pieces as before. `pnpm perf` SHALL stay at 60 frames per second.
- **O9.5** EVERY Midnight Ward and first-night screenshot SHALL be retaken, looked at with one question for each control (would a player say this was generated?), each remaining box, gradient, glow or even-stroke icon SHALL be listed and fixed, and this SHALL be done at least twice. THE final screenshots SHALL be saved and `docs/screenshots/manifest.json` updated.
- **O9.6** Scare Cue and Spec Lint SHALL have no change in their stylesheets, and their tests and screenshots SHALL pass.
