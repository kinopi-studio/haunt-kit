import type { LintKind, LintSeverity } from 'haunt-kit';

/** What a finding is about. The first three are found by the kit's `lintRules`, the others while the text is read. */
export type FindingKind = LintKind | 'empty-trigger' | 'vague-trigger' | 'lowercase-keyword' | 'missing-system' | 'missing-id';

export type { LintSeverity as Severity };

export interface Finding {
  kind: FindingKind;
  severity: LintSeverity;
  /** The 1-based line of the source text that the finding is about. */
  line: number;
  /** The other line of a pair (the line above for a shadowed line), when there is one. */
  otherLine?: number;
  /** The system of the criterion, or `''` when it names none. */
  system: string;
  requirement: string;
  /** One plain sentence that starts with the line number. */
  sentence: string;
}

export type ClauseKeyword = 'WHEN' | 'IF' | 'WHILE' | 'WHERE';

export interface Clause {
  keyword: ClauseKeyword;
  /** The words after the keyword, as written, trimmed. */
  text: string;
}

/** One acceptance criterion that follows an EARS form. */
export interface Criterion {
  /** 1-based line where its list item starts. */
  line: number;
  id: string | null;
  requirement: string;
  /** Lower case, with no markup and no leading article. */
  system: string;
  /** Empty for an unconditional criterion. */
  clauses: Clause[];
  /** `SHALL NOT`. */
  negated: boolean;
  /** What comes after SHALL (or SHALL NOT), as written, without its final period. */
  response: string;
  /** The whole item, as written, without the list marker. */
  text: string;
}

/** An item that has SHALL under Acceptance Criteria and does not follow an EARS form. Counted, never a finding. */
export interface Skipped {
  line: number;
  id: string | null;
  requirement: string;
  text: string;
}

export interface Reading {
  criteria: Criterion[];
  skipped: Skipped[];
  /** Faults that show while reading: empty or vague triggers, lower case keywords, no system, no id. */
  findings: Finding[];
}
