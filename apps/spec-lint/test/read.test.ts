import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readRequirements } from '../src/read';
import type { Criterion } from '../src/types';

const doc = (...lines: string[]): string => lines.join('\n');
const first = (text: string): Criterion => readRequirements(text).criteria[0]!;
const kinds = (text: string): string[] => readRequirements(text).findings.map((f) => `${f.kind}@${f.line}`);

describe('reading a requirements file', () => {
  it('L1.1: list items under Acceptance Criteria, and items that start like a sentence, are criteria; prose, headings and code fences are not', () => {
    const text = doc(
      '# Requirements',
      '',
      '### Requirement 1: Save',
      'The editor SHALL do nothing here, but this is prose and not a list item.',
      '',
      '#### Acceptance Criteria',
      '',
      '1. WHEN the user clicks Save, THEN the editor SHALL save the file.',
      '- THE editor SHALL show a message.',
      '',
      '```',
      '- WHEN x, THE fenced SHALL be ignored.',
      '```',
      '',
      '### Requirement 2: Other',
      '* WHEN the user clicks Open, THE editor SHALL open the file.',
      '+ This item has no sentence form but mentions SHALL not at the start.',
      '- A bullet without the word.',
    );
    const found = readRequirements(text);
    expect(found.criteria.map((c) => [c.line, c.requirement])).toEqual([
      [8, 'Requirement 1: Save'],
      [9, 'Requirement 1: Save'],
      [16, 'Requirement 2: Other'],
    ]);
    expect(found.skipped).toEqual([]);
  });

  it('L1.2: it reads the ubiquitous form, WHEN with and without a comma, IF with THEN, WHILE, WHERE, and several clauses in a row', () => {
    const text = doc(
      '#### Acceptance Criteria',
      '1. THE editor SHALL be fast.',
      '2. WHEN the user clicks Save, THE editor SHALL save the file.',
      '3. WHEN the user clicks Save THEN the editor SHALL save the file.',
      '4. IF the disk is full, THEN THE editor SHALL show an error.',
      '5. IF the disk is full THEN the editor SHALL show an error.',
      '6. WHILE the file is open, THE editor SHALL lock it.',
      '7. WHERE spell check is installed, THE editor SHALL underline typos.',
      '8. WHILE the file is open, WHEN the user clicks Save, THE editor SHALL save it.',
      '9. THE editor SHALL NOT delete the file.',
    );
    const rows = readRequirements(text).criteria.map((c) => [c.line, c.clauses.map((k) => `${k.keyword} ${k.text}`), c.system, c.negated, c.response]);
    expect(rows).toEqual([
      [2, [], 'editor', false, 'be fast'],
      [3, ['WHEN the user clicks Save'], 'editor', false, 'save the file'],
      [4, ['WHEN the user clicks Save'], 'editor', false, 'save the file'],
      [5, ['IF the disk is full'], 'editor', false, 'show an error'],
      [6, ['IF the disk is full'], 'editor', false, 'show an error'],
      [7, ['WHILE the file is open'], 'editor', false, 'lock it'],
      [8, ['WHERE spell check is installed'], 'editor', false, 'underline typos'],
      [9, ['WHILE the file is open', 'WHEN the user clicks Save'], 'editor', false, 'save it'],
      [10, [], 'editor', true, 'delete the file'],
    ]);
  });

  it('L1.3: it gives the id of each form, the requirement, the system without its article, and joins the lines that continue the item', () => {
    const text = doc(
      '### Requirement 4: Boundaries',
      '- **R4.1** WHEN a user logs in,',
      '  THE `auth service` SHALL start a session.',
      '- [R4.2] THE Auth Service SHALL end it.',
      '- R4.3: THE auth service SHALL log it.',
      '- **R4.4:** THE auth service SHALL count it.',
      '- THE auth service SHALL name it.',
    );
    const rows = readRequirements(text).criteria.map((c) => [c.line, c.id, c.system]);
    expect(rows).toEqual([
      [2, 'R4.1', 'auth service'],
      [4, 'R4.2', 'auth service'],
      [5, 'R4.3', 'auth service'],
      [6, 'R4.4', 'auth service'],
      [7, null, 'auth service'],
    ]);
    expect(first(text).response).toBe('start a session');
    expect(first(text).requirement).toBe('Requirement 4: Boundaries');
  });

  it('L1.4: an item under Acceptance Criteria that follows no EARS form is counted as skipped, with its line, and is not a finding', () => {
    const text = doc('#### Acceptance Criteria', '- **A1** EVERY frame the scene SHALL draw a light.', '- **A2** ON the title, the girl SHALL sleep.', '- **A3** THE scene SHALL draw.');
    const found = readRequirements(text);
    expect(found.skipped.map((s) => [s.line, s.id])).toEqual([[2, 'A1'], [3, 'A2']]);
    expect(found.criteria.map((c) => c.line)).toEqual([4]);
    expect(found.findings).toEqual([]);
  });

  it('L1.5: LF and CRLF give equal results, twice in a row, and empty text gives an empty reading', () => {
    const lf = doc('### R', '1. WHEN a, THE x SHALL b.', '2. when a, the x SHALL c.');
    expect(readRequirements(lf.replace(/\n/g, '\r\n'))).toEqual(readRequirements(lf));
    expect(readRequirements(lf)).toEqual(readRequirements(lf));
    expect(readRequirements('')).toEqual({ criteria: [], skipped: [], findings: [] });
  });

  it('L1.5: a property: no text makes the reader throw, and the result is the same twice', () => {
    const piece = fc.constantFrom('WHEN', 'IF', 'WHILE', 'WHERE', 'THE', 'THEN', 'SHALL', 'NOT', 'shall', 'when', ',', '.', '`', '"', '**R1.1**', '- ', '1. ', '#### Acceptance Criteria', '### R', '\n', '\r\n', ' ', 'x', 'the editor', '```');
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 40 }), fc.string(), (pieces, noise) => {
        for (const text of [pieces.join(' '), pieces.join(''), noise, pieces.join('\n') + noise]) {
          expect(readRequirements(text)).toEqual(readRequirements(text));
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('form findings', () => {
  it('L5.1: a WHEN, IF, WHILE or WHERE clause with no words is an empty trigger', () => {
    const found = readRequirements(doc('- WHEN , THE editor SHALL save.', '- IF   , THEN THE editor SHALL warn.', '- WHILE , THE editor SHALL wait.', '- WHILE the file is open, THE editor SHALL wait.'));
    expect(found.findings.map((f) => [f.kind, f.line, f.severity])).toEqual([
      ['empty-trigger', 1, 'warning'],
      ['empty-trigger', 2, 'warning'],
      ['empty-trigger', 3, 'warning'],
    ]);
    expect(found.findings[0]!.sentence).toBe('Line 1 has an empty WHEN clause: say what has to be true before the system acts.');
    expect(found.findings[1]!.sentence).toContain('empty IF clause');
    expect(found.criteria.map((c) => c.clauses.length)).toEqual([0, 0, 0, 1]);
  });

  it('L5.3: SHALL in lower case, or a keyword that starts the item in lower case, is reported with the word named', () => {
    expect(readRequirements('- WHEN a, THE x shall b.').findings[0]!.sentence).toBe(
      'Line 1 writes "shall" in lower case: EARS keywords are written in capitals (SHALL).',
    );
    expect(readRequirements('- when a, THE x SHALL b.').findings[0]!.sentence).toContain('"when" in lower case');
    expect(readRequirements('- when a, the x shall b.').findings[0]!.sentence).toContain('"when" and "shall" in lower case');
    expect(readRequirements('- When a, THE x SHALL b.').findings[0]!.sentence).toContain('"When" without capitals');
    expect(kinds('- THE x SHALL b.\n- WHEN a, THE x SHALL b.')).toEqual([]);
    // The word inside a code span is not a keyword.
    expect(kinds('- WHEN the user types `shall`, THE x SHALL b.')).toEqual([]);
  });

  it('L5.4: a criterion with no system between its clauses and SHALL is reported as missing the system', () => {
    const found = readRequirements(doc('- WHEN a, SHALL save.', '- WHEN a THEN SHALL save.', '- THE SHALL save.', '- WHEN a, THE SHALL save.'));
    expect(found.findings.map((f) => [f.kind, f.line])).toEqual([
      ['missing-system', 1],
      ['missing-system', 2],
      ['missing-system', 3],
      ['missing-system', 4],
    ]);
    expect(found.findings[0]!.sentence).toBe('Line 1 names no system: write THE <system> before SHALL.');
    expect(found.criteria).toEqual([]);
  });

  it('L5.5: a trigger that is only always, at all times or true is vague, and the criterion is still read', () => {
    const found = readRequirements(doc('- WHEN always, THE x SHALL b.', '- WHILE at all times, THE x SHALL b.', '- IF true, THEN THE x SHALL b.', '- WHEN the door is open, THE x SHALL b.'));
    expect(found.findings.map((f) => [f.kind, f.line])).toEqual([['vague-trigger', 1], ['vague-trigger', 2], ['vague-trigger', 3]]);
    expect(found.findings[0]!.sentence).toBe('Line 1 says WHEN always: a trigger that is always true is no trigger, so write the criterion without the clause.');
    expect(found.criteria).toHaveLength(4);
  });
});

describe('ids', () => {
  it('L6.1: a criterion with no id, among siblings with ids, is reported with the ids of its neighbours', () => {
    const text = doc('### Requirement 1', '- **R1.1** THE x SHALL a.', '- THE x SHALL b.', '- **R1.3** THE x SHALL c.', '', '### Requirement 2', '- THE y SHALL d.', '- **R2.2** THE y SHALL e.');
    const found = readRequirements(text).findings.filter((f) => f.kind === 'missing-id');
    expect(found.map((f) => [f.line, f.requirement, f.system])).toEqual([[3, 'Requirement 1', 'x'], [7, 'Requirement 2', 'y']]);
    expect(found[0]!.sentence).toBe('Line 3 has no id, and its neighbours do (R1.1 above, R1.3 below): give it one so that a test can name it.');
    expect(found[1]!.sentence).toContain('(R2.2 below)');
  });

  it('L6.2: a requirement where no criterion has an id has no id finding, whatever its list style', () => {
    expect(kinds(doc('### Requirement 1', '1. WHEN a, THE x SHALL b.', '2. THE x SHALL c.', '- THE x SHALL d.'))).toEqual([]);
  });
});
