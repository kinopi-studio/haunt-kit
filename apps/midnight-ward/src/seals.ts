import type { Names } from './content';
import type { NightRun } from './night';
import { piecesOfPlan } from './pieces';

/** The three wax seals a night can earn. */
export const SEAL_IDS = ['survive', 'lean', 'clean'] as const;
export type SealId = (typeof SEAL_IDS)[number];

/** The words on each seal. They are always shown as text beside the wax. */
export const SEAL_LABEL: Record<SealId, string> = { survive: 'Survive', lean: 'Lean', clean: 'Clean spec' };

/** What each seal asks, in one line. */
export const SEAL_RULE: Record<SealId, string> = {
  survive: 'She is still asleep at dawn.',
  lean: 'You used the fewest pieces of any setup that survives.',
  clean: 'Every line you inserted fired at least once.',
};

export interface SealResult {
  earned: boolean;
  /** For a seal not earned: one line that says why. Empty when earned. */
  why: string;
}

export type SealReport = Record<SealId, SealResult>;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The first line a card put into a spec that never ran, in actor order and line order of the last frame. */
function firstDeadCard(run: NightRun): { actor: string; line: number } | null {
  const last = run.recording.frames[run.recording.frames.length - 1]!;
  for (const actor of last.actors) {
    for (let index = 0; index < actor.lines.length; index++) {
      const line = actor.lines[index]!;
      if (line.origin === 'card' && (run.stats.get(line.id)?.fired ?? 0) === 0) return { actor: actor.id, line: index + 1 };
    }
  }
  return null;
}

/**
 * Which seals a night earned, from the run alone and the fewest pieces the solver found for the level.
 * Every number in a reason is read from the run or from that minimum.
 */
export function sealsOf(run: NightRun, minimum: number, names: Names): SealReport {
  const won = run.outcome === 'won';
  const pieces = piecesOfPlan(run.plan);

  const dead = firstDeadCard(run);

  const survive: SealResult = won ? { earned: true, why: '' } : { earned: false, why: `She was caught at bell ${run.bells}.` };
  const lean: SealResult =
    !won ? { earned: false, why: 'The night was lost.' }
    : pieces <= minimum ? { earned: true, why: '' }
    : { earned: false, why: `You used ${plural(pieces, 'piece', 'pieces')}; ${minimum} is possible.` };
  const clean: SealResult =
    !won ? { earned: false, why: 'The night was lost.' }
    : !dead ? { earned: true, why: '' }
    : { earned: false, why: `Your card at line ${dead.line} of ${names.title(dead.actor)} never fired.` };
  return { survive, lean, clean };
}

/** The seals of a report that were earned, in the order of `SEAL_IDS`. */
export const earnedSeals = (report: SealReport): SealId[] => SEAL_IDS.filter((id) => report[id].earned);
