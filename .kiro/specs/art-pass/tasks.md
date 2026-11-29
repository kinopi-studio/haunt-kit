# Implementation Plan: art-pass

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not touch `packages/haunt-kit`, the solver, the levels or `apps/scare-cue`. `pnpm verify` must print the same lines and counts as before. Where a requirement replaces older test text (the floor mask, the flat capture tint, the dots of the clock), change the old test to match and say so in the commit body.

- [x] 1.1 Spec and steering
  - `.kiro/specs/art-pass/{requirements,design,tasks}.md`; `.kiro/steering/game-feel.md` gets the five principles and the new art rules (light map, post layer, one line weight, silhouettes, paper, reduced motion).
  - Test: the steering file names the five principles and the art rules; every requirement id of this spec has a test (checked at the last task).
  - _Requirements: A9.8_

- [x] 2.1 Seeded generator and material painters
  - `render/rng.ts` (`mulberry32`, `hash2`), `render/materials.ts` (wallpaper tile, wainscot, plaster variants, boards, rug, stains, cracks, curtains), each painted into a surface from the `SurfaceFactory` and cached by name.
  - Tests: the same seed gives the same calls, a second request does not paint again, no `Math.random` or `Date` in `render/`, cracks depend only on the tile.
  - _Requirements: A1.1, A1.2, A1.7_

- [x] 2.2 Walls: back wall, window, side walls, front ledge
  - `render/walls.ts`: the back wall elevation in strips, window with frame and curtains, plaster side walls, the dark cutaway ledge with a lit top edge. Old wall tests changed where the window moved into the elevation.
  - Tests: strips are as wide as the wall at their height, the window is drawn once at its column, side faces draw plaster and cracks from the tile, the ledge has a lit edge and a core.
  - _Requirements: A1.1, A1.2, A1.3, A1.5_

- [x] 2.3 Floor: boards, worn path, rug, ambient occlusion
  - `render/floor.ts`: a cached base with boards (grain, gaps, staggered ends), the worn path, the rug under the bed, AO along walls and in corners. 128 px per tile.
  - Tests: gaps and grain exist, ends are staggered, the rug is only where there is a bed, AO is drawn along every wall edge and each inner corner, the base is painted once.
  - _Requirements: A1.4, A1.6, A1.7_

- [x] 3.1 The light map
  - `render/light.ts`: lights from the world and time, the half-size light map, `multiply`, additive bloom, moonlight shaft, ghost glow, corner falloff, flicker. The floor mask and the old screen bloom are removed. The marks of the plan move to an overlay drawn after the light.
  - Tests: the list of lights, the flicker is a function of time and fixed under reduced motion, the ambient floor of 0.12, blend order (multiply then lighter), the map is at most half size, marks come after the light.
  - _Requirements: A2.1, A2.2, A2.3, A2.4, A2.5, A2.7_

- [x] 3.2 Sprites are lit by distance to the candle
  - `candleLight`, `upright` gets `lit` and `side`, contact shadows follow it, a warm rim on sprites.
  - Tests: 1 at the candle, 0 at the reach, monotone; the shadow is weaker near the candle; the rim is drawn on the side of the candle.
  - _Requirements: A2.6_

- [x] 3.3 The post layer
  - `render/post.ts`: cached grade and vignette, grain tile at a changing offset, still under reduced motion, chips drawn after it.
  - Tests: the grade and vignette are painted once per size, the grain offset changes with time and not under reduced motion, the chips come after the post copy.
  - _Requirements: A3.1, A3.2, A3.3, A3.4_

- [x] 4.1 Ghosts
  - `drawWisp`: translucent gradient body, rippling hem, hollow eyes, a trail, a halo, two silhouettes (`hood` and `tatter`) chosen from the numeral.
  - Tests: the two silhouettes draw different outlines, the same numeral always gives the same one, the body is translucent, the hem moves with time and not under reduced motion; P2.2 tests still pass.
  - _Requirements: A4.1, A4.2, A4.5, A4.6_

- [x] 4.2 The girl and her bed
  - `drawGirl` sitting up, `drawBedBack`, `drawBedFront`, the three drawables in order, candle flicker.
  - Tests: she is at least 1.3 times as tall as a ghost, bed back then girl then bed front, the label stays, she is still cream with an amber flame, P2.x tests still pass.
  - _Requirements: A4.3, A4.5, A4.6_

- [x] 4.3 Items
  - Bell, salt and candle as small detailed props with contact shadows that follow the light.
  - Tests: each draws a shadow and detail, the bell has a handle and a clapper that swings with time and not under reduced motion, tools in the tray use matching icons.
  - _Requirements: A4.4, A4.5, A7.5_

- [x] 5.1 Life in the room
  - `render/ambient.ts`: dust in the moonbeam, stirring curtains, ghost bob; all pure functions of time, fixed under reduced motion.
  - Tests: dust stays inside the shaft and drifts, curtains shift with time, everything is constant under reduced motion.
  - _Requirements: A1.3, A4.5_

- [x] 5.2 Easing and afterimage
  - Ghosts ease between tiles and leave up to three fading copies; none under reduced motion.
  - Tests: at most three copies with falling alpha, gone shortly after the move, none under reduced motion or on a jump.
  - _Requirements: A5.1, A5.4, A5.5_

- [x] 5.3 Capture and dawn
  - The room darkens, the red vignette pulses once, the ghost lunges with an open mouth. At dawn warm light sweeps from the window and the ghosts dissolve into motes. Final states at once under reduced motion.
  - Tests: the pulse rises and falls once, the lunge scales and moves, the sweep moves from the window across the room, motes rise and fade, reduced motion shows the end state at the first frame.
  - _Requirements: A5.2, A5.3, A5.4, A5.5_

- [x] 6.1 Desk and diorama frame
  - Desk wood, lamp light pool, the framed box around the board (CSS, data URIs only).
  - Tests: the styles hold the desk, the pool and the frame; no `url(` to a file or to the network.
  - _Requirements: A6.1, A9.3_

- [x] 6.2 Paper cards and spec pages
  - `feTurbulence` data URIs, deckled edge, ruled lines, page corner, drop shadow, tilt and lift, kit mark states kept, all in the app stylesheet.
  - Tests: the paper variables and rules exist, hover and focus lift, reduced motion turns off the transition, WCAG AA for every text colour on the lightest and the darkest paper, the kit's styles are unchanged.
  - _Requirements: A6.2, A6.3, A6.4, A6.5, A6.6, A6.7_

- [x] 7.1 Seal and brass buttons
  - `Ring midnight` as a wax seal, brass primary buttons, leather plates for the rest, consistent on title, level select and play.
  - Tests: the seal has a bell mark and a text, buttons keep their heights and focus ring, `Try again` and `Begin` use the primary look.
  - _Requirements: A7.1, A7.2, A7.4_

- [x] 7.2 Bell track
  - Twelve bell icons in place of the dots: lit, current (swings once) and dark; hidden from screen readers; the label stays.
  - Tests: twelve icons, the first `cursor` are lit, the current one has the swing class, reduced motion has no animation.
  - _Requirements: A7.3_

- [x] 8.1 Title screen
  - `render/title.ts`: its own composition on a canvas with fog layers, the window and a drifting ghost, the girl in her lit bed, the light and post layers; the title lit by the candle glow.
  - Tests: the title does not build the play board's scene, fog and ghost move with time, a still frame under reduced motion, the texts of M2.1 are present.
  - _Requirements: A8.1, A8.2, A8.3, A8.5_

- [x] 8.2 Level select
  - Pages in the paper style on the desk, a wax stamp on a cleared night, lift on hover and focus.
  - Tests: one page per level, a cleared page has the stamp and ✓, none is locked, the styles lift.
  - _Requirements: A8.4, A8.5_

- [x] 9.1 Frame rate and the screenshot harness
  - `scripts/perf.mjs` (Playwright, 1920x1080, 3 seconds of replay); `scripts/screenshots.mjs` takes the title, level select, Night I planning, replay at bell 4, loss, win at dawn, Night IV planning (1920x1080 and 1280x720) and Night I planning at 375x812.
  - Tests: the scripts contain what they must; the number is read from a real run.
  - _Requirements: A9.4, A9.7_

- [x] 9.2 Look at it, fix it, save the screenshots
  - Build, preview, screenshots at all sizes. Look at every screenshot as an art director, fix what is weak, take them again; at least two rounds. Save them to `docs/screenshots/`, update the manifest. Record the fps. Every requirement id has a test.
  - Three rounds. Round 1 raised the ambient to 0.5, added the wall rims and the ghost glow, and brightened the wallpaper. Round 2 lifted the line chips off the faces and gave the tray cards room. Round 3 raised the girl's chip clear of her hair.
  - Closing note, from real runs on this laptop (`pnpm perf`, Night I replay at 1920x1080, 3 s): 60.3 fps (182 frames, worst frame 16.8 ms). With the 60 Hz limit lifted: 109.0 fps (95th percentile 10.0 ms). With the CPU slowed 4x: 25.0 fps, which is under 50 and is shown only as a measure of the headroom.
  - `pnpm verify` prints the same five lines as before the pass (Prologue 4 of 29, Night I 12 of 2,145, Night IV 7 of 329, both Scare Cue checks); `git diff` shows no change under `packages/`, `apps/scare-cue` or the levels.
  - _Requirements: A9.1, A9.4, A9.6, A9.7, A9.8_

## Section 10: the art director's review

Each task below runs the tests and the build, ticks its box and is committed as `spec(task 10.N): ...`. Do not push.

- [x] 10.1 The frame is as big as the room
  - The board slot gets the space the layout gives; the diorama frame is shrink-wrapped to the canvas and centred, so no black bar is left inside it.
  - Tests: the frame is `fit-content`, the slot holds the desktop flex rules, the screen gives the scene the slot's size less the frame margin; the screenshot harness measures that the canvas fills the frame.
  - _Requirements: A10.1_

- [x] 10.2 Dissolved ghosts leave no labels
  - Numeral and line chip fade with the ghost's dissolve; a faint scorch mark stays.
  - Tests: the label alpha is 1 before dawn, falls with the dissolve, is 0 when the ghost is gone and under reduced motion at dawn; the scorch is drawn where the ghost stood.
  - _Requirements: A10.2_

- [x] 10.3 Labels never overlap
  - A pure layout function (`render/labels.ts`) places the numerals and chips of all actors: fanned out upward with a thin leader, never over each other or over a face. A ghost that shares or neighbours another actor's tile gets one chip with both ("II · L1").
  - Tests: property test on random positions (no two boxes overlap, none covers the face box), both wisps on the girl, the capture keeps the girl's chip and the catching ghost's numeral.
  - _Requirements: A10.3_

- [x] 10.4 The desk is wood
  - Planks, soft grain, knots, colour variation and lamp falloff replace the streaky noise.
  - Tests: the desk drawing has planks, knots and no `baseFrequency` stretched to a streak, the colours stay dark.
  - _Requirements: A10.4_

- [x] 10.5 Level select
  - The drawings get their own area on each page; the composition is centred vertically.
  - Tests: the page text and the drawing are in separate grid areas; the folios are centred.
  - _Requirements: A10.5_

- [x] 10.6 Night IV light
  - A stronger moon shaft, a longer shaft in deeper rooms (`shaftFar`), a faint cool moon spill on the floor where the shaft ends (a second light the window already allows) and a wider candle pool (4.4 tiles).
  - Tests: the list of lights of Night IV has the extra light, and every light is a function of the world and time; the lower half of the room is not under the ambient floor.
  - _Requirements: A10.6_

- [x] 10.7 Look at it again, fix it, save the screenshots
  - Build, `pnpm screenshots`, look at every Midnight Ward screenshot, fix what is still wrong, take them again, update `docs/screenshots/` and the manifest. `pnpm build`, `test`, `verify` and `perf` pass.
  - _Requirements: A10.7, A9.6, A9.7_
