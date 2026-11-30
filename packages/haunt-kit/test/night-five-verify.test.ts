import { describe, expect, it } from 'vitest';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, NIGHT_5, PROLOGUE } from '../../../apps/midnight-ward/src/levels';
import type { LevelDef } from '../../../apps/midnight-ward/src/levels';
import { levelSetups } from '../../../apps/midnight-ward/src/pieces';
import { solveLevel } from '../../../apps/midnight-ward/src/solve';
import { verify } from '../../../scripts/verify-levels';

describe('pnpm verify and Night V', () => {
  it('N1.8: pnpm verify prints the two rows of Night V, fails when Night V leaves its targets, and keeps the rows of the other levels', () => {
    const report = verify({ levels: LEVELS, scareCue: [], specLint: false });
    const rows = report.rows.filter((r) => r.level === 'Night V');
    expect(rows.map((r) => r.mode)).toEqual(['solutions', 'fewest pieces']);
    expect(report.failures).toEqual([]);
    // Targets that Night V does not meet make the run fail, with the numbers of the solver in the message.
    const solved = solveLevel(NIGHT_5);
    const strict = verify({ levels: [NIGHT_5], scareCue: [], specLint: false, targets: { night5: { maxPercent: 0.05, fewest: [5, 6] } } });
    const text = strict.failures.join('\n');
    expect(text).toContain(`${solved.solutions} of ${solved.total.toLocaleString('en-US')} setups survive, it should be under 0.05%`);
    expect(text).toContain(`the fewest pieces are ${levelSetups(NIGHT_5).minimum}, it should be 5 or 6`);
    // Without the bell nothing survives: the failure says so, and says that each card is used by no surviving setup.
    const bare: LevelDef = { ...NIGHT_5, id: 'night5-no-bell', items: [] };
    const none = verify({ levels: [bare], scareCue: [], specLint: false, targets: { 'night5-no-bell': { maxPercent: 10, fewest: [3, 4] } } });
    expect(none.failures).toContain('Night V has no solution');
    expect(none.failures).toContain('Night V: card 1 is used by no surviving setup');
    // The rows of the earlier levels are those of the solver now.
    for (const level of [PROLOGUE, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4]) {
      const solved = solveLevel(level);
      const row = report.rows.find((r) => r.level === level.name && r.mode === 'solutions')!;
      expect(row.result).toBe(`${solved.solutions.toLocaleString('en-US')} of ${solved.total.toLocaleString('en-US')}`);
    }
  });
});
