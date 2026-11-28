# Requirements Document: hooks

## Introduction

This spec adds three Kiro IDE hooks in `.kiro/hooks/`. Two of them run the tests when code changes. The third is the Kiro loop of the project: when a level or character spec is saved, an agent asks the `haunt-kit` MCP server how the level stands, and when the solve count or the safety result changed, it repairs the level layout and confirms the repair with the same tool.

It builds on the `mcp-server` spec (the tools `solve_level` and `explain_failure`) and on the steering file `ghost-grammar.md`, which says a repair may only change the layout of a level. It does not cover other hooks, a hook that edits specs, or running hooks outside Kiro.

Terms:

- **Hook file**: a JSON file in `.kiro/hooks/` with `version` `v1` and a `hooks` list.
- **Trigger**: the event that runs a hook: `PostTaskExecution` (after a spec task is run) or `PostFileSave` (after a file is saved).
- **Matcher**: a regular expression tested against the saved file's path, relative to the workspace root.
- **Layout**: the walls, the start positions and the item counts of a level. Level layout lives in `apps/midnight-ward/src/levels.ts` (the `rows` and `items` of each level) and in the `ROWS` of `apps/scare-cue/src/level.ts`.
- **Repair**: a change to the layout, and nothing else, that restores the solve count or the safety result.

Requirement ids (`H1.1`, `H1.2`, ...) are used as test-name prefixes, for example `H3.2: the prompt forbids changing targetSolveRate`.

## Requirements

### Requirement 1: Hook files

**User Story:** As a Kiro user, I want the hooks in the workspace, so that they run when I open the project.

#### Acceptance Criteria

- **H1.1** THE folder `.kiro/hooks/` SHALL contain `engine-tests.json`, `engine-tests-on-save.json` and `verify-and-repair.json`, each valid JSON with `"version": "v1"` and a `hooks` list of one hook.
- **H1.2** EACH hook SHALL have a `name`, a `description` of one sentence, a `trigger` (`PostTaskExecution` or `PostFileSave`), an `action` and `"enabled": true`. A hook with trigger `PostFileSave` SHALL have a `matcher` that is a valid regular expression.
- **H1.3** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.

### Requirement 2: The test hooks

**User Story:** As a developer, I want the tests to run after a task and after I edit the kit, so that a break shows up at once.

#### Acceptance Criteria

- **H2.1** THE hook `engine-tests` SHALL have the trigger `PostTaskExecution` and the action `{ "type": "command", "command": "pnpm test" }`.
- **H2.2** THE hook `engine-tests-on-save` SHALL have the trigger `PostFileSave`, the matcher `packages/haunt-kit/src/.*\.ts$` (written `"packages/haunt-kit/src/.*\\.ts$"` in JSON) and the action `{ "type": "command", "command": "pnpm --filter haunt-kit test" }`.
- **H2.3** THE matcher of `engine-tests-on-save` SHALL match the path of every TypeScript file under `packages/haunt-kit/src`, and SHALL NOT match a test file, a file of an app, a Markdown file or a file of another package.
- **H2.4** THE commands SHALL be commands that work in this workspace: `pnpm test` is a script of the root package, and `haunt-kit` is the name of a workspace package with a `test` script.

### Requirement 3: The verify-and-repair hook

**User Story:** As a level designer, I want a spec edit to trigger a check and a safe repair, so that a level never silently stops being solvable.

#### Acceptance Criteria

- **H3.1** THE hook `verify-and-repair` SHALL have the trigger `PostFileSave`, the matcher `apps/.*/(levels|specs)/.*` (written `"apps/.*/(levels|specs)/.*"` in JSON) and an action of type `agent` with a `prompt`.
- **H3.2** THE matcher SHALL match the character and prop specs of both apps (`apps/midnight-ward/specs/night-1.md`, `apps/scare-cue/specs/props.md`, `apps/scare-cue/specs/safety.md`) and SHALL NOT match a file of `packages/`.
- **H3.3** THE prompt SHALL tell the agent to find the app and the level of the saved file, and to call the `haunt-kit` MCP tool `solve_level` for that level.
- **H3.4** THE prompt SHALL tell the agent that, IF the solve rate or the safety result changed, it SHALL call `explain_failure`, and SHALL repair only the level layout: walls, start positions and item counts. It SHALL name the files that hold the layout.
- **H3.5** THE prompt SHALL forbid changing `targetSolveRate`, a character's rules, a prop's rules, a safety rule, a card or a file under `specs/`, and SHALL tell the agent to stop and report when no layout change restores the result.
- **H3.6** THE prompt SHALL tell the agent to call `solve_level` again after a repair to confirm it, and to report the result before and after in a few lines.
- **H3.7** THE prompt SHALL tell the agent where the expected results are: `apps/midnight-ward/test/fixtures/oracle.json` for Midnight Ward, and for Scare Cue that the default rules are unsafe and both fixes inserted at line 1 are safe.
- **H3.8** THE tool names in the prompt SHALL be the names the `haunt-kit-mcp` server lists, and the server SHALL be registered in `.kiro/settings/mcp.json` as `haunt-kit`.
