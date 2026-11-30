import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lintRequirements } from '../src/lint';
import { readRequirements } from '../src/read';

const fixture = (name: string): string => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
/** `line kind otherLine`, one per finding, in the order the report gives them. */
const table = (name: string): string[] =>
  lintRequirements(fixture(name)).findings.map((f) => `${f.line} ${f.kind}${f.otherLine ? ` ${f.otherLine}` : ''}`);

describe('fixtures with known faults', () => {
  it('L13.1: shadowed.md: the opposite response, the unconditional line above, and the topmost line that shadows it', () => {
    expect(table('shadowed.md')).toEqual([
      '12 shadowed 11', // SHALL NOT open, under the same trigger plus one more
      '15 shadowed 14', // the unconditional log line above says the same
      '22 shadowed 21', // be off, under a lamp that is always on
      '23 shadowed 21', // the topmost one is named, not line 22
    ]);
    const { findings } = lintRequirements(fixture('shadowed.md'));
    expect(findings[0]!.sentence).toBe('Line 12 never takes effect: line 11 is true whenever line 12 is, and says the opposite.');
    expect(findings[1]!.sentence).toBe('Line 15 adds nothing: line 14 always applies and already says the same.');
    // line 13 (close the door, when the alarm is armed) is quiet: its trigger does not imply line 11's, nor the other way round
    expect(findings.map((f) => f.line)).not.toContain(13);
  });

  it('L13.1: contradictions.md: across requirements, one-way and two-way implication, other systems and prohibitions stay quiet', () => {
    expect(table('contradictions.md')).toEqual(['14 contradiction 7', '16 shadowed 15', '19 contradiction 17']);
    const { findings } = lintRequirements(fixture('contradictions.md'));
    expect(findings[0]!.sentence).toBe('Line 14 contradicts line 7: whenever line 14 applies, line 7 applies too, and they say opposite things.');
    expect(findings[2]!.sentence).toBe('Line 19 contradicts line 17: whenever line 17 applies, line 19 applies too, and they say opposite things.');
  });

  it('L13.1: form-faults.md: every form fault, on its own line, and an id missing only where siblings have ids', () => {
    expect(table('form-faults.md')).toEqual([
      '7 lowercase-keyword',
      '8 lowercase-keyword',
      '9 empty-trigger',
      '10 missing-system',
      '11 vague-trigger',
      '13 repeated-trigger 12',
      '21 missing-id',
    ]);
    const report = lintRequirements(fixture('form-faults.md'));
    expect(report.findings.map((f) => f.line)).not.toContain(25);
    expect(report.findings.every((f) => f.severity === 'warning')).toBe(true);
  });

  it('L13.1: clean.md has no finding', () => {
    expect(table('clean.md')).toEqual([]);
    expect(lintRequirements(fixture('clean.md')).summary).toBe('No findings in 6 criteria.');
  });

  it('L13.1: kiro-style.md: WHEN ... THEN the system SHALL ... is read, a WHILE without a comma is counted as not read, and a shadowed line is found', () => {
    const report = lintRequirements(fixture('kiro-style.md'));
    expect(table('kiro-style.md')).toEqual(['16 shadowed 15', '28 shadowed 27']);
    expect(report.criteria).toBe(6);
    expect(report.skippedLines).toEqual([18]);
    expect(report.systems).toBe(1);
    expect(report.requirements).toBe(2);
  });
});

/** A requirement made of independent criteria: each has its own system, trigger and response, so that none implies or conflicts with another. */
const PHRASES = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'];
const criterion = (n: number): string => `- **X${n}** WHEN ${PHRASES[n]} happens, THE unit${n % 2} SHALL do ${PHRASES[(n + 1) % PHRASES.length]}.`;

describe('properties', () => {
  it('L13.2: reordering two independent criteria never creates or removes a contradiction anywhere in the file', () => {
    const contradictions = (text: string): string[] =>
      lintRequirements(text).findings.filter((f) => f.kind === 'contradiction' || f.kind === 'shadowed').map((f) => `${f.kind}:${f.sentence.replace(/\d+/g, '#')}`).sort();
    // The two criteria that move share a requirement with a pair that does contradict, and the file has another requirement that contradicts it.
    const fixed = ['- WHEN the lamp is lit, THE hall SHALL show the sign.', '- WHEN the lamp is lit, THE hall SHALL hide the sign.'];
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 3 }), (i, j, at) => {
        fc.pre(i !== j);
        const body = [...fixed];
        body.splice(at, 0, criterion(i), criterion(j));
        const swapped = [...fixed];
        swapped.splice(at, 0, criterion(j), criterion(i));
        const head = ['### Requirement 1', '#### Acceptance Criteria'];
        const tail = ['### Requirement 2', '- **Y1** WHEN the lamp is lit, THE hall SHALL NOT show the sign.'];
        const a = [...head, ...body, ...tail].join('\n');
        const b = [...head, ...swapped, ...tail].join('\n');
        expect(contradictions(b)).toEqual(contradictions(a));
        expect(contradictions(a).length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });

  it('L13.3: a criterion that an unconditional one above it shadows is not shadowed once it is moved above that one', () => {
    const triggers = fc.constantFrom('the door is open', 'a visitor is near', 'the alarm is armed and the lamp is lit');
    const verbs = fc.constantFrom(['show', 'hide'], ['enable', 'disable'], ['open', 'close'], ['switch on', 'switch off']);
    const objects = fc.constantFrom('the sign', 'the lock', 'the hatch');
    fc.assert(
      fc.property(triggers, verbs, objects, fc.boolean(), (trigger, [one, other], object, same) => {
        const always = `- THE gate SHALL ${one} ${object}.`;
        const conditional = `- WHEN ${trigger}, THE gate SHALL ${same ? one : other} ${object}.`;
        const below = lintRequirements(['### R', always, conditional].join('\n')).findings;
        expect(below.map((f) => `${f.kind}@${f.line}<-${f.otherLine}`)).toEqual(['shadowed@3<-2']);
        const above = lintRequirements(['### R', conditional, always].join('\n')).findings;
        expect(above.filter((f) => f.kind === 'shadowed')).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('L13.4: for any text, linting does not throw, gives equal findings twice, and every line named is a line of the text', () => {
    const piece = fc.constantFrom('WHEN', 'IF', 'WHILE', 'WHERE', 'THE', 'THEN', 'SHALL', 'SHALL NOT', 'shall', 'show', 'hide', 'the menu', 'the user is in', ',', '.', ' and ', ' or ', '`x`', '**R1.1**', '- ', '1. ', '#### Acceptance Criteria', '### R', '\n', ' ');
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 60 }), (pieces) => {
        const text = pieces.join(' ');
        const report = lintRequirements(text);
        expect(lintRequirements(text)).toEqual(report);
        const lines = text.split(/\r\n|\r|\n/).length;
        for (const f of report.findings) {
          expect(f.line).toBeGreaterThanOrEqual(1);
          expect(f.line).toBeLessThanOrEqual(lines);
          if (f.otherLine !== undefined) expect(f.otherLine).toBeLessThanOrEqual(lines);
          expect(f.sentence.startsWith(`Line ${f.line} `)).toBe(true);
        }
        expect(readRequirements(text).criteria.length).toBe(report.criteria);
      }),
      { numRuns: 300 },
    );
  });
});
