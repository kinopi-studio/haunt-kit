# Design Document: ui-polish

## Overview

Five small changes, none of them in the kit's engine. Two of them need a pure helper so that the sizing can be tested without a browser. The rest is CSS and a different DOM order, checked in a real browser by `scripts/screenshots.mjs`.

## Layout of the Midnight Ward play screen (P1, P3)

On desktop (`min-width: 861px`) `.play` becomes the shell of the window: `height: 100dvh; min-height: 600px`, a grid with the rows `header`, `lesson`, `coach`, `stage` (1fr, `min-height: 0`) and `dock`.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ‹ Nights  Night I · RULE ORDER                    Show tutorial  Sound: on│  header   (one row)
│ Only the first true line runs. A card placed under ...                   │  lesson   (one line)
│ TUTORIAL · NIGHT I  Both wisps always move toward the girl. ...  Hide    │  coach    (≤ 2 lines)
├───────────────────────────────────────────┬──────────────────────────────┤
│ BELL ○○○○○○○○○○○○                Planning │ [Bell 1 left] [Salt 2 left]  │
│ ┌───────────────────────────────────────┐ │ ┌ card ┐ ┌ card ┐            │  tray / outcome
│ │                                       │ │ ┌ The girl ──────────────┐   │
│ │     board canvas (fills the rest)     │ │ ┌ Wisp I ────────────────┐   │  spec pages
│ │                                       │ │ ┌ Wisp II ───────────────┐   │
│ └───────────────────────────────────────┘ │                              │
├───────────────────────────────────────────┴──────────────────────────────┤
│                                              Clear board   Ring midnight │  dock
└──────────────────────────────────────────────────────────────────────────┘
```

The DOM changes from `stage > [room > [clock, box, tray, verdict], book]` to `stage > [room > [clock, box], side > [tray, verdict, book]]`. In the stacked layout the order is the same as before (clock, board, tray, outcome, book), so the phone layout does not change. On desktop `.side` is a flex column: `tray` and `verdict` do not shrink, `book` takes the rest with `overflow: auto` and `min-height: 0`. While a night is shown (`.play[data-phase="night"]`) the tray is `display: none` on desktop, and the verdict has `max-height` with its own scroll (P3.4). The page is never scrolled to the verdict on desktop (`scrollIntoView` only runs when the verdict is not inside the window, which on a phone it is not).

The coach text is clamped to two lines on desktop. The page `max-width` grows from 1180 px to 1480 px so that a 1920 px window is used, and the board is limited by the height, not by the width.

### Fitting the board (P1.3)

```ts
fitBoard(boxWidth: number, boxHeight: number, aspect: number): { width: number; height: number }
```

`aspect` is the height of the dollhouse picture divided by its width (`dollhouseAspect`). The result is `width = min(boxWidth, boxHeight / aspect)`, floored, at least 160, and `height = round(width * aspect)`. `Scene.resize(width, maxHeight?)` calls it. Without `maxHeight` the old rule (78% of the window) applies. The play screen measures `.canvas-box` (it is `flex: 1; min-height: 0` on desktop, so its height does not depend on the canvas) and passes both numbers to `resize`; a `ResizeObserver` on the box repeats it. On the stacked layout the box has no fixed height, so the screen passes no `maxHeight`.

## The girl (P2)

`drawGirl` draws an upright figure about 0.95 tile high, taller than a wisp (0.88) and narrower at the top, in warm colours: a cream nightgown with a hem, a long dark hair, two small arms, and in her right hand a candle with an amber flame and an amber radial glow behind her. The wisp stays a teal teardrop. The scene no longer passes `sleeper` to the floor texture, so the bed is drawn empty and the girl stands on it, in the depth list after the bed's headboard (her key is her tile row, as before). While she is in bed her breathing is a slight rise of the candle.

`Scene.setGirlLabel(text)` sets the label (default none, so an unlabelled scene is as before). The play screen calls it with `girl`. `drawChip` gets the tone `name`: ink fill and an amber outline, parchment text, the counterpart of the teal outline of the numerals. The label stands where a ghost's numeral stands, and the `L1` chip of the girl moves up to clear her taller figure.

## Sound (P4)

The button is built by `muteButton` in `screens/dom.ts` and used by both screens. It holds an inline SVG speaker (waves when on, a cross when off, `aria-hidden`) and a span with `Sound: on` or `Sound: off`. The `aria-label` is removed, so the accessible name is the visible text. `aria-pressed` is `true` when on.

The setting is `Progress.muted()` and `Progress.setMuted()`, unchanged: `localStorage` through `storage.ts`, key `mw.muted`, and `services.setMuted` still tells every button.

`installGestureUnlock(doc, sfx)` in `audio.ts` adds capture listeners for `pointerdown`, `pointerup`, `click` and `keydown` on the document (pointer events cover touch, M11.2). Each calls `sfx.unlock()`, which creates the context on the first call and resumes it when it is `suspended` on later ones. The listeners stay for the life of the page, because browsers may suspend a context again. `main.ts` installs it. Nothing runs before the first gesture.

Audio graph: `voices → master (gain 0.6) → compressor → destination`. The compressor has threshold −14 dB, knee 12, ratio 6, attack 3 ms, release 250 ms. The voices' own levels are unchanged.

## Scare Cue (P5)

On desktop `.sc-app` is the shell: `height: 100dvh; min-height: 600px`, rows `top`, `coach`, `stage`. The lede line moves into one line under the title and is hidden under 800 px of window height. The stage has two columns:

```
┌─ left (5fr, flex column) ─────┬─ right (6fr, overflow: auto) ────────────┐
│ .sc-monitor (flex 1)          │ verdict                                  │
│   .sc-screen (canvas, fills)  │ composer (presets in one row)            │
│   replay bar, status          │ spec pages ... safety panel ... report   │
│ Check · Remove all rules      │                                          │
└───────────────────────────────┴──────────────────────────────────────────┘
```

The DOM order of the right column is verdict, composer, book, safety, report; the left holds monitor and controls. In the stacked layout the columns are `display: contents` and the `order` values give the order of C8.1, as before.

`MonitorView` wraps the canvas in `.sc-screen`. On desktop that box is `flex: 1; min-height: 0`, so its size does not depend on the canvas; `measure()` reads its width and height and calls `layoutFor(width, map, dpr, height)`. `layoutFor` starts from the tile that fits the width and lowers it until `head + tile * rows` is within `maxHeight`, but not under 8 px. On the stacked layout the height is not given.

On a phone the coach no longer floats. The stage becomes `display: contents` too, so that the page is one grid, and the coach takes the place between the monitor and the Check button (`order`: top 0, monitor 1, coach 2, Check 3, verdict 4, composer 5, spec pages 6, safety panel 7, report 8). It is a normal block, so it can never lie over a control, and it stands next to the button it usually points at. The `position: fixed` rule and the `sc-coached` body padding are removed. The coach target is scrolled into view with `block: 'center'`, as before.

## Evidence (P6)

`scripts/screenshots.mjs` uses the `playwright` dev dependency of the workspace. `PLAYWRIGHT_CHROMIUM_PATH` can point it at a Chromium that is already installed. It starts `vite preview` for each built app (ports 4181 and 4182, `127.0.0.1`), opens a fresh browser context per case (so `localStorage` is empty and the tutorials are visible), and for each viewport saves the screenshots and runs the checks:

- `mustBeVisible(selector)`: every match is fully inside the window.
- `noPageScroll()`: `scrollHeight <= innerHeight` on desktop, and no sideways scroll anywhere.
- `coverCheck()`: on a phone, the Check button is not under the coach bar.

Any failed check prints a line and the exit code is 1. The files are named `<app>-<scene>-<width>x<height>.png`.

## Testing

| Requirement | Test |
|---|---|
| P1.3 | `fitBoard` property test (never larger than the box, aspect kept, at least 160), `Scene.resize` with a height |
| P1.1, P1.4, P1.6, P3.3, P3.4 | style-text tests: the desktop shell rules, the stacked order, the tray hidden in the night, the verdict scroll |
| P1.5, P3.2 | DOM tests: `.side` holds tray, verdict and book in that order; the verdict is in the side column |
| P2.1 to P2.4 | fake-context tests: the girl draws amber and no teal, the label is drawn once under the girl, the floor texture gets no sleeper, the girl is drawn after the bed |
| P4.1, P4.2 | DOM tests with a fake storage that works and one that throws |
| P4.3, P4.4 | fake `AudioContext`: gesture on the document creates it, a suspended one is resumed, the graph is gain 0.6 then compressor then destination |
| P5.2, P5.3, P5.4, P5.5 | `layoutFor` property test, DOM order test, style-text tests |
| P6.1, P6.2 | the script itself, run in the last task; a test that the script and the screenshots exist |
| P6.3 | the coverage test |
