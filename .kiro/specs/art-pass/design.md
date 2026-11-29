# Design Document: art-pass

## Overview

The art pass adds three things to the renderer and one thing to the page. It does not change what the scene knows (`setWorld`, `setPhase`, `setMarks`, `setChips`, `hit`, `actorPoint`) or what the screens call.

```
                         ┌───────────────────────── Scene.draw(now) ─────────────────────────┐
 static, cached          │ 1  Backdrop  (void, floor strips, back wall elevation, wall tops)  │  copied
 offscreen               │ 2  Depth list (side walls, front ledge, bed, items, characters)     │  per frame
                         │ 3  Light map  ── multiply ──▶  scene                               │
                         │ 4  Additive warm light (lighter), dawn sweep, motes, dust          │
                         │ 5  Plan marks (range diamonds, coach, cursor) on the floor         │  not dimmed
                         │ 6  Post layer: grade + vignette (cached) + grain tile              │
                         │ 7  Capture pulse (red vignette)                                    │
                         │ 8  Chips and labels (`I`, `II`, `girl`, `L2`)                       │  crisp
                         └─────────────────────────────────────────────────────────────────────┘
```

All drawing is Canvas 2D. Nothing is a file. A texture is painted with a seeded generator into an offscreen canvas the first time it is needed, and copied afterwards.

## Module layout

```
apps/midnight-ward/src/render/
  rng.ts          mulberry32(seed), hash2(x, y, k): the only source of "randomness"
  materials.ts    painters: wallpaper, wainscot, plaster, boards, rug, stains, cracks, curtains  (static, cached)
  walls.ts        wallBlocks, brightness, drawWallBlock (side and front faces), drawBackWall (strips), ledge, AO
  floor.ts        FloorLayer: base boards + rug + AO (cached), plan marks overlay
  light.ts        LightLayer: lights(world, time), light map, multiply, additive pass; candleLight(distance)
  post.ts         PostLayer: grade + vignette (cached), grain tile, red pulse
  ambient.ts      dust motes, fog, dawn motes: pure functions of time and a seed
  sprites.ts      wisp (two silhouettes), girl (sitting), bed, bell, salt, candle, chips
  scene.ts        orchestration (as before) + the layers above
apps/midnight-ward/src/
  styles.css      desk, diorama frame, paper, buttons, bell track, title, level select
  screens/*.ts    DOM for the seal button, bell track, title composition, level pages
```

## Determinism (A1.7, A2.3, A2.7, A5.5)

`rng.ts` has `mulberry32(seed)` and `hash2`. Painters take a seed derived from the tile or the material name. Nothing under `render/` calls `Math.random` or `Date`; the frame's time is the `now` that `Scene.draw` receives, and under reduced motion the scene replaces it with 0. A test scans the sources of `render/` for `Math.random` and `Date`.

## Room materials (A1)

**Elevation painting.** The back wall is painted once as a flat picture of its south face: `w` tiles wide and 1.25 tiles tall, 128 px per tile. From the floor up: skirting (0 to 0.14), wainscot panels (0.14 to 0.5) with a dado rail, then damask wallpaper to the top. The damask is one 128 px motif tile (two mirrored bezier leaves around a diamond with a small bloom), repeated with a half-drop; it is painted at a low contrast in a faded colour, then a fade gradient, stains (soft ellipses and drips) and cracks (jagged polylines from a seeded walk) are painted over it. The window is cut in at `windowColumn`: frame, pane gradient, mullions, a sill. Curtains are painted as two separate pictures (left and right) so that they can sway when drawn.

**Projecting it.** The south face of the back wall is a trapezoid (its top is nearer the camera than its bottom), so it is drawn like the floor: in horizontal strips, each at the width of its height (`project` at the strip's z), 24 strips. This is exact, so the wall seams meet the side walls.

**Side walls and the ledge.** Their faces are small, so one affine transform from the texture to three corners of the face (`ctx.transform`) is enough. The face is first filled flat (as before, so the silhouette is exact), then the plaster picture is drawn clipped to the face, then a worn lower band and a thin light edge are stroked. Plaster pictures are cached in four variants and the variant and the cracks are chosen by `hash2(x, y)`. The front ledge's south face is a dark section with a lighter core band and a lit top edge (a 1.5 px line in warm parchment) so that it reads as the cut edge of a thick floor.

**Floor.** The floor texture is 128 px per tile. Each tile is painted as boards running east to west: a row of boards of random length (4 to 8 per tile row, staggered), each with a base tone, grain lines (thin, slightly wavy polylines), knots, and a dark gap. A worn path is a pale scuffed band that runs from below the window toward the bed (a polyline of tiles, drawn with a wide soft stroke at low alpha). A rug is a rectangle under the bed with a border, a pattern and a fringe. Ambient occlusion is a linear gradient from each wall edge (24% of a tile deep) and a radial gradient in each inner corner. All of it is in the cached base.

## Lighting (A2)

The old floor mask (darkness with holes) goes. Light is one screen-space layer over everything.

```
lights(world, time) -> Light[]   { x, y, z, radius, color, strength, kind: 'candle' | 'moon' | 'ghost' | 'girl' }
```

The girl's flame is the main candle: `{ x: girl.x + 0.7, y: girl.y + 0.5 }`. Lit candle items are the others. The window gives the moonlight shaft (a quad light from the window to the floor, drawn as a gradient polygon), and each ghost gives a small teal light.

`LightLayer.draw(ctx, cam, input)`:

1. Fill the light map with the ambient colour: `ambient(darkness)` times a cool tint (`[0.8, 0.9, 1]`), at least 0.12 per channel.
2. Switch to `lighter` and add each light as an elliptical radial gradient (width `radius * scale`, height `0.62` of that, because light spreads over a floor seen at a pitch) and a smaller vertical gradient above it so that nearby wall faces are lit too. Candle lights are warm (`[1, 0.78, 0.5]`), moonlight cool (`[0.5, 0.65, 0.8]`), ghosts teal (`[0.3, 0.7, 0.65]` at low strength).
3. Multiply a corner falloff (a radial gradient from white to near black) so that the corners fall off.
4. The light map is drawn at half size and copied onto the main canvas with `multiply`, scaled up. A smooth map scales well.
5. In `lighter`, draw a warm bloom at each candle at full size, and the dawn sweep.

**Flicker.** `flicker(time, seed) = 1 + 0.045 sin(t/83 + s) + 0.03 sin(t/37 + 2.1 s) + 0.02 sin(t/171 + 4.7 s)`, scaling the candle radius and strength. Under reduced motion `time` is 0 and the value is a constant.

**Lit by distance.** `candleLight(d, reach = 4.5) = clamp01(1 - d / reach)^1.4`. A sprite is told `lit` and `side` (which side the candle is on). It draws a warm rim along that side (a gradient from the edge) and its contact shadow gets `0.25 + 0.35 * (1 - lit)` opacity and lengthens away from the candle.

**Phases.** `DARKNESS` keeps its values (plan 0.22, night 0.72, dawn 0.08, caught 0.8); the ambient factor is `max(0.12, 0.5 - 0.4 * darkness)` (raised from 0.44 after the first look at the screenshots, because the room read too dark), so planning is about 0.41, a night is 0.21 and a capture is 0.18. At dawn, the ambient is lifted by the sweep.

## Post layer (A3)

`PostLayer(make)` has `resize(w, h)`, which paints, once, a surface with a vertical grade (cool at the top corners, warm in the middle and low, as `rgba` in a normal blend, at a low alpha), a vignette (a radial gradient to black) and a faint scanline-free edge darkening. `draw(ctx, now, reduced)` copies it, then draws the grain: a 128 px tile of seeded noise painted once, drawn with `drawImage` repeated over the canvas at an offset taken from `floor(now / 80)` through `hash2`, so it changes about 12 times a second, and at `0` under reduced motion. `pulse(ctx, k)` draws the red vignette of a capture: a radial gradient in blood red whose alpha follows a single hump `sin(pi * k)`, then holds a thin edge.

The chips are drawn after all of this.

## Characters (A4)

Sprites keep the convention: tile units, origin at the feet, `upright()` places them. `upright()` gets `lit` and `side` and draws a softer, longer shadow away from the candle.

**Ghost.** `drawWisp(ctx, look)` with `look.kind` (`'hood' | 'tatter'`), chosen by `silhouetteOf(numeral | id)`. Wisp I is a hooded teardrop (a round crown that narrows to a point, three hem tails); Wisp II is a taller, narrower tattered shape with a pointed crown and five uneven tails and a long trailing wisp. Both have a vertical gradient body (bright at the top, nearly clear at the hem), so that the floor shows through the bottom, hollow eyes (an ink ellipse with a thin lit rim), a hem built from sine tails, a faint trail of three fading puffs behind, and a faint teal halo. The mouth opens when `look.open` is above 0 (capture).

**Girl.** `drawGirl(ctx, breath, pose = 'bed')`. In bed she is sitting up: the pillow behind her, her gown and torso, arms, one holding a candle, long dark hair, a face with two small eyes and a mouth. The blanket is drawn over her lap and legs by `drawBedFront`, so she sits in the bed and not on it. She is 1.3 to 1.5 times the height of a ghost.

**Bed.** `drawBedBack(ctx)` is the iron headboard (two uprights, a top rail, bars, finials) and the pillow; `drawBedFront(ctx, lit)` is the footboard (lower), the blanket with folds and a turned-down sheet. The scene draws `bed back`, `girl`, `bed front` as three drawables with the same depth key plus small offsets, so the order is fixed.

**Items.** Bell: a brass hand bell with a turned wooden handle at the top and a clapper that swings. Salt: a mound on a small dish with a few grains. Candle: a wax stub with drips in a holder with a ring handle, a flame with a core.

## Motion (A5)

`Scene` keeps, for each ghost, its last three drawn positions with their times. A ghost is drawn at its eased position; the afterimage is the same sprite at the three previous positions, each at 0.28, 0.16 and 0.08 of its alpha (`globalAlpha`), only while `now - moveStart < tickMs + 140`. Nothing is kept under reduced motion.

**Capture.** `k = clamp01((now - since) / CAUGHT_MS)`. The darkness eases to 0.8 as before. The red pulse is `PostLayer.pulse(ctx, k)`. The ghost that is on the girl's tile (the ghost whose tile equals hers; with none, the nearest) lunges: its scale goes `1 + 0.45 * ease(k)` and its position moves 0.18 tile toward the camera, and its mouth opens by `ease(k)`.

**Dawn.** `k = clamp01((now - since) / DAWN_MS)`. The ambient goes up to 0.62 with a warm tint. A warm sweep (a diagonal gradient band whose centre moves from the window across the room as `k` goes 0 to 1) is added in `lighter`. Each ghost dissolves: its alpha falls from 1 to 0 over `k` in 0.1..0.7, and motes (up to 16 per ghost, positions from `mulberry32(hash(id))` and `k`) rise from where it stood and fade.

**Ambient life.** Dust: 26 motes inside the moonlight shaft, each at a position that is a function of time and its index (slow drift, a gentle sine sway, wrapping), drawn as 1 to 2 px dots with a low alpha. Curtains: the curtain pictures are drawn in 6 strips each, shifted by `sin(t/1400 + strip) * 1.2 px`. The candle flickers (above). The ghosts bob: `0.04 sin(t/420 + phase)`. Under reduced motion every one of these is a constant.

## Desk and paper (A6)

CSS only, with data URIs in the stylesheet.

- **Desk.** `body` gets a dark wood surface: `repeating-linear-gradient` for the planks, an inline SVG `feTurbulence` (stretched in x) for the grain, and a `radial-gradient` pool of lamp light that is brightest above the board and falls off to the edges.
- **Diorama frame.** `.canvas-box` gets a dark wood frame (a border built from gradients), an inset shadow, a brass corner at each corner (a small pseudo-element), and a lit top edge.
- **Paper.** A custom property `--paper-noise` holds an SVG data URI (`feTurbulence` with `baseFrequency` 0.8, two octaves, a `feColorMatrix` that makes it a warm, low-alpha speckle). A second one, `--paper-stain`, is a bigger, lower-frequency stain. Cards and spec pages use `background: var(--paper-noise), var(--paper-stain), linear-gradient(...ruled lines...), var(--parchment)`. The deckled edge is a `mask-image` of an SVG with an irregular edge (`feTurbulence` + `feDisplacementMap` on a rect) or, where a mask is not wanted, a `clip-path: polygon(...)` with slightly off-grid points. The curled corner is a `::after` triangle with a gradient. The shadow is layered `box-shadow` (and `filter: drop-shadow` on the masked element, because a mask clips box-shadow).
- **Cards.** `.card:nth-child(n)` rotates by a fixed angle from a short table (`-1.6deg`, `1.1deg`, ...), set with a CSS variable `--tilt`. On hover and `:focus-visible` the card gets `transform: translateY(-4px) rotate(0deg) scale(1.02)` and a larger shadow, with a `transition` of 160 ms; on `:active` and after being placed, a 120 ms settle.
- **Spec pages.** `.book .hk-spec` is restyled with the same paper in the app stylesheet (`.play .hk-spec`, higher specificity than the kit's rule). The kit's mark classes keep their colours, with their background alphas retuned in the app stylesheet only where the new paper makes them unreadable.
- **Contrast.** The ink is `#2a2118` on a paper that is never darker than `#cdb98a` in the stained corners: the ratio is above 7. A test computes the ratio of every text colour used on paper against the lightest and darkest paper colour (both read from CSS custom properties).

## Buttons and HUD (A7)

- The seal: `.btn.seal` is a 56 px circle (the wax) built from radial gradients (a lit edge, a dark core, a pressed ring), with an inline SVG bell as its mark, next to its text on a brass plate. On `:active` it translates 1 px and its shadow shrinks.
- `.btn` becomes a leather plate: a dark gradient, a 1 px brass border, an inner highlight. `.btn.primary` is the brass plate.
- The bell track: `.pips` holds twelve `<svg>` bells, with classes `on` (amber, with a glow), `now` (swings once with a CSS animation) and the rest dark. `renderClock` sets the classes as it set the dots.
- The tray tools show the same bell, salt and candle drawings as small SVGs (`ICONS`) in the colours of the props.

## Title and level select (A8)

The title is a canvas (`TitleScene`, in `render/title.ts`) with no relation to the play board's map. It paints, from back to front: the night wall with its wallpaper and wainscot (the same elevation painter, wider), a big window at the right with moonlight and a ghost (the same `drawWisp`) that drifts slowly across it, the girl's bed in a lit pool at the left with the girl and her candle, two layers of fog (soft noisy bands that drift at different speeds, painted from a cached noise tile), then the light layer and the post layer. The DOM title sits over it: the title in `IM Fell English` with a warm glow, whose strength follows the candle's flicker through a CSS custom property set at about 10 fps (or fixed under reduced motion). The rest of the screen is the desk.

The level select is the desk with three pages (`.folio`) in the paper style, slightly rotated and overlapping at the edges on desktop, each with its numeral in large ink, its concept, its lesson, and the state at the bottom. A cleared night has a red wax stamp with a ✓ (and the words `Cleared`).

## Performance (A9.4)

A frame does: one copy of the backdrop; the depth list (about 30 wall blocks and up to 6 sprites); a light map of half size (a fill and about 6 radial gradients) copied once with `multiply`; additive blooms; one copy of the post surface; one copy of the grain; and the chips. The expensive things (floor boards, wallpaper, plaster, the grade, the vignette, the grain tile) are painted once. The backdrop is rebuilt only when the size changes or the plan marks change. `scripts/perf.mjs` drives Playwright: Night I at 1920x1080, `Ring midnight`, then counts `requestAnimationFrame` callbacks over 3 seconds of replay and prints the number.

## Changes made while building

These differ from the text above and are what the code does.

- **Ambient.** `max(0.12, 0.5 - 0.4 * darkness)`, not 0.44. The falloff edge of the candle and the window wash were raised with it (`light.ts`).
- **Ghost glow.** Each ghost adds a small teal bloom to the light map, so a ghost reads in a dark room. Its body gradient alphas are 0.74 and 0.24.
- **Wall rims.** `drawWallRims` in `walls.ts` is called from the scene after the light and draws the moon and warm rim lines on wall edges, so the lit walls keep a clear edge.
- **Thin outer walls.** Outer walls are slabs of `WALL_THICKNESS` 0.34 (`slab()` in `walls.ts`), with `WALL_BACK` 1.7, `WALL_SIDE` 0.7 and `WALL_FRONT` 0.26. The camera hull tests were changed to match.
- **Title.** The title is built by `Services.makeTitle` (tests use `stubTitle` from `test/fixtures/services.ts`).
- **Line chips.** The `L1` chip stands above a character's head (lift 1.62 for a ghost, 2.95 for the girl in her bed), not on the face.
- **Tray.** The tray rows have a 12 px row gap so that two tilted cards do not touch.

## Errors and edge cases

- A canvas without `createPattern` or a context that returns `null` for a surface falls back to the plain drawing (the tests use a recording context that has neither).
- A window narrower than 320 px still works; the light map and the backdrop scale with the canvas.
- `prefers-reduced-motion` is read each frame, as before: the scene stops redrawing when nothing changes.
- A map without a bed draws no bed and no rug. A map without a window column draws no shaft.

## Testing

Each requirement has tests whose names start with its id. Painters are tested on the recording context for determinism (two runs give equal call lists), for what they draw (a pattern repeats, cracks exist, the floor has gaps), and for caching (a second frame adds no painting calls to the cached surfaces). Light tests check the list of lights, the flicker, the minimum ambient, the order of blend modes and `candleLight`. Post tests check that the chips are drawn after the post copy. CSS tests read the stylesheet. A contrast test computes WCAG ratios. A browser check (`pnpm screenshots`, `scripts/perf.mjs`) covers the layout and the frame rate.
