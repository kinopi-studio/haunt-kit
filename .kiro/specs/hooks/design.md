# Design Document: hooks

## Overview

```
 save apps/…/specs/night-1.md
        │  PostFileSave, matcher apps/.*/(levels|specs)/.*
        ▼
  agent prompt ──▶ haunt-kit MCP: solve_level(app, level)
        │                 │ same as expected? ──▶ stop, report "unchanged"
        │                 ▼ changed
        │          explain_failure(app, level)
        │                 ▼
        │          edit layout only (rows, items, ROWS)
        ▼                 ▼
  solve_level again ──▶ report before / after
```

Each hook is one file with one entry, so Kiro lists three hooks and each can be switched off alone.

## Files

```
.kiro/hooks/engine-tests.json
.kiro/hooks/engine-tests-on-save.json
.kiro/hooks/verify-and-repair.json
```

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "engine-tests-on-save",
      "description": "Run the kit's tests when a TypeScript file of packages/haunt-kit/src is saved.",
      "trigger": "PostFileSave",
      "matcher": "packages/haunt-kit/src/.*\\.ts$",
      "action": { "type": "command", "command": "pnpm --filter haunt-kit test" },
      "enabled": true
    }
  ]
}
```

`engine-tests.json` has no matcher: `PostTaskExecution` fires after a spec task, not after a file.

## The prompt of verify-and-repair

The prompt is plain text in one JSON string. It says, in order:

1. A spec file of a level or prop was saved. Find its app and level: Midnight Ward `specs/prologue.md`, `night-1.md`, `night-2.md`, `night-3.md`, `night-4.md` are the levels `prologue`, `night1`, `night2`, `night3`, `night4`; every Scare Cue file is the level `garage`.
2. Call `solve_level` of the `haunt-kit` MCP server with that app and level.
3. The expected results: Midnight Ward levels keep their solve counts in `apps/midnight-ward/test/fixtures/oracle.json`, have at least one solution, and an empty board loses; a level with a `targetSolveRate` keeps it. Scare Cue with its default rules is unsafe, and with both fixes inserted at line 1 (the `inserts` argument) it is safe.
4. If nothing changed, say so in one line and stop.
5. If the solve rate or the safety result changed, call `explain_failure` and read the line numbers.
6. Repair only the layout: walls, start positions and item counts, in `apps/midnight-ward/src/levels.ts` (`rows` and `items`) or the `ROWS` of `apps/scare-cue/src/level.ts`. Never change `targetSolveRate`, a character's or prop's rules, a safety rule, a card, or anything under `specs/`.
7. Call `solve_level` again to confirm. If no layout change restores the result, revert the layout change, stop, and tell the user which rule edit caused it.
8. Report the result before and after in a few lines.

## The matcher and the layout files

The matcher is the one the project asked for: `apps/.*/(levels|specs)/.*`. It matches any file inside a folder named `levels` or `specs` under an app, which today means the spec files (`specs/*.md`). The layout files named in the prompt (`src/levels.ts`, `src/level.ts`) are files, not folders, so saving them does not trigger the hook. This is deliberate: the hook fires on a rules edit, and the agent's own layout repair does not call itself again. A test records this.

## Tests

Tests live in `packages/haunt-kit/test/hooks.test.ts`, next to the other tests that read the whole repository.

- Parse each file and check the schema with a small validator (fields, types, enums, the matcher compiles).
- Check the exact triggers, matchers and commands of H2 and H3.1.
- Run the matchers on lists of real and unreal paths. The real paths come from walking the workspace (every `.ts` under `packages/haunt-kit/src`, every file under `apps/*/specs`).
- Read the prompt for the required phrases (H3.3 to H3.7) and for the tool names. The tool names are compared with the names registered in `packages/haunt-kit-mcp/src/server.ts`, and `.kiro/settings/mcp.json` is read for the server name.
- Check that `pnpm test` is a root script and that `haunt-kit` has a `test` script.
- A coverage test checks that each `H` id has a test and a task.

## Out of scope

Hooks that edit specs, hooks on other events, and hook files for other IDEs.
