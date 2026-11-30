# Design Document: rule-forge

## Overview

The kit gains the part of a blank card that is not about ghosts. The app gains two levels, a plan that can hold written words, a card that can be inked, and an editor field. The engine, every word of the vocabulary and every existing number stay as they are.

```
packages/haunt-kit/src/
  grammar/compose.ts      BlankSpec, checkBlank, blankChoices, blankRules, ruleOfChoice, choiceOfRule, printChoice, conditionPhrase, actionPhrase
  solver/board.ts         BoardOptions.blanks, BoardChoice.cards[i].written
  world/{types,create}.ts Line.written, insertLine(..., written), cloneWorld keeps it
  ui/{model,styles}.ts    BookLineView.written, class hk-written, the player's ink
apps/midnight-ward/
  src/levels.ts           LevelDef.blanks, LevelDef.ink, CardInsert.written
  src/levels-ink.ts       INK_LEVELS: night5-ink, night4-challenge-ink (data)
  src/plan.ts             Plan.inks, offeredRules, cardRule, writeCard, cardCount, isBlankCard
  src/solve.ts, pieces.ts blanks go to boardChoices; Setup.cards[].rule
  src/hint.ts, coach.ts, analysis.ts, wording.ts   read cardRule, not level.cards
  src/forge.ts            the state of a card being inked: the slips of words, as a pure model
  src/screens/{ink,play,levels,editor}.ts, glyphs.ts, styles.css
  src/guide.ts            the one step of W4.8
  src/drawing.ts, share.ts, analysis.ts, pieces.ts   blank cards in a drawing
scripts/verify-levels.ts  rows for the ink levels
```

## The kit

`BlankSpec = { conds: { cond, ns? }[]; acts: string[] }`. `checkBlank(spec, registry)` returns a sentence or `null`; `blankChoices(spec)` lists `{ cond, n?, act }` by condition, then number, then action; `ruleOfChoice` makes the `IF` rule and validates it with `validateRule`. The `IF` form is fixed so that every condition reads alike and `printRule` and `parseSentence` agree on it. The kit never names a word: the offer comes from the app.

`boardChoices({ ..., blanks: Rule[][] })`: card `cards.length + j` is blank card `j`. In `arrangements` a printed card has one way per slot and a blank card has `blanks[j].length` ways per slot, the rule index innermost, so the order of a level with no blank card is exactly what it was. A used blank card has `written`. A card left out has one choice. `build` inserts it with `insertLine(..., 'card', true)`.

`Line.written` is only set when true, so the lines of a printed card and of the spec keep the shape they had (deep-equality tests stay green). `cloneWorld` copies it, hence every frame of a recording has it. `bookModel` turns it into the class `hk-written` and `LineRow.written`; the book's CSS sets italic and the colour `var(--hk-written, #27407a)` on the unmarked, false and skipped states only. A lit line (dark ground, amber text) and the dawn marks keep their own colours and are italic.

## The levels

An ink level is made from its base by `inked(base, title, rule, { cards, blanks })`. It keeps `challenge: { of, title, rule }` so that the heading, the dawn and the storage of challenges work for it, and `ink: true` so that the screens draw the quill and not the star. `services.inks` holds them; `challenges` still holds the six challenges only.

| Level | Base | Blank card offers | Printed cards |
|---|---|---|---|
| `night5-ink` | Night V | conditions `a lit candle is near`, `salt is adjacent`; actions `stay still`, `move away from the girl` (4 rules) | the wisp's card |
| `night4-challenge-ink` | Night IV challenge | conditions `the bell is near`, `the girl is near`, `the clock has struck 5` and `6`; actions `stay still`, `move away from the girl` (8 rules) | none |

Why these. Night V in ink replaces the snuffer's card. The idea of the night (order, a side effect) is the same, and the player now has to find the words as well as the line: `a lit candle is near` works, and so does a second line (`move away from the girl`), and `salt is adjacent` never fires because there is no salt in the room, which is the dead word that the `never fired` mark can be shown on. The challenge of Night IV in ink has no printed card at all; the bell is the printed answer, the girl is a second way, and the clock with two bells makes the number a decision (the wisp rewrites itself at bell 6, so the edge of `has struck` is the edge of the night). The numbers come from `pnpm verify` and are in the README.

Cost. A blank card with `k` rules is searched as a card with `k` faces, so the search of `night5-ink` is the 9,196 setups of Night V times about 3.8, not 16 times as a third printed card would be. Both levels are solved in about 150 ms and 15 ms. The level select does not search the ink levels (it asks only for the nights), the dawn asks for the fewest pieces of the level it shows.

## The plan

`Plan.inks?: Rule[]` holds what is written on each blank card; it is absent on a level with no blank card, so `freshPlan` of every old level is unchanged. `cardRule(level, plan, card)` is the one place that answers `what does this card say`: a printed card's rule, or `plan.inks[j]`, which starts as the first rule of the offer. `writeCard` accepts only a rule that the offer lists. `toInserts` gives the written line `written: true`; `buildWorld` passes it on. Because the plan holds the words, the preview, `runNight`, the replay and the seals read them with no other change, and rewriting a placed card changes its line at once.

`Setup.cards[].rule` is set for blank cards only, and `planOfSetup` writes it before it inserts the card. `closestSetup` compares a blank card by card index, place and rule.

## The hint

Step 3 compares cards by index, actor, line and, for a blank card, rule. If the plan lacks the setup's card, the text is `Take the card ...` for a printed card, and for a blank one `Write “IF ..., THEN THE ghost SHALL ...” on the blank card and put it at line N of X.` (or `Change the blank card to ...` when it holds other words). The target is `{ kind: 'card', index, actor, at }` as before: the screen pulses the card, and once the words are right, the slot.

## The card being inked

`forge.ts` is a pure model of the slip: `slipOf(level, plan, card, part)` lists the words of a part (`cond`, `n`, `act`) with the one that is on the card marked, and `chooseWord(level, plan, card, part, key)` returns the plan with the card rewritten (a condition with a number keeps the nearest number the offer lists, and a condition with none drops it). The screen (`screens/ink.ts`) draws it.

- **The card.** A `button.card.blank` as the other cards, whose sentence is spans: the fixed words (`IF`, `THEN THE ghost SHALL`) in ink, and the three choosable phrases as `span.word` with an ink underline in the player's ink. A tap on a word (the click target is a `.word`) opens its slip and does not select the card; a tap anywhere else on the card selects it as before. A button cannot hold buttons, so the words are not controls for the keyboard: the quill is.
- **The quill.** A real `button.quill` beside the card, named `Write the line`, a 36 px target (44 px for touch) with a `data-tip`. It opens the slip of the condition; the slip is a `role="group"` with a heading line (`the condition`, `the number`, `the action`, set in the serif), and its words are `button`s with `aria-pressed` for the one in use. `Tab` goes through the three parts in reading order, and `Escape` closes and returns the focus to the quill.
- **The slip.** A small paper slip (the paper of the tutorial slip) set under the card in the tray, a short list of words with a candle flame beside the one in focus, as the menu of the title. It is as wide as its longest word and never wider than the window minus 16 px, and at 375 px it opens under the card, left-aligned to the tray, so it stays inside. The number slip is a row of small figures in monospace (a number is the content).
- **Ink.** The player's ink is `#27407a` (contrast 8.3 on parchment) in the tray and in the book. Words in the card are italic. A word that can be tapped has an ink underline that thickens on hover and focus; nothing relies on colour alone.
- **Sound.** Choosing a word is the existing `pickCard` rustle; nothing else is added.

## The guided step

`guide.ts` gets one more step id, `ink`, decided from the board like the others: it is on when the level has a blank card, the player has not finished the step (`mw.guide` holds `ink`), and nothing is in hand. It lights the blank card, points the arrow at its first word, and says `Write the line yourself. Tap a word to change it.` It waits for the first word the player taps (or the quill) and then records the step as done. The dim is 0.6 at most and takes no pointer event; `I know how to play` skips it; `Show tutorial` resets it. A level with a blank card and a guide of its own (none today) would keep its own steps first.

## Where it is

`challengeSeal` takes a kind (`challenge` or `ink`) and draws `GLYPH.quill` for ink, with the names of W5.2. The level select shows it on a page when the night has an ink level (`inkOf(night)` or `inkOf(night + '-challenge')`), beside the challenge seal, and it is open when the base is cleared (a night) or beaten (a challenge). `Progress.challengeOpen(id)` is true for a cleared night or a beaten challenge. `markChallengeBeaten(id)` keeps the ink level with the challenges. The play screen's heading shows the quill for `level.ink` and the star otherwise.

## The editor

`Drawing.blanks: number[]` (indexes into `BLANK_OFFERS`, at most 2, and cards plus blank cards at most 3). `BLANK_OFFERS` is a literal, like `CARD_SET`, so that a code of version 1 means the same thing for ever:

| Offer | Conditions | Actions |
|---|---|---|
| 0 | the bell is near, the girl is near | stay still, move away from the girl |
| 1 | a lit candle is near, the girl is near | stay still, move toward the girl |
| 2 | the clock has struck 4 and 8, the bell is near | stay still, move away from the girl |

`levelOf` sets `blanks` from them. `setupBudget` passes the blanks to `boardChoices` and so counts them. The share code adds, after the cards and before the padding, one tail that exists only when there is a blank card: a `1` flag bit, 1 bit for the count minus one, and 2 bits for each offer. A code with no blank card has no tail, and its bytes are those of before; padding is zeros, so the decoder reads the tail only when the next bit is `1`, and the check `encode(decode(code)) === code` still makes the code unique. The longest code is still 34 characters: the tail is 4 bits more, which a byte boundary absorbs. `drawingOfLevel` returns `null` for a level with `blanks` (the offers of the ink levels are not the editor's three).

## Testing

Every requirement id has a test whose name starts with it, and `rule-forge-spec.test.ts` checks that, and that every task is ticked. Numbers in a test come from the solver in the same test. The kit's tests cover W1 and W2.1 to W2.3 with a toy registry and with both apps' registries; the brute force of W2.2 is written by hand over tiles, lines and rules. The screens are tested with happy-dom (the slip, the quill, the keyboard, the guide step, the hint target, the seals) and with the style rules; a browser run is the screenshots script.

## Verify

`verify-levels.ts` prints, after the rows of the challenges, the two rows of each ink level; the second names how many written lines survive of how many are offered. It fails for an ink level with no solution, a won empty board, and none or all of the offered lines surviving.
