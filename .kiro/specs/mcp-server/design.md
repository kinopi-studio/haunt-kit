# Design Document: mcp-server

## Overview

```
 agent ──stdio──▶ McpServer (src/server.ts)
                    ├─ solve_level      ─▶ solveLevelHandler
                    └─ explain_failure  ─▶ explainFailureHandler
                                              │
                          src/handlers.ts ────┤ validate args (zod shape + checks), no throw
                                              ▼
                          src/apps.ts   AppAdapter per app: levels, build, solve, check, explain
                                              │
              ┌───────────────────────────────┼────────────────────────────────┐
              ▼                               ▼                                ▼
     haunt-kit (kit)             apps/midnight-ward/src            apps/scare-cue/src
 parseSentence, recordRun,       LEVELS, buildWorld, solveLevel,   buildWithRules, checkRules,
 recordMoves, explain,           emptyBoard, placement, wording    explanation, vocab
 findCounterexample
```

The handlers are glue: they validate input, call the kit or an app function, and shape the answer. They do not tick a world, evaluate a condition or search.

## Module layout

```
packages/haunt-kit-mcp/
  package.json         scripts: build (tsc --noEmit && vite build), test (vitest run)
  vite.config.ts       ssr build of src/main.ts to dist/server.js, everything bundled
  tsconfig.json
  src/schemas.ts       zod shapes of the arguments, the app and level ids
  src/inserts.ts       resolveInserts: sentence -> rule, with every check of T2.4 and T2.5
  src/apps.ts          the two adapters and the lookup by id
  src/handlers.ts      solveLevelHandler, explainFailureHandler, ToolResult
  src/server.ts        createServer(): McpServer with the two tools
  src/main.ts          connects createServer() to a StdioServerTransport
  test/                handlers, server (in memory), boundaries, config, coverage
```

`dist/` is ignored by git. `pnpm build` builds it, and `.kiro/settings/mcp.json` points at `packages/haunt-kit-mcp/dist/server.js` (relative to the workspace root, where Kiro starts the server).

## Build (T1.1)

`vite build --ssr src/main.ts` with `ssr.noExternal: true`, `build.target: 'node20'` and `rollupOptions.output.entryFileNames: 'server.js'`. The `?raw` imports of the apps' spec files are inlined by Vite, so the bundle needs no file next to it. `tsc --noEmit` runs first, with `types: ["node", "vite/client"]`. Dependencies: `@modelcontextprotocol/sdk`, `zod` (a peer dependency of the SDK), `haunt-kit`, and the two apps as workspace dependencies, so that `midnight-ward/src/levels` and `scare-cue/src/level` resolve through `node_modules` and need no `../../..` paths. The apps have no `exports` field, so their `src` files are importable by path.

## Arguments (T2)

```ts
const inserts = z.array(z.object({ actor: z.string(), line: z.number().int().min(1), rule: z.string() }))
const items   = z.array(z.object({ type: z.string(), x: z.number().int(), y: z.number().int() }))
solve_level:       { app, level, inserts? }
explain_failure:   { app, level, inserts?, items? }
```

The SDK validates the shape. The handler repeats the checks that need the level (it may be called directly by tests, and it must never throw, T2.7). `app` and `level` are plain strings in the handler so that an unknown value gives the message of T2.3, which lists the valid ids. The zod schema uses the same strings, so a client sees them as an enum in the listed schema.

`resolveInserts(world, registry, inserts)` is one function for both apps. It keeps a map of the length of each actor's spec, starts from the world's actors, and for insert `i`:

1. finds the actor by id, else `insert 2: there is no actor "wisp-3" (actors: wisp, wisp-2, girl)`;
2. checks `1 <= line <= length + 1`, else `insert 2: line 9 is out of range for wisp (1 to 2)`;
3. parses `rule` with `parseSentence(text, registry)`, else `insert 2: <message> (column 7)`;
4. rejects a `write` sentence, and a sentence whose actor is not the kind of the insert's actor;
5. returns `{ actor, at: line - 1, rule }` and adds one to the length.

The result is `{ ok: true, inserts } | { ok: false, error }`. Each app then builds its world with its own function (`buildWorld(level, placement, cards, registry)` for Midnight Ward, `buildWithRules(inserts)` for Scare Cue).

## Adapters (T3, T4)

```ts
interface AppAdapter {
  id: string;
  levels: string[];
  solve(level: string, inserts: Insert[]): Summary | ToolError;
  explain(level: string, inserts: Insert[], items: Item[]): Explained | ToolError;
}
```

**Midnight Ward.** `solve` returns `solveLevel(level)`: `solutions`, `total`, `solveRate = solutions / total` (kept as a number with four decimals), and `emptyBoard` from the app's `emptyBoard`. Inserts are refused (T2.6): the solver already tries every card at every line. `explain` places the items with the app's plan model (`placeItem` checks walls, actors, occupied tiles and counts, so the board rules are the app's), builds the world with `buildWorld`, runs it with the kit's `recordRun`, and, when the status is `violated`, calls the app's sentence builder (see below) for the sentences and the kit's `explain` for the findings.

**Scare Cue.** The only level is `garage`. `solve` calls `checkRules(inserts)`. A `safe` verdict returns `paths`, `goalPaths`, `scarePercent` and `states`. An `unsafe` verdict returns the failed properties with their bells and the shortest counterexample's property, bell and moves. `explain` calls the app's `runCheck` of the same inputs and returns the explanation the app shows its users, with the kit's findings.

**One additive change to Midnight Ward.** `lossText` in `apps/midnight-ward/src/wording.ts` builds its sentences from a recording and then appends a line about the cards left in the player's hand. The part that only needs the recording becomes an exported `lossSentences(recording, registry, level actors)`, and `lossText` calls it and appends the card line as before. The tests of the app that read these sentences keep passing, which shows nothing changed for the player.

## Tool results

```ts
interface ToolResult { content: { type: 'text'; text: string }[]; isError?: boolean }
```

`text` is `JSON.stringify(payload, null, 2)`. Every payload has a `summary` sentence first, so a person reading the agent's log sees the answer at once. Examples of the payload:

```json
{ "summary": "Night I: 12 of 2,145 setups survive (0.56%). An empty board ends violated.",
  "app": "midnight-ward", "level": "night1", "kind": "solutions",
  "solutions": 12, "total": 2145, "solveRate": 0.0056, "emptyBoard": "violated" }

{ "summary": "Unsafe: S2 fails at bell 2, S1 at bell 5. The shortest failing walk takes 2 bells.",
  "app": "scare-cue", "level": "garage", "kind": "check", "verdict": "unsafe",
  "failed": [{ "property": "S2", "bell": 2 }, { "property": "S1", "bell": 5 }],
  "shortest": { "property": "S2", "bell": 2, "moves": [{ "x": 2, "y": 1 }, { "x": 3, "y": 1 }] },
  "states": 163 }
```

An error is `{ isError: true, content: [{ type: 'text', text: 'insert 2: line 9 is out of range for wisp (1 to 2).' }] }`. The numbers above are shapes only; the tests read the real ones.

## Server (T1)

`createServer()` returns an `McpServer` named `haunt-kit` with `registerTool('solve_level', …)` and `registerTool('explain_failure', …)`. The description of each says what it returns and what the arguments mean, so an agent can use them without reading the code. `main.ts` connects it to `StdioServerTransport`. Nothing in `src` calls `console.log`. Errors that escape a handler are caught in `server.ts` and returned as `isError` results.

## Testing

- Handlers: Midnight Ward counts equal `oracle.json` for all three levels; empty-board explanation names the bell, the ghost and the line; an insert under an always-true line gives the shadowed sentence; items and inserts that win give `no failure`; every error case of T2; Scare Cue default rules, both fixes, the decoy; repeated calls equal; time under 3 s.
- In-memory server: the SDK's `Client` and `InMemoryTransport.createLinkedPair()` list the tools (exactly two) and call both.
- Source scans: imports of `src` (T1.4), no `console.log` (T1.2), the `mcp.json` file (T1.5).
- A coverage test checks that each `T` id has a test and a task.

## Out of scope

Resources, prompts, other transports, editing files, caching.
