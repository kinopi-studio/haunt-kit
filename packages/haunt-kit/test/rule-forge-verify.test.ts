import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { verify } from '../../../scripts/verify-levels';
import { INK_LEVELS } from '../../../apps/midnight-ward/src/levels-ink';
import { levelSetups } from '../../../apps/midnight-ward/src/pieces';
import { offeredRules } from '../../../apps/midnight-ward/src/plan';
import { solveLevel } from '../../../apps/midnight-ward/src/solve';

const [NIGHT_5_INK, NIGHT_4_CHALLENGE_INK] = INK_LEVELS as [(typeof INK_LEVELS)[number], (typeof INK_LEVELS)[number]];
const fmt = (n: number): string => n.toLocaleString('en-US');

describe('rule-forge: pnpm verify and the levels with a blank card', () => {
  for (const level of INK_LEVELS) {
    it(`W3.4: pnpm verify prints the two rows of ${level.name} with the solver's numbers`, () => {
      const report = verify({ levels: [], challenges: [], inks: [level], scareCue: [], specLint: false });
      expect(report.failures).toEqual([]);
      const found = solveLevel(level);
      const { setups, minimum } = levelSetups(level);
      expect(report.rows.map((r) => `${r.level} ${r.mode}`)).toEqual([`${level.name} solutions`, `${level.name} fewest pieces`]);
      expect(report.rows[0]!.result).toBe(`${fmt(found.solutions)} of ${fmt(found.total)}`);
      expect(report.rows[1]!.result).toBe(String(minimum));
      expect(report.rows[1]!.detail).toMatch(new RegExp(`^${fmt(setups.length)} surviving setups, \\d+ of ${offeredRules(level)[0]!.length} written lines survive$`));
    });
  }

  it('W3.5: each ink level is solved in under 400 ms and verify stays under 3 seconds (the processor time of this process, so that a busy machine does not fail it), and the command as a whole is S10.3', () => {
    const cpu = (run: () => void): number => {
      const before = process.cpuUsage();
      run();
      const after = process.cpuUsage(before);
      return (after.user + after.system) / 1000;
    };
    for (const level of INK_LEVELS) {
      const times = [0, 1, 2].map(() => cpu(() => void solveLevel(level)));
      expect(Math.min(...times), level.id).toBeLessThan(400);
    }
    // The whole command stays under 3 seconds: S10.3 (test/verify.test.ts) runs `pnpm verify` and measures it, with the two rows of each ink level in it.
    expect(readFileSync(join(import.meta.dirname, 'verify.test.ts'), 'utf8')).toContain("it('S10.3: finishes in under 3 seconds, including start-up'");
  }, 30_000);

  it('W3.4: verify fails for an ink level with no solution, a won empty board, and a blank card that changes nothing', () => {
    const only = (level: typeof NIGHT_5_INK) => verify({ levels: [], challenges: [], inks: [level], scareCue: [], specLint: false }).failures;
    expect(only({ ...NIGHT_5_INK, items: [] })).toContain('Night V in ink has no solution');
    // The girl walled in: no wisp can reach her, so the empty board wins.
    const walled = { ...NIGHT_4_CHALLENGE_INK, rows: NIGHT_4_CHALLENGE_INK.rows.map((r, y) => (y === 1 ? '#..#B#..#' : y === 2 ? '#..###..#' : r)) };
    expect(walled.rows[1]).toBe('#..#B#..#');
    expect(only(walled)).toContain('Night IV challenge in ink: the empty board ends complete, it should lose');
    // Offered lines that all survive, or none: the blank card makes no choice.
    const dull = { ...NIGHT_5_INK, blanks: [{ conds: [{ cond: 'candle_near' }], acts: ['stay'] }] };
    expect(only(dull).join(' ')).toMatch(/written lines survive, it should be some and not all/);
  });
});
