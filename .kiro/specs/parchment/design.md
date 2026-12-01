# Design Document: parchment

## Overview

Three new modules, a rewrite of the paper rules of `apps/midnight-ward/src/styles.css`, and small changes to the guide, the seals and the screenshot checks.

| Module | Role |
|---|---|
| `src/render/parchment.ts` | Pure. `paintParchment(seed, kind)` returns `{ width, height, data }` (RGBA). Seeded noise only (`render/rng.ts`). No DOM, no clock, no `Math.random`. |
| `src/screens/parchment.ts` | The page side. `installParchment(doc)` paints the variants one task at a time, exports each as a blob URL (`canvas.toBlob`) and sets `--parch-wide-N` and `--parch-page-N` on `:root`; then `data-parchment="ready"`. Without a canvas the variables keep their CSS fallback. |
| `src/screens/wax.ts` | Pure strings. `waxSeal(seed, emblem, state)` returns the SVG of a poured blob with a rim and a pressed emblem, or a blind impression. |

## The texture (`render/parchment.ts`)

Two classes, because a picture stretched to the size of a surface must not be stretched by more than about 2 to 1:

| Class | Size | Used by |
|---|---|---|
| `wide` | 384 x 72 | cards, slips, idea strips, spec pages, tags, the whisper |
| `page` | 320 x 240 | the ledger, the diary, folios, the editor's ledger and room, the note page |

Six variants of each (seeds `class + index`). Layers, in the order painted into float RGB:

1. **Base mottle**: value noise on a coarse lattice (24 px cells), bilinear with smoothstep, mixes `#ecdcb2` and `#d6bc88`.
2. **Fine mottle**: the same at 8 px cells, a third of the weight.
3. **Grain**: a per-pixel hash, plus or minus 3 levels.
4. **Fibres**: 30 to 60 short curved strokes, 5 to 18 px, alternately lighter and darker, 4 to 8 levels.
5. **Foxing**: 8 to 16 soft brown spots (radius 1.2 to 4.5 px, colour `#a8703a`, at most 0.55 opaque), more of them near the edges; and, for half the variants, one large tide-line ring (a faint darker rim).
6. **Burnt edge**: from the distance `d` to the wavy edge, a darkening of `0.62 * exp(-d / 4.2)` toward `#7a5228`, a handled band of `0.12 * exp(-d / 14)` varied by a noise, and a thin ridge at `d = 2`.
7. **Silhouette**: each side has an edge position of 1.2 px plus a wave (1.3 px amplitude, about 40 px long, and a finer 0.6 px one), the corners are rounded by 2 to 4 px, and one to three chips of radius 2.5 to 5 px are bitten out. The alpha is the antialiased result. The polygon `clip-path` is gone.

The darkest interior pixel (8 px from the edge) has a luminance of at least 0.30, so ink at 0.012 has a ratio of at least 5.5 to 1. A test paints all twelve variants and measures it (PM3.3).

Cost: the `page` class is 77k pixels, the coarse noise is sampled from a lattice and the grain is one hash, so a texture takes about 2 to 4 ms. The test takes the median of the twelve and asserts under 5 ms.

## The installer (`screens/parchment.ts`)

`installParchment(doc, win)`: if there is no 2D canvas, it sets `data-parchment="static"` and returns. Otherwise, for each of the twelve textures in turn (one `setTimeout(0)` each, so no task is longer than one texture and a title screen is never held up): paint, `putImageData`, `toBlob`, `URL.createObjectURL`, and set the variable. When all twelve are in, it sets `data-parchment="ready"`. Calling it again does nothing. `scripts/screenshots.mjs` and `scripts/new-player.mjs` wait for the `ready` mark.

## The stylesheet

- `:root` defines `--parch-fallback` (a warm tone with two soft radial mottles, as a gradient image) and `--parch-wide-0..5`, `--parch-page-0..5`, each `var(--parch-fallback)` until the installer overrides it.
- One grouped rule gives every paper `background-image: var(--tex)`, `background-size: 100% 100%`, no colour and no `clip-path`. Each surface sets `--tex` by place (`.card[data-card="2"]`, `.play .hk-spec:nth-child(3n+2)`, `.folios li:nth-child(n)`).
- Until the texture is ready the same papers have a small irregular `border-radius` and an inset `box-shadow` (the fallback burn); when `data-parchment="ready"` is set neither applies.
- Papers have a soft `filter: drop-shadow` of their own (the silhouette is in the alpha, so the shadow follows it). The container shadow of `.side` is kept for the stack.
- The ledger (`.verdict`, `.draw-ledger`) has a `::before` inset 6 px, holding the drypoint ruling tile (`--drypoint`, 256 x 23 px, one wavering line at 0.22 opaque, in `#6e4c24`) and the margin line (`--margin-line`, a thin wavering `#8a3b28`). Both are drawn from a seed by `screens/hand.ts` and written between the `marks` markers by `scripts/gen-marks.mjs`.
- Ink: `--ink-paper: #2a1d12` (iron-gall brown-black), `--ink-label: #3a2814`, headings use `--ink-head: #1d130a` with `-webkit-text-stroke: .2px`. Blood red for a loss is `--ink-blood-paper`, unchanged.
- Tooltips: `[data-tip]::after` and `.toggle .caption` take the `wide` texture with the same ink, no clip-path.

## Wax seals (`screens/wax.ts`)

`blob(seed, r)` returns a closed path of 14 points on a circle of radius `r`, each moved by up to 12 percent, smoothed with quadratic curves. An earned seal is four layers in one `<svg viewBox="0 0 40 40">`:

1. the shadow: the blob moved (1.2, 1.6), `#2a1608` at .35;
2. the body: the blob, `#6c3f10`;
3. the raised rim: the blob scaled .84 with a `#4e2c0a` stroke of 1.6 and, on the upper-left only, a lighter `#b07a34` arc (a half-stroke clipped by a rectangle);
4. the emblem, three copies: shade (`#3a1f08`, offset +.7,+.8), highlight (`#d9a65c`, offset -.6,-.7, at .75) and the face (`#52300c`).

A seal not earned is the blob outline and the emblem outline twice: a light line (`#fff3d2` at .5) offset (-.7,-.7) and a dark line (`#3a2814` at .35) offset (+.7,+.8), no fill. The blob seed is `seedOf(kind + place)`. The challenge seal, the ink seal and the stamp use the same function with their own emblem (a star, a quill, a tick).

## Quill marks

- The underline of a page action: `brush(seed, 160, 5, .08)`, so it is at most 5 px high, thick at the start and ending in a point.
- The pen circle: `penLoop(seed, w, h, shape)` is one centre line that starts at an angle, runs 1.12 turns and drifts in radius, so it overlaps itself once. It is a single stroked path of 2.2 px (`.pen`), drawn in `var(--guide-ink)`, which is the iron-gall ink on paper and `#e9dfc4` (chalk) on the desk. The `--ink-ring-*` masks of tools and cards use the same single loop.
- The arrow: `penArrow(seed, length)` is a filled quill shape (2.6 px at the tail to a point) and a head of two thin strokes, with no outline. Its length is 72 and may be shortened.
- **Routing** (`routeArrow` in `screens/spotlight.ts`, pure): given the aim's box, the preferred side, the window and the text boxes of the page, it tries the sides in order (preferred, then the others) and the lengths 72, 56, 40 and 28, and returns the first whose path (the centre line sampled at 24 points, thickened by 3 px) crosses no text box and stays in the window; otherwise `null`. The arrow is drawn in a box rotated for the side (`above`, `below`, `left`, `right`). `play.ts` passes the line boxes of every visible text (`wordBoxes(root)`), minus the guide layer.
- The surface of the aim (`paper` when the target is inside a paper surface, otherwise `desk`) is written as `data-surface` on the layer; the stylesheet picks the ink.

## Receding pages

`.play[data-phase="won"] .hk-spec, .play[data-phase="lost"] .hk-spec` get `transform: translateY(3px) scale(.985)`, a smaller softer shadow (`filter: drop-shadow(0 1px 2px ...)`) and `color` mixed toward the paper by `saturate(.8)` on the text only (`.hk-line` has `filter: saturate(.75)`), so the ink is a little paler and no layer covers them. The steps whose spot is the verdict have `dim: false` in `guide.ts`; the veil of the other steps is `rgba(18, 11, 6, .52)`.

## Look passes

Each pass asked of every shot (the dawn, the loss, the Prologue's guide steps, Night I, the level select, the diary, the editor, the ending, at the three sizes): *does this look like real parchment and ink, or a generated UI?*

**Pass 1** (after tasks 2.1 to 9.1) found, and the fix list of this task made right:
1. The ledger had no ruling at all after the notebook lines went, and when it came back as one tile under the whole page its lines ran through the text of the loss (`2 cards are still in your hand` looked struck). Fix: the drypoint lines are drawn under each block of text, anchored to its foot, so they follow the text wherever the layout puts it (`.verdict p`, `.verdict .head`, `.draw-ledger p`, `.draw-ledger .target`), 0.8 px under the baseline.
2. The pen circle round `Go to Night I` and `Try again` reached out over the dark wood, where ink on the desk cannot be seen. Fix: its width is clamped to the paper the action is written on (`.verdict`, `.journal-page`, `.draw-ledger`), and its height is a fifth smaller so that it does not touch the line above.
3. The arrow of the dawn was a 28 px stub from below, beside `The girl`. Fix: every side is tried at one length before the arrow is shortened, so a free side at full length (here: to the right, over empty paper) wins over a stub.
4. The seals were round discs of one colour whose emblem could not be read. Fix: 11 lumpier points (up to 17 percent), a darker body, an emblem 0.86 of the seal with a lit upper-left edge at 0.95.
5. The challenge seal sat on the third seal at 1280 px. Fix: seals of a folio are 31 px on a desk, the challenge seal is 8 px from the edge.
6. The diary shot was taken half faded in and the pen circle half drawn. Fix: the screenshot waits 700 ms.

**Pass 2** (after the fixes, the full set retaken) found, and fixed:
1. Two loops one over the other at the dawn of Night I (the coach's `.pulse` ring and the guide's circle). Fix: `body:has(.guide ... [data-guide-aim])` hides the coach's ring while the guide draws its own.
2. The fold of a spec page was a hard dark triangle, a UI dog-ear. Fix: a softer fold, parchment to shadow over four stops.
3. The flat light band behind a struck line (`--mk-struck-bg`) was nearly white. Fix: `rgba(238, 226, 192, .8)`.

What still reads as a little generated, and is left: the spec page's `hk-mark-lit` band (a dark strip with amber text) in the replay is the kit's own mark and keeps its CCTV-like look; the brass rivets of the board's frame are CSS radial gradients (not a seal).

Measured, not guessed: a texture takes a median of 3.40 ms to paint in the browser (`data-parchment-ms`) and under 5 ms in the test; the guide's arrow was checked against every text box at 45 steps over the three sizes (sides taken: above 27, right 12, below 3, left 3); `pnpm perf` held 60.2 frames per second; the Prologue is won in 8 clicks.

## Before and after

| Surface | Before | After |
|---|---|---|
| Ledger (loss and dawn) | Flat cream with blue-grey notebook lines, a zig-zag edge, glossy orange seals, a marker underline | Painted vellum with foxing and a burnt wavy edge, drypoint lines under each line of text and one red-brown margin line, iron-gall ink, dark amber wax seals, a 5 px tapering quill underline |
| Spec pages | One cream, zig-zag edge, dimmed by the guide's grey veil under an open ledger | Own variant of the painted vellum each; under a ledger they lie 4 px lower, softer shadow, paler ink, no veil |
| Cards | The same cream and ruling, four zig-zag edges | Four variants of the wide vellum, wavy edges, tilt kept |
| Tutorial and hint slips | Cream slip with torn polygon | Wide vellum, the ghost's hint in teal iron-gall ink on it |
| Diary | Cream, notebook lines, one deckle | Page vellum with a burnt edge, no ruling |
| Level-select pages | Six cream pages with six polygons, gradient stamps and orange seals | Six variants of page vellum, wax stamps and seals, blind impressions for what is not earned, challenge and ink seals as impressions or wax |
| Editor | Ruled cream count, cream room grid | The count is a ledger (drypoint, margin line), the room grid is vellum |
| Tooltips | A flat cream tag with a polygon edge | A small parchment tag of the wide vellum with a soft drop shadow |
| Ending | Cream strips with orange seals | Vellum strips with wax seals and blind impressions |
| Pen circle | Three loops over a dark under-stroke, white, like a sticker border | One thin loop that crosses itself once, ink on paper, chalk on the desk |
| Arrow | A thick white brush arrow that crossed `The girl` | A thin quill arrow, routed to a free side or shortened or left out; checked against every text box |
