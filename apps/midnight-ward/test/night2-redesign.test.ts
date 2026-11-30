import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HINTS } from '../src/coach';
import { makeNames } from '../src/content';
import { NIGHT_2, NIGHT_3 } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { runNight } from '../src/night';
import { levelSetups, minimumPieces, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, levelActors, placeItem } from '../src/plan';
import { sealsOf } from '../src/seals';
import { solveLevel } from '../src/solve';

const root = join(import.meta.dirname, '../../..');
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};
const column = (level: LevelDef, tile: string): number[] => level.rows.flatMap((row) => [...row].flatMap((c, x) => (c === tile ? [x] : [])));

describe('Night II as the level-designer agent redesigned it (commit 58d01c6)', () => {
  it('G14.1: the bed, the shade and the window share column 5, and the return card is "has struck 5"', () => {
    expect([column(NIGHT_2, 'B'), column(NIGHT_2, 's'), column(NIGHT_2, 'W')]).toEqual([[5], [5], [5]]);
    expect(NIGHT_2.cards[0]).toEqual({ kw: 'WHEN', cond: 'tick_after', act: 'toward_bed', n: 5 });
    // The character rules were not changed by the agent: the girl leaves at the third bell, the shade wakes when she is near.
    expect(NIGHT_2.specText).toContain('WHEN the clock has struck 3, THE girl SHALL walk toward the window.');
    expect(NIGHT_2.specText).toContain('WHEN the girl is near, THE shade SHALL move toward the girl.');
  });

  it('G14.1: the solver counts 10 of 1,599 setups, the fewest pieces are 3, and every surviving setup uses both cards at line 1 of the girl and of the shade', () => {
    const solved = solveLevel(NIGHT_2);
    expect([solved.solutions, solved.total]).toEqual([10, 1599]);
    const { setups, minimum } = levelSetups(NIGHT_2);
    expect([setups.length, minimum]).toEqual([10, 3]);
    expect(minimumPieces(NIGHT_2)).toBe(3);
    for (const setup of setups) {
      expect(setup.cards, JSON.stringify(setup)).toEqual([
        { card: 0, actor: 'girl', at: 0 },
        { card: 1, actor: 'shade', at: 0 },
      ]);
    }
  });

  it('G14.1: the shortcut is gone: the bell by the bed with the bell card at line 1 of the girl (she never leaves) now loses', () => {
    let plan = must(placeItem(NIGHT_2, freshPlan(NIGHT_2), 'bell', 5, 4));
    plan = must(insertCard(NIGHT_2, plan, 1, 'girl', 0));
    const run = runNight(NIGHT_2, plan);
    expect(run.outcome).toBe('lost');
    // She stays in her bed all night; the shade, 3 steps away, wakes at the first bell and comes to her.
    expect(run.recording.frames.every((f) => f.actors.find((a) => a.kind === 'girl')!.pos.y === 5)).toBe(true);
    expect(run.bells).toBeLessThan(4);
  });

  it('G14.1: the coach and the cue of the return card say bell 5, the bell of the card', () => {
    expect(HINTS.night2!.cards.find((c) => c.actor === 'girl')!.text).toContain('from bell 5 she walks back to bed');
    const n = must(NIGHT_2.cards[0]!.n);
    expect(n).toBe(5);
    const source = readFileSync(join(root, 'apps/midnight-ward/src/preview/clips.ts'), 'utf8');
    expect(source).toContain('line running at the fifth bell');
  });

  it('G14.2: Night III has what the tests took from Night II: a minimum of 2 pieces, wins with more, and a win in which a card never fires', () => {
    const { setups, minimum } = levelSetups(NIGHT_3);
    expect(minimum).toBe(2);
    expect(setups.some((s) => s.pieces > minimum)).toBe(true);
    const names = makeNames(levelActors(NIGHT_3));
    const reports = setups.map((s) => sealsOf(runNight(NIGHT_3, planOfSetup(NIGHT_3, s)), minimum, names));
    expect(reports.some((r) => r.clean.earned === false)).toBe(true);
    expect(reports.some((r) => r.lean.earned === false && r.clean.earned)).toBe(true);
    // Night II has none of the three.
    expect(levelSetups(NIGHT_2).setups.every((s) => s.pieces === levelSetups(NIGHT_2).minimum)).toBe(true);
  });

  it('G14.2: the verify table of the README is what pnpm verify prints, line for line', () => {
    const table = (text: string): string[] =>
      text
        .split('\n')
        .filter((line) => /^(midnight-ward|scare-cue)\s/.test(line))
        .map((line) => line.replace(/\s+\d+ ms\s*$/, '').replace(/\s+/g, ' ').trim());
    const printed = table(execFileSync('node', ['scripts/verify.mjs'], { cwd: root, encoding: 'utf8' }));
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    expect(printed.length).toBe(14);
    expect(table(readme)).toEqual(printed);
    // The one place the old count stays is a record of a run on the level before the redesign, and it says so.
    for (const line of readme.split('\n').filter((l) => l.includes('111 of 1,599'))) expect(line).toContain('before the agent redesigned it');
  }, 30000);

  it('G14.3: on Night II every setup that wins has the fewest pieces, so any win earns all three seals', () => {
    const { setups, minimum } = levelSetups(NIGHT_2);
    const names = makeNames(levelActors(NIGHT_2));
    expect(minimum).toBe(3);
    for (const setup of setups) {
      expect(setup.pieces).toBe(minimum);
      const report = sealsOf(runNight(NIGHT_2, planOfSetup(NIGHT_2, setup)), minimum, names);
      expect([report.survive.earned, report.lean.earned, report.clean.earned], JSON.stringify(setup)).toEqual([true, true, true]);
    }
  });

  it('G14.3: the README names the price: on Night II any win earns Lean and Clean spec', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    expect(readme).toContain('on Night II any win earns Lean and Clean spec as well as Survive');
    expect(readme).toContain('level-designer agent to remove a two-piece shortcut');
  });

  it('G14.4: docs/kiro-notes.md has the third finding: the commit, the counts before and after, the tradeoff, and what was not shown', () => {
    const notes = readFileSync(join(root, 'docs/kiro-notes.md'), 'utf8');
    const third = notes.slice(notes.indexOf('### 3. '), notes.indexOf('## The power: `haunt-kit`'));
    expect(third.length).toBeGreaterThan(1500);
    for (const part of ['58d01c6', '111 of 1,599', '10 of 1,599', 'fewest pieces were 2', '| 3 |', 'has struck 6', 'has struck 5', '**The tradeoff.**', 'any win earns Survive, Lean and Clean spec', '**Not shown.**']) {
      expect(third, part).toContain(part);
    }
    // The counts the notes give for the redesign are the solver's.
    expect(levelSetups(NIGHT_2).setups.length).toBe(10);
    expect(solveLevel(NIGHT_2).total).toBe(1599);
    // Every other place in the notes that gives the old count says that it is the level before the redesign.
    for (const line of notes.split('\n').filter((l) => l.includes('111 of 1,599'))) expect(line, line.slice(0, 80)).toMatch(/before|Before|at the time/);
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toContain('`docs/kiro-notes.md`, finding 3');
  });

  it('G14.5: the screenshots of Night II (planning, hint, dawn) and of the level select were retaken on a committed tree, with no problems, after the redesign', () => {
    const dir = join(root, 'docs/screenshots');
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { commit: string; dirty: boolean; problems: number; files: string[] };
    expect([manifest.dirty, manifest.problems]).toEqual([false, 0]);
    // The commit it names exists and comes after the agent's commit.
    // A shallow clone (the CI checkout) does not hold it: there only the format of the hash is checked.
    expect(manifest.commit).toMatch(/^[0-9a-f]{40}$/);
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const has = (object: string): boolean => {
      try {
        return git('cat-file', '-t', object) === 'commit';
      } catch {
        return false;
      }
    };
    const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
    if (!shallow && has(manifest.commit)) {
      expect(git('cat-file', '-t', manifest.commit)).toBe('commit');
      expect(() => git('merge-base', '--is-ancestor', '58d01c6', manifest.commit)).not.toThrow();
    }
    for (const size of ['1920x1080', '1280x720']) {
      for (const name of ['night2-plan', 'night2-hint', 'night2-dawn', 'nights', 'nights-progress']) expect(manifest.files, `${name} ${size}`).toContain(`midnight-ward-${name}-${size}.png`);
    }
    for (const file of manifest.files) expect(existsSync(join(dir, file)), file).toBe(true);
  });
});
