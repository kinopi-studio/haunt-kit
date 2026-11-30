// Lints the requirements.md of every spec in .kiro/specs and writes the part of docs/spec-lint-report.md that comes from the run.
// Loaded by Vite (scripts/verify.mjs, scripts/spec-lint-report.mjs and the tests), like verify-levels.ts. Every number is a count of this run.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintRequirements } from '../apps/spec-lint/src/lint';
import type { Report } from '../apps/spec-lint/src/lint';

export interface SpecRun {
  /** The folder name of the spec. */
  spec: string;
  /** The path of its requirements file, from the repository root. */
  file: string;
  report: Report;
}

const defaultRoot = (): string => fileURLToPath(new URL('..', import.meta.url));

/** Lints `.kiro/specs/<name>/requirements.md` for every spec of the repository, in name order. */
export function lintSpecs(root: string = defaultRoot()): SpecRun[] {
  const dir = join(root, '.kiro/specs');
  return readdirSync(dir)
    .sort()
    .flatMap((spec) => {
      const file = `.kiro/specs/${spec}/requirements.md`;
      try {
        return [{ spec, file, report: lintRequirements(readFileSync(join(root, file), 'utf8')) }];
      } catch {
        return []; // a folder with no requirements.md
      }
    });
}

export interface Totals {
  specs: number;
  criteria: number;
  skipped: number;
  findings: number;
}

export function totals(runs: readonly SpecRun[]): Totals {
  return {
    specs: runs.length,
    criteria: runs.reduce((n, r) => n + r.report.criteria, 0),
    skipped: runs.reduce((n, r) => n + r.report.skipped, 0),
    findings: runs.reduce((n, r) => n + r.report.findings.length, 0),
  };
}

export const START = '<!-- generated:start -->';
export const END = '<!-- generated:end -->';

/** The generated part of the report, markers included. */
export function generatedBlock(runs: readonly SpecRun[]): string {
  const t = totals(runs);
  const out: string[] = [START, '', '## The run', ''];
  out.push(`${t.specs} specs, ${t.criteria} criteria read, ${t.skipped} items with SHALL that follow no EARS form and were not read, ${t.findings} ${t.findings === 1 ? 'finding' : 'findings'}.`, '');
  out.push('| spec | criteria read | not read | findings |', '|---|---:|---:|---:|');
  for (const r of runs) out.push(`| \`${r.spec}\` | ${r.report.criteria} | ${r.report.skipped} | ${r.report.findings.length} |`);
  out.push('', '## Findings', '');
  if (t.findings === 0) out.push('None.', '');
  for (const r of runs) {
    for (const f of r.report.findings) {
      out.push(`- \`${r.spec}:${f.line}\` (${f.severity}, ${f.kind}) ${f.sentence}`);
    }
  }
  if (t.findings > 0) out.push('');
  out.push(END);
  return out.join('\n');
}
