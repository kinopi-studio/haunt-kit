# Requirements Document: parchment

## Introduction

A player looked at the dawn ledger of the Prologue (the paper that says `Dawn. She is still asleep.`, its three seals, `Go to Night I` and the two spec pages under it) and said the art still looks AI-made, and asked for a parchment style. Six things on that screen read as generated:

1. **Flat cream with school-notebook ruling.** One even cream colour with blue-grey horizontal lines, like a modern exercise book (`--paper-surface` ends in a `repeating-linear-gradient`).
2. **Jagged torn edges.** Every slip has the same zig-zag `clip-path` polygon (`--edge-0` to `--edge-5`), which reads as a generic SVG filter.
3. **The pen circle is a white double outline**, thick and even like a sticker border, and the arrow crosses the words `The girl` below it.
4. **The seals are orange glossy buttons**: a `radial-gradient` disc with an inset highlight, too even, more like emoji buttons than wax.
5. **The underline under `Go to Night I` is a heavy marker blob** (a brush shape 10 px high).
6. **The spec pages under the ledger are dimmed with a flat grey overlay** (the guide's veil).

The direction: **old parchment and iron-gall ink, as in a hospital ledger of the 1890s.** Principles only; no game or product is copied.

This spec changes the look of every paper surface of Midnight Ward and the marks made on it: the ledger (loss and dawn), the spec pages, the cards, the tutorial and hint slips, the diary, the level-select pages, the editor's paper, the tooltips and the ending. It changes no level, no rule, no solve count, no sound and nothing in the engine. Scare Cue and Spec Lint keep their looks: the kit's styles are not changed except where an optional theming variable gets a default equal to the old value.

Terms:

- **Surface**: one piece of paper on the screen (a ledger, a spec page, a card, a slip, a diary page, a folio, an idea strip, the editor's ledger, a tag).
- **Parchment texture**: an RGBA picture made once at load from seeded noise: mottling, fibres, foxing, a burnt edge and a softly irregular silhouette. It is exported as an image (a blob URL) and used by CSS as a background.
- **Variant**: one seed of the texture of a class (`wide` for strips and slips, `page` for ledgers and folios). A surface takes the variant its place in the page gives it, so neighbours differ.
- **Foxing**: the small brown spots of old paper.
- **Burnt edge**: an edge that darkens and thickens toward the border, as handled paper does.
- **Drypoint ruling**: faint lines scored in the paper, in its own darker tone.
- **Iron-gall ink**: a brown-black ink. Headings are a little heavier.
- **Wax seal**: a poured blob of dark amber wax with a raised rim and a pressed emblem in relief.
- **Blind impression**: an embossed outline in the paper where a seal has not been earned.
- **Quill stroke**: a mark thick where the pen lands and thin where it lifts.
- **Sizes under test**: 1920x1080, 1280x720 and 375x812.

Requirement ids (`PM1.1`, `PM1.2`, ...) are scoped by this spec folder. The tests are in files named `parchment*.test.ts` in `apps/midnight-ward/test`. Each id has at least one test whose name starts with it, for example `PM1.2: the same seed gives the same picture`. Requirements that describe what a person sees have tests of the logic and the style rules behind them, and the last task records a look at every screenshot in a real browser.

## Requirements

### PM1 The parchment surface

**User story:** As a player, I want the paper to look like old vellum and not like a flat colour, so that the interface belongs to the world.

1. PM1.1: THE parchment texture SHALL be painted at load from at least four seeded noise layers (a low-frequency mottle, a finer mottle, paper grain and fibres) plus foxing, a burnt edge and a silhouette, into pixels that are exported as an image and used by CSS as a background.
2. PM1.2: THE texture of a seed SHALL be identical on every run: no `Math.random`, no clock and no DOM in the module that paints it.
3. PM1.3: EACH surface SHALL take one of at least six variants of its class by its place in the page (`nth-child`, a data attribute or its night), so that two neighbouring surfaces are never the same picture.
4. PM1.4: PAINTING one texture SHALL take under 5 ms (median of the seeds on a laptop), and the pictures SHALL be made once and cached: leaving and entering a screen paints nothing.
5. PM1.5: WHEN the texture is not (yet) available (no canvas, or before it is painted), THE surfaces SHALL show a static CSS fallback: a warm parchment tone with a soft mottle and a darkened inner edge, and the page SHALL be usable.
6. PM1.6: THE silhouette of a paper SHALL be a gentle wavy edge with a small chip here and there, painted in the texture's alpha channel. No paper SHALL use a zig-zag `clip-path: polygon(...)` and the six `--edge-N` polygons SHALL be gone.
7. PM1.7: THE texture SHALL be used by the ledger (loss and dawn), the spec pages, the cards, the tutorial and hint slips, the whisper, the diary, the level-select pages, the idea strips of the ending, the editor's ledger and room, the note page and the tooltips.
8. PM1.8: THE edge of every texture SHALL darken toward the border: the mean luminance of the outer 4 px SHALL be lower than that of the middle by at least 15 percent.

### PM2 No notebook ruling

**User story:** As a player, I want lines on the ledger only where a ledger has them, and faint.

1. PM2.1: NO paper surface SHALL use `repeating-linear-gradient`, a blue or grey line, or a ruling of constant full contrast.
2. PM2.2: THE ledger (the outcome and the editor's count) MAY have drypoint ruling: one wavering line per text line, in the parchment's own darker tone, at most 0.25 opaque, drawn from a seed. No other surface has ruling.
3. PM2.3: THE ledger SHALL have exactly one thin red-brown margin line. No other surface has one.

### PM3 Iron-gall ink

**User story:** As a player, I want text that looks written with a pen.

1. PM3.1: THE ink on paper SHALL be a brown-black (red channel above blue by at least 8 levels, luminance under 0.03), not `#000` and not a grey. Headings SHALL be heavier than body text (a stronger ink and a text stroke of at most 0.3 px, or a heavier colour).
2. PM3.2: THE blood-red ink SHALL stay only for a loss (`Try again`, the loss headline, the struck line).
3. PM3.3: EVERY text of a surface SHALL have a contrast of at least 4.5 to 1 (3 to 1 for a label of 17 px or more) against the darkest pixel of the parchment texture it can lie on, measured from the painted pictures of every variant (the interior: 8 px or more from the edge).

### PM4 Wax seals

**User story:** As a player, I want the seals to look like poured wax, not like buttons.

1. PM4.1: AN earned seal SHALL be an inline SVG of an irregular poured blob in dark amber wax with a raised rim, with no `radial-gradient` and no glossy disc.
2. PM4.2: THE emblem SHALL be pressed in relief: a shade on one side (lower right) and a highlight on the other (upper left) only.
3. PM4.3: EACH seal SHALL have a slightly different blob, from a seed made of its night, its place and its kind.
4. PM4.4: A seal not earned SHALL be a faint blind impression in the paper: an embossed outline (a light edge and a dark edge, offset) with no dashed ring and no fill.
5. PM4.5: THE seals SHALL keep their accessible names (`Lean seal, earned`) and their captions. The state SHALL not rely on colour alone (a filled blob against an outline).
6. PM4.6: THE challenge seal, the ink seal and the stamp of a cleared night SHALL be made the same way.

### PM5 Quill marks

**User story:** As a player, I want the marks of the guide to look pen-drawn, and never to lie on words.

1. PM5.1: THE underline of a page action SHALL be a tapering quill stroke at most 5 px high: thick start, thin tail, ending in a point.
2. PM5.2: THE guide's pen circle SHALL be one thin loop (at most 2.4 px) that overlaps itself once, in iron-gall ink on paper and in pale chalk on the dark desk. It SHALL have no under-stroke, no white double outline and no `box-shadow` ring.
3. PM5.3: THE guide's arrow SHALL be a thin quill stroke (thin at the head, at most 3 px at the tail) in the same ink as the circle, with no outline.
4. PM5.4: THE arrow SHALL be routed through empty space: from the side of the aim (above, below, left or right) where its path, at its full length or shortened, crosses no text box on the screen. IF no side is free, THE arrow SHALL not be drawn and the circle SHALL remain.
5. PM5.5: `scripts/screenshots.mjs` SHALL check at the three sizes that no sampled point of the arrow's path lies inside any visible text box of the page (not only the target's own words).
6. PM5.6: WHEN a guide or coach step aims at a spec line (the Prologue's `spec` step) or an open line (Night I's slot step), THE pen circle SHALL be an ellipse round the words or the ink that the step is about (the line number and the sentence of the line; the caret and the short ink line of the slot), lying wholly on the paper of its page and on none of the other words of the page. The page that holds the circled line SHALL have room above and under it for the ellipse. Where no ellipse fits, a rounded rectangle SHALL go round the same box. The blank card's step circles the word to tap.
7. PM5.7: `scripts/screenshots.mjs` SHALL check at the three sizes, at each step that aims at a spec line, an open line or a word of the blank card, that the pen circle contains the centre of the text box of its target, and that the circle of a line or a slot stays inside the paper of its page.

### PM6 Receding pages

**User story:** As a player, I want the pages under the ledger to sit lower and quieter without a grey sheet over them.

1. PM6.1: WHEN the ledger is open (the night is won or lost), THE spec pages SHALL recede: lower in the stack (`translateY` and a smaller shadow), a softer shadow and an ink desaturated a little. No element SHALL lie over them with a grey `rgba` background.
2. PM6.2: THE guide's steps that point at the ledger (`lost`, `lost-again`, `dawn`) SHALL not draw the veil over the page. A step that points at something else keeps its veil, in a warm brown-black and not a neutral grey.

### PM7 Tooltips

1. PM7.1: THE caption of an icon (`data-tip`) and of a toggle SHALL be a small parchment tag with the same ink, a wavy silhouette, no box-shadow and a soft drop shadow.

### PM8 Scope

1. PM8.1: SCARE Cue and Spec Lint SHALL keep their looks: the kit's `SPEC_BOOK_CSS` gains no rule that changes them, and the paper rules of the app stay scoped to Midnight Ward.
2. PM8.2: THE engine, the levels, the solver, the sound and the scene SHALL not change.

### PM9 The tells cannot come back

1. PM9.1: A TEST SHALL fail the build on: a `repeating-linear-gradient` on a paper surface, a `clip-path: polygon` on a paper, a white or doubled `box-shadow` outline on the guide, a `radial-gradient` on a seal, a marker-sized underline, and a flat grey overlay on the spec pages.
2. PM9.2: THE fit checks SHALL pass at 1280x720, 1920x1080 and 375 px wide; `pnpm verify` SHALL give the same numbers; `pnpm perf` SHALL hold 60 fps; the new-player script SHALL win the Prologue in 8 clicks or fewer.
3. PM9.3: THE screenshots of Midnight Ward and of the first night SHALL be retaken and looked at at least twice, with the question `does this look like real parchment and ink, or a generated UI?`, and what still looked generated SHALL be listed and fixed.
