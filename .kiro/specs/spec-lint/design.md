# Design Document: spec-lint

## Overview

```
requirements.md text
   │
   ▼  apps/spec-lint/src/read.ts        readRequirements(text): criteria, skipped, reading findings
   │     (L1, L5.1, L5.3-5.5, L6)       EARS forms, ids, lines, requirements, systems
   ▼  apps/spec-lint/src/vocab.ts       the requirements vocabulary: one Registry per text
   │     (L2)                            conditions = trigger phrases, actions = response phrases
   ▼  packages/haunt-kit/src/lint       lintRules(rules, registry, semantics): the search
   │     (L3, L4, L5.2, L8.1)            witness world + the kit engine + sentences
   ▼  apps/spec-lint/src/lint.ts        lintRequirements(text): the report (findings, numbers)
         │
         ├─ cli.mjs / src/cli.ts        text and JSON report, exit codes        (L9)
         ├─ packages/haunt-kit-mcp      lint_spec                               (L10)
         ├─ web page (src/app.ts)       SpecBook with numbers and notes         (L14)
         └─ scripts/spec-lint-report.mjs, pnpm verify                           (L12, L15)
```

The kit knows no requirement words. It knows that a system has ordered rules, that a rule has a trigger and a response, and that two rules can be put in a world and run. The app knows what an EARS sentence looks like and which phrases imply or oppose each other.

## Reading (L1, L5, L6)

`readRequirements(text)` walks the lines once. It keeps the current requirement (the last heading that is not "Acceptance Criteria", `(no heading)` before the first), whether the current section is Acceptance Criteria, and whether it is inside a fenced block. A line is the start of a list item when it matches `^\s*(?:[-*+]|\d+[.)])\s+`; the lines after it that are indented more than the marker and are not themselves list items continue it. Blank lines end an item.

An item is a candidate when it has `\bshall\b` (any case, outside backtick spans) and either the section is Acceptance Criteria or it starts with WHEN, IF, WHILE, WHERE or THE (any case). The text of a candidate is read like this:

1. Leading markdown is removed: `**` and backticks around an id, then the id (`**R1.1**`, `[R1.1]`, `R1.1:`) is kept apart as `id`. Other `**`, `_` and backticks stay in the text and are removed only when a phrase is normalised.
2. The first SHALL (and an immediately following NOT) splits the item. The response is what follows, up to the final period. The head is what precedes.
3. A parenthetical remark in the head is dropped. The head is split into clauses at each `WHEN`, `IF`, `WHILE` or `WHERE` that starts the head or follows a comma, except that a keyword after a comma which is followed by a comma, or by `or` or `and` and another keyword, is a word being talked about (`WHEN, IF, WHILE or WHERE clause`) and starts nothing. What remains after the last clause, after a comma or `THEN`, is the system part. It must be `THE <system>` (any case of THE; after `THEN` the article may be left out). The system is the rest, lower case, with markup removed.
4. A head that is only `THE <system>` is unconditional.

Reading findings come out of the same pass: an empty clause (`empty-trigger`), a lower case `shall` or a lower case keyword that starts the item (`lowercase-keyword`), a system part that is empty or only `THE` (`missing-system`), a trigger that is only `always`, `at all times` or `true` (`vague-trigger`), and, once the requirement is closed, `missing-id` for each criterion without an id when another one of the requirement has one.

An item that has SHALL under Acceptance Criteria and fits none of this (no clause keyword and no `THE` before SHALL, such as `EVERY frame the scene SHALL ...`) is `skipped`. It is counted and listed in the report, and is never a finding: the linter says what it did not read instead of guessing.

## The vocabulary (L2)

```ts
registry.addCondition({ id: 't7', pattern: '<slug>', test: (ctx) => witnesses(ctx.world).some((w) => implies(w, 't7')) })
registry.addAction({ id: 'r3', pattern: '<slug>', run: () => {} })
```

`createVocabulary(criteria)` interns phrases. A **trigger key** is the kind (`event` for WHEN and IF, `state` for WHILE and WHERE, a mix is an event) and the sorted atoms. The registry pattern of a trigger is its atoms as slug words (`[a-z0-9'-]` words, separated by spaces), made unique with a suffix when two slugs collide, because a registry pattern may hold only plain words. The original text is kept in a side table for the sentences. A **response key** is polarity plus normalised words.

Normalising a phrase: lower case, markdown (`` ` ``, `*`, `_`, quotes) removed, the articles `the`, `a`, `an` dropped, punctuation at the ends removed, spaces collapsed.

### The implication approximation (L2.3)

`implies(A, B)`, read as "whenever A is true, B is":

| B | A | implied when |
|---|---|---|
| unconditional | anything | always |
| state (WHILE, WHERE) | event or state | every atom of B is an atom of A |
| event (WHEN, IF) | event | every atom of B is an atom of A |
| event | state | never (a state does not make an event happen) |

So the same phrase implies itself; a phrase with more conjuncts implies one with fewer (`WHEN a and b` implies `WHEN a`); and an event that happens inside a state (`WHEN the door is open and the user presses stop`) implies `WHILE the door is open`. What it does not do: no synonyms, no negation of triggers, no numbers (`> 3` and `> 5` are different atoms), no reading of `or` (the whole trigger is one atom). Two criteria whose triggers differ are never assumed to overlap: a missed contradiction is better than a false one. The approximation is documented here and in the README.

### Conflicts (L2.4)

`conflict(a, b)` returns `negates` for the same words with SHALL against SHALL NOT, `excludes` for two SHALL responses whose words differ at exactly one position and those two words are opposites, `same` for the same words and polarity, and `null` otherwise. The opposites are the pairs enable/disable, show/hide, open/close, on/off, visible/hidden, lock/unlock, start/stop, allow/deny, accept/reject, grant/revoke, increase/decrease, add/remove; each is a table of inflected forms (`enabled`, `disabled`, `shows`, `shown`, `hidden`, `closes`, `closed`, ...), and `enabled`/`disabled` is one pair like `enable`/`disable`.

## The kit module (L3, L4, L5.2, L8.1)

```ts
// packages/haunt-kit/src/lint
interface LintRule { line: number; actor: string; group: string; rule: Rule; trigger: string; response: string }
interface LintSemantics { conflict(a: string, b: string): 'negates' | 'excludes' | 'same' | null }
function witnesses(world: World): string[]        // condition ids assumed true
function lintRules(rules: LintRule[], registry: Registry, semantics: LintSemantics): LintFinding[]
```

A **pair world** is a one-tile world with one actor whose spec is two rules, `[upper, lower]`, and one item `witness:<condition id>` when the witness has a trigger. `holdsTogether(upper, lower, witness)` runs one `tick` and reads the trace: both lines are true under the witness when the engine fired line 0 and lists line 1 in `shadowed`. This is the game's own rule: the first true line wins, and a true line below it is shadowed.

- **Shadowed (L3).** For each lower rule and each rule above it in the same group and actor, with a conflict (`negates` or `excludes`, or `same` when the upper rule is unconditional), the pair is run with the lower rule as witness. The topmost upper rule for which both lines are true is the finding.
- **Contradiction (L4).** For each pair of the same actor (any group) that is not already a shadowed pair and whose responses `negate` or `exclude`, the pair is run with each of the two as witness. When both lines are true under either, the later one is reported. A pair of two SHALL NOT responses never conflicts, because `negates` and `excludes` need a SHALL.
- **Repeated trigger (L5.2).** Same group, same actor, same condition id, and the lower rule is not already reported as shadowed.

The sentence of a finding is built in the kit from the line numbers and, for a contradiction, from whether the triggers imply each other one way or both ways. Every number in a sentence is the `line` of a `LintRule`. Complexity: only pairs with a conflict build a world, so a requirements file of a thousand criteria runs in milliseconds.

## The spec book (L8.3, L14)

`BookLineView` gains two optional fields. `number` replaces the position that the book shows in the margin (the page then shows the line of the source file), and `note` is a small sentence under the line (`hk-find`, a row of the line's grid, drawn only when there is one). Nothing else changes: without them the model, the DOM and the styles are the same as before. The page makes one spec book page for each requirement and system, titled by the system with the requirement as the badge. A shadowed line gets the mark `shadowed` (mould), a contradiction the mark `struck` (ink struck through), and a form fault the mark `false`. Each mark has its glyph (✓ ✗ ◐) from the kit. The note under the line is the finding's sentence.

## The command line (L9)

`apps/spec-lint/cli.mjs` is a launcher like `scripts/verify.mjs`: it starts Vite in middleware mode, loads `src/cli.ts` as a module, and calls `main(argv, io)`, so that it needs no build and never runs out of date. `main` is a pure function of its arguments and an `io` object (`readFile`, `readStdin`, `out`, `err`), which the tests call with fakes. Exit codes 0, 1 and 2 as in L9.2.

## The MCP tool (L10)

`lintSpecHandler(args)` in `packages/haunt-kit-mcp/src/handlers.ts`: zod checks the shape, a `path` is read with `readFileSync` (it must end in `.md`; relative paths are resolved from the current directory, where Kiro starts the server), and the report of `lintRequirements` is returned as JSON that begins with `summary`. The server registers it as a third tool with the read-only annotations. `live.ts` loads the third handler as well. The existing two tools and their handlers are not changed.

## The hook (L11.2)

```json
{ "version": "v1", "hooks": [{ "name": "spec-lint-on-save", "trigger": "PostFileSave",
  "matcher": "^\\.kiro/specs/[^/]+/requirements\\.md$", "action": { "type": "agent", "prompt": "..." }, "enabled": true }] }
```

The prompt tells the agent to run `node apps/spec-lint/cli.mjs <saved file>` in the shell, to report each finding with its line number and sentence, to say `no findings` when the exit code is 0, and to change no file. It is an `agent` action, like `verify-and-repair`, because a command action cannot be given the saved path.

## The repository report (L12)

`scripts/spec-lint-report.mjs` loads the linter through Vite like `verify.mjs`, lints every `.kiro/specs/*/requirements.md`, and writes `docs/spec-lint-report.md`: the numbers, the findings per spec with line numbers and sentences, and the judgement of each finding written by hand under `## Judgement`. The generated part sits between two marker comments, and a test regenerates it and compares. The judgement is not generated, and the test also checks that every finding of the generated part is named in the judgement by its spec and line.

## The page (L14)

`apps/spec-lint/index.html`, `src/main.ts` and `src/app.ts` follow Scare Cue's shape: Vite, Canvas-free plain DOM, relative base. The page is one column on a phone and two columns on a laptop: the text area on the left, the spec book on the right, and a summary line above the book (`3 findings in 14 criteria`). The text area is a labelled `textarea`. The linting runs on every `input` event, with no debounce: for 500 lines the reading, the linting and the layout of the book cost a few milliseconds. The look is the ink pact (parchment pages, IM Fell English for words, IBM Plex Mono only for line numbers), with a ✓ ✗ ◐ mark per line, an ink link to Midnight Ward and one to Scare Cue, and no key: value labels.

## Pages and verify (L15)

`scripts/assemble-site.mjs` gets a third entry in `APPS`, and its index page a third link. The workflow assembles through that script, so its steps do not change; only the header comment names the third app. `scripts/verify-levels.ts` gets one row: `spec-lint  .kiro/specs  findings  <n>  <criteria> criteria read in <m> specs`. `n` is a count, not an expectation: the verify does not fail on it, because the old specs are not edited by hand (the report judges them).

## Tests

Fixtures live in `apps/spec-lint/test/fixtures/*.md` with an expected-findings table in the test, line by line. Property tests use fast-check: random text never throws and is deterministic (L1.5, L13.4); reordering two independent criteria keeps the set of contradictions (L13.2); a conditional criterion that an unconditional one above it shadows is not shadowed once it is moved above that one (L13.3). Kit tests use a toy vocabulary of their own (letters as triggers), as the solver tests do.
