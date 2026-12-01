# Design Document: object-ui

## Overview

A pass over `apps/midnight-ward/src/styles.css` and the DOM builders in `src/screens/`, plus one new module, `src/screens/hand.ts`, that makes every hand-drawn mark from a seed. The kit gets three optional CSS variables for the slot of a spec page. The engine, the levels, the solver, the sound and the scene are not touched, except the plan marks on the floor (`render/floor.ts`), which are drawn by hand in the same way. Nothing is added as an image file: every mark is inline SVG, a CSS mask from a data URI, or canvas.

## The hand (`screens/hand.ts`)

One small, pure module. It has a seeded generator (`mulberry32`, the same as `render/rng.ts`) and no `Math.random`, no `Date`, no DOM. Every function returns a string (an SVG path or a polygon), so a test can compare it with the stylesheet or with the page.

| Function | Returns | Used for |
|---|---|---|
| `seedOf(text)` | a 32-bit seed from a string (FNV-1a) | the same words give the same strokes |
| `brush(seed, width, height, taper)` | the `d` of a filled shape: a stroke whose thickness runs from `height` at the left to a fraction of it at the right, with a jitter of the centre line | the underline of a page action, the underline of an ink button |
| `penCircle(seed, w, h, loops)` | the `d` of two or three overlapping open ellipses with a wobble and a gap where the pen lifts | the ink circle, the aim of the guide |
| `penArrow(seed)` | the `d` of a curved arrow with a brush weight | the guide's arrow |
| `edge(seed, kind)` | a `clip-path: polygon(...)` string; `deckled` has a small amplitude on every side, `torn` a larger one on the long sides | `--edge-0` to `--edge-5` |
| `wobble(d, seed, amount)` | the same path with every coordinate moved by a seeded offset (arc flags and the `Z` command are left alone) | the engraved icons |
| `chalkSquare(seed, size)` | four corner ticks or a rough loop, as an array of points | the marks on the floor |
| `MANICULE` | the `d` of a pointing hand with a cuff | page actions |

The edges are generated once by `node scripts/gen-edges.mjs` and pasted into the stylesheet as `--edge-0` to `--edge-5`; `object-ui.test.ts` regenerates them and compares, so the sheet and the code cannot drift. The seeds are fixed constants (`EDGE_SEEDS`).

## Page actions

```html
<button class="page-action" id="retry" type="button">
  <svg class="manicule" aria-hidden="true">...</svg>
  <span class="words">Try again</span>
  <svg class="stroke" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 160 10"><path d="..."/></svg>
</button>
```

`pageAction(doc, text, options)` in `screens/dom.ts` builds it. The underline's path comes from `brush(seedOf(text), 160, 10, .25)` with a viewBox of `0 0 160 10` and `preserveAspectRatio="none"`, so it stretches to the words and keeps its height. It rests at `scaleX(.82)` from the left and extends to `scaleX(1)` on hover and focus; the ink goes from `--ink-label` to `--ink-paper` on paper (`--ink-bright` to `#fff3d2` on the desk). Pressed: `translateY(1px)`. The element is `inline-flex`, `min-height: 40px` (44 px for a coarse pointer), with no background, border, radius or shadow. The click sound that every `.btn` made (`installButtonClicks`) is made by `.page-action` and the bell object.

On a ledger (loss, dawn) the page action is the one primary of the page. On the diary page it is `Turn the page`. In the editor it is `Play it`. On the ending it is a link `a.page-action`.

## The bell object

```html
<button id="ring" class="bell-object" type="button">
  <svg class="bell-art" aria-hidden="true">...</svg>
  <span class="bell-label">Ring midnight</span>
</button>
```

The bell is a hand bell: a brass dome with a flared lip, a wooden turned handle, a clapper that shows under the lip. It is drawn in the engraving of the icon set at 64 x 72 px: a thick contour, a fine inner line that follows the dome, and hatching on the shaded side. The brass is a flat fill (`#c98a36` against a darker `#86521a` hatch), with no gradient. The label is a small paper slip (an edge, a tilt of -1deg, ink on paper) under the bell, 15 px, in IM Fell English. A dark contact shadow (a black `drop-shadow` with no warm colour) lies under it.

- Hover and focus: `.bell-art` rotates by 5 degrees about the top of the handle (`transform-origin: 50% 12%`), `transition: transform .18s`.
- Pressed: `animation: bell-ring .55s ease-out`, a damped rock of the bell (`-18deg`, `12deg`, `-6deg`, `0`). The click handler is unchanged: `ring()`, which plays the existing sound.
- Disabled: `.bell-art` rotated by `84deg` with a `translate`, `opacity: .62`, no filter. The label stays.
- Reduced motion: no transition, no animation. Disabled still lies on its side.

It stays the strongest object because it is the only drawing larger than 44 px on the play screen, it sits at the right of the dock beside the book, and the rest of the dock is ink glyphs.

## Edges and tilts

`--edge-0` to `--edge-5` replace `--deckle`. A paper picks one by its place: `.slip` takes `--edge-0` by default; `.folio` by `li:nth-child`; `.card` by `data-card`; `.hk-spec` by `:nth-child`; `.idea` by `:nth-child`; the others have a fixed one. Tilts are within ±1.2 degrees: the six folios at -1.2, 1.0, -0.6, 1.2, -1.0 and 0.8, the cards at -1.2, 0.9, -0.6 and 1.1. Torn edges (`--edge-4`, `--edge-5`) go to the whisper slip, the hint and the notes.

## Irregular radii

Every `border-radius` is `0` or an eight-value ellipse such as `46% 54% 50% 50% / 54% 46% 52% 48%` (the form the wax seals already use). A small set of variables, `--blob-a` to `--blob-d`, gives four such shapes, used for the focus plates, the drops and the rings.

## Proofreader's marks

```
   Insert at line 2  (aria-label)

   ‸ ________            (the caret and a short ink line; “insert here” in italic on hover and focus)
```

`.play .hk-slot` has `border: 0; background: none`. Its picture is `GLYPH.caret` (a caret `‸` with a stem, drawn in the engraving), in the margin at the left of the row; the ink line is a `::after` with a mask of a short brush stroke. The words `insert here` have `opacity: 0` and show on `:hover` (where a pointer hovers) and `:focus-visible`. `.hk-hot` thickens the line (scale 1.6 in height) with no fill.

The kit gets `--hk-slot-border`, `--hk-slot-bg` and `--hk-slot-bg-hot` (defaults: `1px dashed #a0703a`, `rgba(242, 165, 65, .12)`, `rgba(242, 165, 65, .42)`), read by `.hk-slot` and `.hk-slot:hover`. Midnight Ward sets them to `0`, `none` and `none` on `.play`, and overrides the hover border style. Scare Cue sets none of them.

The ink circle is a `::after` on the marked control with `mask: url("data:image/svg+xml,...")` of a `penCircle` path (generated once, in a variable, `--ring-ink`), `background: currentColor`, `inset: -6px -10px`, `pointer-events: none`. A control that clips (a card has an edge clip-path) draws it inside. Colour: `--ink-bright` on the desk, `--ink-paper` on paper.

## Ink buttons without a gradient

The underline that grew from the left was `background-image: linear-gradient(currentColor, currentColor)`. It becomes `.ink::after`: a 6 px tall brush stroke as a mask, `background: currentColor`, `transform: scaleX(0)` at rest, `scaleX(1)` on hover and focus, `transform-origin: left`. The replay buttons of the kit's bar and the tool's amber underline do the same with `::after`. The tray's `.tool` marks the one in hand with the ink circle, not an underline.

## The guide points like a hand

`Spotlight` keeps its dim and its holes. `.guide-aim` is an SVG of a `penCircle` (three strokes, seeded from the step id and the rounded aim position) in `--ink-bright` over a `rgba(13, 11, 10, .85)` under-stroke of a greater width, so it reads on the desk and on paper. It has no `box-shadow`, no border and no animation. `.guide-arrow` is a `penArrow` drawn the same way. The bob of the arrow stays and is off under reduced motion; the ring does not pulse any more.

## Engraved icons

`glyph(body, fine?, hatch?)` builds the frame: `<g stroke-width="2.1">` for the contour, `<g stroke-width="1.05">` for the fine lines and `<g stroke-width=".9">` for hatching, all with `stroke="currentColor"`, round ends. Every body goes through `wobble(d, seed(name), .25)`. `GLYPH` is rebuilt from a table of `{ contour, fine, hatch }` per icon. The big icons carry hatching: three short parallel lines at the shaded side. The seal marks are built the same way.

Pips: `candles(total, lit)` draws a candle 8 units wide (a lit one: a filled wax body and a flame; an unlit one: an outline body); `ticks(total, left)` draws a tally stroke (solid: a brush stroke; placed: the same stroke as an outline with a short strike across). Both keep the classes `on` and `off` on each mark. `pips()` stays as an alias for the hints (candles).

The editor's `more` is `GLYPH.tick` (an ink tick with a small upward flick, named `more` in the table) and `less` is `GLYPH.strike` (a short stroke crossed out). The clock's bells (`BELL_PIP`) get a contour and two fine lines.

## No glow

| Where | Before | After |
|---|---|---|
| `.menu-item.primary` | amber text-shadow halo | dark text-shadow only |
| `.tool[aria-pressed] svg` | amber drop-shadow | ink circle |
| `.pip.on svg` | amber drop-shadow | filled gold, no shadow |
| `.guide-aim` | amber box-shadow ring and pulse | pen circle |
| `.dock .hk-scrub` thumb | amber box-shadow glow | ink drop |
| `.dawn-card` | gold text-shadow and drop-shadow | no shadow |
| `.nights-stage h2`, `.ending-intro h2` | amber text-shadow | dark text-shadow only |
| `.folio:hover` | `brightness(1.06)` | lift only |

Kept: the lamp of the desk (`body`), the candle halo of the title's name, the flame beside a menu word, and the canvas scene.

## Marks on the floor

`render/floor.ts` draws the plan marks into a texture. `diamond()` (range), `drawGlow()` (tiles an item may go to), the coach tile, the hover tile and the cursor use `strokeRect` with a dash. They are replaced by `chalkSquare(seed(x, y), T)`: a rough loop with a gap where the pen lifts, wobbling by at most 0.08 tile, from a seed made from the tile's coordinates, so the same tile gets the same mark every frame. The strongest tile and the coach tile use two loops and a thicker line.

## Reduced motion and access

Hover tilt, swing, stroke growth and the draw-in of the aim are off under `prefers-reduced-motion: reduce`. Targets stay at 36 px (44 px coarse). Ink on paper is 4.5:1 (`--ink-paper` and `--ink-label` are checked by `ui-craft-contrast.test.ts`), strokes are 3:1.

## Control by control: before and after

Read from the screenshots in `docs/screenshots/` (after) and from the screenshots at the commit before this spec (before). Two look-and-fix passes were made over every Midnight Ward and first-night shot at 1280x720, 1920x1080 and 375x812.

| Control | Before | After |
| --- | --- | --- |
| Ring midnight | amber gradient pill with a glow | a brass hand bell engraving at the desk edge, words on a paper label, tilts on hover, swings on press, lies on its side when disabled |
| Try again, Go to Night N, Turn the page, Play it, ending action | the same gradient pill (`.btn.primary`) | serif ink line, manicule at the left, hand-drawn stroke under the words; focus is a pen circle, not a box |
| Secondary actions (Back, Share, Read the code) | outlined rounded boxes | ink words with a hand underline that runs out on hover |
| Replay buttons and scrubber | round boxes, glowing thumb | engraved icons, an ink underline for the pressed one, a plain thumb with a dark shadow |
| Selected tool, selected card | amber border and glow | ink circle (three loops); on a card it is drawn under the words |
| Open slot | dashed amber rectangle | a caret and a short ink line; "insert here" in italic on hover and focus only |
| Tutorial spotlight | perfect pulsing circle and straight arrow | rough pen circle of three loops drawn once, brush arrow |
| Icons | one even-stroke pack | engravings with thick and thin parts, hatching, imperfect curves |
| Hint pips | three circles | three small hint candles |
| Editor more/less | +/- squares | ink tick and strike marks, keyboard operable |
| Speaker and note | even-stroke icons | engraved, same sizes |
| Seals on the nights | dashed empty seals, perfect circles | wax with an irregular edge; empty ones a thin solid ring |
| Paper (cards, pages, slips, captions) | uniform rounded boxes | six seeded torn edges, tilt at most 1.2 degrees; captions are torn slips |
| Marked lines in a spec page (lit, gold, shadowed, ash) | flat rectangles | a pen wash with a hand-wobbled edge |
| Floor marks | dashed squares, perfect diamond and circle | seeded chalk loops |
| Title and menu | glow as emphasis | light only: the title is lit by the candle, a flame stands beside the focused word |

Found and fixed in the passes: the dock covered the tutorial aim at 375px, the ring on a card crossed its words, `Play it` was pale cream on paper (now dark ink), the focus box on a page action, the Prologue title under its seal, rectangular washes on marked lines, and box captions.

Still true after the passes: the arrow of a tutorial step can cover a few letters of the slip above it at 375px, and the keyboard focus of tools, toggles and ink buttons is a plain 2 px outline. Both are transient or keyboard-only and are kept for the visible-focus rule.

## Testing

- `test/object-ui-hand.test.ts`: the hand is deterministic, brush shapes taper, edges equal the stylesheet, `wobble` stays within its bound, no `Math.random` or `Date` in the module.
- `test/object-ui.test.ts`: the page action, the bell object, the marks, the pips, the glow and gradient rules, the radii, the spec coverage.
- `packages/haunt-kit/test/object-ui-slot.test.ts`: the three slot variables default to the old values.
- `ui-craft*.test.ts`, `buttons.test.ts`, `screen-fixes.test.ts`, `ending.test.ts` and others are updated where they pinned a class name or a look.
- `scripts/screenshots.mjs` keeps its checks, and takes the shots of the bell object (standing, hover, pressed, disabled) and of the page action.
