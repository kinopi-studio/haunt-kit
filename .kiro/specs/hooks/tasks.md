# Implementation Plan: hooks

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The `mcp-server` spec comes first, because the repair hook calls its tools.

- [ ] 1.1 The test hooks
  - `.kiro/hooks/engine-tests.json` and `.kiro/hooks/engine-tests-on-save.json`, and the hook schema checks in `packages/haunt-kit/test/hooks.test.ts`.
  - Tests: valid JSON and schema, exact triggers, matcher and commands, the matcher against every file under `packages/haunt-kit/src` and against paths that must not match, the commands exist in the workspace.
  - _Requirements: H1.1, H1.2, H2.1, H2.2, H2.3, H2.4_

- [ ] 1.2 The verify-and-repair hook
  - `.kiro/hooks/verify-and-repair.json` with the prompt of the design.
  - Tests: trigger, matcher and action type, the matcher against the real spec files and against files that must not match, the required phrases of the prompt, tool names equal to the server's, the server registered as `haunt-kit`, a coverage test for the `H` ids.
  - _Requirements: H1.3, H3.1, H3.2, H3.3, H3.4, H3.5, H3.6, H3.7, H3.8_
