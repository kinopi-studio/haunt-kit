# Implementation Plan: spec-lint

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The `rule-engine`, `solver`, `spec-book-ui` and `mcp-server` specs come first, because this one builds on the kit's engine, the spec book and the MCP server. The engine stays pure. The app adds only vocabulary and rendering. Do not change a level, a rule, a solve count or a number that `pnpm verify` prints for the existing levels, and do not edit an old spec by hand.

- [x] 1.1 The spec
  - `requirements.md`, `design.md` and `tasks.md` of `.kiro/specs/spec-lint`.

- [x] 2.1 The kit module `lint`
  - `packages/haunt-kit/src/lint/{types,witness,rules,sentences,index}.ts`, exported from the entry point.
  - Tests with a toy vocabulary (letters as triggers, a pair of opposite responses): shadowed by the topmost line, the unconditional-above-same case, a specific line above a general one is not shadowed, a pair of independent triggers is not a contradiction, two prohibitions never conflict, the repeated trigger, the sentences with their line numbers, determinism, no input changed, a scan of the module's files (imports, no random, no clock, no DOM, no vocabulary words).
  - _Requirements: L3.3, L4.4, L5.2, L8.1_

- [x] 2.2 The spec book shows a source line number and a note
  - `number` and `note` on `BookLineView`, through `bookModel` and `SpecBook`, and the style of `hk-find`.
  - Tests: the model and the DOM with and without them, an update that changes a note, a book without either is as before.
  - _Requirements: L8.3_

- [x] 3.1 The app and the reader
  - `apps/spec-lint` (package, tsconfig, vite config, the first `index.html`), `src/read.ts`.
  - Tests: every form of L1.2, the markers and ids, continuation lines, fences, CRLF, the skipped count, the form findings (empty trigger, lower case, missing system, vague trigger), the id findings, a property test that no text throws and the result is deterministic.
  - _Requirements: L1.1, L1.2, L1.3, L1.4, L1.5, L5.1, L5.3, L5.4, L5.5, L6.1, L6.2_

- [x] 3.2 The requirements vocabulary
  - `src/vocab.ts`: phrases, atoms, implication, conflicts, the registry with conditions and actions.
  - Tests: the interning, atoms with and without `or`, the table of L2.3 case by case, the conflicts of L2.4 for every pair and inflection, the condition test against a witness.
  - _Requirements: L2.1, L2.2, L2.3, L2.4, L2.5_

- [x] 3.3 The linter
  - `src/lint.ts`: reader, vocabulary and the kit's `lintRules` into one report with the numbers of the run, the sort and the sentences.
  - Tests: the sentences of the design, shadowed and contradiction cases, the cases that must stay quiet, sorting, numbers, determinism.
  - _Requirements: L3.1, L3.2, L3.4, L3.5, L4.1, L4.2, L4.3, L7.1, L7.2, L7.3_

- [x] 3.4 Fixtures and properties
  - `test/fixtures/*.md`: shadowed, contradictions, form faults, a clean file and a Kiro-style file (`WHEN ... THEN the system SHALL ...`).
  - Tests: findings compared line by line, and the three fast-check properties.
  - _Requirements: L13.1, L13.2, L13.3, L13.4_

- [x] 4.1 The command line
  - `src/cli.ts` (`main(argv, io)`), `src/format.ts` (the text report), `cli.mjs`.
  - Tests: the text form, exit codes, `--json`, stdin, a missing file, equal output twice, and `node apps/spec-lint/cli.mjs` started as a child process on a fixture.
  - _Requirements: L7.4, L9.1, L9.2, L9.3, L9.4_

- [x] 5.1 The MCP tool
  - `lint_spec` in `packages/haunt-kit-mcp` (`schemas.ts`, `handlers.ts`, `server.ts`, `live.ts`), the existing tests that count the tools.
  - Tests: handler cases and errors, no throw for any arguments, the same findings as the command line, the tool listed by the in-memory server, the built server and the live server.
  - _Requirements: L10.1, L10.2, L10.3, L10.4, L10.5_

- [x] 5.2 The power and the hook
  - `powers/haunt-kit` (`plugin.json`, README, the `check-a-spec` skill, the rebuilt server), `.kiro/hooks/spec-lint-on-save.json`, `.kiro/settings/mcp.json`.
  - Tests: keywords and skill words, the hook's trigger, matcher against every real `requirements.md` and against paths that must not match, the prompt's words, the auto-approve list.
  - _Requirements: L11.1, L11.2, L11.3_

- [x] 6.1 The repository's own specs
  - `scripts/spec-lint-report.mjs`, `docs/spec-lint-report.md`; tighten the linter for each false positive of the first run, with a test that names the case.
  - Tests: the generated part of the report is current, every finding is judged, a test per false positive.
  - _Requirements: L12.1, L12.2, L12.3_

- [x] 7.1 The web page
  - `src/app.ts`, `src/main.ts`, `src/sample.ts`, `src/styles.css`, `index.html`.
  - Tests: the sample's findings are on the page beside their lines, the page lints again on input, the marks and glyphs, no network call, no storage, the banned tells, a 500-line file in time, and the fit at 1280x720, 1920x1080 and 375 px in the screenshots script.
  - _Requirements: L14.1, L14.2, L14.3, L14.4_

- [x] 8.1 Links, site, verify and README
  - The ending page and the Scare Cue footer link, `assemble-site.mjs`, the workflow comment, the `verify` row, the README, the boundary and coverage tests.
  - Tests: the links, the site holds `/spec-lint/`, the verify row, the boundary scan of the app, a coverage test for the `L` ids. `pnpm build`, `pnpm test`, `pnpm verify`, `pnpm perf`, `node scripts/new-player.mjs`, and the screenshots of the pages that changed.
  - _Requirements: L8.2, L15.1, L15.2, L15.3, L15.4, L15.5_
