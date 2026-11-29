# Design Document: scare-cue

## Overview

Scare Cue is a thin app over the kit. The kit searches, records, explains and draws the spec book. The app supplies the words, the house, the form that builds a rule, a CCTV canvas and the text of a report.

```
                       rules the user wrote
  composer ──▶ Rules ──toInserts──▶ RuleInsert[] ──buildWithRules──▶ World
  (dropdowns)  (per prop list)                                          │
                                       findCounterexample(World) ◀──────┤   level.ts (app glue)
                                                │                       │
                                      CounterexampleResult              │
                                                │ shortest.moves        │
                       recordMoves(World, registry, visitor, moves)  ── kit
                                                │
                                           Recording ──────────┬──────────────┐
                                                │              │              │
                                     explain(...) kit   bookState(cursor) kit  monitorFrame(cursor)
                                                │              │              │
                                  wording.ts (sentences)  SpecBook (kit)   drawMonitor (canvas)
                                                │
                                        reportText (plain text)
```

Everything left of a DOM box is a pure function of the rules or of a recording. The DOM code turns models into elements and reports events. No file of the app evaluates a condition, calls `tick` or loops over visitor paths. `level.ts` calls the kit's `findCounterexample`, which is the solver.

## Module layout

```
apps/scare-cue/
  index.html            fonts link, #app, no inline script
  specs/                props.md, safety.md (exist)
  src/
    vocab.ts            conditions, actions, prohibitions (exists)
    level.ts            map, cards, buildScareCue, checkScareCue (exist) + RuleInsert, buildWithRules,
                        checkRules, PRESETS, SAMPLE_WALK, PROPS
    rules.ts            Rules: per-prop entries, insertRule, removeRule, clearRules, toInserts
    composer.ts         ComposerState, options from the registry, composeRule, preset, lineChoices
    check.ts            runCheck: result, property states, footage, explanation, coverage
    wording.ts          the explanation sentences, verdict text, status line text
    report.ts           reportText
    coach.ts            coachStep
    storage.ts          safeStorage and the coach flag
    motion.ts           reducedMotion()
    monitor/frame.ts    monitorFrame, timecode (pure)
    monitor/draw.ts     layout and drawMonitor (canvas 2D)
    monitor/noise.ts    seeded noise tile
    view/book.ts        bookViewOf: the props as a BookView
    view/safety.ts      SafetyPanel (DOM)
    view/composer.ts    ComposerView (DOM)
    view/monitor.ts     MonitorView: canvas, resize, loop, replay bar, status line
    view/verdict.ts     VerdictView and ReportView (DOM)
    view/coach.ts       CoachView (DOM)
    app.ts              mountApp: state, wiring, services
    main.ts             real services and mount
    styles.css
  test/
```

`apps/scare-cue/src` imports only from `haunt-kit` and from itself. The kit gets one function, `recordMoves` (C10).

## The kit addition (C10)

```ts
// packages/haunt-kit/src/engine/record.ts
function recordMoves(world: World, registry: Registry, actor: string, moves: readonly Pos[]): Recording
```

It clones the world, keeps `frames[0]`, then for each move runs `tick(work, registry, { scripted: { [actor]: move } })`, pushes the trace and a clone, and stops when `tick` returns `null` (the world is no longer running) or the moves are used up. It is the same loop as the solver's own replay of a counterexample, so the traces equal `Counterexample.trace` (C10.2). It lives next to `recordRun` and shares its loop.

## Rules (C2)

The user's rules are kept as one list of entries per prop, as Midnight Ward keeps a plan:

```ts
type Entry = { t: 'base'; i: number } | { t: 'rule'; key: number; rule: Rule };
interface Rules { lists: Record<string, Entry[]>; next: number }
```

`freshRules()` has one `base` entry per line of each prop's spec file. `insertRule(rules, actor, at, rule)` returns new rules with a `rule` entry at index `at`, or `null` when `at` is out of range or 8 rules are in. `removeRule(rules, key)` drops the entry. `toInserts(rules)` walks each prop's list and returns `RuleInsert[]` in the order of the lists, where each insert's `at` is the entry's final index. Because the earlier entries of that prop are inserted first, applying the inserts one after another puts every rule at its final index, and removal of an earlier rule cannot shift a later one by mistake.

`level.ts` builds the world with `insertLine(world, actor, at, rule, 'card')` for each insert. This is the same call the existing `buildScareCue` makes, so the three presets still reproduce the numbers of the solver spec.

## Composer (C2)

```ts
interface ComposerState { actor: string; kw: 'WHEN' | 'IF'; cond: string; act: string; at: number }
```

- `composerOptions(registry)` lists props (from `PROPS`), keywords, conditions (`always` first, then `registry.conditions()`), and actions (`registry.actions()`), each with the registered phrase.
- `composeRule(state): Rule` gives `{ kw: '', cond: 'always', act }` for `always`, else `{ kw, cond, act }`. A condition with `{n}` is not in the Scare Cue vocabulary, so `n` is never needed. The function asserts `validateRule(rule, registry) === null`; the dropdowns can only produce valid rules.
- `previewText(state, registry)` is `printRule(actor, composeRule(state), registry)`.
- `lineChoices(rules, actor)` is `1..n+1` where `n` is the list length. `clampLine(state, rules)` keeps `at` in range when a rule is removed or the prop changes.
- `presetState(preset)` returns the `ComposerState` of a preset with `at: 0`. The preset's sentence is `printRule` of its rule (that is what `parseSentence` read from the card text).

## Level glue (C3, C9)

```ts
interface RuleInsert { actor: string; at: number; rule: Rule }
buildWithRules(inserts): World
checkRules(inserts): CounterexampleResult      // findCounterexample with the visitor as wanderer and `scared` as goal
PRESETS: CardDef[]                              // = CARDS, same order
PROPS: { id: string; name: string; file: string }[]   // jump-scare, fog machine, exit light
SAMPLE_WALK: Pos[]                              // one legal 12-step visitor walk, for the safe footage
```

`buildScareCue(inserts: CardInsert[])` and `checkScareCue` stay and call the new functions, so the existing oracle tests keep passing.

`SAMPLE_WALK` is one walk that passes the jump-scare, goes down the corridor and ends at the exit. A test checks that every step is to an open neighbouring tile or the same tile. It is labelled on screen as one of the checked paths; no number is derived from it.

## The outcome of a check (C3)

```ts
interface PropertyState { id: string; text: string; short: string; state: 'violated' | 'holds' | 'open'; bell: number | null }
interface Footage { kind: 'counterexample' | 'sample'; recording: Recording }
interface Outcome {
  verdict: 'safe' | 'unsafe';
  result: CounterexampleResult;
  world: World;                 // start world with the rules, for the report
  properties: PropertyState[];
  footage: Footage;
  inserts: RuleInsert[];
  coveragePct: number | null;   // safe only: Math.round(100 * goalPaths / paths)
  moves: Pos[];                 // unsafe only: the visitor's moves of the shortest failing walk
}
function runCheck(rules: Rules): Outcome
```

`runCheck` calls `checkRules(toInserts(rules))`. For `unsafe` it records the shortest counterexample with `recordMoves(world, registry, VISITOR, result.shortest.moves)` and checks that the recording ends `violated` at `shortest.tick`. For `safe` it records `SAMPLE_WALK` and checks that it ends `complete`. The two property states follow C3.3: `violated` for every counterexample (with its tick), `open` for the rest when unsafe, `holds` for all when safe. `short` is a name for the monitor banner: `S1` is `fog in the dark`, `S2` is `scare at arm's length`. Each names the fault, so "S2 is broken: scare at arm's length" reads correctly. These two are app words keyed by the property ids of `specs/safety.md`; the sentence of a property is read from `registry.property(id).description`.

## Wording (C3.4, C5.7)

`explainOutcome(outcome)` (in `wording.ts`, separate from the outcome so that `check.ts` stays free of words) calls the kit's `explain(recording, registry, { actorName, tickWord: 'bell', originNote: { card: 'your rule' } })` and builds:

1. A headline: `S2 broke at bell 2.`
2. The violation sentence, from the `violation` finding: `Bell 2: the jump-scare ran line 1 of its spec, “WHEN a visitor is near, THE jump-scare SHALL trigger.” That broke S2: THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.` The prop is `finding.turnActor`, the line `finding.line` (its 1-based number is `index + 1`).
3. The walk: `The shortest walk that does it takes 2 bells.`
4. The kit's sentences for `shadowed` and `never_true` findings whose line has origin `card` (the user's rules), as the kit words them: `Line 1 of the exit light (your rule) never fired: line 2 was true first, so it shadowed it at bell 5.`
5. One teaching sentence: `Only the first true line of a prop runs. To change what a prop does, put the rule above the line named here.`

`blamed` is `{ actor: finding.turnActor, lineId: finding.line.id }` and is what the book strikes out.

`statusLine(frame)` gives the sentence under the monitor for a cursor: `Bell 2 of 12. The jump-scare triggered with the visitor one step away.` Its parts come from `monitorFrame`.

## Report (C4)

```
SCARE CUE SAFETY REPORT
Garage haunt, 12 bells per visit

Result: SAFE
Paths checked: 4,008,562 (every move or stand-still of the visitor at every bell)
Scare coverage: 92% of paths get at least one jump-scare

Safety rules
  S1  holds     THE fog machine SHALL NOT be on WHILE the exit light is off.
  S2  holds     THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.

Rules as checked
  The jump-scare (specs/props.md)
    1  IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.   (added)
    2  WHEN a visitor is near, THE jump-scare SHALL trigger.
  ...
```

For `unsafe` the second block reads `Result: UNSAFE`, `States searched: 163`, and each failed property reads `violated at bell 2 (the visitor needs 2 bells)`; a property that did not fail reads `no failure found`. There is no scare coverage line. `reportText(outcome)` is pure and uses `toLocaleString('en-US')` for numbers.

## Coach (C7)

`coachStep(state)` returns `{ id, text, target } | null`, where `target` is `check`, `preset:<id>`, `insert`, `remove:<key>` or `copy`.

| state | step |
|---|---|
| never checked | `check`: press the check |
| result `unsafe`, an added rule is shadowed | `remove:<key>`: it is shadowed by the line above it |
| result `unsafe`, the needed preset is not in line 1 of its prop, composer does not hold it | `preset:<id>`: name the property and the preset that fixes it |
| result `unsafe`, composer holds the needed preset | `insert`: insert at line 1 |
| rules changed since the last result (no result) | `check`: check again |
| result `safe` | `copy`: copy the report for the crew |

The needed preset is read from the first failed property: `S2` needs the jump-scare fix, `S1` the exit-light fix. After a rule changes, the app keeps the property that failed first as `lastFailed`, so the `check again` step does not depend on a result that was discarded. The coach is remembered as done through `storage.ts` when the user presses `Got it` or the first safe result appears.

## The monitor (C5)

```ts
interface MonitorFrame {
  mode: 'standby' | 'searching' | 'footage' | 'clear';
  bell: number; horizon: number;
  visitor: Pos; previous: Pos; trail: Pos[];
  fogOn: boolean; lightOn: boolean;
  trigger: boolean; scared: boolean;        // the jump-scare fired `trigger` this bell; a visitor was within 2
  violation: { property: string; short: string } | null;
}
monitorFrame(recording | null, cursor, mode, shorts): MonitorFrame
```

`monitorFrame` reads the frame at the cursor and the trace of the tick (`traces[cursor - 1]`): visitor tile, fog and light from the items, `trigger` from the jump-scare's turn and `firedRule(...).act === 'trigger'`, `scared` from the level's `scared`, and `violation` from the trace's `violation`. `timecode(bell)` is `20:00:00` plus `5 * bell` seconds.

`drawMonitor(ctx, layout, frame, fx)` draws, in order: the floor and walls of the house (walls from `world.map`), the range of the jump-scare and fog machine while standing by, the exit light and its glow, the fog machine and fog puffs, the jump-scare (and its pop on `trigger`), the trail and the visitor, a darkness layer when the light is off, the head-up display (camera label, timecode, bell counter, REC dot), the failure layer (blood-red tint, frame and banner) when `violation` is set, then scanlines, noise and vignette. The `fx` argument is `{ now, glide, reduced, noise }`. `glide` is the eased progress from `previous` to `visitor` in `[0, 1]`; with `reduced` the loop passes 1. The drawing uses only `fillRect`, `strokeRect`, `arc`, `fillText`, gradients and `drawImage`, so a fake context can record it.

`layoutFor(width, map)` gives tile size, header height, canvas width and height in CSS pixels, and `dpr = min(2, devicePixelRatio)`. The loop runs on `requestAnimationFrame` while the page is visible, and draws once per change when reduced motion is set.

The noise tile is a 160 by 120 canvas filled from a seeded generator (mulberry32), refreshed a few times a second. The seed is fixed, so two runs look the same.

## DOM (C6, C8)

```html
<div class="sc-app">
  <header class="sc-top">…</header>
  <section class="sc-coach" role="status" hidden>…</section>
  <div class="sc-stage">
    <div class="sc-left">
      <section class="sc-monitor" aria-label="CCTV monitor"><canvas role="img"></canvas><div class="sc-replay"></div><p class="sc-status" aria-live="polite"></p></section>
      <div class="sc-controls"><button class="sc-check">Check all visitor paths</button><button class="sc-clear">Remove all rules</button></div>
      <section class="sc-verdict" aria-live="polite"></section>
      <section class="sc-report" hidden><pre></pre><button class="sc-copy">Copy report</button></section>
    </div>
    <div class="sc-right">
      <form class="sc-composer">…</form>
      <section class="sc-book"></section>
      <section class="sc-safety"></section>
    </div>
  </div>
</div>
```

On a screen at most 860 px wide, `.sc-left` and `.sc-right` are `display: contents` and every section has an `order`: monitor, controls, verdict, composer, book, safety, report. Above 860 px the left column is the monitor, controls, verdict and report, and the right column is the composer, book and safety panel. The page never scrolls sideways: every grid child has `min-width: 0`, and the canvas is `width: 100%`.

The spec book is the kit's `SpecBook` with `removable: true`. It gets a class `sc-book` on its root, and the app's CSS sets `--hk-amber` to phosphor green on that root so that the lit line is green on a dark band (the CCTV layer over the shared book). Palette values elsewhere come from `game-feel.md`.

The safety panel is the app's own small component, because a safety rule is not a line of any prop: it has a state (`violated`, `no failure found`, `holds`, `not checked`) with a glyph (✗, ·, ✓, ·) and the same words as text.

## Services and tests

`mountApp(root, services)` takes `{ storage, clipboard, reducedMotion, schedule, frame, now, devicePixelRatio }` so tests inject fakes. The check beat is `schedule(fn, ms)`; its length is 700 ms, 0 when reduced motion is set. DOM tests run in `happy-dom` with fake timers and a fake 2D context.

Tests:

- Pure units (rules, composer, level, check, wording, report, coach, monitor frame) get example tests and fast-check properties: any sequence of inserts and removals keeps every list valid and `toInserts` reproducible; any composer state builds a rule that validates and prints; `reportText` is stable.
- The three presets inserted at every line of their prop are checked against the solver's verdict (C9.3).
- The drawing is checked with a recording context: which calls happen, in which order, and that the failure layer appears only with a violation, and that no noise or blink call differs between two reduced-motion frames.
- Source scans check C1.2 to C1.4 and C8.3 and C8.4.
- A coverage test checks that each `C` id has a test and a task.

## Out of scope

Sound, saving rules, sharing, other houses, parsing free text rules in the page (the composer builds rules from dropdowns), and the MCP server (own spec).
