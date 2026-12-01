# Implementation Plan: object-ui

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level, a rule, a solve count, the sound or the engine. Scare Cue and Spec Lint keep their looks. Where a test pinned an old class name or look (`btn primary`, `.seal-wax`, `circle.on`), change it to check the behaviour by name and role and keep the check.

- [x] 1.1 The spec and the steering
  - `.kiro/specs/object-ui/` (requirements, design, tasks); `game-feel.md`: the new Interface rules and the extended banned tells.
  - Tests: none yet; the spec's coverage test comes with task 11.1.
  - _Requirements: O9.3_

- [x] 2.1 The hand
  - `src/screens/hand.ts` (seeded brush, pen circle, pen arrow, edges, wobble, chalk square, manicule), `scripts/gen-edges.mjs`, the six edges in `styles.css`.
  - Tests: `object-ui-hand.test.ts`: deterministic, thick to thin, edges equal the stylesheet, `wobble` bounded, no `Math.random` or clock.
  - _Requirements: O1.5, O3.1, O3.5_

- [x] 3.1 Ring midnight is a bell
  - `screens/dom.ts` (`bellObject`), `screens/play.ts`, `styles.css`, `audio.ts` (the click sound), the tests that pinned `btn primary ring-seal`.
  - Tests: name, role, size, no gradient or shadow glow, hover tilt, press swing, disabled on its side, reduced motion, the guide still aims at `#ring`.
  - _Requirements: O2.1, O2.2, O2.3, O2.4, O2.5, O2.6, O2.7_

- [x] 4.1 Page actions
  - `screens/dom.ts` (`pageAction`), `play.ts` (Try again, the way on, Turn the page), `editor.ts` (Play it), `ending.ts`, `styles.css`.
  - Tests: ids, names, one primary per screen, ink and stroke contrast, hover, press, focus, target size, no plate.
  - _Requirements: O1.1, O1.2, O1.3, O1.4, O1.6_

- [x] 5.1 Ink buttons, ink circles, and no glow
  - `styles.css`: the ink underline as a mask, the tool and card selection as an ink circle, the replay buttons and the scrubber, the toggles, the glow table of the design, the radii and the dashed borders.
  - Tests: no gradient in a control, no warm blur shadow, selection marks, the thumb.
  - _Requirements: O3.3, O3.4, O4.4, O4.5, O7.1, O7.2, O7.3, O7.4, O7.5_

- [x] 6.1 Proofreader's marks and the editor's steps
  - `packages/haunt-kit/src/ui/styles.ts` (three variables), `styles.css` (the caret and the ink line).
  - Tests: `object-ui-slot.test.ts` in the kit, the slot has no border or fill, `insert here` shows on hover and focus only, the open lines show with a card in hand.
  - _Requirements: O4.1, O4.2, O4.3_

- [x] 7.1 The guide points like a hand
  - `screens/spotlight.ts`, `styles.css`, the guide tests.
  - Tests: the aim is a pen circle of three strokes with no glow, the arrow is a brush arrow, still one `data-guide-aim`, nothing animates under reduced motion.
  - _Requirements: O5.1, O5.2, O5.3, O5.4_

- [x] 8.1 Engraved icons, candles and tallies
  - `screens/glyphs.ts`, `icons.ts`, `dom.ts` (the toggles), `play.ts` (the pips), `editor.ts` (the tick and the strike), `styles.css`.
  - Tests: two weights, hatching on the big icons, seeded wobble within 0.3, pips as candles and ticks that differ by shape, the bells of the clock.
  - _Requirements: O6.1, O6.2, O6.3, O6.4, O6.5, O6.6_

- [x] 9.1 Paper edges and tilts
  - `styles.css`: `--edge-N` picked by position, every tilt within 1.2 degrees, every paper uses an edge, no uniform radius.
  - Tests: edges per paper, tilts, radii.
  - _Requirements: O3.1, O3.2, O3.3_

- [x] 10.1 The marks on the floor
  - `render/floor.ts`, `render/rng.ts` (use only), `screens/hand.ts` (`chalkSquare`).
  - Tests: no dashed square, deterministic per tile, heavier strokes for the coach and the strongest tile, no `Math.random`.
  - _Requirements: O8.1, O8.2, O8.3_

- [x] 11.1 The tells cannot come back
  - `test/object-ui.test.ts` (and `ui-craft.test.ts`): reads the stylesheet and the sources and fails on a gradient in a control, a dashed slot, a warm glow, a uniform radius, a gradient pill and an even-stroke icon. The coverage test of this spec.
  - _Requirements: O9.1, O9.2_

- [x] 12.1 Look at it, fix it, look again
  - `pnpm build`, `pnpm screenshots` for every Midnight Ward and first-night shot; for each control ask whether a player would say it was generated; list every remaining box, gradient, glow or even-stroke icon and fix it; at least twice; save the shots and update `manifest.json`; fill the before and after table of the design; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` pass.
  - _Requirements: O9.4, O9.5, O9.6_

- [x] 13.1 Words that match the look, and a bell that leads
  - `guide.ts`, `coach.ts`, `hint.ts`, `screens/play.ts`: the sentences say `chalked tile` and `chalk loops` instead of `glowing tile` and `dotted diamond`; the sentence tests follow.
  - `styles.css`: Ring midnight is 80 px of bell on a desk (71 px wide, label at 21 px) and 64 px on a phone, beside its paper label; hover tilt, press swing, disabled lying down, the name and the focus are as they were.
  - Tests: the guide, coach, plan and first-night tests that pin the sentence; `object-ui.test.ts` O2.5 for the sizes.
  - _Requirements: O2.5, O5.1, O8.1_

- [x] 14.1 The pen goes round the bell, and the bell stays in the window
  - `styles.css`: the dock leaves 12 px under the bell on a desk, the label sits 8 px from the bell's drawing. `screens/spotlight.ts` (`around`, the arrow's gap from the edge of a larger circle), `screens/hand.ts` (`penCircle` takes a `shape`), `screens/play.ts` (`layoutGuide`: the circle goes round the bell for Ring midnight, round the whole action for Try again and the dawn's next page, round the card where its words reach its edge).
  - `scripts/screenshots.mjs`: `bellInsideWindow` (8 px of margin for the bell and the label on every night and every guided step) and `guideStaysOffTheWords` (no point of the pen strokes and no part of the arrow lies on a line box of the target's words) at the three sizes; `--only first-night` runs the guided first night alone.
  - Tests: `object-ui-aim.test.ts`.
  - _Requirements: O2.8, O5.5_
