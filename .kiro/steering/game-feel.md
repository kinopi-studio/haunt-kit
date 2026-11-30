---
inclusion: fileMatch
fileMatchPattern: "apps/*/src/{render,sound,screens}/**"
---
# Game feel: "ink pact"

## Palette
- Ink black `#0d0b0a`, parchment `#e8d9b5`, candle amber `#f2a541`, ghost teal `#7fd1c7`.
- Blood red `#8c1c13` is used only on failure.
- Scare Cue reuses the same spec book and adds a CCTV layer: phosphor green `#8cf0a8`, scanlines, noise, a timecode and a REC dot.

## Type
IM Fell English for rules, headings and every label (roman, italic, and IM Fell English SC for small caps). IBM Plex Mono only where a number is the content: line numbers, `×5` counts, the bell count, `10 of 1,599`. All load from Google Fonts. Scare Cue keeps monospace labels on purpose: there it is the CCTV's own type.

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
- **Paper:** an inline SVG `feTurbulence` data URI under ink-coloured text (`#2a2118` on parchment, at least WCAG AA), a deckled edge, faint ruled lines, a curled corner, a drop shadow. Cards tilt a little and lift on hover. The desk is dark wood with one pool of lamp light. Primary buttons are wax or brass. Secondary actions are ink (see Interface). Every control has the amber focus ring.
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

## Interface (Midnight Ward)
The chrome around the room must not read as generated UI. These come from well-reviewed indie games with an object-based interface. Use the principles only; copy no layout or asset. Scare Cue is exempt: its CCTV monospace is diegetic.
1. **The UI belongs to the world.** A menu is a short list of words set in IM Fell, like lines in a book, with a small candle flame beside the item under the pointer or focus. A tutorial is a slip of paper. A hint is a slip in teal ink. A loss or a dawn is a ledger entry written on ruled paper.
2. **Hierarchy from type size, ink colour and position, not from borders.** Exactly one strong primary object per screen: the first menu word on the title, the wax-seal `Ring midnight` on the play screen (`Try again` or the next night, in the ledger, once the night is over).
3. **Settings recede.** Sound and Music are two small glyph toggles in the top right corner, crossed through in ink when off, with a serif caption on hover and focus (`sound off`). They keep `aria-pressed` and the names `Sound` and `Music`.
   A caption shows on keyboard focus, and on hover only where the pointer can hover (`@media (hover: hover)`), so a tap never leaves one on the page. A tool in hand shows none. A caption never sits under the slip or the dock and never leaves the window (`screens/tips.ts` flips it; the side column is above the slip).
4. **Secondary actions are ink.** Back links, `Clear board`, `Back to planning`, `Skip`, `Ask the ghost` and the replay controls are icons with no box: an ink underline grows from the left on hover, a faint plate shows on focus, the amber focus ring always stays (WCAG 2.2 focus appearance). Pressed: the ink darkens and the control moves 1 px down.
5. **Mono only for numbers.** The canvas follows the same rule: the labels on the board are small paper tags with ink and no outline. A word (`girl`, a ghost's numeral) is IM Fell English SC at 12 px or more; only a figure (`L1`) is monospace. Spec pages are titled by the character's name (`her spec` and `its spec` are read by assistive technology, not drawn). A state is a picture, a word or a sentence, never `key: value`. A card carries only its rule.
6. **Rhythm.** `text-wrap: balance` on titles and sublines, `pretty` on body text. A spacing scale of 4, 8, 16 and 32 px: tight inside a group, generous between groups. Few left edges.
7. **A picture says it, so the label goes.** Wherever an icon can say what a word said, the word is removed: seals show a sunrise, a feather and a tick with no names; `1 left` is a pip; `Cleared` is a stamped seal and `Not yet cleared` an empty dashed one; `as few as 3 pieces` is three piece icons; `hinted` is a small ghost; `×5` is tally marks; the replay controls are icons. A word stays only where the meaning would be lost without it: rule text, story text, a loss explanation, the dawn message, the name of a night, the primary actions. Every icon is drawn in `screens/glyphs.ts` (inline SVG, one line weight, `currentColor` ink, no emoji and no icon font). Every icon-only control or status keeps an accessible name (`Lean seal, earned`, `fewest pieces: 3`, `Bell, 1 left`), shows its meaning as a small serif caption on hover and focus (`data-tip`), and never relies on colour alone (filled wax against a dashed outline, a solid pip against an outline).
8. **Motion and access.** Hover and flame motion are off under `prefers-reduced-motion`. Text is 4.5:1 and glyphs and rings 3:1 against their surface. Targets are at least 36 px (44 px for touch).

### The guided first night (first-night)
The first minute teaches by itself, in the world's own hand. These rules hold for the Prologue's guide and Night I's card step, and for anything added to them.
1. **One thing at a time.** A step lights one thing (a soft hole in a dim of at most 0.6 opaque ink), points at it with an ink arrow and a glow ring, says one short sentence on the tutorial slip, and waits for the player's action. Nothing advances on a timer, and nothing under the dim is blocked: the layer takes no pointer event.
2. **A step is a function of the board.** It is decided from the level, the phase, the plan and the selection, so the guide never traps a player who goes ahead. It can be skipped at every step (`I know how to play`, an ink button on the slip), is remembered in `localStorage` (`mw.guide`) and comes back with `Show tutorial`.
3. **Let the player lose.** The first ring on an empty board loses on purpose; the loss note names the line that did it, and the guide points at it.
4. **Show the ghost's intent.** While planning, faint footprints show each ghost's next three moves (the whole path on the Prologue), computed by running the real engine on the plan. They stop where the ghost would be blocked, and they are never drawn in the replay.
5. **Say what can be tapped.** A selected item makes every free tile glow and the pointer carries it; a selected card makes every open line show an ink caret and `insert here`; a tap that does nothing gives a one-line whisper; hovering `near` or `adjacent` in a rule draws its reach on the board.
6. **A wall reads as a wall.** An interior wall is a slab as thick as the outer walls with a plaster end face and lit edges, and a gap reads as an opening.
7. **Motion.** Under `prefers-reduced-motion` the arrow does not bob and the ring does not pulse: static highlights only.

### Banned tells
A test (`test/ui-craft.test.ts`) fails on any of these in Midnight Ward:
- a monospace face on a label that is not a number;
- an uppercase, letter-spaced eyebrow label (`A HAUNT KIT GAME`, `TUTORIAL`, `RULE ORDER`);
- `·` as a separator in visible text;
- a bordered box on a secondary action, or on a row of equal buttons;
- a `key: value` label (`Sound: on`, `fewest pieces: 2`);
- a file path as a heading (`SPECS/WISP.MD`);
- an instruction written as microcopy on every card (`TAP, THEN PICK A LINE`);
- a caption word under or beside an icon that already says it (`Survive` under a sun, `1 left` beside a bell, `Bell` before twelve bells), which `test/ui-craft-icons.test.ts` reads from the visible text of every screen.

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
- **Settings.** Sound on/off and Music on/off, both persisted, both `aria-pressed` glyph toggles named `Sound` and `Music`. The context is created or resumed on the first gesture. Under `prefers-reduced-motion` sound still plays, but sudden stings are at least 3 dB softer.
