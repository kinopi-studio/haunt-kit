import { explain } from 'haunt-kit';
import type { Finding } from 'haunt-kit';
import { propertyText } from './check';
import type { Outcome } from './check';
import { PROPS, registry } from './level';
import type { MonitorFrame } from './monitor/frame';

/** What the page says about a failed check. */
export interface FailureText {
  /** `S2 broke at bell 2.` */
  headline: string;
  /** The violation, the length of the walk, the kit's sentences about the user's rules, and one teaching sentence. */
  sentences: string[];
  /** The property that failed first, and the bell. */
  property: string;
  bell: number;
  /** The line that ran when the rule broke: the one the book strikes out. `null` when no line ran. */
  blamed: { actor: string; lineId: number; index: number } | null;
  /** Added rules the kit found shadowed: true at some bell, but a line above ran first. */
  shadowed: { actor: string; lineId: number; index: number; by: number }[];
  /** The kit's structured findings behind the sentences. */
  findings: Finding[];
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** `the jump-scare`, `the fog machine`, `the exit light`: the name of a prop inside a sentence. */
export function propName(actor: string): string {
  return PROPS.find((p) => p.id === actor)?.name ?? actor;
}

/** One sentence the user can act on: only the first true line of a prop runs. */
export const TEACHING =
  'Only the first true line of a prop runs. To change what a prop does at that moment, put a rule above the line that ran.';

/**
 * The plain-English reason a check failed, from the recording of the shortest failing walk. The numbers
 * are the recording's: the bell, the 1-based line number, the length of the walk. Returns `null` for a safe check.
 */
export function explainOutcome(outcome: Outcome): FailureText | null {
  if (outcome.verdict !== 'unsafe') return null;
  const { recording } = outcome.footage;
  const explanation = explain(recording, registry, { actorName: propName, tickWord: 'bell', originNote: { card: 'your rule' } });
  const violation = explanation.findings.find((f): f is Extract<Finding, { kind: 'violation' }> => f.kind === 'violation');
  if (!violation) throw new Error('internal error: a failing walk has no violation');

  const sentences: string[] = [];
  const who = propName(violation.turnActor);
  const ran = violation.line ? `${who} ran line ${violation.line.index + 1} of its spec, \u201c${violation.line.text}\u201d` : `${who} took its turn.`;
  sentences.push(`Bell ${violation.tick}: ${ran} That broke ${violation.property}: ${propertyText(violation.property)}`);
  sentences.push(`The shortest walk that does it takes ${violation.tick} ${plural(violation.tick, 'bell', 'bells')}.`);

  const shadowed: FailureText['shadowed'] = [];
  explanation.findings.forEach((finding, i) => {
    if (finding.kind !== 'shadowed' && finding.kind !== 'never_true') return;
    if (finding.line.origin !== 'card') return;
    // A rule that was never true on this walk matters when it sits in the prop that broke the rule; elsewhere it is noise.
    if (finding.kind === 'never_true' && finding.actor !== violation.turnActor) return;
    sentences.push(explanation.sentences[i]!);
    if (finding.kind === 'shadowed') shadowed.push({ actor: finding.actor, lineId: finding.line.id, index: finding.line.index, by: finding.by.index });
  });
  sentences.push(TEACHING);

  return {
    headline: `${violation.property} broke at bell ${violation.tick}.`,
    sentences,
    property: violation.property,
    bell: violation.tick,
    blamed: violation.line ? { actor: violation.turnActor, lineId: violation.line.id, index: violation.line.index } : null,
    shadowed,
    findings: explanation.findings,
  };
}

const steps = (n: number): string => (n === 1 ? 'one step away' : `${n} steps away`);

/**
 * The sentence under the monitor for one bell, so that the footage is also words. Every part is read from the
 * frame: the bell, the distance, the state of the props.
 */
export function statusLine(frame: MonitorFrame): string {
  if (frame.mode === 'standby') return 'Standby. Press Check all visitor paths to watch the walks.';
  if (frame.mode === 'searching') return 'Checking every walk a visitor could take through the house.';
  const parts = [`Bell ${frame.bell} of ${frame.horizon}.`];
  if (frame.bell === 0) parts.push('The visitor stands at the entrance.');
  if (frame.trigger) parts.push(`The jump-scare triggered with the visitor ${steps(frame.jumpDistance)}.`);
  if (frame.fogOn) parts.push('The fog is on.');
  if (!frame.lightOn) parts.push('The exit light is off.');
  if (frame.violation) parts.push(`${frame.violation.property} is broken: ${frame.violation.short}.`);
  if (frame.mode === 'clear' && frame.bell === frame.horizon) parts.push('All paths clear. This was one of the walks that were checked.');
  return parts.join(' ');
}
