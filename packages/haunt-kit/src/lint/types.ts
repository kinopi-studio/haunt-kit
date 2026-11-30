import type { Rule } from '../grammar/types';

/** One rule of an ordered list, with the place it was read from. */
export interface LintRule {
  /** 1-based line of the source text. Findings name rules by this number. */
  line: number;
  /** The actor whose spec the rule belongs to. Rules of two actors never meet. */
  actor: string;
  /** Rules of one group are one list, read top to bottom in the order given. Rules of two groups are not ordered. */
  group: string;
  /** The registered rule. Its condition's `test` decides, against a witness, whether the rule is true. */
  rule: Rule;
}

/**
 * How two responses relate, as the app's vocabulary says:
 * `negates` (the same thing allowed and forbidden), `excludes` (two things that cannot both be done), `same`.
 */
export type Conflict = 'negates' | 'excludes' | 'same';

export interface LintSemantics {
  /** Compares the actions `a` and `b` (registered action ids). Returns `null` when they have nothing to do with each other. */
  conflict(a: string, b: string): Conflict | null;
}

export type LintKind = 'shadowed' | 'contradiction' | 'repeated-trigger';
export type LintSeverity = 'error' | 'warning';

export interface LintFinding {
  kind: LintKind;
  severity: LintSeverity;
  /** The line the finding is about: the lower one of a pair. */
  line: number;
  /** The line it is measured against: the one above, or the first of a contradicting pair. */
  otherLine: number;
  actor: string;
  group: string;
  /** One plain sentence, in the style of the kit's explanation, that starts with the line number. */
  sentence: string;
}
