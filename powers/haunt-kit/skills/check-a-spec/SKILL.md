---
name: check-a-spec
description: Check EARS rules for a ghost, a character or a haunted-house prop with the Haunt Kit solver: write the rules, solve the level, read which rule ran or was shadowed, and repair the order. Use when someone writes or edits EARS rules, asks whether a spec has a rule that never fires, a shadowed rule or a contradiction, asks about spec order or a haunted house, or wants a Kiro requirements.md linted.
---

# Check a spec with Haunt Kit

Haunt Kit runs EARS rules the way a game does: every actor reads its rules from the top and runs only the **first true** rule. The tools below run that for every possible setup, so they find the rule that never fires, the rule that is shadowed by one above it, and the way a ghost reaches the girl or a visitor gets scared too late. They are exact, not a guess: every number comes from the search.

Read the `ghost-grammar` skill first for the allowed sentence forms, the vocabulary and what `near` means.

## The tools

- `solve_level` says how a level stands.
  - `app: "midnight-ward"`, `level`: `prologue`, `night1`, `night2`, `night3` or `night4`. It returns how many of all setups (items on tiles and rules inserted into specs) keep the girl safe for the twelve bells, the solve rate, and how the night ends with an empty board.
  - `app: "scare-cue"`, `level: "garage"`. It checks every walk a visitor can take against the safety rules S1 and S2, and returns `safe` with the number of paths and the share that still get a scare, or `unsafe` with the failed rules, their bells and the shortest failing walk. Its `inserts` argument adds your rules to the props before the check.
- `explain_failure` replays the shortest failing trace and explains it in plain English with line numbers: which bell, which actor, which line of its spec ran, and which of your inserted rules never fired because a line above it was true first. It takes `inserts` (an EARS rule put into an actor's spec at a 1-based `line`) and, for Midnight Ward, `items` (`bell`, `salt`, `candle` with a tile `x`, `y`).
- `lint_spec` lints a Kiro `requirements.md` (see the last section). It needs `path` (a `.md` file) or `markdown` (the text), one of them.

## The loop

1. Write the rule as one EARS sentence of the grammar: `WHEN <condition>, THE <actor> SHALL <action>.` or `IF <condition>, THEN THE <actor> SHALL <action>.` The tools say what they do not understand, and name the allowed words.
2. Call `solve_level` for the level you are changing. Note the result.
3. Call `explain_failure` with your rule as an insert at the line you chose. Read the sentences: a line that "never fired because line 1 was true first" is shadowed, and the fix is a different line number, not a different sentence.
4. Move the rule up or down, change its condition, or add the missing rule. Call `solve_level` again and compare.
5. Report the numbers as the tools returned them. Do not estimate a count and do not round a path count.

## What to look for

- **Shadowing.** A rule under an always-true rule never runs. Put the more specific rule above the general one.
- **Contradiction.** Two rules true at once: the first wins, so the order is the meaning. Say which one wins.
- **Boundaries.** `near` stops at a distance, and `the clock has struck 3` stays true from the third bell on. A rule that works at the edge may fail one step inside it.
- **Side effects.** An action can change what another actor's condition says (a candle put out). Follow what an action leaves behind.

## Linting a requirements.md with `lint_spec`

The same idea, on a real spec: in one requirement's list of criteria a criterion that is true whenever an earlier one is, and says the opposite, can never take effect when the list is read top to bottom (it is shadowed). Two criteria for one system that can be true together and say opposite things contradict each other.

1. Call `lint_spec` with `path` set to the requirements file (for example `.kiro/specs/login/requirements.md`). Read `summary` first: it says how many findings, in how many criteria, and how many items follow no EARS form and were not read.
2. Read each finding's `sentence`. It names the lines of the file. `shadowed` and `contradiction` have severity `error`: the author must decide, so quote the two lines and ask which one is right, or whether the trigger of the lower one should be narrower. `repeated-trigger`, `empty-trigger`, `vague-trigger`, `lowercase-keyword`, `missing-system` and `missing-id` are warnings about form and can be fixed directly when the user asks.
3. After an edit call `lint_spec` again and report the new findings. Do not guess a count: report the numbers the tool returned.
4. Say what the linter does not do. It compares phrases, not meaning: two triggers imply each other only when one is the same phrase or has more AND-conjuncts, and responses conflict only for SHALL against SHALL NOT of the same words or one word swapped for its opposite. A clean result does not prove a spec is consistent, and a finding is a question for the author, not a verdict.
