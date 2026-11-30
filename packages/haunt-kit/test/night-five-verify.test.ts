import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../../../apps/midnight-ward/src/levels-challenges';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4, NIGHT_5, PROLOGUE } from '../../../apps/midnight-ward/src/levels';
import type { LevelDef } from '../../../apps/midnight-ward/src/levels';
import { levelSetups } from '../../../apps/midnight-ward/src/pieces';
import { solveLevel } from '../../../apps/midnight-ward/src/solve';
import { verify } from '../../../scripts/verify-levels';

describe('pnpm verify and Night V', () => {
  it('N1.8: pnpm verify prints the two rows of Night V, fails when Night V leaves its targets, and keeps the rows of the other levels', () => {
    const report = verify({ levels: LEVELS, inks: [], scareCue: [], specLint: false });
    const rows = report.rows.filter((r) => r.level === 'Night V');
    expect(rows.map((r) => r.mode)).toEqual(['solutions', 'fewest pieces']);
    expect(report.failures).toEqual([]);
    // Targets that Night V does not meet make the run fail, with the numbers of the solver in the message.
    const solved = solveLevel(NIGHT_5);
    const strict = verify({ levels: [NIGHT_5], inks: [], scareCue: [], specLint: false, targets: { night5: { maxPercent: 0.05, fewest: [5, 6] } } });
    const text = strict.failures.join('\n');
    expect(text).toContain(`${solved.solutions} of ${solved.total.toLocaleString('en-US')} setups survive, it should be under 0.05%`);
    expect(text).toContain(`the fewest pieces are ${levelSetups(NIGHT_5).minimum}, it should be 5 or 6`);
    // Without the bell nothing survives: the failure says so, and says that each card is used by no surviving setup.
    const bare: LevelDef = { ...NIGHT_5, id: 'night5-no-bell', items: [] };
    const none = verify({ levels: [bare], inks: [], scareCue: [], specLint: false, targets: { 'night5-no-bell': { maxPercent: 10, fewest: [3, 4] } } });
    expect(none.failures).toContain('Night V has no solution');
    expect(none.failures).toContain('Night V: card 1 is used by no surviving setup');
    // The rows of the earlier levels are those of the solver now.
    for (const level of [PROLOGUE, NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4]) {
      const solved = solveLevel(level);
      const row = report.rows.find((r) => r.level === level.name && r.mode === 'solutions')!;
      expect(row.result).toBe(`${solved.solutions.toLocaleString('en-US')} of ${solved.total.toLocaleString('en-US')}`);
    }
  }, 30_000);

  it('N3.4: pnpm verify prints the two rows of every challenge, and fails for a challenge with no solution, a won empty board or no added difficulty', () => {
    const report = verify({ levels: [], inks: [], scareCue: [], specLint: false });
    expect(report.failures).toEqual([]);
    expect(report.rows.map((r) => `${r.level} ${r.mode}`)).toEqual(CHALLENGES.flatMap((c) => [`${c.name} solutions`, `${c.name} fewest pieces`]));
    expect(CHALLENGES.map((c) => c.name)).toEqual(['Prologue challenge', 'Night I challenge', 'Night II challenge', 'Night III challenge', 'Night IV challenge', 'Night V challenge']);
    const first = CHALLENGES[0]!;
    // The same room with nothing changed is not harder.
    const same: LevelDef = { ...PROLOGUE, id: 'prologue-same', name: 'Prologue same', challenge: { of: 'prologue', title: 'The same room', rule: 'Nothing changes in this room at all.' } };
    expect(verify({ levels: [], challenges: [same], scareCue: [], specLint: false }).failures).toEqual(['Prologue same is not harder than Prologue']);
    // No salt: no solution.
    const bare: LevelDef = { ...first, id: 'prologue-bare', name: 'Prologue bare', items: [] };
    expect(verify({ levels: [], challenges: [bare], scareCue: [], specLint: false }).failures).toEqual(['Prologue bare has no solution']);
    // A wisp that cannot reach her: the empty board wins.
    const safe: LevelDef = { ...first, id: 'prologue-safe', name: 'Prologue safe', rows: ['#########', '#B..#...#', '#...#...#', '#.......#', '#...#..##', '#...#.#w#', '#########'] };
    const out = verify({ levels: [], challenges: [safe], scareCue: [], specLint: false }).failures;
    expect(out).toContain('Prologue safe: the empty board ends complete, it should lose');
    expect(solveLevel(first).solutions).toBeGreaterThanOrEqual(1);
  });
});
