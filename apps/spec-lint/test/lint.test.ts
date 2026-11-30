import { describe, expect, it } from 'vitest';
import { lintRequirements } from '../src/lint';

const doc = (...lines: string[]): string => lines.join('\n');
const short = (text: string): string[] => lintRequirements(text).findings.map((f) => `${f.kind}@${f.line}${f.otherLine ? `<-${f.otherLine}` : ''}`);

describe('shadowed criteria', () => {
  it('L3.1: a criterion whose trigger implies an earlier one in the same requirement and says the opposite is shadowed, with the sentence of the design', () => {
    const text = doc(
      '### Requirement 1: Menu',
      '- **R1.1** WHEN the user is logged in, THE app SHALL show the menu.',
      '- **R1.2** WHEN the user is logged in and has no profile, THE app SHALL hide the menu.',
    );
    const [finding, ...rest] = lintRequirements(text).findings;
    expect(rest).toEqual([]);
    expect(finding).toEqual({
      kind: 'shadowed',
      severity: 'error',
      line: 3,
      otherLine: 2,
      system: 'app',
      requirement: 'Requirement 1: Menu',
      sentence: 'Line 3 never takes effect: line 2 is true whenever line 3 is, and says the opposite.',
    });
  });

  it('L3.1: SHALL against SHALL NOT of the same words shadows too, and a WHILE state above an event that happens inside it', () => {
    expect(short(doc('### R', '- WHEN the door opens, THE alarm SHALL ring.', '- WHEN the door opens, THE alarm SHALL NOT ring.'))).toEqual(['shadowed@3<-2']);
    expect(
      short(doc('### R', '- WHILE the door is open, THE lamp SHALL be on.', '- WHEN the door is open and the user presses stop, THE lamp SHALL be off.')),
    ).toEqual(['shadowed@3<-2']);
  });

  it('L3.2: an unconditional criterion above a conditional one with the same response says that the conditional one adds nothing', () => {
    const text = doc('### R', '- THE app SHALL show the menu.', '- WHEN the user is logged in, THE app SHALL show the menu.');
    const [finding] = lintRequirements(text).findings;
    expect(finding!.kind).toBe('shadowed');
    expect(finding!.sentence).toBe('Line 3 adds nothing: line 2 always applies and already says the same.');
    // an unconditional criterion with a different, compatible response does not do it
    expect(short(doc('### R', '- THE app SHALL show the menu.', '- WHEN the user is logged in, THE app SHALL play a sound.'))).toEqual([]);
  });

  it('L3.4: the more specific criterion above the more general one is not shadowed', () => {
    const found = short(doc('### R', '- WHEN the user is logged in and has no profile, THE app SHALL hide the menu.', '- WHEN the user is logged in, THE app SHALL show the menu.'));
    expect(found.filter((f) => f.startsWith('shadowed'))).toEqual([]);
    expect(found).toEqual(['contradiction@3<-2']);
  });

  it('L3.5: a criterion is not shadowed by one in another requirement or for another system', () => {
    const otherRequirement = doc('### R1', '- WHEN a user logs in, THE app SHALL show the menu.', '### R2', '- WHEN a user logs in, THE app SHALL hide the menu.');
    expect(short(otherRequirement)).toEqual(['contradiction@4<-2']);
    expect(short(doc('### R', '- WHEN a user logs in, THE app SHALL show the menu.', '- WHEN a user logs in, THE server SHALL hide the menu.'))).toEqual([]);
  });
});

describe('contradictions', () => {
  it('L4.1: criteria for one system in different requirements, one trigger implying the other, with opposite responses, contradict, whatever their order', () => {
    const text = doc('### R1', '- **A1** WHEN the disk is full, THE editor SHALL enable autosave.', '### R2', '- **B1** WHEN the disk is full and the file is large, THE editor SHALL disable autosave.');
    const [finding] = lintRequirements(text).findings;
    expect(finding).toMatchObject({ kind: 'contradiction', severity: 'error', line: 4, otherLine: 2, system: 'editor' });
    expect(finding!.sentence).toBe('Line 4 contradicts line 2: whenever line 4 applies, line 2 applies too, and they say opposite things.');
  });

  it('L4.1: when both triggers imply each other the sentence says that the two apply under the same trigger', () => {
    const text = doc('### R1', '- WHEN the disk is full, THE editor SHALL show a warning.', '### R2', '- WHEN the disk is full, THE editor SHALL NOT show a warning.');
    expect(lintRequirements(text).findings[0]!.sentence).toBe('Line 4 contradicts line 2: the two apply under the same trigger, and they say opposite things.');
  });

  it('L4.1: two unconditional criteria that say the opposite of each other contradict when they are in different requirements', () => {
    expect(short(doc('### R1', '- THE build SHALL type-check the package.', '### R2', '- THE build SHALL NOT type-check the package.'))).toEqual(['contradiction@4<-2']);
  });

  it('L4.2: a pair that is reported as shadowed is not reported again as a contradiction', () => {
    const text = doc('### R', '- WHEN a user logs in, THE app SHALL show the menu.', '- WHEN a user logs in, THE app SHALL hide the menu.');
    expect(short(text)).toEqual(['shadowed@3<-2']);
  });

  it('L4.3: triggers that do not imply each other never contradict, and neither do two prohibitions or two unrelated responses', () => {
    expect(short(doc('### R1', '- WHEN the user clicks Open, THE dialog SHALL open.', '### R2', '- WHEN the user clicks Close, THE dialog SHALL close.'))).toEqual([]);
    expect(short(doc('### R1', '- THE app SHALL NOT show the menu.', '### R2', '- THE app SHALL NOT hide the menu.'))).toEqual([]);
    expect(short(doc('### R1', '- THE app SHALL NOT show the menu.', '### R2', '- THE app SHALL hide the menu.'))).toEqual([]);
    expect(short(doc('### R1', '- WHEN the door is open or the window is open, THE alarm SHALL ring.', '### R2', '- WHEN the door is open, THE alarm SHALL NOT ring.'))).toEqual([]);
  });
});

describe('findings and the report', () => {
  const text = doc(
    '# Requirements Document',
    '',
    '### Requirement 1: Menu',
    '#### Acceptance Criteria',
    '- **R1.1** WHEN the user is logged in, THE app SHALL show the menu.',
    '- **R1.2** WHEN the user is logged in, THE app SHALL hide the menu.',
    '- THE app shall be fast.',
    '- **R1.4** EVERY frame the app SHALL draw.',
    '',
    '### Requirement 2: Other',
    '#### Acceptance Criteria',
    '- **R2.1** WHEN the user is logged in, THE app SHALL NOT show the menu.',
  );

  it('L7.1: every finding has a kind, a severity, a line, the system, the requirement and a sentence that starts with its line number', () => {
    const { findings } = lintRequirements(text);
    expect(findings).toHaveLength(4);
    for (const f of findings) {
      expect(['error', 'warning']).toContain(f.severity);
      expect(f.severity).toBe(f.kind === 'shadowed' || f.kind === 'contradiction' ? 'error' : 'warning');
      expect(f.sentence.startsWith(`Line ${f.line} `)).toBe(true);
      expect(f.requirement.length).toBeGreaterThan(0);
      if (f.kind === 'shadowed' || f.kind === 'contradiction' || f.kind === 'repeated-trigger') expect(f.otherLine).toBeLessThan(f.line);
    }
  });

  it('L7.2: findings are sorted by line and then by kind, and the same text gives the same findings', () => {
    const { findings } = lintRequirements(text);
    expect(findings.map((f) => `${f.line} ${f.kind}`)).toEqual(['6 shadowed', '7 lowercase-keyword', '7 missing-id', '12 contradiction']);
    expect(lintRequirements(text)).toEqual(lintRequirements(text));
    const shuffled = lintRequirements(text).findings.map((f) => f.line);
    expect(shuffled).toEqual([...shuffled].sort((a, b) => a - b));
  });

  it('L7.3: the report carries the numbers of the run, by kind, and a summary sentence', () => {
    const report = lintRequirements(text);
    expect(report).toMatchObject({ criteria: 4, skipped: 1, skippedLines: [8], systems: 1, requirements: 2 });
    expect(report.byKind).toEqual({ shadowed: 1, contradiction: 1, 'lowercase-keyword': 1, 'missing-id': 1 });
    expect(report.summary).toBe('4 findings in 4 criteria: 1 shadowed, 1 contradiction, 1 lowercase-keyword, 1 missing-id. 1 item with SHALL follows no EARS form and was not read.');
    expect(report.findings).toHaveLength(4);
  });

  it('L7.3: a text with no findings says so, and so does an empty text', () => {
    expect(lintRequirements('### R\n- **R1** WHEN a user logs in, THE app SHALL show the menu.\n- **R2** THE app SHALL be fast.').summary).toBe('No findings in 2 criteria.');
    expect(lintRequirements('').summary).toBe('No criteria found: there is nothing to check.');
    expect(lintRequirements('### R\n- **R1** THE app SHALL be fast.').summary).toBe('No findings in 1 criterion.');
  });
});
