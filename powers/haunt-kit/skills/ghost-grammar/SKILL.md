---
name: ghost-grammar
description: The EARS grammar of Haunt Kit's ghosts and props, with the rules for order (the first true rule wins, a rule under an always-true rule is shadowed), distances, and the vocabulary. Use when writing, reading or checking EARS rules for a ghost, a character, a haunted house or a prop, or when a spec's rule order, shadowed rules or contradictions matter.
---

# Ghost grammar (character and prop specs)

Character and prop specs are game content. Each rule is one EARS sentence, and the parser in `packages/haunt-kit/src/grammar` must accept every rule in these files.

## Allowed forms
- Ubiquitous: `THE <actor> SHALL <action>.`
- Event: `WHEN <condition>, THE <actor> SHALL <action>.`
- Unwanted: `IF <condition>, THEN THE <actor> SHALL <action>.`
- Scheduled rewrite (Nights IV and V only; Night II uses the plain event form with `the clock has struck n`): `WHEN the clock strikes <n>, THE <actor> SHALL write "<rule>" at line <k>.`

## Semantics
- Rules are read top to bottom, and the **first true rule wins**. Order is meaning.
- A rule below an always-true rule can never fire (it is shadowed). That is the core puzzle, not a bug.
- `near` means within 3 steps for the girl and within 2 for bells and candles; `adjacent` means within 1. Distances are Manhattan.
- A night lasts 12 bells.

## Midnight Ward vocabulary
- Conditions: always, the girl is near, the bell is near, a lit candle is near, it is dark, salt is adjacent, a ghost is near, the clock strikes n, the clock has struck n.
- Actions: move toward/away from the girl, stay still, move toward/away from the candle, snuff the candle, walk toward the window, walk back to bed.
- Nights II, III and V and every challenge use only these words. `the clock has struck n` is true from bell n on (it never turns false again), `the clock strikes n` only at bell n. `snuff the candle` puts out the nearest lit candle within 2 steps, and `a lit candle is near` is then false for every actor.
- Cards are rules without an actor: `THE ghost SHALL ...` in the tray. A card goes into any spec at any line.

## Scare Cue vocabulary
- Conditions: a visitor is near, a visitor is adjacent, the fog is on, the exit light is off.
- Actions: trigger, stay still, spray fog, stop the fog, turn off, stay on.
- Safety rules use `SHALL NOT` and live in `apps/scare-cue/specs/safety.md`.

When you edit a level or a character spec, the verify-and-repair hook runs. A repair may only change the level layout (walls, start positions, item counts). It must never change `targetSolveRate` or a character's rules.
