# Requirements Document: mcp-server

## Introduction

This spec adds `packages/haunt-kit-mcp`: a Model Context Protocol server that lets an agent ask the kit about a level. It has exactly two tools. `solve_level` tells how a level stands (how many setups survive, or whether it is safe). `explain_failure` replays the shortest failing trace of a level, with optional rules inserted, and explains it in plain English with line numbers. The tools call the kit and the two apps' vocabulary, levels and wording. They never reimplement engine logic.

The hook `verify-and-repair` (spec `hooks`) uses these tools: a spec edit triggers a hook, the agent calls `solve_level`, reads `explain_failure` when something changed, and repairs the level layout.

It builds on the `rule-engine`, `solver` and `spec-book-ui` specs and on `midnight-ward` and `scare-cue`. It does not change their requirements. It does not cover other transports than stdio, resources, prompts, authentication, or editing files: the server only reads.

Terms:

- **App**: `midnight-ward` or `scare-cue`.
- **Level**: a level id of an app. Midnight Ward has `prologue`, `night1` and `night4`. Scare Cue has one level, `garage`.
- **Inserted rule**: an EARS sentence the caller asks to insert into one actor's spec at a 1-based line. Applied in the order given, each at its line of the spec as it stands at that moment, with origin `card`.
- **Handler**: the plain function behind a tool. It takes the tool's arguments and returns the tool result. Tests call handlers directly.
- **Tool result**: `{ content: [{ type: 'text', text }], structuredContent?, isError? }`. The text is a JSON document of the result with a `summary` sentence.

Requirement ids (`T1.1`, `T1.2`, ...) are used as test-name prefixes, for example `T3.2: scare-cue with the default rules is unsafe`.

## Requirements

### Requirement 1: Package, transport and registration

**User Story:** As a Kiro user, I want the server registered in the workspace, so that the agent can use it without setup beyond a build.

#### Acceptance Criteria

- **T1.1** WHEN `pnpm --filter haunt-kit-mcp build` runs, THE build SHALL type-check the package and write one ES module, `packages/haunt-kit-mcp/dist/server.js`, that contains the kit, both apps' sources and the SDK, so that `node packages/haunt-kit-mcp/dist/server.js` starts the server from any folder.
- **T1.2** THE server SHALL use `@modelcontextprotocol/sdk` over stdio, SHALL write only protocol messages to stdout, and SHALL write any log line to stderr.
- **T1.3** THE server SHALL list exactly two tools, `solve_level` and `explain_failure`, each with a description and an input schema.
- **T1.4** THE server code SHALL import the rule engine, the solver, recording, explanation and parsing only from `haunt-kit`, the vocabulary, levels and wording only from `apps/midnight-ward/src` and `apps/scare-cue/src`, and nothing from `reference/`. IT SHALL NOT call `tick`, evaluate a condition or search by itself.
- **T1.5** THE file `.kiro/settings/mcp.json` SHALL register the server as `haunt-kit` with `command` `node` and `args` that name the built server, and SHALL NOT contain a secret or an absolute path.
- **T1.6** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.

### Requirement 2: Arguments and errors

**User Story:** As an agent, I want clear errors, so that I can correct a call without guessing.

#### Acceptance Criteria

- **T2.1** BOTH tools SHALL take `app` (`midnight-ward` or `scare-cue`) and `level` (a level id of that app).
- **T2.2** BOTH tools SHALL take an optional `inserts` list of `{ actor, line, rule }`, where `actor` is an actor id of the level's world, `line` is an integer from 1 to the length of that actor's spec plus 1, and `rule` is one EARS rule sentence. `explain_failure` for Midnight Ward SHALL also take an optional `items` list of `{ type, x, y }` placed on the board.
- **T2.3** IF `app` is not known, or `level` is not a level of the app, THEN THE tool SHALL return `isError: true` with a message that names the valid ids.
- **T2.4** IF a rule sentence does not parse under the app's vocabulary, THEN THE tool SHALL return `isError: true` with the parser's message and column, and the message SHALL name the insert by its position in the list.
- **T2.5** IF an insert names an actor that does not exist, a line out of range, a sentence for a different actor than the insert's `actor`, or a rewrite sentence (`SHALL write`), THEN THE tool SHALL return `isError: true` that says which.
- **T2.6** IF `solve_level` gets `inserts` for Midnight Ward, or `items` for Scare Cue, or an item that does not fit the board (unknown type, a wall, an actor's tile, an occupied tile, or more items than the level gives), THEN THE tool SHALL return `isError: true` that says so.
- **T2.7** A handler SHALL NOT throw for any arguments. Any failure SHALL come back as `isError: true`.

### Requirement 3: solve_level

**User Story:** As an agent, I want the current solve count or safety result of a level, so that I can tell whether a spec edit changed it.

#### Acceptance Criteria

- **T3.1** FOR Midnight Ward, `solve_level` SHALL run the app's `solveLevel` and return `solutions`, `total`, `solveRate` (`solutions / total`), `emptyBoard` (how the night ends with nothing placed and no card inserted) and a `summary` sentence such as `Night I: 12 of 2,145 setups survive (0.56%). An empty board ends violated.`
- **T3.2** FOR Scare Cue with no inserts, `solve_level` SHALL return `verdict: 'unsafe'`, the failed properties with their bells (S2 at bell 2, S1 at bell 5), and the shortest counterexample's property, bell and the visitor's moves.
- **T3.3** FOR Scare Cue with inserts, `solve_level` SHALL check the house with those rules. WHEN the verdict is `safe`, THE result SHALL carry `paths`, `goalPaths`, `scarePercent` (`goalPaths` over `paths`, rounded) and `states`. WITH both fixes at line 1 THE result SHALL be `safe` with 4,008,562 paths and 92%.
- **T3.4** EVERY number in a result SHALL be a value the solver returned in that call. THE tool SHALL NOT keep a cache between calls, and two calls with the same arguments SHALL return equal results.
- **T3.5** EVERY level of both apps SHALL be solved in under 3 seconds by one call.

### Requirement 4: explain_failure

**User Story:** As an agent, I want the shortest failing trace explained in plain English with line numbers, so that I can see which line to blame before I touch a level.

#### Acceptance Criteria

- **T4.1** FOR Scare Cue, `explain_failure` SHALL check the house with the inserts, and WHEN it is `unsafe` SHALL record the shortest counterexample with the kit and return `outcome: 'failed'`, the property, the bell, the visitor's moves, structured `findings` from the kit's `explain`, and `sentences` in plain English.
- **T4.2** FOR Midnight Ward, `explain_failure` SHALL build the level with the given items and inserts, run the night with the kit, and WHEN it ends `violated` return `outcome: 'failed'` with the bell, the property, `findings` and `sentences`. WITH nothing placed and nothing inserted, THE result SHALL explain how the empty board loses.
- **T4.3** WHEN no failure exists (a safe house, or a night that ends `complete`), THE tool SHALL return `outcome: 'no failure'` and a `summary` that says so, and SHALL NOT invent a trace.
- **T4.4** THE `sentences` SHALL be the ones the apps show their users: the violation sentence names the bell, the actor, the 1-based line number and the text of the line that ran, and the sentences for inserted rules say `Line <i> of <actor> (your card) never fired: ...` for Midnight Ward and `(your rule)` for Scare Cue, with numbers read from the recording.
- **T4.5** WHEN an inserted rule sits below a line that is true first, THE result SHALL include the kit's `shadowed` finding and sentence for it.
- **T4.6** EVERY number in a result SHALL be read from the recording or the solver result of that call.

### Requirement 5: Testing without a transport

**User Story:** As a maintainer, I want the tools tested by calling their handlers, so that the tests are fast and need no process.

#### Acceptance Criteria

- **T5.1** THE handlers `solveLevelHandler` and `explainFailureHandler` SHALL be exported from `src/handlers.ts` and tested by calling them with plain arguments.
- **T5.2** A test SHALL start the server in memory with the SDK's in-memory transport and a client, list the tools, and call both of them, so that the registration and the schemas are exercised.
- **T5.3** THE tests SHALL compare the Midnight Ward solve counts with `apps/midnight-ward/test/fixtures/oracle.json` and the Scare Cue numbers with the literals of the solver spec.
