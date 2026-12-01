# Requirements Document: parchment-everywhere

## Introduction

The player likes the parchment style of Midnight Ward (`.kiro/specs/parchment`) and wants every other interface in the project in the same style. Three groups of surfaces still read as generated web UI:

1. **Midnight Ward leftovers.** In the replay, the line that ran is a dark bar with amber text (`.hk-mark-lit`). The replay bar is a thin modern slider with an orange underline. The labels on the board (`L1`, `I`, `II`, `GIRL`) are rounded gradient chips. In the editor the room frame has diagonal stripes on its corners, the item counter's `+` and `-` glyphs read as `#|`, and the tool row floats on the bare desk.
2. **Scare Cue** looks like a web form: neon-green buttons, native dropdown selects, a dashed amber box, uppercase mono labels (`WRITE A RULE`, `PRESETS FILL THE FORM...`, `SPECS/PROPS.MD`), a green tutorial bar and a red alert box.
3. **Spec Lint** is a cream box next to a column of cards: the paste area is a flat rectangle, the findings sit under their lines in the same type as the lines, the legend is three text glyphs and the summary is a heading.

The direction is the one of `parchment`: old vellum, iron-gall ink, poured wax and a quill, in a real workshop. Scare Cue becomes a home haunter's work notebook on a workbench; Spec Lint becomes a clerk's desk with a sheet to paste on and a ledger of findings. The CCTV monitor of Scare Cue and its footage do not change: monospace and scanlines are the monitor's own, and only the monitor's. This spec changes no rule, no level, no solve count, no sound and nothing in the engine, and every number shown stays as it is (`4,008,562 paths`, `12 of 2,145 setups survive`).

Terms:

- **Paper layer**: the modules of `packages/haunt-kit/src/ui/paper/` (the seeded generator, the parchment painter and its installer, the wax seals, the quill marks, the engraved icon engine with its generic marks and the paper theme). Apps give it their own pictures and vocabulary and keep their own stylesheets.
- **Ink word**: a word of a sentence on a card that can be tapped to choose another (a listbox opened from a word, not a native select).
- **Ledger entry**: a result written on parchment in ink, with a wax seal for a good result and blood-red ink for a failure. No coloured box.
- **Wax stamp**: the one primary action of a screen, a poured seal with the action written beside it.
- **Bell tick**: one of the twelve engraved marks along the replay rule.
- **Tell**: a mark that makes an interface look generated (see `game-feel.md`, Banned tells).
- **Sizes under test**: 1920x1080, 1280x720 and 375x812.

Requirement ids (`PE1.1`, `PE1.2`, ...) are scoped by this spec folder. Each id has at least one test whose name starts with it, in a file named `parchment-everywhere*.test.ts` in `packages/haunt-kit/test` or in `apps/*/test`. Requirements that describe what a person sees have tests of the logic and the style rules behind them, and the last task records a look at every screenshot in a real browser.

## Requirements

### PE1 One paper layer

**User story:** As the maker of three apps, I want the parchment, the wax, the quill and the engraved icons made once, so that the three apps cannot drift apart.

1. PE1.1: THE parchment painter, its installer, the wax seals, the quill marks (brush, pen loop, pen arrow, wobble, drypoint, margin line) and the engraved icon engine with its generic marks SHALL live in `packages/haunt-kit/src/ui/paper/` and be exported from `haunt-kit`; Midnight Ward's own modules SHALL re-export them and keep only its own pictures.
2. PE1.2: THE paper layer SHALL contain no game word (ghost, girl, candle, bell, night, fog, visitor), no `Math.random`, no clock and no DOM global; the painter, the wax and the quill marks SHALL stay pure (strings and pixels from a seed).
3. PE1.3: THE same seed SHALL give the same picture in all three apps: Scare Cue and Spec Lint SHALL install the same twelve vellum pictures and SHALL set `data-parchment` to `ready` (or `static` without a canvas), with the same static fallback.
4. PE1.4: THE kit SHALL offer a paper theme, a stylesheet string installed by an app once (`installPaperTheme`), that defines the `--parch-*` pictures with their fallback, the drawn marks (`--ink-line`, `--ink-ring-*`, `--drypoint`, `--margin-line`), the desk, the ink colours, ink actions, tooltips, ink words and the wax stamp. It SHALL be scoped to an `hk-paper` class so that it changes nothing for an app that does not set it.
5. PE1.5: THE parchment painter SHALL still paint a texture in under 5 ms (median) and the verify SHALL still check every level of both apps in under 3 seconds.

### PE2 Midnight Ward: the replay

**User story:** As a player watching a night, I want the line that ran to look like a pen's wash on the page, and the bar to look like an engraved brass rule.

1. PE2.1: THE line that ran (`.hk-mark-lit`) SHALL be a candle-warm ink wash laid over the line on the parchment, with the text in iron-gall ink (contrast at least 4.5 to 1 against the darkest wash), a soft warm glow behind the text and a thin quill mark in the margin. It SHALL NOT be a dark bar and its text SHALL NOT be amber.
2. PE2.2: THE shadowed, never-fired, skipped and false marks SHALL keep their meaning, their text glyph (`✓ ✗ ◐`) and their accessible names; they SHALL stay distinct from the lit wash by shape or glyph and not by colour alone.
3. PE2.3: THE replay bar's scrubber SHALL be a strip of parchment or a brass rule engraved with twelve bell ticks (a picture drawn once, as a data URI), its thumb a small wax drop or a brass pointer, and no orange underline. It SHALL remain a native range input: pointer and keyboard scrubbing, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, the label `Scrub through the replay` and the focus ring (2 px amber outline) SHALL be unchanged.
4. PE2.4: THE replay controls (to start, back, play and pause, forward, to end, replay) SHALL be engraved glyphs in ink, 20 px, each with its accessible name and caption, and their hover and press motion SHALL be off under `prefers-reduced-motion`.
5. PE2.5: THE board's tags (`L1`, a ghost's numeral, `GIRL`) SHALL be tiny parchment tags with a wavy edge, a thread through a hole at one corner, and iron-gall ink: no rounded rectangle and no gradient. A word SHALL be in the serif small caps and a figure in the mono (`L1`), as before; labels SHALL still never overlap one another or a face.

### PE3 Midnight Ward: the editor

**User story:** As a player drawing a night, I want the room frame to look like wood or ruled ink, and the counter to say plus and minus.

1. PE3.1: THE room frame of the editor SHALL have no diagonal stripes: it SHALL be a dark wooden or an ink-ruled border with plain corners.
2. PE3.2: THE item counter's two controls SHALL be drawn as a clear ink plus and a clear ink minus (two crossing strokes and one stroke), with the accessible names `add one` and `remove one` (with the item's name after them where the control stands for one item), and a target of at least 36 px.
3. PE3.3: THE tool row of the editor SHALL sit on a parchment strip (the wide vellum), with the same tools, names and keyboard behaviour as before.

### PE4 Scare Cue: a work notebook on a workbench

**User story:** As a home haunter, I want the tool to feel like my own notebook on my workbench, not like a web form.

1. PE4.1: SCARE Cue SHALL set the paper theme and install the vellum pictures; its page SHALL be a dark wooden workbench; its heading, tutorial, composer, presets, verdict, report and the pages of the spec book SHALL be parchment, wax and ink. It SHALL have no neon-green button, no native `select`, no dashed box, no red box and no coloured bar outside the monitor.
2. PE4.2: THE CCTV monitor and its footage SHALL be unchanged (the canvas drawing, the mono status line, the scanlines, the timecode, the REC dot, the replay bar inside it). The monitor SHALL stand in a physical bezel on the bench (a dark moulded frame with a stand and screws drawn in CSS, no gradient pill, no glossy highlight).
3. PE4.3: `Write a rule` SHALL be a parchment card being inked: a sentence in the serif in which `WHEN` or `IF`, the condition, the prop and the action are ink words. An ink word SHALL be a button (`aria-haspopup="listbox"`, `aria-expanded`) with its accessible name (`Condition`, `Prop`, `Action`, `Keyword`, `Line`) that opens a slip holding a `role="listbox"` of `role="option"` words with `aria-selected`; it SHALL work with the keyboard (Enter, Space, ArrowDown or ArrowUp to open, the arrows, Home and End to move, Enter or Space to choose, Escape to close with the word kept, Tab to leave) and with a tap; choosing SHALL change the preview and the rule exactly as the native select did.
4. PE4.4: THE line at which a rule is inserted SHALL be chosen by a caret `‸` in the margin of the spec book, as in Midnight Ward: each line of a prop's page (and the end of the page) of the chosen prop offers a caret that is a button with the accessible name `Insert at line N`; the chosen one is inked and the others are faint; the word `Insert at line` and its select SHALL be gone from the composer.
5. PE4.5: THE presets SHALL be small parchment cards (the wide vellum, a slight tilt, no border box) that fill the card being inked; the preset tag SHALL be a serif italic title (`Fix for the exit light`) and not an uppercase mono label; the pressed preset SHALL be circled in ink and keep `aria-pressed`.
6. PE4.6: `Insert`, `Check all visitor paths`, `Replay` and `Remove all rules` SHALL be ink actions, except `Check all visitor paths`, which SHALL be the one wax-stamp primary of the screen (a poured seal of the wax layer with the words beside it, a real button, disabled while a check runs). `Insert` SHALL be an ink action with a manicule. There SHALL be exactly one primary per screen.
7. PE4.7: A FAILED check SHALL be written as a ledger entry on parchment in blood-red ink (the headline, the sentences and the numbers as now), with no red box; a SAFE result SHALL be a ledger entry in iron-gall ink with a wax seal; the safety rules panel SHALL be a ledger page; the copyable safety report SHALL be a parchment sheet with the text in the serif-free mono of source text only inside the sheet's `pre`, and the `Copy report` action an ink action.
8. PE4.8: THE tutorial SHALL be a parchment slip with a quill circle and a quill arrow like Midnight Ward's guide: the control it points at is circled in ink by one thin loop (`.sc-point` and `.sc-pulse` SHALL no longer be green outlines), the arrow never crosses text, and `Got it` is an ink action.
9. PE4.9: THE pages of the spec book SHALL be titled by the prop's name with `its spec` in italic (`The jump-scare` and `its spec`), not by `specs/props.md`, and the safety page by `Safety rules` with `the house rules` in italic; no uppercase mono label SHALL remain outside the monitor; mono SHALL be used for numbers only (line numbers, `4,008,562`, bell counts, states searched).
10. PE4.10: EVERY number and every check result SHALL be exactly as before: the same sentences, `4,008,562 paths checked`, the scare percentage, the states searched, the shortest failing walk, `Also broken`, the report text and the monitor's status line.
11. PE4.11: THE page SHALL keep the focus order and the accessible names it had (check, remove all, the rule words, the presets, insert, copy), and its fit at 1920x1080, 1280x720 and 375 px wide: no page scroll at the first two, no sideways scroll at 375.

### PE5 Spec Lint: a clerk's desk

**User story:** As a developer with a requirements.md, I want a sheet to paste on and a ledger of findings with the clerk's marginal notes.

1. PE5.1: SPEC Lint SHALL set the paper theme and install the vellum pictures; the paste area SHALL be a parchment sheet in the serif (the pasted source may stay in a readable mono, inside the text area only, since it is source text), with a visible focus ring.
2. PE5.2: THE findings SHALL be the spec book on parchment, each finding written as a marginal note in red-brown ink beside the line it is about (in a margin column on a wide page and under the line, indented, on a narrow one), with a small quill mark; the notes SHALL keep their sentences exactly, and a line SHALL keep its `✓ ✗ ◐` glyph, its mark and its accessible name.
3. PE5.3: THE legend SHALL use the engraved icons (a half-moon for never takes effect, a cross for contradicts or written wrongly, a tick for no finding), each with its words in italic, and the glyphs in the book SHALL be the same drawings; the text marks SHALL stay in the line text for assistive technology and the tests.
4. PE5.4: THE summary SHALL be a ledger line (drypoint ruling under it, a margin line, the engraved mark and the sentence) and no heading, and `Load the sample` and `Clear` SHALL be ink actions.
5. PE5.5: THE page SHALL have no uppercase mono label, no native select, no gradient pill, no dashed box and no flat box outside the paper.

### PE6 The tells cannot come back, in all three apps

**User story:** As the maker, I want a build that fails when a generated-looking mark returns.

1. PE6.1: A TEST SHALL fail the build, for the stylesheets and the sources of Midnight Ward, Scare Cue and Spec Lint (and the paper theme of the kit), on: notebook ruling (`repeating-linear-gradient`, blue or grey lines), a zig-zag edge (`clip-path: polygon` on a paper), a glossy seal (a `radial-gradient` disc, an inset highlight), a gradient pill (a rounded rectangle with a `linear-gradient` and a hard shadow), a native `select` element, an uppercase letter-spaced mono label, and a dashed or dotted rectangle as a drop box.
2. PE6.2: THE rules of Scare Cue's monitor (`.sc-monitor` and its descendants, and the files under `src/monitor/`) SHALL be the only place where the mono uppercase labels and the scanline look are allowed.
3. PE6.3: THE test SHALL be shown to bite: a fixture stylesheet and a fixture source with each tell SHALL fail it.

### PE7 Done means checked

1. PE7.1: EVERY existing test SHALL pass; a test that pinned old text or a class SHALL be changed to check the behaviour by name and role, and no behaviour check SHALL be dropped.
2. PE7.2: TEXT SHALL have a contrast of at least 4.5 to 1 and glyphs and rings 3 to 1 against the darkest painted pixel they lie on; every control SHALL have a visible focus ring.
3. PE7.3: `pnpm verify` SHALL print the same numbers as before; `pnpm perf` SHALL hold 60 frames per second; the new-player script SHALL win the Prologue in 8 clicks or fewer; Scare Cue's and Spec Lint's own browser checks of `scripts/screenshots.mjs` SHALL pass at the three sizes.
4. PE7.4: THE screenshots of all three apps SHALL be retaken once per look pass and looked at with the question `does this look like parchment and ink in a real workshop, or a generated web UI?`; there SHALL be two passes, what still looked generated SHALL be listed and fixed, and `manifest.json` SHALL be updated.
5. PE7.5: THE design SHALL list, for every screen, what it was before and what it is after.
