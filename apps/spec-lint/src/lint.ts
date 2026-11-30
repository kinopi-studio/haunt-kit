import { lintRules } from 'haunt-kit';
import { readRequirements } from './read';
import type { Finding, FindingKind, Reading } from './types';
import { createVocabulary } from './vocab';

/** The order kinds are listed in when two findings are about the same line. */
export const KIND_ORDER: readonly FindingKind[] = [
  'shadowed',
  'contradiction',
  'repeated-trigger',
  'empty-trigger',
  'vague-trigger',
  'lowercase-keyword',
  'missing-system',
  'missing-id',
];

export interface Report {
  /** One sentence for the whole run, with the numbers below. */
  summary: string;
  /** Criteria read (they follow an EARS form). */
  criteria: number;
  /** Items with SHALL that follow no EARS form: counted, not judged. */
  skipped: number;
  /** The lines of the skipped items. */
  skippedLines: number[];
  systems: number;
  requirements: number;
  /** Findings by kind, only the kinds that were found. */
  byKind: Partial<Record<FindingKind, number>>;
  /** Sorted by line, then by kind. */
  findings: Finding[];
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Lints a requirements file: reads it, registers its phrases in a kit Registry, lets the kit find the shadowed rules, the contradictions and the
 * repeated triggers, and adds the faults found while reading. Never throws. The same text gives the same report.
 */
export function lintRequirements(text: string): Report {
  return analyse(text).report;
}

/** The same, with what was read as well: the page shows the criteria beside their findings. */
export function analyse(text: string): { reading: Reading; report: Report } {
  const reading = readRequirements(text);
  const vocabulary = createVocabulary(reading.criteria);
  const found: Finding[] = lintRules(vocabulary.rules, vocabulary.registry, vocabulary.semantics).map((f) => ({
    kind: f.kind,
    severity: f.severity,
    line: f.line,
    otherLine: f.otherLine,
    system: f.actor,
    requirement: f.group,
    sentence: f.sentence,
  }));
  const findings = [...found, ...reading.findings].sort(
    (a, b) => a.line - b.line || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.otherLine ?? 0) - (b.otherLine ?? 0),
  );

  const byKind: Report['byKind'] = {};
  for (const f of findings) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
  const criteria = reading.criteria.length;
  const skipped = reading.skipped.length;
  const requirements = new Set([...reading.criteria.map((c) => c.requirement), ...reading.skipped.map((s) => s.requirement)]).size;
  const kinds = KIND_ORDER.filter((k) => byKind[k]).map((k) => `${byKind[k]} ${k}`);
  let summary =
    criteria === 0 && skipped === 0
      ? 'No criteria found: there is nothing to check.'
      : findings.length === 0
        ? `No findings in ${plural(criteria, 'criterion').replace('criterions', 'criteria')}.`
        : `${plural(findings.length, 'finding')} in ${criteria === 1 ? '1 criterion' : `${criteria} criteria`}: ${kinds.join(', ')}.`;
  if (skipped > 0) summary += ` ${plural(skipped, 'item')} with SHALL follow${skipped === 1 ? 's' : ''} no EARS form and ${skipped === 1 ? 'was' : 'were'} not read.`;

  const report: Report = {
    summary,
    criteria,
    skipped,
    skippedLines: reading.skipped.map((s) => s.line),
    systems: new Set(reading.criteria.map((c) => c.system)).size,
    requirements,
    byKind,
    findings,
  };
  return { reading, report };
}
