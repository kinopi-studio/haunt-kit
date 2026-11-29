# Requirements Document: art-pass

## Introduction

Midnight Ward works and is live, but it looks like a prototype. The walls and the front ledge are flat brown boxes, the floor is evenly lit, the ghosts are one teal shape, the girl is small, nothing moves while the player plans, the page around the board is flat black and the cards are plain beige rectangles. The title screen is the play board with a title on top.

This spec is an art pass. It changes how Midnight Ward is drawn and styled. It does not change a rule, a level, a solve count, the solver, the engine or `packages/haunt-kit`, and it adds no feature. Scare Cue is not part of it and stays as it is.

The look follows five principles taken from well-reviewed indie horror and puzzle games. Only the principles are used. No character, art, layout or text of any existing game is copied.

1. **Light carries the mood.** Dim and uneasy, but nothing the player needs is hidden. One warm candle pool, cool moonlight from the window, corners falling to near black, ghosts giving off a faint light of their own.
2. **Polish comes from a lighting and post-processing layer** more than from many assets: a light map, a vignette, fine film grain and a colour grade over simple shapes.
3. **A tactile interface.** Cards and pages look like real paper (texture, deckled edges, ink, stains, shadows) and behave like objects on a desk: they lift on hover and settle when placed.
4. **Restraint and cohesion.** The ink-pact palette of `game-feel.md`, one line weight, a few strong silhouettes, no clutter. Characters read by silhouette alone.
5. **Small life everywhere.** The candle flickers, ghost hems ripple, ghosts bob, dust drifts in the moonbeam, the curtains stir. All of it is subtle, and all of it is off under `prefers-reduced-motion`.

It builds on the `midnight-ward`, `spec-book-ui` and `ui-polish` specs. Where a requirement here replaces one there, the replaced text is named and the older tests are changed to match.

Terms:

- **Room**: the dollhouse on the canvas: back wall, side walls, front ledge, floor.
- **Light map**: an offscreen canvas the size of the board (or a fixed fraction of it) that holds how much light reaches each point. It is multiplied over the drawn scene.
- **Static layer**: something that does not change from frame to frame (the wall elevations, the floor boards, the vignette). It is drawn once into an offscreen canvas and copied each frame.
- **Post layer**: what is drawn over the lit scene: the colour grade, the vignette and the grain. Text is drawn after it.
- **Paper**: the surface of a card, a spec page or a level-select page: an inline SVG `feTurbulence` texture under ink-coloured text, with an uneven edge.
- **Desktop**: a window at least 861 px wide (as in `ui-polish`). **Sizes under test**: 1920x1080, 1280x720 and, for the stacked layout, 375x812.
- **Reduced motion**: the player's setting `prefers-reduced-motion: reduce`.

Requirement ids (`A1.1`, `A1.2`, ...) are used as test-name prefixes, for example `A2.3: the flicker is a function of time`. Many requirements describe what a person sees. Their tests check the drawing calls, the numbers and the style rules that decide it, and the task that closes the spec records a check in a real browser (`pnpm screenshots`) at the sizes under test.

## Requirements

### Requirement 1: Room materials

**User Story:** As a judge watching the video, I want the room to look like a real, old room, so that it does not read as a cardboard box.

#### Acceptance Criteria

- **A1.1** THE back wall SHALL show, from the floor up: a skirting board, wainscot panelling, a dado rail, and above it faded damask wallpaper drawn as a procedural repeating pattern. It SHALL have a few stains and cracks. No part of its face SHALL be a single flat colour.
- **A1.2** THE side walls and inner walls SHALL be plaster with cracks and a worn lower band. THE position of a crack SHALL depend only on the tile of its wall, so that it is the same in every frame and on every visit.
- **A1.3** THE window in the back wall SHALL have a frame, a glass pane with a cold gradient, and curtains on both sides. WHILE motion is allowed, THE curtains SHALL stir a little. A cool moonlight shaft SHALL fall from the window across the floor, with dust drifting inside it.
- **A1.4** THE floor SHALL be worn wooden boards with grain, dark gaps between boards, board ends staggered from row to row, and a worn path of paler, scuffed boards from the window toward the bed. WHERE a level has a bed, A rug SHALL lie under it.
- **A1.5** THE front ledge SHALL be a dark cutaway edge, with a thin lit top edge that catches the light, and SHALL show its inside as a section (a darker core) and not as a flat box.
- **A1.6** WHERE a wall meets the floor, and in every inner corner of the room, THE scene SHALL draw ambient occlusion: a soft dark gradient on the floor along the wall and in the corner.
- **A1.7** THE materials SHALL be drawn in code. THEIR painters SHALL use a seeded pseudo-random generator and SHALL NOT call `Math.random` or read the clock, so that two runs draw the same room. EACH static material SHALL be painted once into an offscreen canvas and copied afterwards.

### Requirement 2: The lighting layer

**User Story:** As a player, I want one candle in a big dark room, so that I feel the dark and still see what I need.

#### Acceptance Criteria

- **A2.1** EACH frame the scene SHALL draw a light map over the room: first a darkness multiplied over everything (a cool, dark ambient colour), then light added to it, and the result SHALL be applied to the scene with the `multiply` blend. THE light map SHALL be drawn at no more than half the board's size in each direction.
- **A2.2** THE light map SHALL hold a warm pool of candle light at the girl's candle and at every lit candle item, a cool moonlight shaft from the window, a faint teal glow around each ghost, and a corner falloff that takes the corners of the room to near black.
- **A2.3** THE candle light SHALL flicker softly. THE flicker SHALL be a deterministic function of time (a sum of sines) and SHALL be a fixed value under reduced motion.
- **A2.4** ADDITIVE warm light (`lighter` blend) SHALL be drawn over the multiplied scene at each candle, so that the pool glows and does not only brighten.
- **A2.5** THE darkness SHALL still follow the phase: lighter while the player plans, darker during a night and after a capture, and a pale morning at dawn. THE ambient SHALL never be so low that a floor tile, a range diamond, an item or a ghost cannot be told apart from the dark: the darkest ambient factor SHALL be at least 0.12 per channel, and the marks of the plan (range diamonds, the coach tile, the hover and keyboard cursors) SHALL be drawn after the light, so that the light does not dim them.
- **A2.6** ITEMS and characters SHALL be lit by their distance to the nearest candle: `candleLight(distance)` SHALL fall from 1 at the candle to 0 at its reach, and a sprite SHALL receive a warm rim light and a contact shadow strength that follow it.
- **A2.7** THE light map SHALL be built from a list of lights computed from the world and the time only, and SHALL NOT depend on the order of the frames.

### Requirement 3: The post layer

**User Story:** As a judge, I want the picture to feel filmed and graded, so that simple shapes look finished.

#### Acceptance Criteria

- **A3.1** AFTER the light, THE scene SHALL draw a post layer: a slight colour grade (warm in the middle and low, cool toward the top corners), a vignette, and fine film grain.
- **A3.2** THE grade and the vignette SHALL be painted once into an offscreen canvas when the size changes, and SHALL be copied each frame. THE grain SHALL be a small pre-painted tile drawn at a changing offset, so that it costs one copy per frame.
- **A3.3** WHILE motion is allowed, THE grain SHALL move (a new offset at about 12 frames per second). UNDER reduced motion, THE grain SHALL be still.
- **A3.4** THE text on the canvas (the `I`, `II` and `girl` labels and the `L1` line chips) SHALL be drawn after the post layer, so that it stays crisp and at full contrast.

### Requirement 4: Characters and props

**User Story:** As a first-time player, I want to find the girl, the ghosts and the items at a glance, so that I know what to do.

#### Acceptance Criteria

- **A4.1** THE ghosts SHALL be translucent, with a gradient body that is brighter at the top, a hem that ripples, hollow eyes (dark openings with a faint inner glow) and a faint wisp trailing behind. A ghost SHALL give off its own faint light.
- **A4.2** WISP I and WISP II SHALL have different silhouettes: they SHALL differ in at least the shape of the hood or head, and in the number and length of the hem's tails, so that they can be told apart without the numeral. The silhouette of an actor SHALL be chosen from its numeral (or its id), and not at random.
- **A4.3** THE girl SHALL be at least 1.3 times as tall on the screen as a ghost's body. SHE SHALL sit up in an iron-framed bed with a headboard and footboard of iron bars, a pillow and a blanket, in a nightgown, with dark hair, holding a candle whose flame flickers. THE bed SHALL be a prop drawn upright on the bed tile, and she SHALL be drawn in front of its headboard and behind its footboard. THE label `girl` SHALL stay under her, and the numerals `I` and `II` under the ghosts (M8.10, P2.3).
- **A4.4** ITEMS (the bell, the salt, the candle) SHALL be small detailed props with a contact shadow that follows A2.6. THE bell SHALL be a brass hand bell with a handle and a clapper. THE salt SHALL be a mound with a dish. THE candle SHALL be a wax stub in a holder.
- **A4.5** AT idle (no night playing), THE ghosts SHALL bob, THEIR hems SHALL ripple and THE girl's candle SHALL flicker. UNDER reduced motion, all three SHALL be still.
- **A4.6** NO two characters SHALL share a silhouette and a colour: the ghosts stay teal and translucent, the girl stays cream with an amber flame, the items stay as props. THE tests of P2.2 SHALL keep passing.

### Requirement 5: Motion

**User Story:** As a player, I want the night to feel alive and the end to feel like something happened.

#### Acceptance Criteria

- **A5.1** WHEN a ghost moves between tiles, IT SHALL ease between them, and SHALL leave a short afterimage (up to three fading copies of its recent places). THE afterimage SHALL last no longer than the move and a little after it.
- **A5.2** WHEN the girl is caught, THE room SHALL darken, A red vignette SHALL pulse once, and THE ghost SHALL lunge at her (it grows and moves toward the camera) and open its mouth. THE girl's line is struck through as before (M9.4).
- **A5.3** AT dawn, WARM light SHALL sweep in from the window across the room, and THE ghosts SHALL dissolve into motes that rise and fade.
- **A5.4** UNDER reduced motion, THE move between tiles SHALL be instant, the afterimage SHALL not be drawn, and capture and dawn SHALL show their final state at once: the room dark with a red edge, or the room in morning light with no ghosts.
- **A5.5** THE motion SHALL be a function of the time passed since the phase began and SHALL use no random number that is not seeded. THE camera SHALL NOT move (M8.1).

### Requirement 6: Desk and paper

**User Story:** As a player, I want the cards and the spec book to feel like paper on a desk, so that reading the spec feels physical.

#### Acceptance Criteria

- **A6.1** THE page background SHALL be a dark desk surface (wood grain drawn in CSS) with a soft pool of lamp light. THE board SHALL sit in a framed diorama box: a frame, an inner shadow and a lit edge. THE styles SHALL load no image file and no URL.
- **A6.2** THE cards and the spec pages SHALL have paper texture (an inline SVG `feTurbulence` data URI), an uneven (deckled or torn) edge, ink-coloured text, faint ruled lines, a curled page corner and a drop shadow.
- **A6.3** A card SHALL be tilted a little (a small, fixed angle that depends on its index), SHALL lift on hover and on keyboard focus (a larger shadow, a raised position), and SHALL settle with a short transition when it is put down. UNDER reduced motion, the tilt MAY stay but the lift transition SHALL be off.
- **A6.4** THE shadowed, rewrite, dawn-burn, struck, gold, ash and lit states of a spec line (`hk-mark-*`, `hk-origin-*`) SHALL keep working on the paper, and SHALL keep their text marks (✓ ✗ ◐) (M11.1, M9.2).
- **A6.5** THE rule text on paper SHALL have a contrast ratio of at least 4.5 to 1 against the lightest and the darkest colour of the paper under it (WCAG AA). THIS SHALL hold for the card text, the spec page text, and the line marks.
- **A6.6** THE layout checks of `ui-polish` (P1.1, P1.2, P3.1, P3.2) SHALL keep passing: at 1920x1080 and 1280x720 the board, the tray, the cards, every spec page and both dock buttons are visible without scrolling, and at 375 px the page stacks and does not scroll sideways.
- **A6.7** THE paper styles for the spec book SHALL be in the app's stylesheet and SHALL NOT change `packages/haunt-kit`, so that Scare Cue's book is unchanged.

### Requirement 7: Buttons and the HUD

**User Story:** As a player, I want the buttons and the clock to look like things in the room.

#### Acceptance Criteria

- **A7.1** `Ring midnight` SHALL be a wax-seal button: a round red-brown wax seal with a pressed bell mark and its text beside it, with a lit edge and a shadow, that sinks when pressed. `Try again`, `Begin` and the other primary buttons SHALL use the same brass or wax material, so that title, level select and play share one look.
- **A7.2** THE secondary buttons (`Clear board`, `Back`, `Sound`) SHALL be dark leather or aged brass plates with a thin brass edge, with the focus ring of `ui-polish` (`outline: 2px solid var(--amber)`).
- **A7.3** THE bell track above the board SHALL be twelve small bell icons (drawn as inline SVG) instead of twelve dots. A bell that has rung SHALL be lit amber, the current bell SHALL swing once, and a bell that has not rung SHALL be dark. THE track SHALL be hidden from screen readers as before, and the clock label SHALL stay (M4.4).
- **A7.4** THE buttons SHALL stay at least 36 px tall (44 px on a coarse pointer), and every state SHALL keep a text mark (M11.1, M11.2).
- **A7.5** THE tool buttons of the tray (`Bell`, `Salt`, `Candle`) SHALL match the items' props and SHALL show the number left.

### Requirement 8: Title and level select

**User Story:** As a judge, I want a title screen that looks like the cover of the game, and a level select that looks like a stack of pages.

#### Acceptance Criteria

- **A8.1** THE title screen SHALL be its own composition, and SHALL NOT show the play board with a title on top. It SHALL have layers of fog that drift slowly, the title lit by candle glow, a window with a ghost drifting slowly past the girl's window, the girl's candle, and the same grain and vignette as the room.
- **A8.2** THE title composition SHALL be drawn on a canvas by the scene's own light and post layers (no extra assets). UNDER reduced motion, it SHALL be one still frame with the ghost standing in the window and the fog still.
- **A8.3** THE title SHALL keep `Midnight Ward`, `A ghost that obeys its spec.`, a `Begin` button and the sound toggle (M2.1, P4.1).
- **A8.4** THE level select SHALL show each night as a card or page in the paper style of Requirement 6, on the desk of Requirement 6, with the name, the idea it teaches, and a ✓ mark and a wax stamp on a cleared night. No level SHALL be locked (M2.2). A page SHALL lift on hover and on focus.
- **A8.5** THE title, the level select and the play screen SHALL share one desk, one paper, one seal button and one sound button.

### Requirement 9: Rules that hold for the whole pass

**User Story:** As the owner of the submission, I want the art pass to leave the engine, the numbers and the tests alone.

#### Acceptance Criteria

- **A9.1** `packages/haunt-kit`, `packages/haunt-kit-mcp`, the solver, the levels and `apps/scare-cue` SHALL NOT be changed by this spec. `pnpm verify` SHALL print the same lines and counts as before the pass (only the time column may differ).
- **A9.2** THE render code SHALL import the camera, the world types and the registry only as before, and SHALL NOT contain rule evaluation or search (boundary tests keep passing). EVERY world-to-screen conversion SHALL go through `camera.ts` (M8.11).
- **A9.3** THE app SHALL still load no image or audio file and make no request other than the font stylesheet (M1.3). A texture SHALL be a data URI inside the stylesheet or be drawn in code.
- **A9.4** AT 1920x1080, DURING a replay of Night I, THE play screen SHALL render at no fewer than 50 frames per second, measured in a real browser with `requestAnimationFrame` over 3 seconds. THE measured number SHALL be reported in the closing note of the spec and SHALL come from a real run.
- **A9.5** THE existing tests SHALL keep passing. A test that checks a thing this spec replaces (the flat mask of the floor, the flat tint of a capture, the dots of the clock) SHALL be changed to check its replacement, and the commit SHALL say so.
- **A9.6** `pnpm build`, `pnpm test` and `pnpm verify` SHALL pass.
- **A9.7** THE committed screenshots in `docs/screenshots/` SHALL be the output of the last `pnpm screenshots` run on the committed code, and SHALL include the title, the level select, Night I (planning, replay at bell 4, loss, win at dawn) and Night IV planning at 1920x1080 and 1280x720, and Night I planning at 375x812. THE manifest SHALL list them.
- **A9.8** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.

### Requirement 10: Art director's review of the screenshots

**User Story:** As a judge watching the video, I want no frame, label or drawing that looks broken, so that the game looks finished.

#### Acceptance Criteria

- **A10.1** THE diorama frame SHALL be exactly as wide and as tall as the room canvas drawn in it, centred in the space the layout gives the board. AT no window size (1920x1080, 1280x720, 375x812) SHALL a flat black bar be left inside the frame at either side or above or below the room.
- **A10.2** WHEN a ghost has dissolved at dawn, ITS numeral label and ITS line chip SHALL fade out with it (they are gone when the motes are gone), and no label or chip SHALL stay on the floor with nothing under it. A small ash mark MAY stay where it stood. UNDER reduced motion the end state (no label, no chip) SHALL show at once.
- **A10.3** THE numerals and the line chips of the actors SHALL be laid out so that no two of them overlap and none covers the girl's face, also when two actors share a tile or stand on neighbouring tiles (both wisps on the girl at a capture). THE layout SHALL be a pure function of the screen positions of the labels. THE girl and the ghost that caught her SHALL stay readable (which ghost caught her is still shown: M9.4).
- **A10.4** THE desk SHALL look like dark wood: a few wide planks with soft grain, knots, a little colour variation from plank to plank, and a falloff of lamp light. IT SHALL NOT show horizontal streaks of noise. IT SHALL stay dark enough for A6.1, so that the board and the paper remain the focus. THE desk SHALL be an inline drawing (A9.3).
- **A10.5** ON the level select, each page SHALL keep its ink drawing in an area of its own that the text of the page does not enter, at every window size: no drawing overlaps the name, the idea or the status of its page. THE composition SHALL be centred vertically in the window at desktop sizes, so that no large empty band is left above the pages.
- **A10.6** ON Night IV in planning, the lower half of the room SHALL read as a room, not as black: the moonlight shaft SHALL be stronger, and the level MAY add a second faint light that its world already allows (the moon at the window, the girl's candle). Gameplay information (the ghost, the tiles, the marks) SHALL stay visible, and no light SHALL be added that is not a function of the world and of time.
- **A10.7** THE screenshots of Midnight Ward in `docs/screenshots/` SHALL be taken again after A10.1 to A10.6 with `pnpm screenshots`, SHALL be the output of the last run on the committed code, and the manifest SHALL list them. `pnpm build`, `pnpm test`, `pnpm verify` and `pnpm perf` SHALL pass, and `pnpm verify` SHALL print the same lines as before (A9.1).
