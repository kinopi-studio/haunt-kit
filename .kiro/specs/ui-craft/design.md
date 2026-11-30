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
- **Hint slip** (`.hint.slip`): teal ink `#0f4f4a`, above the tray in the side column.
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
