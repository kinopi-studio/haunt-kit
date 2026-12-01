# Design Document: parchment-everywhere

## Overview

The parchment of Midnight Ward is moved into the kit's UI layer and used by all three apps. Each app keeps its own stylesheet and vocabulary; the kit holds what two or more apps need.

| Module (`packages/haunt-kit/src/ui/paper/`) | Role | Was |
|---|---|---|
| `rng.ts` | `mulberry32`, `hash2`, `seedOf` | `midnight-ward/render/rng.ts` |
| `parchment.ts` | `paintParchment(seed, kind)`, pure | `render/parchment.ts` |
| `install.ts` | `installParchment(doc)`: paints twelve pictures a task at a time, sets `--parch-*` and `data-parchment` | `screens/parchment.ts` |
| `wax.ts` | `waxSeal(seed, emblem, state)`, `blob` | `screens/wax.ts` |
| `quill.ts` | `brush`, `penLoop`, `penCircle`, `penArrow`, `wobble`, `drypoint`, `marginLine`, `MANICULE`, `paperMarks()` | `screens/hand.ts` |
| `glyphs.ts` | `engrave`, the weights, `UI_ART` (arrows, cross, tick, plus, minus, play controls, quill, lock, caret...) | the generic half of `screens/glyphs.ts` |
| `ink-choice.ts` (new) | `InkChoice`: an ink word that opens a listbox | none |
| `theme.ts` (new) | `PAPER_THEME_CSS`, `installPaperTheme(doc)`, `deskCss`, `PAPER_MARKS` | none |

Midnight Ward's `render/rng.ts`, `render/parchment.ts`, `screens/parchment.ts`, `screens/wax.ts` and `screens/hand.ts` re-export these (the hand adds the wall hatching and the chalk marks), and its `glyphs.ts` spreads `UI_ART` into its own set (ghost, wall, bed, window, candle, wisp, shade, snuffer). Its stylesheet is not rewritten: the tests that pin its rules stay as they are. The kit's `PAPER_THEME_CSS` is a second, smaller stylesheet in the same language for the two other apps, and a test (`PE1.4`) compares the desk and the drawn marks of the theme with Midnight Ward's own so that the two cannot drift.

`apps/*` still contain no rule evaluation, search or lint. The kit's game words test (`U1.2`) reads the top-level files of `src/ui`; the paper layer is a sub-folder and keeps the same rule (PE1.2).

## The paper theme

`installPaperTheme(doc)` adds one `<style id="hk-paper-theme">` once and calls `installParchment(doc)`. Everything is scoped under `.hk-paper` (the class the app puts on its root element), so the kit's other styles are untouched.

- **Desk**: dark wood (`--desk-planks`, copied from Midnight Ward's stylesheet, one pool of lamp light), as the body background of the app.
- **Variables**: `--parch-fallback`, `--parch-wide-0..5`, `--parch-page-0..5`, the marks from `paperMarks()`, `--ink-paper #2a1d12`, `--ink-head #1d130a`, `--ink-label #38281a`, `--ink-blood-paper #580d07`, `--ink-bright #f3e6c4`, `--ink-quiet #c9b88f`, `--font-rule`, `--font-label` (IM Fell English SC) and `--font-mono` for numbers.
- **Surfaces**: `.hk-sheet` (wide vellum) and `.hk-leaf` (page vellum) take `--tex`, a drop shadow that follows the picture's alpha and a fixed tilt of at most 1.2 degrees; `[data-tex="n"]` picks the variant. Until `data-parchment="ready"`, a small irregular radius and an inset shadow are the fallback (as in Midnight Ward).
- **Ink actions** `.hk-ink`: no box; the word is the control; the quill underline grows from the left on hover and focus; pressed moves 1 px; the amber 2 px focus ring stays.
- **Wax stamp** `.hk-stamp`: a button holding a `waxSeal` of the action's emblem (36 px) and the words on a small label of the wide vellum beside it, like Midnight Ward's bell label. Hover tilts the seal 4 degrees, a press sets it 1 px down, disabled it is a blind impression.
- **Ink words** `.hk-word`: a serif word with a faint quill underline (a hint that it can be tapped), the slip `.hk-slip` that opens under it is a wide vellum with the options as ink lines, and the chosen one is circled by `--ink-ring-wide`.
- **Ledger** `.hk-ledger`: leaf vellum, the drypoint ruling under each paragraph (anchored to its foot, as in Midnight Ward), one margin line. `.hk-ledger.bad` writes headings in `--ink-blood-paper`.
- **Tooltips**: `[data-tip]::after` as in Midnight Ward (wide vellum tag).
- **Book**: `.hk-paper .hk-spec` etc. are the spec pages on vellum with the marks of a line as wash strokes (`--hl` under the text, `isolation: isolate`). The lit line is the new wash (see below).

## Midnight Ward: the replay

**The lit line.** `.play .hk-mark-lit` loses `--hl: rgba(13, 11, 10, .9)`. It takes `--hl: var(--mk-lit-bg)`, a candle-warm ochre wash, `rgba(233, 165, 62, .5)`, over the vellum (the darkest wash over the darkest paper pixel gives a background of about `#d9a860`, luminance 0.43, so ink `#2a1d12` reads at 7 to 1), and the text colour `--mk-lit: #2a1d12`. A soft warm glow is a `box-shadow` of the wash's own `::after`: banned for controls by the glow rule (Interface 10), so the glow is a second wash, wider and fainter, `rgba(242, 190, 90, .3)`, masked by the same hand-wobbled stroke, not a blur. The margin mark is a quill tick: `.hk-mark-lit::after` is a 10 x 14 px tapering stroke in `--ink-paper` mask-drawn from `--ink-line` rotated, placed 8 px left of the line number. It is the only margin mark, so the lit line is found by shape and not only by tone. The shadowed line keeps its moss wash and `◐`, the struck line its red wash and `✗`, the gold line its gold wash and `✓`; `false` and `skipped` have no wash. The tally strokes and the glyph column are unchanged, so `data-mark`, `aria-label` and the line's text are unchanged.

**The rule.** The scrubber stays `<input type="range" class="hk-scrub">`. Its look:

- The input has `background: var(--rule-picture) center / 100% 20px no-repeat` and a transparent track. `--rule-picture` is a data-URI SVG drawn once in `scripts`-free code (`paper/theme.ts`, `ruleSvg()`): a brass bar 3 px high with a lit top edge and a dark lower edge (two strokes, no gradient), twelve engraved ticks at equal distances (the bell ticks; a long one at 0, 6 and 12) and a small engraved cross-hatch at both ends. A tick is 7 px high, the long ones 11 px. The picture is stretched with `preserveAspectRatio="none"`, so only the horizontal positions scale and the ticks stay equal in height (`vector-effect: non-scaling-stroke`).
- The thumb is a wax drop (`::-webkit-slider-thumb`, `::-moz-range-thumb`): 14 x 18 px, `border-radius: 50% 50% 50% 50% / 36% 36% 64% 64%` (an irregular ellipse), flat `#6c3f10` with a `#b07a34` 1 px upper-left edge as an inset-free border-top/left in the same colour, no gradient, no glow. Focus: the amber outline on the input as now.
- Reduced motion: no transition on the thumb.

**The controls.** Midnight Ward already gives the replay glyphs (engraved) and hides the amber underline of the play button: the underline of `.hk-play` is now `currentColor` (ink), so the amber is gone from the bar. The speed word `x1` stays mono (it is a number).

**Board tags.** `drawChip` (render/sprites.ts) draws a tag as: the tone's parchment fill (flat), a darker burn path on the same wavy outline at 0.45 alpha (a stroke, not a gradient), a hole (3 px dark dot) 4 px from the top-left corner and a thread (a curve of the linen colour `#d9c9a0`, 1.2 px, with a small knot) from the hole upward and to the left; the outline is a seeded wobble of the rectangle (`wobbleRect(seed, w, h)`, pure, in `render/labels.ts`, tested to stay within 1.2 px of the rectangle). The ink is `#2a1d12`. Size, text and placement are unchanged, so `layoutLabels` is unchanged; the thread extends past the box by at most 6 px and is not counted for the overlap check.

## Midnight Ward: the editor

- The room frame's stripes are a `repeating-linear-gradient` on `.draw-room`'s `::before` or its border. They are replaced by a plain dark border of walnut (a 10 px border in `#2b1d12` with an inner 1 px `#6b4a2c` line and an outer `#0d0b0a` line) and four brass corner studs drawn as small flat circles of an irregular radius. No stripes anywhere.
- The count controls take `GLYPH.plus` and `GLYPH.minus` (a plus: thick vertical, thin horizontal; a minus: one thick stroke) instead of `more` and `less` (tally strokes), each 20 px in an ink button of 36 px; names `add one` and `remove one` with the item's name after. `GLYPH.more` and `GLYPH.less` stay in the set for the piece tray (the tally counts of pieces) and are not used by the counter.
- The tool row (`.draw-tools`) is a `hk-sheet` strip: wide vellum, tilt -0.4 degree, the tools in ink on it. The tool's pressed state is circled in ink as now (the ring is dark on paper: `--guide-ink`).

## Scare Cue

The page stays one HTML file with `main.ts` and a `styles.css`; `ScareCueApp`'s state and flow do not change. The structure changes in the views:

```
body.hk-paper (the bench: desk planks, lamp pool)
  header.sc-top      heading in ink-bright with the name as a title board; the tag line italic
  section.sc-coach   a parchment slip (hk-sheet) with a pen loop round its target and a quill arrow
  .sc-stage
    .sc-left   figure.sc-bezel > .sc-monitor (unchanged) ; the stamp "Check all visitor paths" ; ink "Remove all rules"
    .sc-right  verdict (ledger entry) ; composer (card) ; the spec book (pages with carets) ; safety page ; report sheet
```

- **Bezel.** `.sc-bezel` wraps the monitor: a moulded dark frame (`#1d1a17`, a 14 px border in two tones: `#2a2622` outer, `#15120f` inner, with 1 px `#3a342d` inset line on the top and left edges drawn as a border, not a gradient), four screws (flat circles with a slot drawn by a pseudo-element, irregular radius) and a short stand: a plinth under it on the bench. The monitor inside keeps its own `border`, canvas and the replay bar. A drop shadow on the bench. The old `.sc-monitor` border and radius are not changed (they are the monitor's).
- **Composer card.** A `hk-sheet` card, `data-tex`, tilt -0.5 degree. It holds `Write a rule` (an italic serif title, no uppercase) and the sentence in ink: `[WHEN] [a visitor is near], THE [the jump-scare] SHALL [trigger].` Each bracket is an `InkChoice`. Under the sentence the preview line stays as a written line (`.sc-preview`, with its `aria-label`) and `Insert` as an ink action. The limit message is a whisper in italic under the card text.
- **`InkChoice`** (`ui/paper/ink-choice.ts`): `new InkChoice(doc, { label, options, value, onChange })` has `element` (a `<span class="hk-choice">` that contains the button and the slip), `value`, `disabled`, `setOptions(options)`, `focus()`, `close()`. The button is `aria-haspopup="listbox"`, `aria-expanded`, `aria-label` = `label` and its text is the option's label (the accessible name is `label`; the current value is in `aria-description`... a visually-hidden `: value` is avoided because of the key: value rule, so the name is `Condition` and the button's text is the value). The slip is `role="listbox"` with `aria-label`; options are `role="option"` with `aria-selected`, `id`, and the list has `aria-activedescendant`. The slip is positioned under the word with `position: absolute`, flips above when it would leave the window (`data-flip`), is at most 60 vh high and scrolls. Opening takes focus into the list; Escape closes and returns focus to the word; a tap or a click outside closes. Tap targets are 36 px (44 px on coarse pointers). The slip draws as wide vellum. The word's text carries a quill underline (`--ink-line-quiet`) so that it reads as tappable.
- **Insert caret.** The kit's `SpecBook` already supports `slot` rows (open lines) with `glyphs.slot`. Scare Cue passes a `slots` option: for the chosen prop, a slot row after each line and one at the end. The kit's slot is a `.hk-slot` button with `GLYPH.caret` and the text `insert here`; its hot state is the chosen line. The composer's `at` becomes the slot the player pressed. The list of lines of a prop is its added rules plus its fixed lines, so the line numbers shown are the printed lines. Accessible name `insert at line N`. The slots appear only on the page of the chosen prop (`composer.actor`).
- **Verdict.** `.sc-verdict` is a `hk-ledger` leaf; `.bad` has blood-red heading and a blood-red margin line; the sentences are the same text as before. The good one has a `waxSeal` earned (a sunrise emblem `UI_ART`... see below) beside `Safe to open`. The `role="status"` and `aria-live` stay. The numbers line is `.sc-stat` in mono (numbers only).
- **Report.** `.sc-report` is a leaf; `h3` is an italic serif title (`Safety report`); the `pre` is in a `hk-sheet` with ink text in mono at 13 px (it is source text) and a visible focus ring; `Copy report` is an ink action.
- **Coach.** A slip of wide vellum with a tilt; the tag (`Tutorial`) is gone as an uppercase label: it is a quill icon (`GLYPH.quill`) with the accessible name `Tutorial`. The text is italic. `Got it` is an ink action. The pointed control gets `data-guide-aim`, and a pen loop (`penLoop`, one thin loop) is drawn by an `::after` mask round it (`--ink-ring-wide` or `--ink-ring-tool` by shape); on the bench the loop is chalk, on paper ink. The arrow is not drawn when the layout leaves no free side: the loop stays (as in Midnight Ward).
- **Spec pages.** The kit's `SpecBook` pages are `hk-spec` on vellum with `.hk-paper` rules; `badge` is no longer `specs/props.md`: the book view gives `title: 'The jump-scare'` and `subtitle: 'its spec'` (`BookActorView` gets an optional `subtitle`, drawn in italic after the title; the badge stays for the apps that use it: Spec Lint's requirement name). The reach note is `near` and `adjacent` as words with their numbers in mono (`near = within 2 steps of the prop...` stays the same sentence; only the separator `·` becomes a period).
- **Buttons.** `.sc-btn` is gone. `Check all visitor paths` is `.hk-stamp` (id `sc-check` kept as class `sc-check`). `Remove all rules`, `Insert`, `Copy report`, `Got it` are `.hk-ink`.

## Spec Lint

- The page gets `hk-paper`. The paste area is `.sl-source`, a `hk-leaf` whose picture is the page vellum behind a transparent `textarea` in `font: 16px var(--font-rule)` (source text may use mono inside the textarea only; the sample is markdown, so the textarea's font is the serif with `tab-size`; this is the "monospace-free serif" reading of the request and the source stays readable). A `label` in italic names it. The textarea background is `transparent` over a wrapper `.sl-sheet` that carries the vellum, so the drop shadow follows the wavy edge.
- The findings: the kit's book. Each finding note is `.hk-find`, and on a page at 900 px or wider the line's grid gets a margin column: `.sl-book .hk-line { grid-template-columns: 40px minmax(0, 1fr) 16px minmax(0, 36%) }` with `.hk-find` in column 4 on the row of the line, in red-brown ink (`#6b2a14`, 4.5 to 1 on the darkest wash), italic, with a quill mark (`::before`, a 10 px tapering stroke). On a narrow page the note goes under the line, indented 40 px, same ink.
- The legend `.sl-key` has the engraved icons `half` (a half-filled moon), `cross` and `tick`, 18 px, then the words in italic. `half`, `cross` (the `close` mark is a cross already) and a new `moon` are added to `UI_ART`. The book's own glyphs `✓ ✗ ◐` stay as text (the tests and assistive technology read them) and are drawn in the margin by the font, so the engraved icons are the legend's.
- The summary `.sl-summary` is a ledger line: the engraved mark of the worst finding (`cross` for an error, `moon` for a warning or nothing read, `tick` for none) and the sentence, on a drypoint line with a margin line (`hk-ledger`). The `.sl-glyph` text node is kept (`aria-hidden`) so that the text of the summary is the same.

## Tells test

`apps/midnight-ward/test/parchment-everywhere-tells.test.ts` (the three apps and the kit's theme) reads: every `styles.css` (three apps), `PAPER_THEME_CSS`, and every `.ts` of `src` of the three apps and of `packages/haunt-kit/src/ui` (except `scare-cue/src/monitor/` and the rules of `.sc-monitor` in `styles.css`). It fails on the seven tells of PE6.1. A fixture of each tell proves it bites. The existing `ui-craft.test.ts` and `parchment-tells.test.ts` keep their Midnight Ward checks.

## Look passes

Each pass asked of every screenshot of the three apps, at the three sizes (1920x1080, 1280x720, 375x812), *does this look like parchment and ink in a real workshop, or a generated web UI?* The set was retaken once per pass (`pnpm screenshots`).

**Pass 1** (after tasks 2.1 to 8.1) found, and the fix list of the next commit made right:
1. In the replay, the line that ran was a loud saturated orange block. Fix: the wash is `rgba(238, 172, 70, .48)` (the ink on it keeps 4.5 to 1 over the darkest painted pixel).
2. A thick white stroke stood under the pause glyph all the time (the play button's underline, kept on from before, now in the colour of the ink). It read as a leftover of the old orange underline. Fix: the play button grows its quill stroke on hover and focus like every other ink action; there is no standing underline.
3. The tools of the editor were squeezed to 28 px wide by the parchment strip (the browser check failed 24 times at three sizes). Fix: the strip has 8 px of padding, no gap, and a pen keeps 36 px.
4. In Scare Cue the pen circle round the pressed preset cut through the preset's italic title. Fix: the ring lies 9 px outside the card.
5. The insert caret's ink line was a thick black dash. Fix: 4 px high, and the chosen one 1.2 times, not 1.8.
6. In Spec Lint a thin yellow and a thin green bar stood at the left of the lines (the kit's `inset` shadow marks, which the wash had replaced). Fix: `box-shadow: none` on the lines of that book.
7. The composer card of Scare Cue used the strip of vellum, stretched four times, so its edge was thick and wavy like a torn board. Fix: it takes the page vellum (`hk-leaf`).

**Pass 2** (after the fixes, all three apps retaken) found, and fixed:
1. In a real Chrome the three preset cards of Scare Cue were blank: the text did not paint in a card that has its own `filter: drop-shadow` inside a card that has one. Fix: the presets have no filter of their own (the shadow of the composer carries them); a pixel check of the retaken shot (`525, 588 and 629` dark pixels of ink in the three cards) and of the slip that opens under an ink word (1,021) shows the text is there.

What still reads as a little generated, and is left: the ink line under each ink word of the sentence is the same stroke every time (one seed per word kind); the three screws of the bezel are the same drawing; the legend icons of Spec Lint are smaller than the words next to them.

Measured, not guessed: the browser checks of `scripts/screenshots.mjs` passed with no problem at the three sizes (the Prologue was won in 8 clicks; the guide's arrow was checked against every text box at 45 steps); the paint of a texture took a median under 5 ms in the test; `pnpm verify` printed the same numbers (the spec-lint row gains the new spec's 26 criteria and 1 item not read, as it did when `parchment` was added).

## Before and after

| Screen | Before | After |
|---|---|---|
| Midnight Ward, replay: the line that ran | A dark bar with amber text | A candle-warm ink wash over the line on the parchment, iron-gall ink, a soft warm light behind the words and a thin quill mark in the margin |
| Midnight Ward, replay bar | A thin slider with an orange underline | A brass rule engraved with twelve ticks, a wax drop for a thumb, engraved glyphs in ink, a quill stroke that grows on hover |
| Midnight Ward, board tags | Rounded gradient chips | Tiny parchment tags with a wavy edge, a hole and a linen thread, iron-gall ink |
| Midnight Ward, editor | Diagonal stripes on the room frame, a hash mark and a bar for plus and minus, tools on the bare desk, a native select for the page of a ghost | A dark walnut frame with plain corners, an ink plus and minus named `Add one bell` and `Remove one bell`, the tools on a strip of parchment, an ink word that opens a slip |
| Scare Cue, page | A dark web page with green and amber chrome | A workbench of dark wood with one lamp, the monitor in a bezel with four screws, a notebook of vellum |
| Scare Cue, Write a rule | A dashed amber box, uppercase mono labels, five native selects | A parchment card with the sentence in ink: four ink words that open slips (listbox, arrows, Escape), the line chosen by a caret in the margin of the page |
| Scare Cue, presets | Cream buttons with an uppercase mono tag | Small tilted parchment cards with an italic title, circled in ink when pressed |
| Scare Cue, actions | Neon green and grey buttons | One wax stamp (Check all visitor paths), ink actions for Insert, Remove all rules, Copy report and Got it; the replay is engraved glyphs on the bezel |
| Scare Cue, results | A red box, a green box | A ledger entry in blood-red ink, a ledger entry with a wax seal when safe, the safety rules as a ledger page, the report on a parchment sheet |
| Scare Cue, tutorial | A green bar with an uppercase label and green pulsing outlines | A parchment slip with a quill, a pen circle round the control and a quill arrow through empty space |
| Scare Cue, spec pages | `SPECS/PROPS.MD` in uppercase mono | The prop's name with `its spec` in italic; mono only for numbers |
| Spec Lint, paste area | A flat cream rectangle | A leaf of vellum with the text in the serif, on the desk |
| Spec Lint, findings | A column of cards with a note under each line | The book on parchment with a marginal note in red-brown ink and a quill mark beside each line (under it on a phone) |
| Spec Lint, legend and summary | Three text glyphs and a heading | The engraved icons with italic words, and a ledger line with drypoint and a margin line |
| Spec Lint, actions | Underlined text buttons | Ink actions in the kit's quill stroke |
