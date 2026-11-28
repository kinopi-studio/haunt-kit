import { matchesPreset } from './composer';
import type { ComposerState } from './composer';
import { PRESETS } from './level';
import type { CardDef } from './level';
import { addedCount } from './rules';
import type { Rules } from './rules';

/** The control the coach points at. */
export type CoachTarget =
  | { kind: 'check' }
  | { kind: 'preset'; id: string }
  | { kind: 'insert' }
  | { kind: 'remove'; key: number }
  | { kind: 'copy' };

export interface CoachStep {
  id: string;
  /** Short label above the text. */
  tag: string;
  text: string;
  target: CoachTarget | null;
}

export interface CoachInput {
  /** `start`: no check yet. `searching`: the check is on the monitor. `unsafe` and `safe`: the result on the page. `stale`: the rules changed since the last result. */
  phase: 'start' | 'searching' | 'unsafe' | 'safe' | 'stale';
  /** The property that failed first in the most recent unsafe result, kept when the result is discarded. */
  lastFailed: string | null;
  rules: Rules;
  composer: ComposerState;
  /** An added rule the kit found shadowed in the current unsafe result. */
  shadowedKey: number | null;
}

/** Which preset repairs which safety property: the exit-light fix for S1, the jump-scare fix for S2. */
export const FIX_FOR: Readonly<Record<string, string>> = { S1: 'exit-light-fix', S2: 'jump-scare-fix' };

const WHY: Record<string, string> = {
  S2: 'The jump-scare swung out at a visitor one step away.',
  S1: 'The exit light went dark while the fog was on.',
};

const HOW: Record<string, string> = {
  'jump-scare-fix': 'it tells the prop to stay still when someone is that close',
  'exit-light-fix': 'it keeps the light on whenever there is fog',
};

const step = (id: string, text: string, target: CoachTarget | null, tag = 'Tutorial'): CoachStep => ({ id, tag, text, target });

/** True when the first line of the preset's prop is the preset's rule, added by the user. */
function inPlace(rules: Rules, preset: CardDef): boolean {
  const first = rules.lists[preset.actor]?.[0];
  return first?.t === 'rule' && first.rule.kw === preset.rule.kw && first.rule.cond === preset.rule.cond && first.rule.act === preset.rule.act;
}

/** What the coach says and points at. A function of the state only. */
export function coachStep(input: CoachInput): CoachStep {
  const { phase, lastFailed, rules, composer } = input;

  if (phase === 'searching') return step('wait', 'Checking every walk a guest could take. The footage starts in a moment.', null);
  if (phase === 'safe') {
    return step('safe', 'Safe to open. Both rules hold on every path. Copy the report below for your crew.', { kind: 'copy' }, 'Done');
  }
  if (phase === 'start' || (phase === 'stale' && lastFailed === null && addedCount(rules) === 0)) {
    return step('check', 'Press Check all visitor paths. It tries every walk a guest could take through the garage.', { kind: 'check' });
  }

  if (phase === 'unsafe' && input.shadowedKey !== null) {
    return step(
      'shadow',
      'Your rule is shadowed: a line above it is true first, and only the first true line runs. Take it out with \u00D7, then insert it at line 1.',
      { kind: 'remove', key: input.shadowedKey },
    );
  }

  const preset = lastFailed ? PRESETS.find((p) => p.id === FIX_FOR[lastFailed]) : undefined;
  if (preset && !inPlace(rules, preset) && matchesPreset(composer, preset)) {
    return composer.at === 0
      ? step('insert', 'Press Insert. The rule goes to line 1, where it is read first.', { kind: 'insert' })
      : step('insert-line', 'Set the line to 1, then press Insert. A rule is read from the top, so it must come first.', { kind: 'insert' });
  }
  if (phase === 'stale') return step('again', 'Check again to see what your rule changed.', { kind: 'check' });

  if (preset && !inPlace(rules, preset)) {
    return step(
      `preset-${preset.id}`,
      `${WHY[lastFailed!] ?? 'A safety rule broke.'} Take the preset \u201c${preset.tag}\u201d: ${HOW[preset.id]}. A preset fills the form, and nothing is inserted until you press Insert.`,
      { kind: 'preset', id: preset.id },
    );
  }
  return step('still', 'The check still fails. Read the explanation: the line it names ran first, so a rule has to sit above it.', null);
}
