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

- [ ] 5.1 Ink buttons, ink circles, and no glow
  - `styles.css`: the ink underline as a mask, the tool and card selection as an ink circle, the replay buttons and the scrubber, the toggles, the glow table of the design, the radii and the dashed borders.
  - Tests: no gradient in a control, no warm blur shadow, selection marks, the thumb.
  - _Requirements: O3.3, O3.4, O4.4, O4.5, O7.1, O7.2, O7.3, O7.4, O7.5_

- [ ] 6.1 Proofreader's marks and the editor's steps
  - `packages/haunt-kit/src/ui/styles.ts` (three variables), `styles.css` (the caret and the ink line), `play.ts` (the slot picture), `editor.ts` (tick and strike).
  - Tests: `object-ui-slot.test.ts` in the kit, the slot has no border or fill, `insert here` shows on hover and focus only, the open lines show with a card in hand.
  - _Requirements: O4.1, O4.2, O4.3, O6.4_

- [ ] 7.1 The guide points like a hand
  - `screens/spotlight.ts`, `styles.css`, the guide tests.
  - Tests: the aim is a pen circle of three strokes with no glow, the arrow is a brush arrow, still one `data-guide-aim`, nothing animates under reduced motion.
  - _Requirements: O5.1, O5.2, O5.3, O5.4_

- [ ] 8.1 Engraved icons, candles and tallies
  - `screens/glyphs.ts`, `icons.ts`, `dom.ts` (the toggles), `play.ts` (the pips), `styles.css`.
  - Tests: two weights, hatching on the big icons, seeded wobble within 0.3, pips as candles and ticks that differ by shape, the bells of the clock.
  - _Requirements: O6.1, O6.2, O6.3, O6.5, O6.6_

- [ ] 9.1 Paper edges and tilts
  - `styles.css`: `--edge-N` picked by position, every tilt within 1.2 degrees, every paper uses an edge, no uniform radius.
  - Tests: edges per paper, tilts, radii.
  - _Requirements: O3.1, O3.2, O3.3_

- [ ] 10.1 The marks on the floor
  - `render/floor.ts`, `render/rng.ts` (use only), `screens/hand.ts` (`chalkSquare`).
  - Tests: no dashed square, deterministic per tile, heavier strokes for the coach and the strongest tile, no `Math.random`.
  - _Requirements: O8.1, O8.2, O8.3_

- [ ] 11.1 The tells cannot come back
  - `test/object-ui.test.ts` (and `ui-craft.test.ts`): reads the stylesheet and the sources and fails on a gradient in a control, a dashed slot, a warm glow, a uniform radius, a gradient pill and an even-stroke icon. The coverage test of this spec.
  - _Requirements: O9.1, O9.2_

- [ ] 12.1 Look at it, fix it, look again
  - `pnpm build`, `pnpm screenshots` for every Midnight Ward and first-night shot; for each control ask whether a player would say it was generated; list every remaining box, gradient, glow or even-stroke icon and fix it; at least twice; save the shots and update `manifest.json`; fill the before and after table of the design; `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` pass.
  - _Requirements: O9.4, O9.5, O9.6_
