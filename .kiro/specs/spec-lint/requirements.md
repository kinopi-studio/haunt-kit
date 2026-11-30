# Requirements Document: spec-lint

## Introduction

This spec adds the third app on the skeleton: `apps/spec-lint`, a linter for any Kiro `requirements.md`. It reads the EARS acceptance criteria, groups them by system and by requirement, and reports with source line numbers the faults that the game teaches: a criterion that a criterion above it shadows, two criteria that contradict each other, triggers that are empty or repeated, EARS keywords written wrongly, and criteria with no id among siblings that have ids. It is a Node CLI and a small web page, and the same findings are offered to Kiro as an MCP tool (`lint_spec`), a skill of the power and a hook.

The kit does the searching, as it does for the two other apps. The generic part (the ordered rules of one system, the witness world, the shadow and contradiction findings and their sentences) is a new module `lint` of `packages/haunt-kit`. The app adds only vocabulary and rendering: how a requirement sentence is read, which trigger phrases imply which, which responses conflict, and the pages. No language model is used, and the same text always gives the same findings.

It builds on `rule-engine`, `solver`, `spec-book-ui` and `mcp-server`, and does not change what their requirements say. It does not cover a rewrite or an automatic repair of a spec, a check of design.md or tasks.md, other languages than English, or a check that the sentences of a spec are true of any code.

Terms:

- **Criterion**: one list item of a requirements file that holds a sentence with SHALL.
- **Requirement**: the section of the file (the nearest heading above that is not "Acceptance Criteria") that a criterion sits in. Its criteria are one ordered list.
- **System**: the actor of a criterion: the words after `THE` before `SHALL`, in lower case.
- **Trigger**: the clauses before the system: `WHEN`, `IF`, `WHILE` and `WHERE`. A criterion with none is unconditional (ubiquitous).
- **Atom**: one AND-conjunct of a trigger, normalised: lower case, no markup, no articles, single spaces.
- **Response**: what comes after `SHALL` (or `SHALL NOT`), normalised the same way.
- **Witness**: a world in which the trigger of one criterion is assumed true, and nothing else.
- **Finding**: `{ kind, severity, line, otherLine?, system, requirement, sentence }`. Lines are 1-based lines of the source text.
- **Handler**: the plain function behind an MCP tool. Tests call handlers directly.

Requirement ids (`L1.1`, `L1.2`, ...) are used as test-name prefixes, for example `L3.1: a criterion under a more general one with the opposite response is shadowed`.

## Requirements

### Requirement 1: Reading a requirements file

**User Story:** As a developer with a long AI-written requirements.md, I want every criterion found with its line number, system and requirement, so that a finding can say where to look.

#### Acceptance Criteria

- **L1.1** WHEN a markdown text is read, THE reader SHALL treat as a criterion every list item (`-`, `*`, `+`, `1.` or `1)`) that contains SHALL in any letter case and either sits under a heading named Acceptance Criteria, or starts with WHEN, IF, WHILE, WHERE or THE in any letter case. It SHALL ignore every other line, and text inside a code fence.
- **L1.2** THE reader SHALL read these forms: `THE <system> SHALL <response>.`, `WHEN <trigger>, THE <system> SHALL <response>.`, `WHEN <trigger> THEN THE <system> SHALL <response>.`, `IF <trigger>, THEN THE <system> SHALL <response>.`, `WHILE <state>, THE <system> SHALL <response>.`, `WHERE <feature>, THE <system> SHALL <response>.` and several of the clauses in a row, each with SHALL NOT as well.
- **L1.3** FOR each criterion THE reader SHALL give the 1-based line where its item starts, its id when it has one (`**R1.1**`, `[R1.1]` or `R1.1:` at the start), the requirement, the system, the trigger clauses and the response, and SHALL join the indented lines that continue the item.
- **L1.4** WHEN a list item is a criterion by L1.1 but does not follow a form of L1.2 (for example `EVERY frame the scene SHALL ...`), THE reader SHALL count it as skipped, SHALL give its line, and SHALL NOT report it as a finding.
- **L1.5** THE reader SHALL give equal results for LF and CRLF text, SHALL give equal results when run twice, and SHALL NOT throw for any text, empty text included.

### Requirement 2: The requirements vocabulary

**User Story:** As a kit author, I want the requirement words registered in the kit's registry like any other vocabulary, so that the same engine can read them.

#### Acceptance Criteria

- **L2.1** WHEN criteria are read, THE app SHALL register in a kit `Registry` one condition for each distinct trigger and one action for each distinct response, so that equal normalised phrases share one id, and SHALL build the kit's `Rule` of each criterion from those ids (`always` for an unconditional criterion).
- **L2.2** THE trigger of a criterion SHALL be split into atoms at `and`, outside quotes and code, and a trigger that contains `or` SHALL stay one atom, so that it only matches itself.
- **L2.3** THE app SHALL decide that a trigger A implies a trigger B (whenever A is true, B is) when B is unconditional, or when every atom of B is an atom of A and the kinds fit: B may be a state (`WHILE`, `WHERE`) whatever A is, and B may be an event (`WHEN`, `IF`) only when A is an event. This covers the same phrase, a phrase with fewer conjuncts, and a WHILE state that an event contains. It is an approximation, and it SHALL be written in the design.
- **L2.4** THE app SHALL decide that two responses conflict when they have the same words and one is SHALL and the other SHALL NOT (they negate each other), or when both are SHALL and their words are the same except for one word and its opposite (they exclude each other). The pairs SHALL include enabled and disabled, show and hide, open and close, on and off (and visible and hidden, lock and unlock, start and stop, allow and deny, accept and reject, grant and revoke, increase and decrease, add and remove), and each pair SHALL be matched in its inflected forms. Two responses with the same words and the same polarity are the same.
- **L2.5** THE app SHALL give a condition's test as: true when the witness's trigger implies the condition's trigger (L2.3), so that the kit engine can evaluate the lines of a system against a witness.

### Requirement 3: Shadowed criteria

**User Story:** As a developer, I want to know which criterion can never take effect when the list is read top to bottom, so that I fix its order or its trigger.

#### Acceptance Criteria

- **L3.1** WHEN a criterion has a criterion above it in the same requirement and for the same system, and the trigger of the lower one implies the trigger of the upper one (L2.3), and their responses conflict (L2.4), THE linter SHALL report the lower one as `shadowed`, with the sentence `Line 14 never takes effect: line 12 is true whenever line 14 is, and says the opposite.`
- **L3.2** WHEN an unconditional criterion sits above a conditional one in the same requirement for the same system and both have the same response, THE linter SHALL report the conditional one as `shadowed`, with the sentence `Line 14 adds nothing: line 12 always applies and already says the same.`
- **L3.3** THE linter SHALL decide L3.1 and L3.2 by running the kit's engine on a witness of the lower criterion: the two lines are put in an actor's spec in that order, and the line the engine fires and the lines it records as shadowed are read from the trace. It SHALL report each shadowed criterion once, naming the topmost criterion above it that shadows it.
- **L3.4** WHEN the more specific criterion is above the more general one, THE linter SHALL NOT report the general one as shadowed.
- **L3.5** THE linter SHALL NOT report a criterion as shadowed by one in another requirement or for another system.

### Requirement 4: Contradictions

**User Story:** As a developer, I want to know when two criteria for one system say opposite things at the same time, so that I decide which one is right.

#### Acceptance Criteria

- **L4.1** WHEN two criteria are for the same system, in the same requirement or not, and the trigger of one implies the trigger of the other (L2.3), and their responses negate or exclude each other (L2.4), THE linter SHALL report the later one as a `contradiction` with the sentence `Line 31 contradicts line 12: whenever line 31 applies, line 12 applies too, and they say opposite things.` When both triggers imply each other, the sentence SHALL say that the two apply under the same trigger.
- **L4.2** THE linter SHALL NOT report a pair as a contradiction when it reports it as shadowed (L3.1).
- **L4.3** THE linter SHALL NOT report a contradiction between two criteria whose triggers do not imply each other, and SHALL NOT report one between two prohibitions (SHALL NOT with SHALL NOT).
- **L4.4** THE linter SHALL decide L4.1 by evaluating both lines of the pair against a witness of each of the two triggers with the kit engine, as L3.3 does.

### Requirement 5: Triggers and keywords

**User Story:** As a developer, I want a clause that cannot work, or a keyword written wrongly, found before I trust the criterion.

#### Acceptance Criteria

- **L5.1** WHEN a WHEN, IF, WHILE or WHERE clause has no words after the keyword, THE linter SHALL report `empty-trigger` for the criterion.
- **L5.2** WHEN a criterion has the same trigger, word for word after normalising, as a criterion above it in the same requirement for the same system, and the lower criterion is not reported as shadowed, THE linter SHALL report `repeated-trigger` for the lower one, with the sentence `Line 14 repeats the trigger of line 12.`, and the kit SHALL decide it by the two criteria having the same condition id.
- **L5.3** WHEN SHALL is written in lower case, or WHEN, IF, WHILE or WHERE at the start of a criterion is written in lower case followed by a clause, THE linter SHALL report `lowercase-keyword` and name the word.
- **L5.4** WHEN no system is named between the clauses and SHALL (`WHEN x, SHALL y`, or `THE SHALL y`), THE linter SHALL report `missing-system`.
- **L5.5** WHEN a trigger is only `always`, `at all times` or `true`, THE linter SHALL report `vague-trigger` and say that an unconditional criterion has no trigger.

### Requirement 6: Ids

**User Story:** As a developer, I want a criterion that has lost its id found, so that every criterion can be named in a test.

#### Acceptance Criteria

- **L6.1** WHEN a requirement has at least one criterion with an id and another without, THE linter SHALL report `missing-id` for each one without, naming the ids of its neighbours.
- **L6.2** WHEN no criterion of a requirement has an id, THE linter SHALL report none for that requirement.

### Requirement 7: Findings and report

**User Story:** As a reader of a report, I want each finding explained in one sentence with the source line numbers, so that I do not have to decode it.

#### Acceptance Criteria

- **L7.1** EVERY finding SHALL have a kind, a severity (`error` for shadowed and contradiction, `warning` for the others), the 1-based source line, the system and the requirement, and a plain sentence that starts with the line number, in the style of the kit's explanation (`Line 14 never takes effect: ...`). A finding about two lines SHALL have both lines.
- **L7.2** THE findings of a text SHALL be sorted by line, then by kind, and SHALL be equal when the text is linted twice.
- **L7.3** THE report SHALL carry the numbers of the run and no others: criteria read, criteria skipped, systems, requirements and findings by kind. A text with no findings SHALL say so in its summary sentence.
- **L7.4** THE text form of the report SHALL print, for each finding, `<file>:<line>  <severity>  <kind>`, the sentence, and the source text of the lines it names, and end with a summary sentence.

### Requirement 8: The kit module and the boundaries

**User Story:** As a maintainer, I want the search in the kit and only vocabulary in the app, so that the structure of the project holds for the third app.

#### Acceptance Criteria

- **L8.1** THE module `packages/haunt-kit/src/lint` SHALL be exported from the `haunt-kit` entry point, SHALL import only from the `grammar`, `registry`, `world`, `engine` and `trace` modules, SHALL NOT use `Math.random`, `Date` or DOM globals, and SHALL NOT contain any of the words `ghost`, `girl`, `wisp`, `shade`, `snuffer`, `candle`, `salt`, `bell`, `visitor`, `fog`, `requirement` or `criterion` (the kit knows no vocabulary).
- **L8.2** THE app `apps/spec-lint` SHALL import rule logic only through `haunt-kit`, SHALL NOT import from `reference/`, and, outside `src/vocab.ts`, SHALL NOT tick a world, evaluate a condition or search.
- **L8.3** WHERE a spec book line view gives a `number` or a `note`, THE book SHALL show that number in place of the position and that note under the line, and WHERE they are not given the book SHALL look and behave as before.

### Requirement 9: The command line

**User Story:** As a developer, I want to lint a file from a terminal or a hook, so that the check runs where I work.

#### Acceptance Criteria

- **L9.1** WHEN `node apps/spec-lint/cli.mjs <file>...` runs, THE command SHALL read each file, print the text report of each and a closing line, and need no build.
- **L9.2** THE command SHALL exit 0 when no file has a finding, 1 when a finding exists, and 2 for a usage error or a file that cannot be read, with a message on stderr that names the file.
- **L9.3** WHERE `--json` is given, THE command SHALL print one JSON document with the findings and the numbers of every file, and nothing else on stdout. WHERE `-` is given in place of a file, THE command SHALL read the text from stdin.
- **L9.4** THE command SHALL print the same bytes when run twice on the same file.

### Requirement 10: The MCP tool

**User Story:** As a Kiro user, I want the agent to lint a spec through the same server it uses for levels, so that a spec edit can be checked in the chat.

#### Acceptance Criteria

- **L10.1** THE server SHALL list a third tool, `lint_spec`, with a description and an input schema that takes either `path` (a markdown file, relative to the workspace or absolute) or `markdown` (the text), and exactly one of them.
- **L10.2** THE handler `lintSpecHandler` SHALL return the report as JSON text that starts with a `summary` sentence, then the numbers and the `findings`, the same findings as the command line gives for the same text.
- **L10.3** IF neither or both of `path` and `markdown` are given, or the file cannot be read, or the path does not end in `.md`, THEN THE handler SHALL return `isError: true` with a message that says which.
- **L10.4** THE handler SHALL NOT throw for any arguments, SHALL NOT write any file, and SHALL give equal results for equal arguments.
- **L10.5** THE built server, the live server and the power's copy SHALL all list `lint_spec`, and the existing tools SHALL answer as they did.

### Requirement 11: The power and the hook

**User Story:** As a Kiro user, I want the linter to come with the power and to run when a requirements file is saved, so that I see a fault as soon as I write it.

#### Acceptance Criteria

- **L11.1** THE power `powers/haunt-kit` SHALL name `lint_spec` in its README and in the `check-a-spec` skill, with the loop of linting a requirements file and reading the sentences, and SHALL add the keywords `requirements.md` and `lint` to `plugin.json`.
- **L11.2** THE file `.kiro/hooks/spec-lint-on-save.json` SHALL be a valid hook file with trigger `PostFileSave`, a matcher that matches every `.kiro/specs/<name>/requirements.md` and no other path, and an agent action whose prompt runs `node apps/spec-lint/cli.mjs <file>` on the saved file, reports each finding with its line number, and edits nothing.
- **L11.3** THE `.kiro/settings/mcp.json` entry SHALL auto-approve `lint_spec` with the two tools it already approves.

### Requirement 12: The repository's own specs

**User Story:** As a judge, I want the linter shown on real specs, with the numbers honest.

#### Acceptance Criteria

- **L12.1** THE file `docs/spec-lint-report.md` SHALL hold the findings of the linter on every `requirements.md` of `.kiro/specs`, as the script `scripts/spec-lint-report.mjs` wrote them from a real run, with the numbers of the run, and a test SHALL fail when the file is out of date.
- **L12.2** THE report SHALL NOT change any old spec by hand: each finding SHALL be listed with its line, and each SHALL be judged in the report as a real issue or a false positive, with the reason.
- **L12.3** FOR each false positive that the first run found, THE linter SHALL be tightened and a test SHALL name the case.

### Requirement 13: Fixtures and properties

**User Story:** As a maintainer, I want known faults and properties that keep the linter honest.

#### Acceptance Criteria

- **L13.1** THE workspace SHALL hold fixture requirements files with known shadowed criteria, contradictions, form faults and a clean file, and a test SHALL compare the findings with the expected ones, line by line.
- **L13.2** FOR any two criteria of a requirement that are independent (neither trigger implies the other, and their responses do not conflict), reordering them SHALL NOT create or remove a contradiction anywhere in the file.
- **L13.3** FOR any criterion moved above an unconditional criterion with a conflicting or the same response, it SHALL NOT be reported as shadowed by that criterion.
- **L13.4** FOR any text, linting SHALL NOT throw and SHALL give equal findings twice, and every line named by a finding SHALL be a line of the text.

### Requirement 14: The web page

**User Story:** As a visitor to the site, I want to paste a requirements.md and see the findings beside the lines, so that I try the linter without installing anything.

#### Acceptance Criteria

- **L14.1** THE page SHALL show a text area with one sample requirements file loaded, the criteria grouped by requirement and system as spec book pages (the kit's spec book), and the findings beside the lines they name.
- **L14.2** WHEN the text changes, THE page SHALL lint it again within 100 ms for a file of 500 lines, and show the number of findings and the sentence of each, with a text mark (✓ ✗ ◐) for each state, so that colour is never the only sign.
- **L14.3** THE page SHALL run in the browser with the same kit and the same linter as the command line, SHALL send nothing to a server, and SHALL store nothing.
- **L14.4** THE page SHALL follow the Interface rules of `game-feel.md` (no banned tells, serif labels, ink for secondary actions, targets of 36 px and 44 px for touch), SHALL respect `prefers-reduced-motion`, and SHALL fit in the window with no part cut off at 1280x720, 1920x1080 and 375 px wide.

### Requirement 15: Links, site and verify

**User Story:** As a judge, I want the three apps linked on one site and the check part of the one command.

#### Acceptance Criteria

- **L15.1** THE ending page of Midnight Ward SHALL link to `../spec-lint/` with an ink link, and THE footer of Scare Cue SHALL link to `../spec-lint/`.
- **L15.2** THE site assembled by `scripts/assemble-site.mjs` SHALL hold the spec-lint build at `/spec-lint/`, and THE index page SHALL link to it, and the Pages workflow SHALL be changed by no more than its header comment.
- **L15.3** WHEN `pnpm verify` runs, THE table SHALL gain one row, `spec-lint`, for this repository's specs, with the number of findings and the number of criteria read, and every existing row SHALL print the same numbers as before.
- **L15.4** THE README SHALL list the third app in what the project contains, and say what the linter approximates.
- **L15.5** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.
