# Spec lint report

`apps/spec-lint` run on the `requirements.md` of every spec in `.kiro/specs`: the 14 specs that existed before the linter, and the 15th, `spec-lint`, which describes it. No spec was edited to make the run come out better. The part between the two markers is written by `node scripts/spec-lint-report.mjs` from a real run, and `pnpm test` fails when it is stale. The rest is written by hand.

<!-- generated:start -->

## The run

21 specs, 655 criteria read, 287 items with SHALL that follow no EARS form and were not read, 1 finding.

| spec | criteria read | not read | findings |
|---|---:|---:|---:|
| `art-pass` | 41 | 20 | 0 |
| `deploy` | 12 | 2 | 0 |
| `first-night` | 17 | 20 | 0 |
| `full-game` | 45 | 24 | 0 |
| `hooks` | 14 | 1 | 0 |
| `level-editor` | 22 | 22 | 0 |
| `mcp-server` | 15 | 12 | 0 |
| `midnight-ward` | 58 | 16 | 0 |
| `night-five` | 18 | 20 | 0 |
| `object-ui` | 26 | 23 | 0 |
| `parchment` | 21 | 2 | 0 |
| `parchment-everywhere` | 26 | 1 | 0 |
| `rule-engine` | 53 | 1 | 0 |
| `rule-forge` | 13 | 25 | 0 |
| `scare-cue` | 45 | 7 | 1 |
| `solver` | 53 | 1 | 0 |
| `sound-pass` | 26 | 14 | 0 |
| `spec-book-ui` | 46 | 8 | 0 |
| `spec-lint` | 53 | 8 | 0 |
| `ui-craft` | 35 | 50 | 0 |
| `ui-polish` | 16 | 10 | 0 |

## Findings

- `scare-cue:69` (warning, repeated-trigger) Line 69 repeats the trigger of line 67.

<!-- generated:end -->

## Judgement

### What the first run found

The first run, before anything was tightened, reported 4 findings on the 15 specs. One is a real remark about an old spec. Three were false positives, all on the text of the new `spec-lint` spec, which talks about the very keywords the linter reads.

| where | what the linter said | judgement |
|---|---|---|
| `scare-cue:69` | `repeated-trigger`: line 69 (C3.4) repeats the trigger of line 67 (C3.2) | **Real, minor.** Both are `WHEN the result is \`unsafe\`, THE app SHALL ...`, with different responses that do not conflict (C3.2 records and replays the footage, C3.4 explains it). EARS allows several criteria under one trigger, so this is a remark and not a defect: the two could be one criterion. It stays a warning, and the spec was not touched. |
| `spec-lint:80` (L5.1) | `empty-trigger`: an empty IF clause | **False positive.** L5.1 says `WHEN a WHEN, IF, WHILE or WHERE clause has no words`, and the reader took `, IF,` for the start of a clause. **Tightened:** a keyword after a comma that is followed by a comma, or by `or` or `and` and another keyword, is a word being talked about and starts no clause. Tested in `repo-specs.test.ts` (L12.3). |
| `spec-lint:82` (L5.3) | `empty-trigger` and `missing-system` | **False positive, not fixable in the linter.** L5.3 was written as `WHEN SHALL is written in lower case, ...`, a bare SHALL in the place of a subject. That is exactly the fault `missing-system` exists for (`WHEN x, SHALL y`), so no rule can tell the two apart. The new spec was reworded to put the keywords in backticks (`shall`, `when`), which the reader never looks inside. No old spec was changed. |

Two small changes to the reader came from reading the skipped items of the old specs, not from findings: a parenthetical remark in the subject (`THE text on the canvas (the \`I\` and \`II\` labels) SHALL ...`) no longer stops a criterion from being read, and `THEN <system> SHALL` is read when THE is left out. Both are tested. They moved 12 items from "not read" to "read" (206 items were not read on the first run, 194 are now), and added no finding.

## What the report does not say

- **287 items were not read.** They contain SHALL and follow no form that the linter reads, so it did not judge them. The most common openings are `EVERY ...` (28), `A ...` (21), `THE ...` with a subject that is not a short name (20), `ON ...` (19), `FOR ...` (16), `AT ...` (10) and `WHEN ...` with a subject that is not `THE <system>` (10). (The openings are counted on the 194 of the 15 specs of that run; the `night-five` and `level-editor` specs added 42 more that were not counted by opening.) This is where the old specs depart from plain EARS, and the linter reports the number on every run instead of guessing.
- **No shadowed criterion and no contradiction was found in the criteria that were read.** That is a result of an approximation (one trigger implies another only for the same phrase or more AND-conjuncts, and responses conflict only for SHALL against SHALL NOT of the same words or one word and its opposite), and not a proof that the old specs are consistent. The old specs are mostly lists of independent obligations for different systems, which is why the approximation stays quiet on them. The fixtures in `apps/spec-lint/test/fixtures` are where the linter is shown to find shadowed criteria and contradictions.
- **The numbers are counts of this run.** Run `node scripts/spec-lint-report.mjs` after a change to a `requirements.md`; `pnpm verify` prints the same totals in its `spec-lint` row.
