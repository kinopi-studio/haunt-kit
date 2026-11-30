# Haunt Kit power

A Kiro power for writing EARS rules for a ghost or a haunted-house prop and having them solved and explained, and for linting any Kiro `requirements.md` for shadowed criteria and contradictions.

It bundles three things:

- **The haunt-kit MCP server** (`server/haunt-kit-mcp.js`, one file, runs with Node 20 or later, no install step). Its three tools are `solve_level` (how many setups of a level survive, or whether every visitor walk is safe), `explain_failure` (the shortest failing trace in plain English with line numbers, and which of your rules never fired because a rule above it was true first) and `lint_spec` (a Kiro `requirements.md`, given as a path or as text, checked for criteria that can never take effect, contradictions, empty or repeated triggers, EARS keywords written wrongly and missing ids, with source line numbers).
- **The `ghost-grammar` skill**: the EARS sentence forms, the vocabulary, and the rules of order and distance. It is generated from `.kiro/steering/ghost-grammar.md` of the project.
- **The `check-a-spec` skill**: the loop of writing a rule, solving, reading the explanation and repairing the order, and the loop of linting a requirements file with `lint_spec`.

The power activates on the keywords `EARS`, `ghost`, `haunted house` and `spec order` (and `shadowed rule`, `rule order`, `requirements`, `contradiction`, `haunt kit`, `midnight ward`, `scare cue`, `solver`).

## What it can check

The server knows the levels of the two apps built on the kit: the five nights of Midnight Ward (`prologue`, `night1` to `night4`) and the garage of Scare Cue (`garage`). You write rules for the characters and props of those levels and `solve_level` and `explain_failure` solve them. The solver does not read your own project's specs: it solves those levels only.

`lint_spec` does read yours. Give it `path` (a `.md` file, relative to the folder Kiro started the server in, or absolute) or `markdown` (the text). It reads the acceptance criteria written in EARS (`WHEN ... THE <system> SHALL ...`, `WHEN ... THEN the system SHALL ...`, `IF ... THEN ...`, `WHILE`, `WHERE`, and the plain `THE <system> SHALL ...`), groups them by requirement and by system, and returns each finding with a sentence that names the lines (`Line 14 never takes effect: line 12 is true whenever line 14 is, and says the opposite.`). It is deterministic and approximate, with no language model: one trigger implies another only when it is the same phrase or has more AND-conjuncts, and two responses conflict only when they are SHALL against SHALL NOT of the same words, or the same words with one word and its opposite (show and hide, enabled and disabled, open and close, on and off, and a few more). Criteria that follow no EARS form are counted in the summary and not judged. The same linter runs from a terminal (`node apps/spec-lint/cli.mjs <file>` in the repository) and in a page (`/spec-lint/` on the site).

## Install

You need Kiro IDE (Powers panel) or Kiro CLI with V3, and Node 20 or later on the path.

1. Get the folder. Clone the repository: `git clone https://github.com/kinopi-studio/haunt-kit`. The power is `powers/haunt-kit`.
2. Kiro IDE: open the Powers panel, choose **Add Custom Power**, then **Import power from a folder**, and select `powers/haunt-kit`. Or choose **Import power from a repository URL** and enter `https://github.com/kinopi-studio/haunt-kit/tree/main/powers/haunt-kit`.
3. Kiro CLI: `kiro-cli powers install powers/haunt-kit` (a local path), and `kiro-cli powers uninstall haunt-kit` to remove it.
4. Try it: ask `Is a rule that says THE wisp SHALL move toward the girl shadowed if it sits under an always-true rule? Check it with Haunt Kit on Night I.`

Kiro registers the server itself, with a name of its own (`power-haunt-kit-haunt-kit`), and starts it with the power. It does not write to your `~/.kiro/settings/mcp.json`.

## Keep it fresh

`server/haunt-kit-mcp.js` and `skills/ghost-grammar/SKILL.md` are copies. After a change to a level, a rule or the grammar, run `pnpm build` and `node scripts/build-power.mjs` in the repository. `pnpm test` fails while they are out of date.
