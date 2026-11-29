# Implementation Plan: ui-polish

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level's rules, `targetSolveRate` or the solve counts, and do not change the kit's engine. Where a requirement replaces older text (the sound button text), change the old test to match and say so in the commit body.

- [x] 1.1 Screenshot harness
  - `scripts/screenshots.mjs`, the `playwright` dev dependency, the `screenshots` script in `package.json`: serve both built apps with `vite preview`, drive them at 1920x1080, 1280x720 and 375x812, save the screenshots, check what must fit.
  - Run it once on the unchanged apps to record what is cut off.
  - _Requirements: P6.1_

- [x] 2.1 The sound button
  - `screens/dom.ts`: icon, `Sound: on` / `Sound: off`, `aria-pressed`, no `aria-label`; styles; the older title test changed to the new text.
  - Tests: text and icon follow the setting from either button, `aria-pressed`, the setting survives a new `Progress` on the same storage, a throwing and a missing storage do not break the button.
  - _Requirements: P4.1, P4.2_

- [x] 2.2 Audio graph and first gesture
  - `src/audio.ts`: master gain 0.6, a compressor, `installGestureUnlock`; `main.ts` installs it.
  - Tests with a fake `AudioContext`: nothing before a gesture, a click, a key press and a touch on the document create it, a suspended context is resumed on a later gesture, the graph is gain 0.6, compressor, destination, and every voice connects to the master.
  - _Requirements: P4.3, P4.4_

- [x] 3.1 The girl
  - `render/sprites.ts` (`drawGirl`, the `name` chip tone), `render/scene.ts` (`setGirlLabel`, no sleeper, draw order on the bed), `screens/play.ts` calls `setGirlLabel('girl')`, the stub scene in the test fixtures.
  - Tests with a fake context: amber flame and glow, no teal, the label under the girl and not under a ghost, the bed drawn without a sleeper, the girl after the bed in the draw order, on all three levels.
  - _Requirements: P2.1, P2.2, P2.3, P2.4_

- [x] 4.1 Fit the board to its box
  - `render/camera.ts` (`fitBoard`), `Scene.resize(width, maxHeight?)`, the play screen measures its box.
  - Tests: a property test for `fitBoard`, the scene sizes itself to a height, and as before without one.
  - _Requirements: P1.3_

- [x] 4.2 Play screen layout on desktop
  - The DOM `stage > [room, side > [tray, verdict, book]]`, the desktop shell, the compact header, lesson and tutorial, the side column, the stacked order kept.
  - Tests: DOM order, style-text tests for the shell, one-line lesson, two-line tutorial, the stacked order and the dock at 860 px and narrower, no sideways scroll rule.
  - _Requirements: P1.1, P1.2, P1.4, P1.5, P1.6_

- [x] 4.3 Night and outcome beside the book
  - The tray hidden while a night is shown on desktop, the outcome in the side column with its own scroll, no page scroll to the outcome when it fits.
  - Tests: the verdict is a child of the side column, style rules for the hidden tray and the scrolling outcome, the tray is back with the same plan after `Back to planning`, `scrollIntoView` is not called on desktop.
  - _Requirements: P3.1, P3.2, P3.3, P3.4_

- [x] 5.1 Scare Cue on desktop
  - `monitor/draw.ts` (`layoutFor` with a height), `view/monitor.ts` (`.sc-screen`), the DOM order of the two columns, the desktop shell, a compact composer with its presets in a row.
  - Tests: a property test for `layoutFor` with a height, the order of the right column, style-text tests for the shell and the compact presets.
  - _Requirements: P5.1, P5.2, P5.3, P5.5_

- [x] 5.2 Scare Cue on a phone
  - The coach as a normal block between the monitor and the Check button, no fixed bar.
  - Tests: no `position: fixed` on the coach, the `order` values of the stacked layout, the older shell tests changed to match.
  - _Requirements: P5.4_

- [ ] 6.1 Look at it, fix it, save the screenshots
  - `pnpm build`, `pnpm screenshots`, look at every screenshot, fix what is cut off or overlaps, run again until it exits 0. Commit the screenshots in `docs/screenshots/`, add them to the README, and add a test that the script and the files exist. A coverage test for the `P` ids. `pnpm build`, `pnpm test` and `pnpm verify` pass.
  - _Requirements: P6.1, P6.2, P6.3_
