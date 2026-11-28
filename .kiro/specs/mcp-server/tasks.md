# Implementation Plan: mcp-server

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The `scare-cue` spec comes first, because this server calls its level, check and wording. The tools call the kit and never reimplement engine logic. Do not change a level's rules or the solve counts.

- [x] 1.1 Package, build and inserts
  - Add `zod`, `vitest` scripts, `vite.config.ts` and the workspace dependencies on both apps to `packages/haunt-kit-mcp`. `src/schemas.ts`, `src/inserts.ts` (`resolveInserts`).
  - Tests: every error of T2.4 and T2.5 with its message, the 1-based line numbering with earlier inserts counted, a valid list resolves, a property test that any list of valid inserts resolves to lines inside range.
  - _Requirements: T2.2, T2.4, T2.5_

- [x] 1.2 Midnight Ward: solve and explain
  - `src/apps.ts` (Midnight Ward adapter), `lossSentences` extracted in `apps/midnight-ward/src/wording.ts`.
  - Tests: counts equal `oracle.json`, empty-board explanation with literal sentence, shadowed insert, a winning setup gives no failure, item errors, inserts refused by `solve_level`.
  - _Requirements: T2.6, T3.1, T3.4, T3.5, T4.2, T4.3, T4.4, T4.5, T4.6_

- [x] 1.3 Scare Cue: solve and explain
  - Scare Cue adapter in `src/apps.ts`.
  - Tests: default rules unsafe (S2 bell 2, S1 bell 5), both fixes safe (4,008,562 paths, 92%), the decoy alone unsafe, the explanation names the line, an insert at the wrong line gives the shadowed sentence, items refused.
  - _Requirements: T3.2, T3.3, T3.4, T3.5, T4.1, T4.3, T4.4, T4.5, T4.6_

- [x] 2.1 Handlers
  - `src/handlers.ts`: `solveLevelHandler`, `explainFailureHandler`, `ToolResult`, errors for unknown app and level, no throw for any input.
  - Tests: every error of T2.3 and T2.7 (including a property test with arbitrary arguments that never throws), the payload starts with `summary`, results are equal on a second call.
  - _Requirements: T2.1, T2.3, T2.7, T5.1, T5.3_

- [x] 2.2 Server and registration
  - `src/server.ts`, `src/main.ts`, `.kiro/settings/mcp.json`, build to `dist/server.js`.
  - Tests with the SDK client and in-memory transport: exactly two tools with descriptions and schemas, both called, an error result comes back as `isError`. Start the built file once as a child process and list the tools over stdio.
  - _Requirements: T1.1, T1.2, T1.3, T1.5, T5.2_

- [ ] 2.3 Boundaries and coverage
  - Scans for T1.4 and T1.2, the `mcp.json` check, a coverage test for the `T` ids, `pnpm build`, `pnpm test`, `pnpm verify`.
  - _Requirements: T1.4, T1.6_
