import { printRule } from 'haunt-kit';
import type { WorldStatus } from 'haunt-kit';
import { checkDrawing, levelOf } from './drawing';
import type { Drawing } from './drawing';
import type { LevelDef } from './levels';
import { forgetSetups, levelSetups, setupBudget } from './pieces';
import { cardCount, isBlankCard } from './plan';
import { encodeDrawing } from './share';
import { emptyBoard } from './solve';
import { createRegistry } from './vocab';

/**
 * The most setups the editor will run the solver on, counted over every number of items (what `levelSetups` walks). In a test run the solver took
 * 75 ms for 30,090 setups, so this is about a sixth of a second of work at most. Night I's challenge, the largest night of the game, has 36,518.
 */
export const SETUP_CAP = 60_000;

/**
 * The difficulty targets of a night, the ones the `level-designer` agent holds every night to and `pnpm verify` checks for Nights II and III:
 * at least 2 setups survive and fewer than 15% do. (The other two are that the empty board loses and that every card is used.)
 */
export const TARGET = { minSolutions: 2, maxPercent: 15 } as const;

export type Analysis =
  /** The drawing lacks something, or breaks a limit. `need` is the sentence. No solver was run. */
  | { kind: 'incomplete'; need: string }
  /** More setups than the cap. Nothing was run. */
  | { kind: 'over'; cap: number }
  | {
      kind: 'counted';
      level: LevelDef;
      code: string;
      /** Setups that keep her safe with every item placed, and all setups with every item placed: the pair `solveLevel` returns. */
      solutions: number;
      total: number;
      /** The fewest pieces of any surviving setup (0 when none survives). */
      minimum: number;
      /** How the night ends with nothing placed. */
      empty: WorldStatus;
      /** Indexes into the level's cards that no surviving setup uses. */
      unusedCards: number[];
    };

/**
 * The state of a drawing: what it lacks, or that it is too big, or the solver's numbers. The numbers are the kit's, through `levelSetups`
 * (which lists every surviving setup for every number of items) and `emptyBoard`. `total` is what the budget counted for the full set of items;
 * it and `solutions` are the pair `solveLevel` returns, which a test checks for every night, so the search runs once and not twice.
 */
export function analyse(drawing: Drawing, cap: number = SETUP_CAP): Analysis {
  const problems = checkDrawing(drawing);
  if (problems.length > 0) return { kind: 'incomplete', need: problems[0]! };
  const code = encodeDrawing(drawing);
  const level = levelOf(drawing, code);
  const budget = setupBudget(level, cap);
  if (budget.over) return { kind: 'over', cap };
  const { setups, minimum } = levelSetups(level);
  const solutions = setups.filter((s) => s.items.length === level.items.length).length;
  const unusedCards = Array.from({ length: cardCount(level) }, (_, card) => card).flatMap((_, card) => (setups.some((s) => s.cards.some((c) => c.card === card)) ? [] : [card]));
  return { kind: 'counted', level, code, solutions, total: budget.full, minimum, empty: emptyBoard(level), unusedCards };
}

/**
 * Runs `analyse` and keeps the cache of `levelSetups` to one drawn level: the one it analysed last stays (the play screen opened from `Play it`
 * finds it there), and the one before is forgotten.
 */
export class Analyst {
  private last: string | null = null;

  constructor(private readonly cap: number = SETUP_CAP) {}

  run(drawing: Drawing): Analysis {
    const result = analyse(drawing, this.cap);
    const id = result.kind === 'counted' ? result.level.id : null;
    if (this.last !== null && this.last !== id) forgetSetups(this.last);
    this.last = id;
    return result;
  }

  /** Forgets what it holds. */
  stop(): void {
    if (this.last !== null) forgetSetups(this.last);
    this.last = null;
  }
}

const fmt = (n: number): string => n.toLocaleString('en-US');

/** The count as the panel says it: `12 of 2,145 setups survive`. */
export function countLine(a: Extract<Analysis, { kind: 'counted' }>): string {
  if (a.solutions === 0) return `No setup of ${fmt(a.total)} survives`;
  if (a.solutions === 1) return `1 of ${fmt(a.total)} setups survives`;
  return `${fmt(a.solutions)} of ${fmt(a.total)} setups survive`;
}

export const OVER_LINE = 'too many setups to count';

/** The sentence under `too many setups to count`. */
export const overNote = (cap: number): string => `More than ${fmt(cap)} ways to place the pieces. Take an item or a card away, or fill some floor with wall.`;

export type TargetId = 'empty' | 'some' | 'rate' | 'cards';

export interface VerdictLine {
  id: TargetId;
  ok: boolean;
  /** The name of a target that holds, or the sentence about one that is missed. */
  text: string;
}

export interface Verdict {
  held: number;
  lines: VerdictLine[];
  /** One sentence over the lines: how many targets hold. */
  summary: string;
}

const percent = (solutions: number, total: number): string => `${((100 * solutions) / Math.max(total, 1)).toFixed(1)}%`;

/** The four targets against the numbers: which hold, and for each that does not, a sentence that names the number. */
export function verdictOf(a: Extract<Analysis, { kind: 'counted' }>): Verdict {
  const registry = createRegistry();
  const lines: VerdictLine[] = [];
  lines.push(
    a.empty === 'violated'
      ? { id: 'empty', ok: true, text: 'The empty board loses' }
      : { id: 'empty', ok: false, text: 'With nothing placed she is already safe: the night asks nothing of the player.' },
  );
  lines.push(
    a.solutions >= TARGET.minSolutions
      ? { id: 'some', ok: true, text: `At least ${TARGET.minSolutions} setups survive` }
      : { id: 'some', ok: false, text: a.solutions === 0 ? 'No setup survives: she cannot be saved.' : `Only ${a.solutions} setup survives, it should be at least ${TARGET.minSolutions}.` },
  );
  const rateOk = a.solutions > 0 && a.solutions * 100 < a.total * TARGET.maxPercent;
  lines.push(
    rateOk
      ? { id: 'rate', ok: true, text: `Under ${TARGET.maxPercent}% survive` }
      : {
          id: 'rate',
          ok: false,
          text: a.solutions === 0 ? 'With no setup that survives there is no share to measure.' : `${percent(a.solutions, a.total)} of the setups survive, it should be under ${TARGET.maxPercent}%.`,
        },
  );
  const unused = a.unusedCards;
  if (unused.length === 0) lines.push({ id: 'cards', ok: true, text: 'Every card is used' });
  else {
    const card = unused[0]!;
    const first = isBlankCard(a.level, card) ? 'the blank card' : `\u201c${printRule('ghost', a.level.cards[card]!, registry)}\u201d`;
    const more = unused.length > 1 ? ` and ${unused.length - 1} more ${unused.length === 2 ? 'card' : 'cards'} are` : ' is';
    lines.push({ id: 'cards', ok: false, text: `The card ${first}${more} used by no surviving setup.` });
  }
  const held = lines.filter((l) => l.ok).length;
  return { held, lines, summary: held === lines.length ? 'All four targets hold: this night is tuned.' : `${held} of ${lines.length} targets hold.` };
}
