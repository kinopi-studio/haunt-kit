# Implementation Plan: parchment

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level, a rule, a solve count, the sound or the engine. Scare Cue and Spec Lint keep their looks. Where a test pinned an old style (`--paper-surface`, `--edge-N`, `clip-path`, three loops), change it to check the new behaviour and keep the check.

- [ ] 1.1 The spec and the steering
  - `.kiro/specs/parchment/` (requirements, design, tasks); `game-feel.md`: the new Interface rules and the extended banned tells.
  - _Requirements: P9.1_

- [x] 2.1 The parchment painter
  - `src/render/parchment.ts` (pure, seeded): mottle, fibres, grain, foxing, burnt edge, wavy silhouette with chips; the two classes and six variants.
  - Tests: `parchment-texture.test.ts`: deterministic, variants differ, under 5 ms, the edge darker than the middle, the interior luminance floor, the silhouette is soft (alpha steps) and has chips, no `Math.random`.
  - _Requirements: P1.1, P1.2, P1.4, P1.6, P1.8, P3.3_

- [ ] 3.1 The installer and the paper surfaces
  - `src/screens/parchment.ts`, `main.ts`, `styles.css`: `--parch-*`, the fallback, the grouped paper rule, `--tex` by place for the ledger, spec pages, cards, slips, diary, folios, ideas, editor, note and tags; the six `--edge-N` and `--paper-surface` are removed; `hand.ts` loses `edge`.
  - Tests: `parchment-surfaces.test.ts` (every paper uses a texture, none a clip-path polygon, neighbours differ, the fallback exists, the installer is cached and idempotent); the old paper tests are rewritten.
  - _Requirements: P1.3, P1.4, P1.5, P1.6, P1.7, P7.1, P8.1_

- [ ] 4.1 Ink, ruling and the margin line
  - `styles.css`, `hand.ts` (`drypoint`, `marginLine`), `scripts/gen-marks.mjs`: iron-gall ink, heavier headings, the drypoint ruling and the margin line on the ledger only.
  - Tests: `parchment-ink.test.ts` (ink hue and luminance, contrast against the darkest painted pixel of every variant, no ruling off the ledger, one margin line, blood red only on a loss).
  - _Requirements: P2.1, P2.2, P2.3, P3.1, P3.2, P3.3_

- [ ] 5.1 Wax seals
  - `src/screens/wax.ts`, `dom.ts` (`sealRow`, `challengeSeal`, `inkSeal`), `levels.ts` (the stamp), `styles.css`.
  - Tests: `parchment-wax.test.ts` (blob differs by seed, relief copies on opposite sides, no gradient, blind impression has no fill and no dash, names and captions kept, shapes differ between earned and not).
  - _Requirements: P4.1, P4.2, P4.3, P4.4, P4.5, P4.6_

- [ ] 6.1 Quill marks
  - `hand.ts` (`penLoop`, `penArrow(seed, length)`, the ring masks), `dom.ts` (underline), `spotlight.ts` (one loop, `data-surface`), `styles.css`.
  - Tests: `parchment-quill.test.ts` (underline height and taper, one loop that crosses itself once, no under-stroke, no box-shadow ring on the guide, the arrow is a thin shape).
  - _Requirements: P5.1, P5.2, P5.3_

- [ ] 7.1 The arrow goes through empty space
  - `spotlight.ts` (`routeArrow`), `play.ts` (`layoutGuide` passes the text boxes and the surface), `scripts/screenshots.mjs` (`guideStaysOffTheWords` checks the arrow's path against every text box, at three sizes).
  - Tests: `parchment-route.test.ts` (a free side is taken, a blocked side is skipped, a long arrow is shortened, none free hides it).
  - _Requirements: P5.4, P5.5_

- [ ] 8.1 Pages that recede
  - `guide.ts` (`dim: false` for the ledger steps), `styles.css` (the receding spec pages, the warm veil).
  - Tests: `parchment-recede.test.ts`; the first-night tests that pinned `dim`.
  - _Requirements: P6.1, P6.2_

- [ ] 9.1 The tells cannot come back
  - `ui-craft.test.ts`, `object-ui.test.ts`, `parchment-tells.test.ts`: a `repeating-linear-gradient` on paper, a `clip-path: polygon` on paper, a doubled or white `box-shadow` on the guide, a `radial-gradient` on a seal, a marker underline and a grey overlay fail the build. The coverage test of this spec.
  - _Requirements: P9.1_

- [ ] 10.1 Look at it, fix it, look again
  - `pnpm build`, `pnpm screenshots`: the dawn, the loss, the Prologue guide steps, Night I, the level select, the diary and the editor. For each ask `does this look like real parchment and ink, or a generated UI?`, list what still looks generated, fix it, retake. At least twice. Save the shots, update `manifest.json`, fill the before and after list below.
  - _Requirements: P9.3_

- [ ] 11.1 Final checks
  - `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf` and `node scripts/new-player.mjs` pass; fit checks at the three sizes; the before and after list of every surface is in `docs/devlog.md`.
  - _Requirements: P9.2_
