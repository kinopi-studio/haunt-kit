---
inclusion: fileMatch
fileMatchPattern: "apps/*/src/{render,sound}/**"
---
# Game feel: "ink pact"

## Palette
- Ink black `#0d0b0a`, parchment `#e8d9b5`, candle amber `#f2a541`, ghost teal `#7fd1c7`.
- Blood red `#8c1c13` is used only on failure.
- Scare Cue reuses the same spec book and adds a CCTV layer: phosphor green `#8cf0a8`, scanlines, noise, a timecode and a REC dot.

## Type
IM Fell English for rules and headings. IBM Plex Mono for numbers, line numbers and labels. Both load from Google Fonts.

## Art principles (Midnight Ward)
These come from well-reviewed indie horror and puzzle games. Use the principles only. Never copy a game's characters, art, layout or text.
1. **Light carries the mood.** Dim and uneasy, but it never hides anything the player needs. One warm candle pool, cool moonlight from the window, corners falling to near black, ghosts giving off their own faint light.
2. **Polish comes from a lighting and post layer, not from many assets.** A light map, a vignette, fine film grain and a colour grade over simple shapes.
3. **A tactile interface.** Cards and pages look like real paper: texture, deckled edges, ink, stains, shadows. They lift on hover and settle when placed. The UI is objects on a desk.
4. **Restraint and cohesion.** Keep the ink-pact palette, one line weight, a few strong silhouettes, no clutter. A character must read by silhouette alone.
5. **Small life everywhere.** The candle flickers, ghost hems ripple, ghosts bob, dust drifts in the moonbeam, curtains stir. All of it is subtle and all of it is off under `prefers-reduced-motion`.

## Art rules (Midnight Ward)
- **Everything is drawn in code or CSS.** No image or audio file. Textures are painted once from a seeded generator (`render/rng.ts`) into offscreen canvases and copied each frame. No `Math.random` or `Date` under `render/`.
- **Layers, back to front:** cached backdrop (floor, back wall), depth list (side walls, ledge, bed, items, characters), light map (multiply), additive warm light, plan marks (range diamonds, coach tile, cursors: never dimmed by the light), post layer (grade, vignette, grain), capture pulse, then chips and labels. Text is always drawn after the post layer so that it stays crisp.
- **Light:** the girl's candle is the main light. Ambient never drops under 0.12 per channel. Candle light is warm and flickers by a sum of sines of time; moonlight is cool; ghosts glow a faint teal. Sprites are lit by their distance to the nearest candle.
- **Materials:** back wall = skirting, wainscot, dado rail, faded damask, stains and cracks. Side walls = cracked plaster. Floor = worn boards with grain, gaps, a worn path and a rug under the bed. Front ledge = dark cutaway with a lit top edge. Ambient occlusion where walls meet the floor and in corners.
- **Silhouettes:** the girl is cream with an amber flame, sitting up in an iron bed, at least 1.3 times as tall as a ghost. Ghosts are translucent teal with hollow eyes. Wisp I (hooded) and Wisp II (tattered) differ in outline. Items are small brass, wax or salt props. No two characters share a silhouette and a colour.
- **Line weight:** one stroke weight for outlines (0.018 tile on sprites, 1 px on UI). Detail comes from shading, not from more lines.
- **Paper:** an inline SVG `feTurbulence` data URI under ink-coloured text (`#2a2118` on parchment, at least WCAG AA), a deckled edge, faint ruled lines, a curled corner, a drop shadow. Cards tilt a little and lift on hover. The desk is dark wood with one pool of lamp light. Buttons are wax or brass (primary) and leather (secondary), with the amber focus ring.
- **Motion:** ease between tiles with a short afterimage. Capture: the room darkens, a red vignette pulses once, the ghost lunges. Dawn: warm light sweeps in from the window and the ghosts dissolve into motes. Under reduced motion every state is shown at once and nothing loops.
- **Blood red** stays failure-only: the capture pulse, the struck line, `Try again` headings. The wax of the seal button is a dark amber-brown, not blood red.

## Midnight Ward camera (2.5D)
- A dollhouse cutaway: a tall back wall, medium side walls, a low front wall.
- The floor is rendered top-down to a texture (boards, rug, ambient occlusion), then projected in horizontal strips. The back wall is projected the same way. Light is a separate screen-space layer. Characters and items stand upright, with contact shadows.
- One fixed camera pitch, chosen for readability. No camera moves, no shake, no 2D toggle.
- If the 2.5D view is not working by Nov 30, fall back to a plain 2D top-down view.

## Signature moments
- **Ink threads:** each bell, the line that fires lifts off the page as an ink thread to its ghost.
- **Shadowed lines** turn mouldy green.
- **Rewrite:** red ink bleeds through from the back of the page.
- **Capture:** the girl's line is struck through in red.
- **Dawn burn:** lines that never fired burn to ash, and the lines that worked turn gold.

## Accessibility
Respect `prefers-reduced-motion`: no ash, no ink-thread animation. Every state shown by colour also has a text mark (✓ ✗ ◐).

## Sound (Midnight Ward)
Everything is procedural Web Audio: no audio file, no existing tune. These come from well-reviewed indie horror and puzzle games. Use the principles only; the music is original (a small music-box motif in D minor that belongs to the girl, resolved to D major at dawn).
1. **Quiet, shifting ambience.** Room tone and wind are almost inaudible. Off-screen events (creak, knock, drip, curtain, settle) come at random, one every 10 to 25 seconds, and never confirm a presence.
2. **Layer cake.** Every important sound has a transient, a body and a tail. The bell is a strike click, inharmonic partials and a long reverb tail, and each of the twelve bells differs a little.
3. **Uncanny, not jump scares.** A detuned music box, low drones, a slow wobble. Tension builds with the bells (pulse, then strings at bell 4, then a heartbeat at bell 8) and resolves at dawn. A capture stops the music dead, then a cluster, a boom, a reversed swell, silence and a ring.
4. **Tactile interface.** Cards rustle, the quill scratches and lands with a thud, items tap wood, pages sound like paper.
5. **Mix for clarity.** The bell and the line that fires are always heard: music and ambience duck 6 dB for 1.5 s under a toll, a capture or dawn. Three buses (sfx, music, ambience), a reverb send, a master, a compressor and a soft-clip safety. Peaks stay under -1 dBFS.

### Sound rules
- **Buses and clock.** Voices connect to a bus, never to the destination. Every voice takes an absolute start time; only the pumps read the clock. The audio context and a random source are injected, so the same code renders offline (`node scripts/audio-preview.mjs`).
- **Determinism.** Nothing under `sound/` calls `Math.random` or reads the clock. The sequencer `compose(scene, bell, seed)` is a pure function. Only the one place that makes the runtime seed reads the time.
- **Levels.** Peak under -1 dBFS. Planning ambience about -40 to -32 dBFS RMS, the night with tolls about -22 to -16 dBFS RMS. Measure; do not guess.
- **Settings.** Sound on/off and Music on/off, both persisted, both `aria-pressed`. The context is created or resumed on the first gesture. Under `prefers-reduced-motion` sound still plays, but sudden stings are at least 3 dB softer.
