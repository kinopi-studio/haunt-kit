# Design Document: ui-craft

## Overview

A pass over `apps/midnight-ward/src/styles.css` and the DOM builders in `src/screens/`. No engine, level, solver or scene change. The kit gets seven CSS variables so that its labels can be themed. Everything is drawn in CSS or inline SVG; no image file is added.

## Type (U1)

| Role | Face | Where |
|---|---|---|
| Reading and headings | IM Fell English | rules, headings, sentences, menu, notes |
| Voice | IM Fell English italic | tagline, concept, state words, slips, captions, hints |
| Labels | IM Fell English SC (fallback `--font-rule`) | `Night`, `Before`, seal names, `Her diary, Night III`, idea night |
| Numbers only | IBM Plex Mono | line numbers, `×5`, `3 left`, `.num`, `×1`, replay position |

`--font-label: "IM Fell English SC", var(--font-rule)` is the new token. Letter-spacing stays at `normal` (small caps of this face are already spaced). A helper `numbered(doc, text)` in `screens/dom.ts` wraps the figures of the sentences the player must compare (`10 of 1,599`, `as few as 3 pieces`, `Hint 2 of 3`) in `<span class="num">`. `textContent` is unchanged, so every text assertion still reads the sentence.

### Banned tells

Kept in `game-feel.md` (Interface) and enforced by `test/ui-craft.test.ts`, which reads the stylesheet and the screens' source:

1. a monospace face on anything that is not a number;
2. an uppercase, letter-spaced eyebrow label;
3. `·` as a separator in visible text;
4. a bordered box on a secondary action;
5. a `key: value` label;
6. a file path as a heading.

## Ink buttons (U5)

```css
.ink { background: none; border: 0; padding: 4px 6px; color: var(--parchment); font: inherit;
       background-image: linear-gradient(currentColor, currentColor);
       background-repeat: no-repeat; background-position: 6px calc(100% - 3px); background-size: 0 1px;
       transition: background-size .22s ease-out, color .15s; }
.ink:hover, .ink:focus-visible { background-size: calc(100% - 12px) 1px; color: #f3e6c4; }
.ink:focus-visible { background-color: rgba(242,165,65,.1); outline: 2px solid var(--amber); outline-offset: 2px; }
.ink:active { color: #c9b88f; transform: translateY(1px); }
```

The underline is a background gradient that grows from the left (the hover bleed), so no pseudo-element is needed and the target stays 36 px tall. `.btn` (leather plate) is removed from every secondary action; it stays only as the base of `.btn.primary`.

## Title (U2)

```
Midnight                                         
Ward                         (h1, candle-lit)
A ghost that obeys its spec.  (italic, amber)
Read the spec. Write the rule. Survive twelve bells.   (balanced)

 Begin            ← 44 px, bright, halo          ◖ flame on hover/focus
 Continue         ← 30 px, dim
 The nights       ← 30 px, dim
                                       (top right)  🔈 ♫      glyph toggles
 a Haunt Kit game (italic credit, lower left)
```

The menu is `<nav aria-label="Menu"><ul class="menu">`, each `li` holds a `button.menu-item`. The flame is `::before` with an inline SVG data URI (a teardrop with a lighter core), absolutely positioned in the left gutter, so the words keep one left edge (the same as `h1`). It scales and rotates a few degrees in a 2.4 s loop (`menu-flicker`), off under reduced motion. The ids `#continue` and the button text stay for the tests.

## Settings (U3)

`muteButton` and `musicButton` in `screens/dom.ts` build `button.toggle` with an `svg` glyph (speaker, note) and a `span.caption` (`aria-hidden`). An off state adds the class `off`, and the SVG contains a second path, a diagonal stroke, drawn in the same ink with a thin parchment-dark halo so that it reads on any ground. The accessible name is `aria-label="Sound"` / `"Music"`; `aria-pressed` is true while on. The caption appears on `:hover` and `:focus-visible` (`opacity` and 2 px of travel), is positioned under the glyph and right-aligned to stay inside the window (`right: 0`). It is in IM Fell italic at 14 px, `#e8d9b5` on a `rgba(13,11,10,.9)` chip for contrast on the title picture. The title places the pair in a fixed corner (`.corner`), other screens keep them in `.bar-tools`.

## Slips and ledger (U4)

A slip is one element with a paper pseudo-element, so that its shadow (a `filter: drop-shadow` on the slip) is not cut by the `clip-path` of the paper:

```css
.slip { position: relative; isolation: isolate; filter: drop-shadow(0 4px 4px rgba(0,0,0,.5)); transform: rotate(var(--tilt, -.6deg)); }
.slip::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--paper-surface); clip-path: var(--deckle); }
```

- **Tutorial slip** (`.coach.slip`): in `.room`, after the board slot, with `margin-top: -6px` so that it tucks under the frame; `max-width: min(640px, 100%)`, `align-self: center`. Italic 15 px. A corner `×` (`#coach-hide`). It keeps `role="status"` and the coach's `.pulse` and `.done` states. The tag span stays in the DOM for assistive technology (`sr-only`, the night's name) but is not drawn. On the stacked layout it sits between the board and the tray.
- **Hint slip** (`.hint.slip`): teal ink `#093631`, above the tray in the side column.
- **Ledger entry** (`.verdict`): `background: var(--paper-surface)` with the deckle through the same pseudo-element trick, `line-height: 23px` so that the text sits on the ruled lines of the paper (22 px rule pitch), headline in ink (`--mk-struck` for a loss, `--mk-gold` ink `#5a3a06` for dawn), seals as wax with ink names. Primary action under them.
- **Diary**: label in `--font-label`, skip as an ink button.

The coach slip reserves a two-line height while visible so the board does not resize when a step changes length by a line.

## Play screen layout (U6)

Spacing tokens `--s1: 4px; --s2: 8px; --s3: 16px; --s4: 32px`. The bar is `‹ Nights` (ink) · `Night I` (28 px) · `rule order` (italic, dim) on the left and `Show tutorial` (ink, only when folded) and the two toggles on the right. The lesson is one italic line. Two left edges: the page edge (back link, heading, lesson, the first dock control) and the board's frame (the clock, the tutorial slip). `fit()` sets `--board-w` on the page (the canvas width plus its 10 px frame on each side), and the clock and the slip are `width: var(--board-w)` and centred like the board. The screenshot script measures both edges.

The dock: `Ask the ghost` (ink, teal) at the left; `Clear board` (ink) and `Ring midnight` (wax on brass) at the right, 16 px apart. In the night phase the replay glyphs, `Replay` (ink with amber underline), the scrubber, the position and `Back to planning` (ink).

## Tray (U1.6, U5.5)

`.tool` has no border or plate: 28 px icon, name in serif 17 px, `<span class="num">1</span> left` in italic. `aria-pressed` draws an amber underline and a glow. `.tray-note` is one italic line, shown by `renderTray` while a card is unplaced and no selection is active (`tap a card, then choose a line`), and `now choose a line` while a card is selected.

## Kit theming hook (U9)

`packages/haunt-kit/src/ui/styles.ts` replaces the literal font, case, tracking, size and style of `.hk-head`, `.hk-slot`, `.hk-note-hint`, `.hk-replay` and `.hk-position` with `var(--hk-label-font, <old value>)` and so on. Midnight Ward sets the variables on `.play`. `book-styles.test.ts` gains a test that the default of every variable is the old value. Scare Cue is untouched.

## Verification (U10)

`pnpm screenshots` is extended where it pinned the old sound button text; `docs/screenshots/` is retaken twice and reviewed with the tell list. Contrast is computed by a test from the hex values in the stylesheet (same method as `paper-style.test.ts`).

## Pictures say it (U11 to U16)

### The icon set

`screens/glyphs.ts` is the one place where interface icons are drawn. `glyph(body)` is the frame: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.8"` (`STROKE`), round caps and joins, `aria-hidden`. Shown at 20 px that is a line of 1.5 px; the pips and the tally marks are drawn at their own size with a 1.5 px line, so every icon on the screen has the same weight. Colour comes from the surface: parchment ink on the desk, dark ink on paper, teal ink for the ghost. The seal marks (sunrise, feather, tick) are drawn with the same helper.

| Icon | Meaning | Used for |
|---|---|---|
| arrow left | back | the back links |
| cross | fold away, dismiss, remove | the tutorial slip, the diary's Skip, the remove control of a card |
| slip with `?` | the tutorial | `Show tutorial` |
| eraser | wipe the board | `Clear board` |
| turn-back arrow | go back and change | `Back to planning` |
| ghost | the ghost's voice | the hint heading, `hinted` |
| ghost with `?` | ask the ghost | `Ask the ghost` |
| sunrise | she lives to see the dawn | the seal Survive, the end of the clock at dawn, the dawn flash |
| feather | few pieces | the seal Lean |
| tick | done | the seal Clean spec, a night cleared, a card in a spec |
| piece | one piece of a setup | `as few as N pieces` |
| plus | an open line | the slot of a spec page |
| chevron down | more below | the spec book's cue (a drawing in the stylesheet) |
| play, pause, replay, step, to start, to end | the replay controls | the replay bar |
| pips | a count by shape | items left, hints given |
| tally marks | a count of times | `×5` on a line that fired |

### The caption

`[data-tip]` draws `::after { content: attr(data-tip) }`: IM Fell English italic 15 px, ink `#2a2118` on `var(--paper-noise)` over `var(--paper)`, a small shadow, above the control and centred by default; `data-tip-pos="down"`, `"start"` and `"end"` move it under the control or align it to an edge so it stays in the window. It appears on `:hover` and `:focus-visible`, `pointer-events: none`, `position: absolute`, so it never moves the layout. The text is an attribute, so it is not in the accessible name; the name is `aria-label` or visually hidden text. The toggles' caption span takes the same look.

### Accessible names

An icon-only control carries `aria-label`. The tray's explanation of how to place a card is hidden text that each card names with `aria-describedby`. A status or a group that is not a control (the seals, the pieces, `hinted`, the clock) carries visually hidden text or `role="img"` with `aria-label`. The old words stay in the document for assistive technology wherever a test or a screen reader needs them (`Cleared`, `Planning`, `Bell 4 of 12`).

### Kit options

`ReplayBarOptions.glyphs` (an object of SVG strings for start, back, play, pause, replay, step and end) and `SpecBook`'s third argument `{ glyphs: { slot, remove, tally } }` are optional. Absent, the code path is the old one, byte for byte. Present, a button gets `aria-label` (its old word), `data-tip` (the same), and an `svg` child; the position text and the tally text move into visually hidden spans.

### Label audit

Every secondary label of every Midnight Ward screen, and what was decided (R = replaced by an icon, K = kept):

| Screen | Label | Decision |
|---|---|---|
| Title | `Begin`, `Continue`, `The nights` | K: the menu is words in a book |
| Title | tagline, blurb | K: the pitch |
| Title | `A Haunt Kit game` | K: the credit has no picture |
| Title | Sound and Music captions | already icons; the caption takes the paper style |
| Level select | `Title` back link | R: arrow |
| Level select | `Choose a night`, its subline | K: heading and the promise that none is locked |
| Level select | `Night`, the numeral, the idea, the lesson | K: the name of the page and what it teaches |
| Level select | `Before` above `Prologue` | R: visually hidden, the page says `Prologue` |
| Level select | `✓ Cleared` / `Not yet cleared` | R: a stamped seal / an empty dashed seal |
| Level select | `Survive`, `Lean`, `Clean spec` under the seals | R: the seals show sunrise, feather and tick |
| Level select | `as few as 3 pieces` | R: three piece icons |
| Level select | `hinted` | R: ghost icon |
| Play, planning | `‹ Nights` | R: arrow |
| Play, planning | `Night I`, `Rule order`, the lesson | K |
| Play, planning | `Show tutorial` | R: slip with `?` |
| Play, planning | the tutorial text and its `×` | K text; `×` is the cross icon |
| Play, planning | `Bell` before the twelve bells | R: dropped, the bells say it |
| Play, planning | `Planning` | R: dropped, twelve outline bells say it (the words are hidden text) |
| Play, planning | `Bell 1 left` in the tray | R: bell icon and one pip |
| Play, planning | `tap a card, then choose a line` | R: dropped. A card-to-line icon was not clear without its caption; the tutorial and the open lines say it, and assistive technology reads it once |
| Play, planning | `in a spec` on a card | R: tick |
| Play, planning | `her spec`, `its spec` | R: visually hidden, the page is a spec page |
| Play, planning | `Insert at line 2` in a slot | R: plus |
| Play, planning | `Ask the ghost`, `Clear board` | R: ghost with `?` and pips, eraser |
| Play, planning | `Ring midnight` | K: the bell on its seal would be read as the bell item |
| Play, planning | the board's chips `girl`, `I`, `II` | K: they tie a figure on the board to the page that names it |
| Hint | `Hint 2 of 3` | R: ghost icon and three pips |
| Replay | `Bell 4 of 12` | R: visually hidden, the bells above say it |
| Replay | `«`, `‹`, `Play`, `›`, `»`, `Replay`, `Pause` | R: replay icons |
| Replay | `×1` | K: a number |
| Replay | `×3` on a line | R: tally marks |
| Replay | `Back to planning` | R: turn-back arrow |
| Loss | `She is gone.`, the explanation | K |
| Loss | `Caught at bell 7` | R: the bell she was caught at, crossed through |
| Loss | `Try again` | K: primary |
| Dawn | `Dawn`, the flash over the board | R: sunrise |
| Dawn | the headline and the sentences | K: the dawn message |
| Dawn | seal names, `as few as N pieces` | R: see the level select |
| Dawn | `Lean missed.` before the reason | R: the dashed seal; the reason stays |
| Dawn | `Go to Night III`, `Read the last page` | K: primary, and the name of the destination |
| Journal | `Her diary, Night III`, the lines | K |
| Journal | `Skip` | R: cross |
| Journal | `Turn the page` | K: primary |
| Ending | `The nights` back link | R: arrow |
| Ending | the heading, the subline, the idea titles and lines | K |
| Ending | the number before an idea | R: dropped, the list is ordered and the night is named |
| Ending | the night of an idea | K |
| Ending | `Now check a real haunted house`, `Read the code on GitHub` | K: where they go is the meaning |

### Screenshot review

Every Midnight Ward screenshot was retaken (`pnpm screenshots`, 1920x1080, 1280x720 and 375x812) and looked at three times, each time with two questions: **is any text label still saying what an icon already says**, and **is any icon unclear without its caption**. What each pass found:

- **Pass 1.** The 1280x720 fit check failed on the dawn: the tally marks were 16 px tall and made every line of a spec page 7 px taller than the mono text they replaced, so the third page ran under the window's edge. Fixed: 14 px marks with no extra margin (a line is 26.8 px again). The look found four icons that were unclear without their caption: the pencil beside the clock while planning, the card-to-line picture under the tray, the broom for `Clear board` (it read as a paint brush) and the pencil for `Back to planning`. The pencil and the ghost at the end of the clock repeated what the bells and the ledger already say. Fixed: the clock shows a sunrise at dawn and a crossed bell for a loss and nothing else; the line under the tray is not drawn (it is read once by assistive technology, and the tutorial and the open lines say it); `Clear board` is an eraser; `Back to planning` is a turn-back arrow. The bell of the tray carried a caption that said only `Bell` beside a single pip, which now says `Bell, 1 left`, and the ghost of `Ask the ghost` was enlarged to 28 px.
- **Pass 2.** A disabled control dimmed its caption with itself, so `No more hints` was hard to read: the dimming now applies to the picture and not to the caption. A caption on the tick of a placed card was dim for the same reason (the card is dimmed as a whole), so that tick keeps its name and has no caption. On the 375 px layout the turn-back arrow stood alone on a row under the replay bar; it now shares the row.
- **Pass 3.** No label that an icon says, and no icon unclear without its caption, was found on any of the screens (title, level select with and without progress, the five nights while planning, the hint, the replay, the loss, the dawn with and without missed seals, the diary and the ending). The fit checks passed at all three sizes.

### Screenshot review: captions and board tags

Found in `first-night-prologue-tile-*.png` and fixed in task 17.1 (U17, U18). The shots were retaken with `pnpm screenshots` and looked at at 1280x720 and 375x812.

- **The caption that stayed.** `Salt, 1 left` stayed on the page after the salt was chosen. The mouse (or, on a phone, the tap) still counted as `:hover`, and the caption showed on `:hover` for any pointer. At 375 px it was also half under the tutorial slip: `.side` has a `filter` (its shadow), which makes it a layer of its own at z-index auto, and the slip (`.coach`, z-index 2) lay above that whole layer, so the caption's own z-index 30 counted for nothing. Fixed: hover shows a caption only under `@media (hover: hover)`, `:focus-visible` still shows it, a selected tool (`aria-pressed="true"`) hides it, `.side` is `position: relative; z-index: 3` (above the slip, below the dock), a tool's caption is set under the tool and lined up with its left edge (`down start`; at 375 px a centred caption above the first tool also left the window by a pixel), and `screens/tips.ts` flips a caption that would leave the window (less the dock) with `data-tip-fit`. `scripts/screenshots.mjs` reads the pseudo-element's computed style at the `salt` and `tile` steps: the caption lies inside the window, clear of the slip and the dock, and the selected tool's caption has opacity 0.
- **The labels on the board.** `girl`, the numerals `I` and `II` and `L1` were monospace text in a box with an outline. Now each is a paper tag (a light paper, a soft shadow, ink `#2a2118`, no outline): parchment for `girl`, pale teal for a ghost's numeral and warm paper for a line number. Words are set in IM Fell English SC, at least 12 px (the base size is 8 to 9 px on a phone, which is why the old tag was hard to read); the figure `L1` stays in IBM Plex Mono at 10 px or more. A tag with a numeral and a figure (two ghosts on one tile) is two runs, serif and mono, with no `·`. `main.ts` asks for the small caps font once, because a canvas does not ask for a web font by itself.
- **Questions asked.** Is `girl` readable at 375 px? Yes: the small capitals at 12 px are legible on the parchment tag beside the bed. Does any caption stay or hide behind a layer? Not at the Prologue's `tile` step (no caption is drawn after the selection) or at the `salt` step (the caption lies under the tool, inside the window, clear of the slip). `L1` at 10 px on a phone is the smallest text on the board; it is a number on a tag with the same paper as the others and was left at 10 px so that two tags still fit side by side on a crowded tile.

