# Implementation Plan: scare-cue

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. Do not copy code from `reference/prototype`; reimplement from `requirements.md` and `design.md`. The tasks of `rule-engine`, `solver` and `spec-book-ui` are done and are not changed. `apps/*` contain no rule evaluation or search. Keep app words out of `packages/haunt-kit`.

- [x] 1.1 Kit: record a counterexample
  - `recordMoves` in `packages/haunt-kit/src/engine/record.ts`, exported from the entry point.
  - Tests: the traces equal a counterexample's `trace` and end with its violation, the given world is untouched, the moves can be used up before the world ends, a world that is not running, no shared state between frames, the new code has no `Math.random`, `Date` or DOM and no app words.
  - _Requirements: C10.1, C10.2, C10.3_

- [x] 1.2 Level glue
  - `level.ts`: `RuleInsert`, `buildWithRules`, `checkRules`, `PRESETS`, `PROPS`, `SAMPLE_WALK`; `buildScareCue` and `checkScareCue` call them.
  - Tests: defaults are unsafe (S2 at bell 2, S1 at bell 5), both fixes at line 1 are safe with 4,008,562 paths and 92%, the decoy alone is unsafe, each preset inserted at each line of its prop gives the solver's verdict, props and presets load, print and validate, the line order of each prop is that of `props.md`, every step of `SAMPLE_WALK` is a legal move.
  - _Requirements: C3.9, C9.2, C9.3_

- [x] 1.3 Rules and composer model
  - `rules.ts` and `composer.ts`.
  - Tests: options come from the registry, `always` makes a ubiquitous rule, preview text, line choices `1..n+1`, insert shifts lines down, remove keeps the others, cap of 8, presets fill the state and print as in the card text, a decoy preset says nothing about being a decoy. Property tests: any insert and remove sequence keeps the lists valid and `toInserts` rebuilds the same lists; any composer state gives a rule that passes `validateRule`.
  - _Requirements: C2.1, C2.2, C2.3, C2.4, C2.5, C2.6, C2.7, C2.8, C2.9_

- [x] 2.1 The outcome of a check
  - `check.ts`: `runCheck`, property states, footage, coverage.
  - Tests: unsafe default rules (S2 and S1 states with bells 2 and 5, footage ends `violated` at bell 2), both fixes (safe, both `holds`, sample footage `complete`, coverage 92 from `goalPaths / paths`), the decoy alone (unsafe, S1 `violated`, S2 `violated`), every number equals the result's, adding a rule gives a new outcome and leaves the old one alone.
  - _Requirements: C3.1, C3.2, C3.3, C3.6, C3.7, C3.8_

- [x] 2.2 Explanation wording
  - `wording.ts`: the headline, the violation sentence, the walk sentence, the kit's sentences for the user's rules (a never-true rule is reported only on the prop that broke), the teaching sentence, the blamed line.
  - Tests with literal sentences on real recordings: S2 at bell 2 names the jump-scare, line 1 and its text; S1 at bell 5 names the exit light; a fix inserted under an always-true line gives the shadowed sentence with `(your rule)`; numbers re-derived from the recording.
  - _Requirements: C3.4, C3.5_

- [x] 2.3 Report text
  - `report.ts`: `reportText`.
  - Tests: the exact text of a safe report (numbers from the run), of an unsafe report, added rules marked and numbered per prop, no markup characters, stable on a second call.
  - _Requirements: C4.1, C4.2_

- [x] 2.4 Coach logic and storage
  - `coach.ts`, `storage.ts`, `motion.ts`.
  - Tests: the step for each state of the table, the shadow step with its remove target, the mapping of S1 and S2 to presets, a storage that works, throws and is missing, the flag stays after a failed write in memory.
  - _Requirements: C1.4, C7.1, C7.2, C7.3_

- [ ] 3.1 Monitor frame
  - `monitor/frame.ts`: `monitorFrame`, `timecode`; `statusLine` in `wording.ts`.
  - Tests: timecode `20:00:00` plus 5 s per bell, bell counter, visitor and trail follow the recording, fog and light follow the items, `trigger` and `scared` on the right bells, `violation` on the last bell of a counterexample, a cursor outside the range throws `RangeError`. Property test: a frame is a pure function of the recording and the cursor. Literal status lines (`Bell 2 of 12. The jump-scare triggered with the visitor one step away.`).
  - _Requirements: C5.1, C5.2, C5.4, C5.7_

- [ ] 3.2 Monitor drawing
  - `monitor/draw.ts`, `monitor/noise.ts`: `layoutFor`, `drawMonitor`, the seeded noise tile.
  - Tests with a recording 2D context: phosphor colour in use, scanlines, noise drawn, HUD text (label, timecode, `BELL n/12`), REC dot blinks with time and is steady under reduced motion, the failure layer and banner only with a violation, exit light dark when off, fog puffs when on, no glide under reduced motion, layout fits 375 px and caps the pixel ratio at 2.
  - _Requirements: C5.1, C5.2, C5.3, C5.5, C5.6_

- [ ] 4.1 App shell, book and safety panel
  - `index.html`, `styles.css`, `main.ts`, `app.ts` (skeleton), `view/book.ts`, `view/safety.ts`: the page, the three props in the kit's book, the safety panel with its states, relative base.
  - Tests in `happy-dom`: the three props with their lines and badges, notes about reach, S1 and S2 sentences from the registry, glyph and word for each state, the book and panel sentences equal the printed spec.
  - _Requirements: C1.1, C1.3, C6.1, C6.3, C6.4_

- [ ] 4.2 Composer view
  - `view/composer.ts`: dropdowns, preview, presets, Insert, the cap message, removal through the book.
  - Tests in `happy-dom`: options, `always` disables the keyword, the line dropdown follows the prop and the inserts, Insert shifts lines and shows the rule as added, remove and Remove all rules, presets fill and do not insert, the cap disables Insert.
  - _Requirements: C2.1, C2.2, C2.3, C2.4, C2.5, C2.6, C2.7, C2.8_

- [ ] 4.3 Check flow
  - `view/monitor.ts`, `view/verdict.ts`, `app.ts`: the check button and its beat, the footage with the kit's replay bar, marks and tallies from `bookState`, the struck line, the safety panel states, the verdict and explanation, the report and Copy, the status line, discarding the result on any change.
  - Tests in `happy-dom` with fake timers: the default rules start footage of S2 and end struck, both fixes give the green verdict with paths and percentage read from the result, the decoy stays unsafe, a change clears everything, Copy writes exactly the report, the fallback message, no marks without footage.
  - _Requirements: C3.1, C3.2, C3.3, C3.5, C3.6, C3.7, C4.1, C4.3, C6.2_

- [ ] 4.4 Coach view
  - `view/coach.ts`: the pointer, the highlight class, `Got it`, remembered once.
  - Tests in `happy-dom`: first visit shows it, the highlight moves with the steps, `Got it` and a safe result store the flag, a second mount stays hidden, a failing storage does not break it, no animation class under reduced motion.
  - _Requirements: C7.1, C7.2, C7.3, C7.4_

- [ ] 5.1 Small screens, touch and motion
  - Layout at 375 px, order of sections, tap targets, focus outlines, reduced-motion block, live regions, palette use of blood red.
  - Tests: scans of the CSS for the media blocks, the minimum heights and the places blood red is used, the order of the sections, accessible names of every control, live regions present.
  - _Requirements: C8.1, C8.2, C8.3, C8.4, C8.5_

- [ ] 5.2 Build, boundary scans, spec coverage and browser check
  - Scans for C1.2 to C1.4 and C9.1, a coverage test for the `C` ids, `pnpm build`, `pnpm test`, `pnpm verify`.
  - Open the built site in a browser at desktop and 375 px width, run the default rules, take both fixes, and note what was seen in the commit message.
  - _Requirements: C1.1, C1.2, C1.3, C1.5, C9.1_
