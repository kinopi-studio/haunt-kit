# Kiro notes

What was tried with three Kiro features during the `full-game` work, and what happened. Everything here was run on Kiro CLI 3.7.1 on macOS on 29 November 2026, in this repository. Where something was not tried, it says so.

## The custom agent: `level-designer`

**What it is.** `.kiro/agents/level-designer.json`. Its job is to design and tune Midnight Ward levels. The prompt holds the level rules (the map legend, first true line wins, the distances, the clock words) and the difficulty target of Nights II and III (under 15% of setups survive, at least 2 do, the empty board loses, every card is used by a surviving setup). It reads files, writes only `apps/midnight-ward/src/levels*`, `apps/midnight-ward/src/content.ts` and `apps/midnight-ward/specs/`, runs only `pnpm verify` and the midnight-ward tests, and calls `solve_level` and `explain_failure` of the haunt-kit MCP server. Resources: `ghost-grammar.md`, `levels.ts`, `content.ts`.

**The schema.** The configuration reference now describes a V3 schema: `tools` takes selectors (`read`, `write`, `shell`, `@server/tool`), and `permissions.rules` (capability, `match`, `exclude`, `effect`) replaces `toolsSettings` and `allowedTools`. The file follows that. Four rules fence the writes (allow the three paths, deny `packages/**`, deny everything else), two fence the shell (allow three exact commands, deny every other command), one allows the two MCP tools.

**What happened.**

- `kiro-cli agent validate --path <file>` printed nothing and exited 0 for the agent, and also for a file with an unknown field, an unknown tool and an unknown capability. It does not check the content. `kiro-cli agent list` does show the agent as `Workspace (v3 format)`.
- With the default engine of this machine, `kiro-cli chat --agent level-designer --no-interactive` failed with `Mode 'level-designer' not found`. Bisecting with small agents showed that any agent with a `permissions` block, or with `includePowers`, is not found by that engine, and an agent without them is. With `--agent-engine v3` it loads. The README and the agent's description say to start it that way. Setting `chat.agentEngine` was not changed in the user's settings. `kiro-cli agent upgrade` leaves a V3-only agent untouched, so there is no file that both engines load once `permissions` is used.
- Started with `--agent-engine v3`, the agent called `@haunt-kit/solve_level` for `night2` and got 111 of 1,599, the number `pnpm verify` prints.
- Asked to write under `packages/`, the agent with its real prompt refused before it made a tool call. That shows the prompt works, not the permissions. To test the permissions on their own, a copy named `perm-test` (same tools and permissions, a neutral prompt) was asked for four calls: a write to `packages/haunt-kit/agent-write-test.txt` was blocked by the `fs_write` deny rule, `ls packages` was blocked by the shell deny rule, a write to `apps/midnight-ward/specs/agent-ok.txt` was made, and `pnpm verify` ran and exited 0. The copy and the file were removed afterwards.
- `packages/haunt-kit-mcp/test/level-designer-agent.test.ts` checks the file: only fields of the V3 schema, the tool list, the prompt content, and a small model of the deny-overrides algorithm that says which paths and commands are allowed. That model is mine, not Kiro's: it agrees with the one run above and nothing more.

**Not done.** The agent was not used to tune a whole level. Nights II and III were tuned by hand with the solver, and the agent's prompt was written from what that taught. Whether its prompt alone can design a night that meets the target is not known.

## The power: `haunt-kit`

**What it is.** `powers/haunt-kit/`: `plugin.json`, `mcp.json`, `skills/ghost-grammar`, `skills/check-a-spec`, `server/haunt-kit-mcp.js` and a README.

**The format.** The task asked for the format the docs recommend for new powers. The docs read on the day describe powers as Agent Plugins: a `plugin.json` manifest (keywords activate the power), an optional `mcp.json` and optional `skills/`. `POWER.md` is called the legacy format. There is no steering component, so the ghost-grammar steering ships as a skill. `scripts/build-power.mjs` generates that skill from `.kiro/steering/ghost-grammar.md` and copies the built MCP server in, and a test fails when either copy is stale.

**What happened.**

- `kiro-cli powers install powers/haunt-kit` printed `Installed power "haunt-kit"` and copied the folder to `~/.kiro/powers/installed/haunt-kit`. `kiro-cli powers uninstall haunt-kit` removed it again.
- From an empty folder (`/tmp/power-try`, no workspace configuration), `kiro-cli chat --agent-engine v3` was asked, in a sentence with the words EARS, ghost and haunted house, how many setups of Night II survive. It called `@haunt-kit/haunt-kit/solve_level` and answered 111 of 1,599. So the manifest was accepted, the keywords or the tools were enough to load it, and `${PLUGIN_ROOT}` in `args` was expanded in the CLI.
- The server is one bundled file of about 760 kB with no imports outside Node, so the power runs from any folder. Its price is that the file is a copy: after a change to a level or a rule it must be rebuilt (`pnpm build`, then `node scripts/build-power.mjs`). `packages/haunt-kit-mcp/test/haunt-kit-power.test.ts` starts that file over stdio and compares its counts for Night II and Night III with the solver's.

**Limits.**

- The server knows the levels of the two apps (five nights, one garage). A user writes rules for those characters and props, as inserts. It does not read the user's own specs, and the README says so.
- The IDE flows (Add Custom Power, import from a folder, import from a repository URL) were not run: there was no IDE in this environment. The README gives their steps from the docs.
- The test checks `plugin.json` and `mcp.json` against the two Agent Plugins schemas by hand-written checks, not by a JSON Schema validator.

## Hooks fire on the agent's edits, not on every change to a file

`verify-and-repair` is a `PostFileSave` hook with the matcher `apps/.*/(levels|specs)/.*`. To see when it runs, the default agent (`kiro_default`, `--agent-engine v3`, all tools trusted) was asked for three steps and to say after each whether a hook instruction came back.

| Step | How the file changed | Hook |
|---|---|---|
| A | the file write tool created `apps/midnight-ward/specs/hook-probe-a.txt` | a `PostFileSave` instruction came back and named that file |
| B | the shell tool ran `echo b > apps/midnight-ward/specs/hook-probe-b.txt` | none |
| C | the shell tool ran `rm` on both files | none |

The same thing happened in the permission test above: a write by the write tool to `specs/agent-ok.txt` brought the hook back.

What this means for the project:

- The hook is a way for Kiro to check its own work. It runs when the agent saves a spec with its write tool. A change by a shell command, a script, `git checkout` or a person in another editor does not run it. Those need `pnpm verify`, which the CI also runs.
- The matcher is a folder (`specs/`) and not the layout file (`src/levels.ts`). So, going by the matcher (not run to confirm), when the level-designer agent edits `levels.ts` the hook does not run, and the agent's own call to `pnpm verify` is its check. When it edits a spec, the hook runs once more and the agent that answers it may call `solve_level`. That second agent is why a file-save hook costs a model call on every write, including a probe file that is not a spec, which it recognised and ignored.
- The hook's prompt says what the level must give. For Nights II and III those numbers are in the `shipped` table of `apps/midnight-ward/test/oracle.test.ts`, and the prompt was changed to say so.

**Not tried.** An edit by a person in the IDE editor, where the save is made by Kiro itself, was not tried. That may fire the hook; this run only shows the CLI behaviour above.
