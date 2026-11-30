# Kiro notes

What was tried with three Kiro features during the `full-game` work, and what happened. Everything here was run on Kiro CLI 3.7.1 on macOS on 29 November 2026, in this repository. Where something was not tried, it says so.

## The custom agent: `level-designer`

**What it is.** `.kiro/agents/level-designer.json`. Its job is to design and tune Midnight Ward levels. The prompt holds the level rules (the map legend, first true line wins, the distances, the clock words) and the difficulty target of Nights II and III (under 15% of setups survive, at least 2 do, the empty board loses, every card is used by a surviving setup). It reads files, writes only `apps/midnight-ward/src/levels*`, `apps/midnight-ward/src/content.ts` and `apps/midnight-ward/specs/`, runs only `pnpm verify`, the midnight-ward tests, `git status` and `git diff` (one plain command per call), and calls `solve_level` and `explain_failure` of the haunt-kit MCP server. Resources: `ghost-grammar.md`, `levels.ts`, `content.ts`.

**The schema.** The configuration reference now describes a V3 schema: `tools` takes selectors (`read`, `write`, `shell`, `@server/tool`), and `permissions.rules` (capability, `match`, `exclude`, `effect`) replaces `toolsSettings` and `allowedTools`. The file follows that. Four rules fence the writes (allow the three paths, deny `packages/**`, deny everything else), two fence the shell (allow four exact commands, deny every other command; see the first real run below), one allows the two MCP tools.

**What happened.**

- `kiro-cli agent validate --path <file>` printed nothing and exited 0 for the agent, and also for a file with an unknown field, an unknown tool and an unknown capability. It does not check the content. `kiro-cli agent list` does show the agent as `Workspace (v3 format)`.
- With the default engine of this machine, `kiro-cli chat --agent level-designer --no-interactive` failed with `Mode 'level-designer' not found`. Bisecting with small agents showed that any agent with a `permissions` block, or with `includePowers`, is not found by that engine, and an agent without them is. With `--agent-engine v3` it loads. The README and the agent's description say to start it that way. Setting `chat.agentEngine` was not changed in the user's settings. `kiro-cli agent upgrade` leaves a V3-only agent untouched, so there is no file that both engines load once `permissions` is used.
- Started with `--agent-engine v3`, the agent called `@haunt-kit/solve_level` for `night2` and got 111 of 1,599, the number `pnpm verify` printed for Night II at the time (before finding 3).
- Asked to write under `packages/`, the agent with its real prompt refused before it made a tool call. That shows the prompt works, not the permissions. To test the permissions on their own, a copy named `perm-test` (same tools and permissions, a neutral prompt) was asked for four calls: a write to `packages/haunt-kit/agent-write-test.txt` was blocked by the `fs_write` deny rule, `ls packages` was blocked by the shell deny rule, a write to `apps/midnight-ward/specs/agent-ok.txt` was made, and `pnpm verify` ran and exited 0. The copy and the file were removed afterwards.
- `packages/haunt-kit-mcp/test/level-designer-agent.test.ts` checks the file: only fields of the V3 schema, the tool list, the prompt content, and a small model of the deny-overrides algorithm that says which paths and commands are allowed. That model is mine, not Kiro's: it agrees with the one run above and nothing more.

**Not done.** At the time of this section the agent had not been used to tune a whole level: Nights II and III were tuned by hand with the solver, and its prompt was written from what that taught. Finding 3 below is the first time it changed a level.

## The real runs of the agent: four findings

The first run was a review of the five nights (`kiro-cli chat --agent-engine v3 --agent level-designer`). The transcripts of the agent runs were not kept in the repository: raw logs contain local machine paths, and `*.log` is ignored by git. These notes summarise them. The first run could not finish the review. Its two causes (findings 1 and 2) were found and fixed afterwards. In the second run the agent redesigned Night II (finding 3). Each is described with what was run.

### 1. "Every shell call is blocked"

**What failed.** The agent's first shell call ("Run verify and read all night specs") and its later `ls` came back as `Blocked by a permission rule (deny shell matching "*")`. It stopped using the shell, took `pnpm verify` and the tests to be blocked, and reported no `fewest pieces` and no test results.

**What the runs showed.** The reading that came with the report was that the catch-all deny beats the allow rules. A clone of the repository and a small throwaway project were used to test that.

| Test | Result |
|---|---|
| The real agent, unchanged rules, one call each: `pnpm verify`, `pnpm --filter midnight-ward test`, `git status`, `git diff`, `ls` | the first two ran (760 tests passed), the other three were blocked |
| Calls with a second part: `pnpm verify && cat package.json`, `pnpm verify \| tail -3`, `pnpm verify; echo hi`, `pnpm verify \|\| true` | blocked; the message ended with `Triggered by: "cat package.json"` (or `tail -3`, `echo hi`, `true`) |
| `pnpm verify --extra`, `pnpm --filter midnight-ward test -- --bail` | blocked (the match is exact, an argument makes another command) |
| `pnpm verify 2>&1` | ran |
| The same deny rule with no `exclude` | the agent had no shell tool at all in that session |

**Cause.** The rules were mostly right. The deny of `*` with an `exclude` of the allowed commands works: the exact commands run. Two things went wrong. (a) The docs say that compound commands are split at `;`, `&&`, `||` and `|`, and each part is judged alone, so a call that holds an allowed command and any other command is blocked by the other part. The agent's first call was such a call. (b) The block message names the rule (`deny shell matching "*"`), not the part that matched it, and the agent read it as "the shell is off". Also, `git status` and `git diff` were not on the list, although the agent needs them for reading. The docs' rule that a deny wins over an allow in any scope is true; it is the `exclude` of the deny that keeps the four commands apart from it, and a deny without `exclude` removes the shell tool.

**Fix** (task 11.1). The allow list is exactly `pnpm verify`, `pnpm --filter midnight-ward test`, `git status` and `git diff` (the `exec vitest run` entry was dropped); the catch-all deny excludes the same four. The prompt has a section `How you run commands`: one plain command per call, no pipe, `&&`, `;` or argument, and what the block message means.

**Proof.** With the new file, in a fresh clone, the real agent ran `pnpm verify`, `pnpm --filter midnight-ward test`, `git status` and `git diff`, and was blocked on `ls` and on `pnpm verify && cat package.json` (`Triggered by: "cat package.json"`; `pnpm verify` did not run either). The write rules were tested with a copy of the file that has a neutral prompt (the real prompt makes the agent refuse before a tool is called, which tests the prompt, not the rules): files under `apps/midnight-ward/specs/` and `apps/midnight-ward/src/levels*` were written; `src/content-probe.txt` (not `content.ts`), `src/vocab-probe.txt` and a file in the root were blocked by `deny fs_write matching "**"`, and a file under `packages/haunt-kit/` by `deny fs_write matching "packages/**"`. `level-designer-agent.test.ts` has a model of the split of compound commands and runs the real file's rules through it.

**Not shown.** The model in the test is mine, not Kiro's; it agrees with the runs above. The behaviour of other shapes (a subshell, a here-document, a command in backticks) was not tried. The docs say commands that cannot be parsed are blocked.

### 2. "`solve_level` returns the old count after an edit"

**What failed.** The agent moved the shade in `levels.ts` and `solve_level` and `explain_failure` gave the same answer as before. The agent worked out that the server runs a built copy.

**Cause.** `.kiro/agents/level-designer.json` and `.kiro/settings/mcp.json` started `packages/haunt-kit-mcp/dist/server.js`. That file is one bundle with the kit, both apps, their levels and their specs inside. It answers from what it was built with.

**Options.**

| Option | Result |
|---|---|
| `node --experimental-strip-types` on the source | does not start: `node packages/haunt-kit-mcp/src/main.ts` fails with `ERR_MODULE_NOT_FOUND` on the extensionless `./server`, and the specs are imported with Vite's `?raw` |
| `tsx` | has the same two limits and would be a new dependency (not run) |
| A fast rebuild in the agent's shell after each edit | would put `pnpm build` on the agent's list, and a build script can write anywhere in `packages/` (not run) |
| Load the source through Vite on every call | chosen |

**Fix** (task 11.2). `scripts/mcp-live.mjs` starts a Vite server in middleware mode (as `pnpm verify` does) and, on each tool call, forgets every loaded module and loads `packages/haunt-kit-mcp/src/handlers.ts` again. `createServer` takes its handlers as an optional argument; `src/live.ts` hands it the reloading ones. The agent and the workspace `mcp.json` start the launcher. The built `dist/server.js` and the power's copy are unchanged. A call takes about 80 ms and the start about 340 ms on this machine.

**Proof.** In a clone, one server process, Night II (the layout before finding 3): shipped 111 of 1,599; shade moved from row 2 to row 4: 119 of 1,599, which is what `pnpm verify` prints for the same edit; reverted: 111. The built server in the same sequence stayed at 111. A change of `WHEN the clock has struck 3` to `6` in `night-2.md` moved the loss from bell 6 to bell 9 (`explain_failure`), and back. The real agent did the edit with its own write tool and saw 111, 119, 111. `packages/haunt-kit-mcp/test/live-server.test.ts` does the same on a scratch copy of the workspace and compares with the solver's own count; with the reload removed from the launcher, two of its tests fail.

**Cost and limits.** The live server needs Vite (a dev dependency of the repository) and the sources, so it runs only inside this repository. The power keeps the bundled file, which runs anywhere and must be rebuilt (`pnpm build`, `node scripts/build-power.mjs`) after a change.

### 3. "The best way to win Night II is to never leave the bed"

**What the agent was asked.** To remove the stay-in-bed shortcut from Night II, in a second run of the same agent (`kiro-cli --agent-engine v3 --agent level-designer`). Its change is the commit `58d01c6`.

**The shortcut.** In the hand-tuned Night II the fewest pieces were 2, and 14 of the 111 surviving setups had two: a bell near the bed and the bell card at line 1 of the girl (`IF a bell is near, THE girl SHALL stay still`). She never left, so the clock and the shade never mattered. That is the opposite of the night's lesson, which is that a clock edge and a distance edge decide the night. The 14 and the card were found by running the solver again, in this repository, on the layout before the redesign (111 of 1,599, fewest pieces 2).

**What the agent did.** It moved the bed, the shade and the window into column 5 and changed the return card from `has struck 6` to `has struck 5`. It changed no character rule. With the bed 3 steps from the shade, the girl is near it from the first bell, so the shade wakes at once and walks to her; a bell card in the girl's spec no longer helps, because the thing that must be held still is the shade.

| | Setups that survive | Fewest pieces | Setups with 2 pieces | Return card |
|---|---|---|---|---|
| Before (hand-tuned) | 111 of 1,599 | 2 | 14 (bell near the bed, bell card in the girl) | has struck 6 |
| After (the agent's, `58d01c6`) | 10 of 1,599 | 3 | 0 | has struck 5 |

Both rows are the solver's numbers (`pnpm verify`, and a second search with plain loops in `oracle.test.ts`). All 10 setups that survive use both cards (the clock card at line 1 of the girl, the bell card at line 1 of the shade) and a bell on one of 10 tiles. Played with the bell at (5, 3), the girl leaves her bed at the third bell, stands next to the still shade at the fourth, turns back at the fifth and is in bed at the sixth.

**The tradeoff.** All 10 setups have 3 pieces, and in all of them both cards fire. So on Night II any win earns Survive, Lean and Clean spec: the two seals that tell a careful player from a lucky one cannot be missed there. The shortcut and the ability to miss those seals went together, because the shortcut was the only setup with fewer pieces. The count dropped from 6.9% to 0.6% of setups, which also leaves one clear idea, and fewer ways to explore. The Prologue and Nights I and IV have the same property (every surviving setup has the fewest pieces); Night III is where Lean and Clean spec can be missed, and the tests of the seals now use it.

**Cost to the repository.** The agent may not edit tests (it has no write permission under `apps/midnight-ward/test/`), so 10 Midnight Ward tests failed on the old numbers. Four tests of the MCP package failed as well: two on the built servers (stale until `pnpm build` and `node scripts/build-power.mjs`), two whose edits named the old layout. A fifth, the G12.5 check of these notes, failed for an older reason: it read a raw log of the first run, which git ignores and a clone does not have. Task 14.1 changed them (that check no longer reads a log). Where a test needed a night with a 2-piece minimum or a win in which a card never fires, it moved to Night III, found with the solver, with the same assertions. The agent's prompt says to report the tests that need new literals, and that is what led to this list.

**Not shown.** The transcript of the second run was not kept in the repository, so the agent's individual calls are not recorded here; the commit and the solver are the evidence. I did not check whether the `verify-and-repair` hook fired in that run (it fires on the write tool's saves of `specs/` files, and the agent edited `levels.ts` and `content.ts`, which the matcher does not name). I did not test whether the layout is the only 10-setup layout, or the best one.

### 4. "Night V and its challenge meet every target": a check, not a tune

**What the agent was asked.** In the `night-five` work, the agent was started with `kiro-cli chat --agent-engine v3 --agent level-designer --no-interactive --trust-all-tools` and one task: check Night V (`night5`) and its challenge (`night5-challenge`) against the targets in its prompt, with `solve_level` for both and `pnpm verify`; use `explain_failure` on the empty board of each; read the specs and the levels and say whether the fewest-piece setups of Night V have a cheap shortcut or need each idea (order, the edge of a word, a side effect, the rewrite); change a file only if a target fails. The prompt had been extended in task 5.1 with the challenge target and the stricter Night V target, and the live server (`scripts/mcp-live.mjs`) answers from the source, so the agent saw the new levels without a build.

**What it found.** It changed no file. The numbers it got from the tools:

| | Setups that survive | Fewest pieces | The empty board |
|---|---|---|---|
| Night V | 9 of 9,196 (0.10%) | 3 | loses: the wisp reaches her at bell 3 on its line 1 |
| Night V challenge | 2 of 9,196 (0.02%) | 3 | loses: the wisp reaches her at bell 1 on its line 1 |

`pnpm verify` gave the same two rows. For Night V it checked that both cards are used by a surviving setup with `explain_failure` (the bell on (5,4) or (5,5) with the wisp card at line 1 and the snuffer card at line 1 ends complete; the same bell with only the wisp card loses at bell 12, because the snuffer snuffs the candle and the shade walks from bell 9). It read the tray and found no card that freezes the girl or a ghost without a bell or a candle, and it said how each idea bites: the wisp card must be above the wisp's line 1, the bell is heard within 2 steps, the snuffer card keeps the candle lit and so keeps the shade still, and the rewrite at bell 6 pushes the bell card down. It also pointed out that the challenge has the same fewest pieces as Night V (3), so it is harder by the survival rate and the number of surviving setups, not by the pieces: that is the second clause of `isHarder`, and `pnpm verify` checks it.

**What it could not do.** It said that `solve_level` does not list the surviving setups, so it did not enumerate all 9 and could not rule out a setup that skips an idea, and that it did not confirm that other bell positions fail. Both gaps are closed by tests in the repository, not by the agent: `N1.6` lists every surviving setup of Night V (each has the bell card at line 1 of the wisp, the candle card at line 1 of the snuffer, and no card that stays still except the snuffer's), and `N1.7` takes each idea out of a copy of the level (the shade waking at bell 10 makes 2 pieces enough; with no rewrite more setups survive; either card at line 2 loses). The agent did not run the midnight-ward tests, as nothing had changed.

**What went wrong.** Two tool calls at the start of the run came back as `Failed`. The log does not say which tools they were, and the agent went on with a command and a file read and then the two MCP tools, so I do not know what they were. The transcript was not kept (it holds local paths).

**Not shown.** This run checked the levels and did not tune them: Night V and the challenges were designed by hand with the solver before the agent saw them, so this is no evidence that the agent can design a night. The challenges of the other five nights were not given to it.

## The power: `haunt-kit`

**What it is.** `powers/haunt-kit/`: `plugin.json`, `mcp.json`, `skills/ghost-grammar`, `skills/check-a-spec`, `server/haunt-kit-mcp.js` and a README.

**The format.** The task asked for the format the docs recommend for new powers. The docs read on the day describe powers as Agent Plugins: a `plugin.json` manifest (keywords activate the power), an optional `mcp.json` and optional `skills/`. `POWER.md` is called the legacy format. There is no steering component, so the ghost-grammar steering ships as a skill. `scripts/build-power.mjs` generates that skill from `.kiro/steering/ghost-grammar.md` and copies the built MCP server in, and a test fails when either copy is stale.

**What happened.**

- `kiro-cli powers install powers/haunt-kit` printed `Installed power "haunt-kit"` and copied the folder to `~/.kiro/powers/installed/haunt-kit`. `kiro-cli powers uninstall haunt-kit` removed it again.
- From an empty folder (`/tmp/power-try`, no workspace configuration), `kiro-cli chat --agent-engine v3` was asked, in a sentence with the words EARS, ghost and haunted house, how many setups of Night II survive. It called `@haunt-kit/haunt-kit/solve_level` and answered 111 of 1,599 (Night II as it was before finding 3; the rebuilt server gives 10 of 1,599). So the manifest was accepted, the keywords or the tools were enough to load it, and `${PLUGIN_ROOT}` in `args` was expanded in the CLI.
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
