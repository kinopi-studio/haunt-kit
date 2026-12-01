import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { END, START, generatedBlock, lintSpecs, totals } from '../../../scripts/spec-lint-specs';
import { lintRequirements } from '../src/lint';
import { readRequirements } from '../src/read';

const root = join(import.meta.dirname, '../../..');
const report = readFileSync(join(root, 'docs/spec-lint-report.md'), 'utf8');

describe('the report on the repository\'s own specs', () => {
  const runs = lintSpecs(root);

  it('L12.1: the generated part of docs/spec-lint-report.md is what a run on every requirements.md gives now', () => {
    expect(runs.length).toBeGreaterThanOrEqual(15);
    expect(runs.map((r) => r.spec)).toContain('spec-lint');
    const from = report.indexOf(START);
    const to = report.indexOf(END);
    expect(from, 'the start marker').toBeGreaterThan(-1);
    expect(report.slice(from, to + END.length), 'run node scripts/spec-lint-report.mjs').toBe(generatedBlock(runs));
  });

  it('L12.1: the numbers in the hand-written part (how many items were not read) are the numbers of the run', () => {
    const t = totals(runs);
    expect(report).toContain(`${t.specs} specs, ${t.criteria} criteria read, ${t.skipped} items with SHALL`);
    expect(report).toContain(`**${t.skipped} items were not read.**`);
    expect(report).toContain(`reported 4 findings on the 15 specs`);
  });

  it('L12.2: each finding is named in the judgement by its spec and line, and called real or a false positive, with the reason', () => {
    const judgement = report.slice(report.indexOf('## Judgement'));
    for (const run of runs) {
      for (const f of run.report.findings) {
        const row = judgement.split('\n').find((l) => l.includes(`\`${run.spec}:${f.line}\``));
        expect(row, `${run.spec}:${f.line} is not judged`).toBeDefined();
        expect(row!).toMatch(/\*\*(Real|False positive)/);
      }
    }
    expect(judgement).toContain('No old spec was changed');
  });

  it('L12.2: the old specs were not edited to make the run come out: the 14 that existed before spec-lint have no finding but the one judged, and the file the run read is the file on disk', () => {
    const before = runs.filter((r) => r.spec !== 'spec-lint' && r.spec !== 'night-five' && r.spec !== 'level-editor' && r.spec !== 'rule-forge' && r.spec !== 'object-ui' && r.spec !== 'parchment' && r.spec !== 'parchment-everywhere');
    expect(before).toHaveLength(14);
    expect(before.flatMap((r) => r.report.findings.map((f) => `${r.spec}:${f.line} ${f.kind}`))).toEqual(['scare-cue:69 repeated-trigger']);
    expect(runs.find((r) => r.spec === 'spec-lint')!.report.findings).toEqual([]);
    expect(runs.find((r) => r.spec === 'scare-cue')!.report.findings[0]!.sentence).toBe('Line 69 repeats the trigger of line 67.');
  });
});

describe('false positives of the first run, tightened', () => {
  it('L12.3: keywords named in a list (`WHEN, IF, WHILE or WHERE clause`) are words, not clauses, so they make no empty trigger', () => {
    const text = '- **L5.1** WHEN a WHEN, IF, WHILE or WHERE clause has no words after the keyword, THE linter SHALL report `empty-trigger`.';
    const found = readRequirements(text);
    expect(found.findings).toEqual([]);
    expect(found.criteria[0]!.clauses).toEqual([{ keyword: 'WHEN', text: 'a WHEN, IF, WHILE or WHERE clause has no words after the keyword' }]);
    expect(found.criteria[0]!.system).toBe('linter');
    // The keyword at the start of a criterion is always a clause, even when it is empty.
    expect(readRequirements('- WHEN , THE editor SHALL save.').findings.map((f) => f.kind)).toEqual(['empty-trigger']);
    // And a real second clause after a comma is still a clause.
    expect(readRequirements('- WHILE the file is open, WHEN the user clicks Save, THE editor SHALL save.').criteria[0]!.clauses.map((c) => c.keyword)).toEqual(['WHILE', 'WHEN']);
  });

  it('L12.3: a bare SHALL where the system should be is still reported, because it is the fault itself', () => {
    expect(lintRequirements('- WHEN SHALL is written in lower case, THE linter SHALL report it.').findings.map((f) => f.kind)).toContain('missing-system');
  });

  it('L12.3: a parenthetical remark in the subject does not stop a criterion from being read', () => {
    const text = '- **A1** THE text on the canvas (the `I`, `II` and `girl` labels, and the `L1` chips) SHALL be drawn after the post layer.';
    const found = readRequirements(text);
    expect(found.skipped).toEqual([]);
    expect(found.criteria.map((c) => c.system)).toEqual(['text on canvas']);
  });

  it('L12.3: THEN <system> SHALL is read when THE is left out, and a criterion with no THEN or comma before the system is still skipped, not guessed', () => {
    expect(readRequirements('- IF the browser has no Web Audio, THEN every sound function SHALL do nothing.').criteria.map((c) => c.system)).toEqual(['every sound function']);
    expect(readRequirements('- IF the disk is full THEN `createWorld` SHALL throw.').criteria.map((c) => c.system)).toEqual(['createworld']);
    const guessed = readRequirements('#### Acceptance Criteria\n- WHILE the account is locked the system SHALL reject every login');
    expect(guessed.criteria).toEqual([]);
    expect(guessed.skipped).toHaveLength(1);
  });
});
