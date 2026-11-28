
# Requirements Document: scare-cue

## Introduction

This spec is the shipped Scare Cue app: a safety checker for home haunters. The user reads the rules of three props (a jump-scare, a fog machine and an exit light), writes new rules with a composer, and presses one button. The checker tries every walk a visitor can take through the house and reports whether two safety rules always hold. If they do not, the shortest failing walk is replayed as CCTV footage, the broken safety rule turns red, and a plain-English explanation names the line that caused it. If they do hold, a green verdict says how many paths were checked and how many still get a scare. A plain-text safety report can be copied.

Scare Cue is a tool and not a game. It runs on the same `packages/haunt-kit` as Midnight Ward and adds only its own vocabulary (`src/vocab.ts`), its level and cards (`src/level.ts`), its specs (`specs/`), rendering and wording. It builds on the `rule-engine`, `solver` and `spec-book-ui` specs, whose requirements it does not change. The kit gets one small addition (Requirement 10).

It does not cover sound, accounts, saving rules between visits, sharing, a second house, a language switch, a backend or analytics.

Terms:

- **Prop**: one of the three actors with rules: the jump-scare, the fog machine, the exit light.
- **Visitor**: the actor with no rules. At every bell the checker lets it step to any open neighbouring tile or stay.
- **Bell**: one tick. A visit lasts 12 bells.
- **Added rule**: a rule the user inserted into a prop's spec. It has origin `card` in the kit.
- **Composer**: the form that builds one rule from dropdowns and inserts it at a chosen line.
- **Preset**: a ready-made rule that fills the composer: the fix for the exit light, the fix for the jump-scare and the decoy for the fog machine.
- **Check**: one call of the kit's `findCounterexample` on the house with the rules as they stand.
- **Result**: what the check returned: `safe` with paths and scare coverage, or `unsafe` with the shortest counterexample for each failed property.
- **Footage**: the replay of one visitor walk on the monitor, bell by bell.
- **Monitor**: the canvas that draws the footage as a CCTV picture.
- **Safety panel**: the list of the two safety rules S1 and S2 with the state of each.
- **Report**: the plain-text safety report.
- **Coach**: the short pointer that names the next step.

Requirement ids (`C1.1`, `C1.2`, ...) are used as test-name prefixes, for example `C3.2: an unsafe check starts the footage of the shortest counterexample`. A few requirements describe what a person sees. Their tests check the logic that decides it (a model, a class name, a drawing call), and the task that closes the spec records the check made in a browser.

## Requirements

### Requirement 1: Build, hosting and boundaries

**User Story:** As a home haunter, I want a static page that opens from any URL, so that I can use it without setup.

#### Acceptance Criteria

- **C1.1** WHEN `pnpm --filter scare-cue build` runs, THE build SHALL write a static site to `apps/scare-cue/dist` with `base: './'`, so that every asset URL is relative and the site works under any sub-path such as `/haunt-kit/scare-cue/`.
- **C1.2** THE app SHALL import rule evaluation, recording, line statistics, failure explanation, searching and the spec book and replay bar only from `haunt-kit`, and SHALL NOT import from `reference/`. THE app SHALL NOT call `tick`, evaluate a condition or search paths itself.
- **C1.3** THE app SHALL contain no audio or image files and no `fetch` or `XMLHttpRequest`. THE only network request SHALL be the Google Fonts stylesheet named in `game-feel.md`. ALL text SHALL be English.
- **C1.4** THE app SHALL read and write `localStorage` only through `src/storage.ts`, and a missing or failing `localStorage` SHALL NOT break the app.
- **C1.5** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.

### Requirement 2: The rule composer

**User Story:** As a home haunter, I want to build a rule from dropdowns and put it on a chosen line of a prop's spec, so that I can try my own fix without learning the grammar first.

#### Acceptance Criteria

- **C2.1** THE composer SHALL have a dropdown for the prop, for the keyword (`WHEN` or `IF`), for the condition, for the action, and for the line. THE condition options SHALL be `always` and every condition of the Scare Cue registry, and THE action options SHALL be every action of the registry, each shown with its registered phrase.
- **C2.2** WHEN the condition is `always`, THE composer SHALL build the ubiquitous rule `THE <prop> SHALL <action>.` and SHALL disable the keyword dropdown. OTHERWISE it SHALL build a rule with the chosen keyword.
- **C2.3** THE composer SHALL show the sentence it would insert, printed by the kit's `printRule`, and SHALL update it when any dropdown changes.
- **C2.4** THE line dropdown SHALL offer `1` to `n + 1` for a prop whose spec now has `n` lines, and SHALL follow the prop dropdown and every insert and removal.
- **C2.5** WHEN the user presses Insert, THE app SHALL put the rule into the prop's spec at the chosen line, the lines at and below it SHALL move down by one, the book SHALL show it as an added rule with a remove control, and the composer SHALL keep its choices.
- **C2.6** WHEN the user removes an added rule, or presses Remove all rules, THE app SHALL take it out, the other added rules SHALL keep their rules and their order, and the line dropdown SHALL stay valid.
- **C2.7** THE composer SHALL offer three presets: the fix for the exit light (`IF the fog is on, THEN THE exit light SHALL stay on.`), the fix for the jump-scare (`IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.`) and the decoy for the fog machine (`IF the exit light is off, THEN THE fog machine SHALL stop the fog.`). A preset SHALL fill the dropdowns with its prop, keyword, condition and action and set the line to 1, and SHALL NOT insert anything. THE sentence of a preset SHALL be the one printed by the kit from its rule, and SHALL NOT say which preset is a decoy.
- **C2.8** THE app SHALL accept at most 8 added rules at once. WHEN there are 8, THE Insert button SHALL be disabled and a message SHALL say so.
- **C2.9** THE rule built by the composer SHALL always pass the kit's `validateRule`. THE composer SHALL NOT parse or evaluate rules itself.

### Requirement 3: The check

**User Story:** As a home haunter, I want one button that tries every visitor path and shows me the first way it goes wrong, so that I can see what to fix.

#### Acceptance Criteria

- **C3.1** WHEN the user presses `Check all visitor paths`, THE app SHALL call the kit's `findCounterexample` on the house with the rules as they stand and show the result. THE button SHALL be disabled while a check is shown being made.
- **C3.2** WHEN the result is `unsafe`, THE app SHALL record the shortest counterexample with the kit, show it on the monitor bell by bell with the kit's replay bar, and start playing it. WHERE `prefers-reduced-motion` is set, THE footage SHALL NOT start by itself: it SHALL stop on its last bell, and the user steps back with the replay bar.
- **C3.3** WHEN the result is `unsafe`, THE safety panel SHALL mark every property of the result as violated with the bell of its shortest counterexample, and SHALL mark every other property `no failure found`. WHEN the result is `safe`, THE panel SHALL mark both `holds`. EVERY state SHALL have a text mark (✓ ✗ ·) as well as its colour.
- **C3.4** WHEN the result is `unsafe`, THE app SHALL show a plain-English explanation that names the bell, the prop, the number and the text of the line that ran, and the safety rule it broke. THE explanation SHALL also use the kit's sentences about the user's added rules that never fired because a line above them ran first, or whose condition was never true.
- **C3.5** WHEN the footage is at its last bell and the result is `unsafe`, THE book SHALL show the line that caused the failure as struck out, and THE monitor SHALL show the broken property in the failure colour.
- **C3.6** WHEN the result is `safe`, THE app SHALL show a green verdict with the number of paths checked and the percentage of those paths on which the visitor still got a scare. THE monitor SHALL show a sample walk, labelled as one of the paths, with `ALL PATHS CLEAR`.
- **C3.7** WHEN an added rule is inserted or removed, THE app SHALL discard the result, stop the footage, return every line mark to idle and hide the verdict and the report.
- **C3.8** EVERY number the app shows about a check (paths, scare percentage, bells, states) SHALL be a value read from the result of that check. THE percentage SHALL be `goalPaths` over `paths`, rounded.
- **C3.9** WITH the default rules the result SHALL be `unsafe` with S2 failing at bell 2 and S1 at bell 5, and with both fixes inserted at line 1 it SHALL be `safe` with 4,008,562 paths and 92% still scared. THE decoy alone SHALL leave the result `unsafe`.

### Requirement 4: The safety report

**User Story:** As a home haunter, I want a plain-text report I can paste into a message, so that my crew sees what was checked.

#### Acceptance Criteria

- **C4.1** AFTER a check, THE app SHALL show a plain-text report with a title, the result (`SAFE` or `UNSAFE`), the number of paths checked (safe) or states searched (unsafe), each safety rule with its id, its sentence and its state, the scare coverage (safe), and the rules of the three props as written, numbered per prop, with added rules marked.
- **C4.2** THE report SHALL be built only from the result and the rules, SHALL contain no markup, and SHALL be the same text when built twice from the same inputs.
- **C4.3** WHEN the user presses Copy, THE app SHALL write exactly the report text to the clipboard and say `Copied`. IF the clipboard is not available, THEN THE app SHALL select the text and say `Press Ctrl+C to copy`.

### Requirement 5: The CCTV monitor

**User Story:** As a home haunter, I want the failing walk to look like security footage, so that I see the visitor, the props and the moment it goes wrong.

#### Acceptance Criteria

- **C5.1** THE monitor SHALL be a canvas drawn in phosphor green `#8cf0a8` on near black, with scanlines, noise, a vignette, a camera label, a timecode and a REC dot. THE timecode SHALL read `20:00:00` plus 5 seconds per bell, and THE bell counter SHALL read `BELL <n>/12`.
- **C5.2** THE monitor SHALL draw the house from the world's map, the visitor and the trail of its walk so far, the fog machine, the fog when it is on, the jump-scare popping out on the bell it triggers, and the exit light dark when it is off.
- **C5.3** WHEN a property is violated at the cursor, THE monitor SHALL tint the picture in blood red `#8c1c13`, draw a frame, and write the property id and its short name.
- **C5.4** THE frame the monitor draws SHALL be a pure function of the recording and the cursor. THE drawing SHALL take the time only for noise, the REC blink and the visitor's glide between two bells.
- **C5.5** WHERE `prefers-reduced-motion` is set, THE monitor SHALL draw no noise movement, no REC blink, no flash and no glide: it SHALL jump from bell to bell and keep the scanlines still.
- **C5.6** THE monitor SHALL fit the width of its container down to 375 px, and SHALL scale for the device pixel ratio up to 2.
- **C5.7** THE monitor SHALL have an accessible name, and a status line near it SHALL describe the bell in words (`Bell 2 of 12. The jump-scare triggered with the visitor one step away.`) so that the footage is not only a picture.

### Requirement 6: The book and the safety panel

**User Story:** As a developer starting out with Kiro specs, I want the props shown as numbered EARS lines that light up as the footage plays, so that I learn to read which line ran.

#### Acceptance Criteria

- **C6.1** THE app SHALL show the three props with the kit's spec book, each titled with its name and badged with its spec file, and SHALL show a note under each prop that says how far `near` and `adjacent` reach.
- **C6.2** WHILE footage plays, THE marks and tallies of the book SHALL be the kit's `bookState` at the cursor. WHEN there is no footage, EVERY line SHALL be idle.
- **C6.3** THE safety panel SHALL show S1 and S2 with the sentences registered for them, and a note that the visitor may walk anywhere or stand still at every bell and that every walk is tried.
- **C6.4** THE sentences of the props and of the safety rules SHALL be the ones the kit prints from the loaded specs, so that `specs/props.md`, `specs/safety.md`, the book and the report cannot differ.

### Requirement 7: The coach

**User Story:** As a first-time user, I want one small pointer that tells me what to press next, so that I can finish the first fix without reading a manual.

#### Acceptance Criteria

- **C7.1** THE coach SHALL be a function of the state only. ITS steps SHALL be: press the check; after an unsafe result, take the preset that fixes the property that failed first; insert it at line 1; check again; after a safe result, copy the report.
- **C7.2** WHEN the kit's explanation of the last unsafe result has a `shadowed` finding for an added rule, THE coach SHALL say that the rule is shadowed by the line above it, and point at the remove control of that rule.
- **C7.3** THE coach SHALL be shown the first time the app opens, SHALL be remembered as done when the user presses `Got it` or reaches a safe result, and SHALL NOT be shown on later visits.
- **C7.4** THE element the coach points at SHALL get a highlight class. WHERE `prefers-reduced-motion` is set, THE highlight SHALL NOT animate.

### Requirement 8: Small screens, touch and motion

**User Story:** As a haunter standing in my garage with a phone, I want the tool to work on a small screen, so that I can check a prop where it stands.

#### Acceptance Criteria

- **C8.1** THE page SHALL have no horizontal scrolling at 375 px width. ON a narrow screen THE order SHALL be the monitor and replay bar, the check button, the verdict, the composer, the book, the safety panel, the report.
- **C8.2** EVERY button, select and the replay controls SHALL be at least 36 px high, SHALL have an accessible name, and SHALL show a visible focus outline. NO function SHALL need hover.
- **C8.3** THE styles SHALL contain a `prefers-reduced-motion: reduce` block that turns off every animation and transition of the app.
- **C8.4** THE colours SHALL be the palette of `game-feel.md` and its CCTV layer. BLOOD red SHALL appear only on failure elements: the broken property, the struck line, the failure tint and frame of the monitor, and the REC dot.
- **C8.5** THE verdict, the explanation and the status line SHALL be announced to screen readers through live regions.

### Requirement 9: Rules stay checked by the kit

**User Story:** As a maintainer, I want every rule semantic to come from the kit, so that Scare Cue stays a proof that the skeleton is reusable.

#### Acceptance Criteria

- **C9.1** THE app's own source SHALL contain the vocabulary file, the level file and files for the composer, wording, report, coach, storage, monitor and screens, and no file with rule evaluation or search.
- **C9.2** THE default rules and the three presets SHALL load, print and validate with the kit under the Scare Cue registry, and THE order of the lines of each prop SHALL be that of `specs/props.md`.
- **C9.3** FOR any insert of the three presets at any line of its prop, THE app's check SHALL give the same verdict as the solver given the same world.

### Requirement 10: Kit support

**User Story:** As an app author, I want the kit to turn a counterexample into a recording, so that every app replays failures with the same book and replay bar.

#### Acceptance Criteria

- **C10.1** WHEN `recordMoves(world, registry, actor, moves)` is called, THE kit SHALL run a copy of the world with the scripted actor taking `moves[k]` on tick `k + 1`, stopping when the world is no longer running or the moves are used up, and SHALL return a `Recording` like `recordRun`.
- **C10.2** THE traces of `recordMoves` for the moves of a counterexample SHALL equal the `trace` of that counterexample, and the last of them SHALL carry the violation.
- **C10.3** THE function SHALL NOT change the given world, SHALL NOT use `Math.random`, `Date` or the DOM, and SHALL contain no word that belongs to one app.
