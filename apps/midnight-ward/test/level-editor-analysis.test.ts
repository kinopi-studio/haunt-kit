import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Analyst, OVER_LINE, SETUP_CAP, TARGET, analyse, countLine, overNote, verdictOf } from '../src/analysis';
import type { Analysis } from '../src/analysis';
import { BUILT_IN, addCard, emptyDrawing, drawingOfLevel, paint, setItems } from '../src/drawing';
import type { Drawing, Pen } from '../src/drawing';
import { LEVELS } from '../src/levels';
import { CHALLENGES } from '../src/levels-challenges';
import { cachedLevels, levelSetups, setupBudget } from '../src/pieces';
import { emptyBoard, solveLevel } from '../src/solve';
import { levelOf } from '../src/drawing';

const repo = join(import.meta.dirname, '../../..');
const fmt = (n: number): string => n.toLocaleString('en-US');

const put = (d: Drawing, x: number, y: number, pen: Pen): Drawing => {
  const r = paint(d, x, y, pen);
  if ('refused' in r) throw new Error(r.refused);
  return r.drawing;
};
/** A bed at the top and a wisp at the bottom of a room of 7 rows. */
const small = (): Drawing => put(put(emptyDrawing(7), 4, 1, 'bed'), 4, 5, 'wisp');

type Counted = Extract<Analysis, { kind: 'counted' }>;
const counted = (a: Analysis): Counted => {
  expect(a.kind).toBe('counted');
  return a as Counted;
};

describe('level-editor: the solver beside the room', () => {
  it('E3.2: the count is the one solveLevel returns for the drawn level, in the words `12 of 2,145 setups survive`', () => {
    for (const level of BUILT_IN) {
      const a = counted(analyse(drawingOfLevel(level)!));
      const s = solveLevel(a.level);
      expect([a.solutions, a.total], level.id).toEqual([s.solutions, s.total]);
    }
    const night1 = counted(analyse(drawingOfLevel(LEVELS[1]!)!));
    expect(countLine(night1)).toBe(`${fmt(night1.solutions)} of ${fmt(night1.total)} setups survive`);
    expect(countLine({ ...night1, solutions: 1, total: 29 })).toBe('1 of 29 setups survives');
    expect(countLine({ ...night1, solutions: 0, total: 29 })).toBe('No setup of 29 survives');
    expect(countLine({ ...night1, solutions: 12, total: 2145 })).toBe('12 of 2,145 setups survive');
  }, 30_000);

  it('E3.3: over the cap the setups are counted and the solver is not run, and the panel says `too many setups to count`', () => {
    const before = cachedLevels();
    // Three bells on an open floor with three cards: far more than the cap.
    let d = setItems(setItems(small(), 'bell', 3), 'salt', 0);
    d = addCard(addCard(addCard(d, 0), 1), 2);
    const level = levelOf(d, 'probe');
    const budget = setupBudget(level, SETUP_CAP);
    expect(budget.over).toBe(true);
    expect(budget.count).toBe(SETUP_CAP + 1);
    const a = analyse(d);
    expect(a).toEqual({ kind: 'over', cap: SETUP_CAP });
    expect(cachedLevels()).toBe(before);
    // A small cap turns a small night into an over one, and the same night under a larger cap is counted.
    const night = drawingOfLevel(LEVELS[1]!)!;
    expect(analyse(night, 100).kind).toBe('over');
    expect(analyse(night, 5000).kind).toBe('counted');
    expect(OVER_LINE).toBe('too many setups to count');
    expect(overNote(60000)).toMatch(/More than 60,000/);
    // The budget counts what levelSetups walks: its `full` is the total of solveLevel, and the count is the work of every number of items.
    for (const l of LEVELS) {
      const b = setupBudget(l, 1_000_000);
      expect(b.over).toBe(false);
      expect(b.full, l.id).toBe(solveLevel(l).total);
      expect(b.count, l.id).toBeGreaterThanOrEqual(b.full);
    }
    // The largest night of the game is under the cap.
    expect(setupBudget(CHALLENGES[1]!, SETUP_CAP).over).toBe(false);
  });

  it('E3.4: the fewest pieces are the ones levelSetups gives', () => {
    for (const level of BUILT_IN) {
      const a = counted(analyse(drawingOfLevel(level)!));
      expect(a.minimum, level.id).toBe(levelSetups(level).minimum);
    }
  }, 30_000);

  it('E3.5: each of the four targets holds or is missed in a sentence that names the number', () => {
    const night2 = counted(analyse(drawingOfLevel(LEVELS[2]!)!));
    const good = verdictOf(night2);
    expect(good.lines.map((l) => [l.id, l.ok])).toEqual([['empty', true], ['some', true], ['rate', true], ['cards', true]]);
    expect(good.lines.map((l) => l.text)).toEqual(['The empty board loses', 'At least 2 setups survive', 'Under 15% survive', 'Every card is used']);
    expect(good.held).toBe(4);
    expect(good.summary).toBe('All four targets hold: this night is tuned.');

    // Every target missed, one at a time, with numbers read from a real night.
    const one = verdictOf({ ...night2, solutions: 1, total: 29 });
    expect(one.lines.find((l) => l.id === 'some')).toEqual({ id: 'some', ok: false, text: 'Only 1 setup survives, it should be at least 2.' });
    expect(one.lines.find((l) => l.id === 'rate')!.ok).toBe(true);
    expect(verdictOf({ ...night2, solutions: 0, total: 29 }).lines.find((l) => l.id === 'some')!.text).toBe('No setup survives: she cannot be saved.');
    const easy = verdictOf({ ...night2, solutions: 402, total: 1000 });
    expect(easy.lines.find((l) => l.id === 'rate')).toEqual({ id: 'rate', ok: false, text: '40.2% of the setups survive, it should be under 15%.' });
    // The edge: 15% itself is not under 15%.
    expect(verdictOf({ ...night2, solutions: 150, total: 1000 }).lines.find((l) => l.id === 'rate')!.ok).toBe(false);
    expect(verdictOf({ ...night2, solutions: 149, total: 1000 }).lines.find((l) => l.id === 'rate')!.ok).toBe(true);
    expect(verdictOf({ ...night2, empty: 'complete' }).lines.find((l) => l.id === 'empty')!.ok).toBe(false);
    const unused = verdictOf({ ...night2, unusedCards: [1] });
    expect(unused.lines.find((l) => l.id === 'cards')!.text).toBe('The card \u201cIF the bell is near, THEN THE ghost SHALL stay still.\u201d is used by no surviving setup.');
    expect(verdictOf({ ...night2, unusedCards: [0, 1] }).lines.find((l) => l.id === 'cards')!.text).toMatch(/ and 1 more card are used by no surviving setup\.$/);
    const four = verdictOf({ ...night2, empty: 'complete', solutions: 1, total: 5, unusedCards: [0] });
    expect(four.held).toBe(0);
    expect(four.summary).toBe('0 of 4 targets hold.');
    expect(verdictOf({ ...night2, empty: 'complete' }).summary).toBe('3 of 4 targets hold.');

    // Real nights: every night of the game holds all four but the ones the solver says miss one.
    for (const level of LEVELS) {
      const a = counted(analyse(drawingOfLevel(level)!));
      const v = verdictOf(a);
      expect(v.lines.find((l) => l.id === 'some')!.ok, level.id).toBe(a.solutions >= 2);
      expect(v.lines.find((l) => l.id === 'rate')!.ok, level.id).toBe(a.solutions > 0 && a.solutions / a.total < 0.15);
      expect(v.lines.find((l) => l.id === 'empty')!.ok, level.id).toBe(emptyBoard(a.level) === 'violated');
      expect(v.lines.find((l) => l.id === 'cards')!.ok, level.id).toBe(a.unusedCards.length === 0);
    }
    // The challenge of the Prologue has one surviving setup: one target is missed, and the verdict says which.
    const prologueChallenge = counted(analyse(drawingOfLevel(CHALLENGES[0]!)!));
    expect(prologueChallenge.solutions).toBe(solveLevel(CHALLENGES[0]!).solutions);
    expect(verdictOf(prologueChallenge).lines.find((l) => l.id === 'some')!.text).toBe(`Only ${prologueChallenge.solutions} setup survives, it should be at least 2.`);
    // A wisp shut away behind a wall never reaches her: the empty board survives and every setup survives.
    let shut = put(put(emptyDrawing(7), 2, 1, 'bed'), 7, 5, 'wisp');
    for (const [x, y] of [[6, 5], [7, 4]]) shut = put(shut, x!, y!, 'wall');
    const sealed = counted(analyse(shut));
    expect(sealed.empty).toBe('complete');
    const text = verdictOf(sealed).lines;
    expect(text.find((l) => l.id === 'empty')!.ok).toBe(false);
    expect(text.find((l) => l.id === 'rate')!.text).toBe('100.0% of the setups survive, it should be under 15%.');
  }, 30_000);

  it('E3.6: the targets are the ones pnpm verify and the level-designer agent state: 2 setups at least, under 15%', () => {
    expect(TARGET).toEqual({ minSolutions: 2, maxPercent: 15 });
    const verifySource = readFileSync(join(repo, 'scripts/verify-levels.ts'), 'utf8');
    expect(verifySource).toContain('night2: { maxPercent: 15 }');
    expect(verifySource).toContain('night3: { maxPercent: 15 }');
    expect(verifySource).toMatch(/at least 2 setups survive, fewer than `maxPercent`/);
    const agent = readFileSync(join(repo, '.kiro/agents/level-designer.json'), 'utf8');
    expect(agent).toContain('Fewer than 15% of all setups survive, and at least 2 do');
    expect(agent).toContain('The empty board must lose');
    expect(agent).toContain('Every card is used by at least one surviving setup');
  });

  it('E3.7: a drawing that is not complete says what is missing and runs no solver', () => {
    const before = cachedLevels();
    expect(analyse(emptyDrawing(8))).toEqual({ kind: 'incomplete', need: 'Draw her bed first.' });
    expect(analyse(put(emptyDrawing(8), 3, 3, 'bed'))).toEqual({ kind: 'incomplete', need: 'Add a ghost: a night needs one.' });
    expect(analyse(put(emptyDrawing(8), 3, 3, 'wisp'))).toEqual({ kind: 'incomplete', need: 'Draw her bed first.' });
    expect(cachedLevels()).toBe(before);
  });

  it('E3.8: every night, drawn and analysed, shows the n of m and the fewest pieces that pnpm verify prints', () => {
    // The rows of the verify command, as it prints them: level, mode, result.
    const out = execFileSync(process.execPath, [join(repo, 'scripts/verify.mjs')], { cwd: repo, encoding: 'utf8' });
    const rows = out
      .split('\n')
      .filter((l) => l.startsWith('midnight-ward'))
      .map((l) => l.split(/\s{2,}/));
    for (const level of BUILT_IN) {
      const a = counted(analyse(drawingOfLevel(level)!));
      const solutions = rows.find((r) => r[1] === level.name && r[2] === 'solutions')!;
      const fewest = rows.find((r) => r[1] === level.name && r[2] === 'fewest pieces')!;
      expect(`${fmt(a.solutions)} of ${fmt(a.total)}`, level.id).toBe(solutions[3]);
      expect(String(a.minimum), level.id).toBe(fewest[3]);
    }
  }, 30_000);

  it('E3.9: a drawing at the cap is analysed in under a second, and the cache keeps the level analysed last', () => {
    // The largest drawing under the cap among a few: bells and cards on an open floor.
    let best: { d: Drawing; count: number } | null = null;
    for (const bells of [1, 2, 3]) {
      for (let cards = 0; cards <= 3; cards++) {
        let d = setItems(small(), 'bell', bells);
        for (let i = 0; i < cards; i++) d = addCard(d, i % 3);
        const count = setupBudget(levelOf(d, `probe-${bells}-${cards}`), SETUP_CAP).count;
        if (count <= SETUP_CAP && (!best || count > best.count)) best = { d, count };
      }
    }
    expect(best!.count).toBeGreaterThan(10_000);
    const start = performance.now();
    const a = counted(analyse(best!.d));
    const ms = performance.now() - start;
    expect(ms).toBeLessThan(1000);
    expect(a.total).toBeGreaterThan(0);

    const before = cachedLevels();
    const analyst = new Analyst();
    const first = counted(analyst.run(small()));
    expect(cachedLevels()).toBe(before + 1);
    const second = counted(analyst.run(addCard(small(), 0)));
    expect(second.level.id).not.toBe(first.level.id);
    expect(cachedLevels()).toBe(before + 1);
    // The same drawing again keeps its entry.
    analyst.run(addCard(small(), 0));
    expect(cachedLevels()).toBe(before + 1);
    // An incomplete drawing forgets the last one.
    analyst.run(emptyDrawing(8));
    expect(cachedLevels()).toBe(before);
    analyst.run(small());
    analyst.stop();
    expect(cachedLevels()).toBe(before);
    // `analyse` itself leaves the entries it made for the tests above; they are not the editor's.
  });
});
