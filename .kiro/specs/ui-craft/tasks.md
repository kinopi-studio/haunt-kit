# Implementation Plan: ui-craft

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not change a level, a rule, a solve count, the scene, the sound or the engine. Scare Cue keeps its look. Where a test pinned old label text (`Sound: on`), change it to the new accessible name and state and keep the behaviour check.

- [x] 1.1 Type tokens, the kit's theming hook and the shared pieces
  - `packages/haunt-kit/src/ui/styles.ts`: the seven variables with defaults equal to the old values. `index.html` loads `IM Fell English SC`. `styles.css`: `--font-label`, the spacing scale, the `.ink` button, `.num`, `.slip`. `screens/dom.ts`: `numbered`.
  - Tests: the defaults of the variables are the old values, the book and replay bar CSS without the variables is unchanged in meaning, `numbered` keeps `textContent`.
  - _Requirements: U1.7, U9.1, U9.2_

- [x] 2.1 Settings are glyph toggles
  - `screens/dom.ts`, `styles.css`: speaker and note glyphs, crossed through when off, caption on hover and focus, accessible names `Sound` and `Music`, `aria-pressed`, persistence kept. The title puts them in a corner.
  - Tests: the older sound tests read the new name and state; the caption is not in the name; the cross is drawn only when off; persistence.
  - _Requirements: U3.1, U3.2, U3.3, U3.4, U3.5, U3.6_

- [x] 3.1 The title menu
  - `screens/title.ts`, `styles.css`: `Begin`, `Continue`, `The nights` as words with a candle flame; no boxes; the credit at the lower left; balanced text.
  - Tests: the menu items and their routes, `Continue` only after a cleared night, no border on an item, the flame is under reduced motion still.
  - _Requirements: U2.1, U2.2, U2.3, U2.4, U2.5, U2.6_

- [x] 4.1 Ink buttons, the bar, the dock and the replay bar
  - `screens/play.ts`, `levels.ts`, `ending.ts`, `styles.css`: back links, `Clear board`, `Back to planning`, `Show tutorial`, `Ask the ghost` and the replay controls become ink; the heading, concept and lesson lose their mono, uppercase and border; the clock label and state are serif; the spec pages say `her spec` / `its spec`; the kit's variables are set on `.play`.
  - Tests: the ink buttons have no border, the page badge, the lesson has no border, the replay bar variables.
  - _Requirements: U1.5, U5.1, U5.2, U5.3, U5.4, U5.6, U6.4, U9.3_

- [x] 5.1 The tutorial and the hint are slips, the tray is objects
  - `screens/play.ts`, `styles.css`: the coach is a slip under the board with a `×`, no tag; the hint is a teal-ink slip; item chips are borderless; the card instruction becomes one italic line.
  - Tests: the coach slip is inside the room and not a bar, the `×` name, the hint heading, the card has no instruction, the tray note follows the selection; older coach and hint tests updated.
  - _Requirements: U1.6, U4.1, U4.2, U4.3, U4.4, U4.5, U5.5_

- [x] 6.1 Ledger entries and the diary
  - `screens/play.ts`, `styles.css`: loss and dawn on ruled paper, ink headline, seals with ink names, `as few as 3 pieces`, the numbers in monospace; the diary label and skip.
  - Tests: the loss headline has no filled background, the dawn sentence keeps its text with `.num` spans, the diary label.
  - _Requirements: U4.6, U4.7, U7.2_

- [x] 7.1 The level select and the ending
  - `screens/levels.ts`, `screens/ending.ts`, `styles.css`: small-caps folio labels, italic state, hinted without a border, seal names, the ending without an eyebrow, one primary and one ink link.
  - Tests: folio text and states, no kicker, the links.
  - _Requirements: U7.1, U7.3, U7.4_

- [x] 8.1 Rhythm, craft and contrast
  - `styles.css`: `text-wrap`, the spacing scale on the play screen, the left edges, pressed and hover states, reduced motion, the 375 px layout.
  - Tests: contrast of every ink on its surface computed from the stylesheet colours; the reduced-motion block; the targets.
  - _Requirements: U6.1, U6.2, U6.3, U8.1, U8.2, U8.3, U8.4_

- [x] 9.1 The tells cannot come back
  - `test/ui-craft.test.ts`: reads `styles.css` and the screens' source and fails on a monospace face outside the number rules, an uppercase or letter-spaced rule, a `·` in a visible string, a `key: value` label and a file path as a heading. A coverage test that every `U` id has a test whose name starts with it.
  - _Requirements: U1.1, U1.2, U1.3, U1.4, U1.5_

- [x] 10.1 Look at it, fix it, look again
  - `pnpm build`, `pnpm screenshots` for every Midnight Ward screenshot; list every mono label, bordered box and uppercase eyebrow that remains and fix it; run at least twice; the 1280x720, 1920x1080 and 375x812 checks pass; save the screenshots and update `manifest.json`; `pnpm build`, `pnpm test`, `pnpm verify` and `pnpm perf` pass.
  - _Requirements: U8.2, U10.1, U10.2, U10.3, U10.4_
