import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { explainFailureHandler, solveLevelHandler } from '../src/handlers';
import type { ToolResult } from '../src/handlers';

const body = (r: ToolResult): Record<string, any> => JSON.parse(r.content[0]!.text);
const message = (r: ToolResult): string => r.content[0]!.text;

describe('handlers', () => {
  it('T5.1: solve_level of a Midnight Ward level returns a JSON document that starts with the summary', () => {
    const result = solveLevelHandler({ app: 'midnight-ward', level: 'night1' });
    expect(result.isError).toBeUndefined();
    expect(result.content).toHaveLength(1);
    expect(result.content[0]!.type).toBe('text');
    const payload = body(result);
    expect(Object.keys(payload)[0]).toBe('summary');
    expect(payload).toMatchObject({ app: 'midnight-ward', level: 'night1', solutions: 12, total: 2145 });
  });

  it('T5.1: explain_failure returns a JSON document with the sentences', () => {
    const payload = body(explainFailureHandler({ app: 'midnight-ward', level: 'night1' }));
    expect(Object.keys(payload)[0]).toBe('summary');
    expect(payload.outcome).toBe('failed');
    expect(payload.sentences[0]).toContain('Bell 5.');
  });

  it('T5.3: the Scare Cue numbers of the solver spec come through the handler', () => {
    const fixes = [
      { actor: 'exit light', line: 1, rule: 'IF the fog is on, THEN THE exit light SHALL stay on.' },
      { actor: 'jump-scare', line: 1, rule: 'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.' },
    ];
    const safe = body(solveLevelHandler({ app: 'scare-cue', level: 'garage', inserts: fixes }));
    expect([safe.verdict, safe.paths, safe.scarePercent]).toEqual(['safe', 4008562, 92]);
    const unsafe = body(solveLevelHandler({ app: 'scare-cue', level: 'garage' }));
    expect([unsafe.verdict, unsafe.failed]).toEqual(['unsafe', [{ property: 'S2', bell: 2 }, { property: 'S1', bell: 5 }]]);
  });

  it('T2.3: an unknown app is an error that names the valid apps', () => {
    for (const handler of [solveLevelHandler, explainFailureHandler]) {
      const result = handler({ app: 'haunted-house', level: 'night1' });
      expect(result.isError).toBe(true);
      expect(message(result)).toBe('Unknown app "haunted-house". Valid apps: midnight-ward, scare-cue.');
    }
  });

  it('T2.3: an unknown level is an error that names the valid levels of that app', () => {
    for (const handler of [solveLevelHandler, explainFailureHandler]) {
      const result = handler({ app: 'midnight-ward', level: 'night9' });
      expect(result.isError).toBe(true);
      expect(message(result)).toBe('Unknown level "night9" for midnight-ward. Valid levels: prologue, night1, night2, night3, night4, night5, prologue-challenge, night1-challenge, night2-challenge, night3-challenge, night4-challenge, night5-challenge, night5-ink, night4-challenge-ink.');
      expect(message(handler({ app: 'scare-cue', level: 'prologue' }))).toBe('Unknown level "prologue" for scare-cue. Valid levels: garage.');
    }
  });

  it('T2.1: both tools need an app and a level', () => {
    for (const handler of [solveLevelHandler, explainFailureHandler]) {
      expect(message(handler({}))).toMatch(/^Invalid arguments: app: Required; level: Required\.$/);
      expect(handler({ app: 'scare-cue' }).isError).toBe(true);
      expect(handler(undefined).isError).toBe(true);
      expect(handler(null).isError).toBe(true);
      expect(handler('night1').isError).toBe(true);
    }
  });

  it('T2.2: inserts and items with the wrong shape are refused with the path of the problem', () => {
    expect(message(explainFailureHandler({ app: 'midnight-ward', level: 'night1', inserts: [{ actor: 'wisp', line: 0, rule: 'x' }] }))).toMatch(/^Invalid arguments: inserts\.0\.line: /);
    expect(message(explainFailureHandler({ app: 'midnight-ward', level: 'night1', items: [{ type: 'bell', x: 1.5, y: 2 }] }))).toMatch(/^Invalid arguments: items\.0\.x: /);
  });

  it('T2.4: a rule that does not parse is an error with the insert\'s number', () => {
    const result = explainFailureHandler({ app: 'scare-cue', level: 'garage', inserts: [{ actor: 'exit light', line: 1, rule: 'THE exit light SHALL fly.' }] });
    expect(result.isError).toBe(true);
    expect(message(result)).toMatch(/^insert 1: unknown action "fly" \(column \d+\)\.$/);
  });

  it('T2.5: an insert for a missing actor, out of range, or for another actor is an error that says which', () => {
    const rule = 'IF the fog is on, THEN THE exit light SHALL stay on.';
    expect(message(solveLevelHandler({ app: 'scare-cue', level: 'garage', inserts: [{ actor: 'fog', line: 1, rule }] }))).toContain('there is no actor "fog"');
    expect(message(solveLevelHandler({ app: 'scare-cue', level: 'garage', inserts: [{ actor: 'exit light', line: 9, rule }] }))).toContain('out of range');
    expect(message(solveLevelHandler({ app: 'scare-cue', level: 'garage', inserts: [{ actor: 'fog machine', line: 1, rule }] }))).toContain('the sentence is for "exit light"');
  });

  it('T2.6: solve_level refuses inserts for Midnight Ward and items for Scare Cue', () => {
    expect(solveLevelHandler({ app: 'midnight-ward', level: 'night1', inserts: [{ actor: 'wisp', line: 1, rule: 'IF the bell is near, THEN THE wisp SHALL stay still.' }] }).isError).toBe(true);
    expect(explainFailureHandler({ app: 'scare-cue', level: 'garage', items: [{ type: 'bell', x: 1, y: 1 }] }).isError).toBe(true);
  });

  it('T2.7: no arguments make a handler throw', () => {
    const anything = fc.oneof(
      fc.anything(),
      fc.record({ app: fc.oneof(fc.constantFrom('midnight-ward', 'scare-cue'), fc.string()), level: fc.oneof(fc.constantFrom('prologue', 'night1', 'night4', 'garage'), fc.string()) }),
      fc.record(
        {
          app: fc.constantFrom('midnight-ward', 'scare-cue'),
          level: fc.constantFrom('night1', 'garage'),
          inserts: fc.array(fc.record({ actor: fc.string(), line: fc.integer({ min: -3, max: 6 }), rule: fc.string() }), { maxLength: 3 }),
          items: fc.array(fc.record({ type: fc.string(), x: fc.integer({ min: -2, max: 12 }), y: fc.integer({ min: -2, max: 12 }) }), { maxLength: 3 }),
        },
        { requiredKeys: ['app', 'level'] },
      ),
    );
    fc.assert(
      fc.property(anything, (args) => {
        for (const handler of [solveLevelHandler, explainFailureHandler]) {
          const result = handler(args);
          expect(result.content).toHaveLength(1);
          expect(typeof result.content[0]!.text).toBe('string');
          if (!result.isError) expect(() => JSON.parse(result.content[0]!.text)).not.toThrow();
        }
      }),
      { numRuns: 150 },
    );
  });

  it('T3.4: two calls with the same arguments return equal results, and nothing is cached between them', () => {
    const args = { app: 'midnight-ward', level: 'prologue' };
    expect(solveLevelHandler(args)).toEqual(solveLevelHandler(args));
    const explainArgs = { app: 'scare-cue', level: 'garage' };
    expect(explainFailureHandler(explainArgs)).toEqual(explainFailureHandler(explainArgs));
    const first = body(explainFailureHandler({ app: 'scare-cue', level: 'garage', inserts: [{ actor: 'jump-scare', line: 1, rule: 'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.' }] }));
    expect(body(explainFailureHandler(explainArgs)).property).toBe('S2');
    expect(first.property).toBe('S1');
  });
});
