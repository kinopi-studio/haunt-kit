// Runs the solver on every level of both apps. Loaded by scripts/verify.mjs through Vite, which reads the
// TypeScript sources and the ?raw spec files exactly as the apps do. Every number in the report is a value
// the solver returned in this run. Nothing here is typed in from the prototype.
import { LEVELS } from '../apps/midnight-ward/src/levels';
import type { LevelDef } from '../apps/midnight-ward/src/levels';
import { CHALLENGES, baseOf } from '../apps/midnight-ward/src/levels-challenges';
import { INK_LEVELS } from '../apps/midnight-ward/src/levels-ink';
import { offeredRules } from '../apps/midnight-ward/src/plan';
import { forgetSetups, levelSetups, setupBudget } from '../apps/midnight-ward/src/pieces';
import { emptyBoard, isHarder } from '../apps/midnight-ward/src/solve';
import type { Standing } from '../apps/midnight-ward/src/solve';
import { CARDS, checkScareCue } from '../apps/scare-cue/src/level';
import type { CardInsert } from '../apps/scare-cue/src/level';
import { lintSpecs, totals } from './spec-lint-specs';

export interface Row {
  app: string;
  level: string;
  mode: string;
  result: string;
  detail: string;
  ms: number;
}

export interface Report {
  rows: Row[];
  /** Expectations that did not hold. Empty when verify passes. */
  failures: string[];
}

/** What a tuned level must show: at least 2 setups survive, fewer than `maxPercent` of all setups do, every card is used, and the fewest pieces lie in `fewest`. */
export interface Target {
  maxPercent: number;
  fewest?: [number, number];
}

/**
 * Nights II and III are tuned (G2.6): fewer than 15% of the setups survive. Night V is the last night and is held to a stricter
 * target (N1.3 to N1.5): under 10% survive and the fewest pieces are 3 or 4.
 */
export const TARGETS: Record<string, Target> = { night2: { maxPercent: 15 }, night3: { maxPercent: 15 }, night5: { maxPercent: 10, fewest: [3, 4] } };

const fmt = (n: number): string => n.toLocaleString('en-US');

function timed<T>(run: () => T): { value: T; ms: number } {
  const start = performance.now();
  const value = run();
  return { value, ms: performance.now() - start };
}

/** One Scare Cue check: cards to insert and the verdict that is expected. */
export interface ScareCueCheck {
  level: string;
  inserts: CardInsert[];
  expect: 'safe' | 'unsafe';
}

export interface VerifyOptions {
  /** Midnight Ward levels to check. Default: every level of the app. */
  levels?: readonly LevelDef[];
  /** Scare Cue checks. Default: the default rules (must be unsafe) and both fixes at line 1 (must be safe). */
  scareCue?: ScareCueCheck[];
  /** Midnight Ward challenges to check. Default: every challenge of the app. */
  challenges?: readonly LevelDef[];
  /** Midnight Ward levels with a blank card to check. Default: every level of `levels-ink.ts`. */
  inks?: readonly LevelDef[];
  /** The targets of the tuned levels, by level id. Default: `TARGETS`. */
  targets?: Record<string, Target>;
  /** The spec-lint row: the findings of the linter on this repository's specs. Default: true. It is a count, never a failure. */
  specLint?: boolean;
}

export function verify(options: VerifyOptions = {}): Report {
  const targets = options.targets ?? TARGETS;
  // Each level is searched once per run. `levelSetups` lists every surviving setup for every number of items; the ones with every item placed are what
  // `solveLevel` counts (a test compares the two for every level), and `setupBudget` counts all the setups without running the engine. So the search that
  // gives the fewest pieces gives the count too, and a challenge is compared with its night without searching either again.
  const solved = new Map<LevelDef, { solutions: number; total: number }>();
  const solve = (level: LevelDef): { solutions: number; total: number } => {
    let found = solved.get(level);
    if (!found) {
      // The cache of `levelSetups` is by level id, and a check may hand over a variant of a level under its id: it is searched afresh.
      forgetSetups(level.id);
      const { setups } = levelSetups(level);
      solved.set(level, (found = { solutions: setups.filter((s) => s.items.length === level.items.length).length, total: setupBudget(level, Infinity).full }));
    }
    return found;
  };
  const standingOf = (level: LevelDef): Standing => ({ solutions: solve(level).solutions, total: solve(level).total, minimum: levelSetups(level).minimum });
  const rows: Row[] = [];
  const failures: string[] = [];

  for (const level of options.levels ?? LEVELS) {
    const { value: found, ms } = timed(() => solve(level));
    const empty = emptyBoard(level);
    rows.push({
      app: 'midnight-ward',
      level: level.name,
      mode: 'solutions',
      result: `${fmt(found.solutions)} of ${fmt(found.total)}`,
      detail: `empty board: ${empty}`,
      ms,
    });
    if (found.solutions === 0) failures.push(`${level.name} has no solution`);
    const target = targets[level.id];
    if (target && found.solutions > 0) {
      if (found.solutions < 2) failures.push(`${level.name} has ${found.solutions} solution, it needs at least 2`);
      const limit = target.maxPercent;
      if (found.solutions * 100 >= found.total * limit) {
        failures.push(`${level.name}: ${fmt(found.solutions)} of ${fmt(found.total)} setups survive, it should be under ${limit}%`);
      }
    }
    if (empty !== 'violated') failures.push(`${level.name}: the empty board ends ${empty}, it should lose`);
  }

  // The fewest pieces (items plus cards) of any surviving setup, with every number of items from none up to the level's list.
  for (const level of options.levels ?? LEVELS) {
    const { value: found, ms } = timed(() => levelSetups(level));
    rows.push({
      app: 'midnight-ward',
      level: level.name,
      mode: 'fewest pieces',
      result: String(found.minimum),
      detail: `${fmt(found.setups.length)} surviving setups, with every number of items`,
      ms,
    });
    const between = targets[level.id]?.fewest;
    if (between && (found.minimum < between[0] || found.minimum > between[1])) {
      failures.push(`${level.name}: the fewest pieces are ${found.minimum}, it should be ${between[0]} or ${between[1]}`);
    }
    if (targets[level.id]) {
      level.cards.forEach((_, card) => {
        if (!found.setups.some((s) => s.cards.some((c) => c.card === card))) failures.push(`${level.name}: card ${card + 1} is used by no surviving setup`);
      });
    }
  }

  // The challenges (N3.3, N3.4): a solution, an empty board that loses, and harder than the night they vary.
  for (const level of options.challenges ?? CHALLENGES) {
    const base = baseOf(level);
    const { value: found, ms } = timed(() => solve(level));
    const empty = emptyBoard(level);
    rows.push({ app: 'midnight-ward', level: level.name, mode: 'solutions', result: `${fmt(found.solutions)} of ${fmt(found.total)}`, detail: `empty board: ${empty}`, ms });
    if (found.solutions === 0) failures.push(`${level.name} has no solution`);
    if (empty !== 'violated') failures.push(`${level.name}: the empty board ends ${empty}, it should lose`);
    const { value: setups, ms: setupMs } = timed(() => levelSetups(level));
    rows.push({ app: 'midnight-ward', level: level.name, mode: 'fewest pieces', result: String(setups.minimum), detail: `${fmt(setups.setups.length)} surviving setups, with every number of items`, ms: setupMs });
    if (!base) failures.push(`${level.name} names no night it varies`);
    else if (found.solutions > 0 && !isHarder(standingOf(base), standingOf(level))) failures.push(`${level.name} is not harder than ${base.name}`);
  }

  // The levels with a blank card (rule-forge W3.4): the solver enumerates every rule the blank card may hold. A solution, an empty board that
  // loses, and a blank card that matters: some written line is used by a surviving setup, and some offered line is not.
  for (const level of options.inks ?? INK_LEVELS) {
    const { value: found, ms } = timed(() => solve(level));
    const empty = emptyBoard(level);
    rows.push({ app: 'midnight-ward', level: level.name, mode: 'solutions', result: `${fmt(found.solutions)} of ${fmt(found.total)}`, detail: `empty board: ${empty}`, ms });
    if (found.solutions === 0) failures.push(`${level.name} has no solution`);
    if (empty !== 'violated') failures.push(`${level.name}: the empty board ends ${empty}, it should lose`);
    const { value: setups, ms: setupMs } = timed(() => levelSetups(level));
    const written = new Set(setups.setups.flatMap((s) => s.cards.flatMap((c) => (c.rule ? [`${c.rule.cond}:${c.rule.n ?? ''}:${c.rule.act}`] : []))));
    const offered = offeredRules(level).flat().length;
    rows.push({
      app: 'midnight-ward',
      level: level.name,
      mode: 'fewest pieces',
      result: String(setups.minimum),
      detail: `${fmt(setups.setups.length)} surviving setups, ${written.size} of ${offered} written lines survive`,
      ms: setupMs,
    });
    if (found.solutions > 0 && (written.size === 0 || written.size >= offered)) failures.push(`${level.name}: ${written.size} of ${offered} written lines survive, it should be some and not all`);
  }

  const fixes: CardInsert[] = CARDS.flatMap((card, index) => (card.role === 'fix' ? [{ card: index, at: 0 }] : []));
  const checks: ScareCueCheck[] = options.scareCue ?? [
    { level: 'Default rules', inserts: [], expect: 'unsafe' },
    { level: 'Both fixes at line 1', inserts: fixes, expect: 'safe' },
  ];
  for (const check of checks) {
    const { value: result, ms } = timed(() => checkScareCue(check.inserts));
    const detail =
      result.verdict === 'safe'
        ? `${fmt(result.paths)} paths, ${Math.round((100 * result.goalPaths) / result.paths)}% still scared, ${fmt(result.states)} states`
        : result.counterexamples.map((c) => `${c.property} at bell ${c.tick}`).join(', ');
    rows.push({ app: 'scare-cue', level: check.level, mode: 'counterexample', result: result.verdict, detail, ms });
    if (result.verdict !== check.expect) failures.push(`Scare Cue "${check.level}" is ${result.verdict}, it should be ${check.expect}`);
  }

  // The linter on this repository's own requirements files. The number of findings is information: the old specs are not edited by hand,
  // and docs/spec-lint-report.md judges each finding.
  if (options.specLint !== false) {
    const { value: runs, ms } = timed(() => lintSpecs());
    const t = totals(runs);
    rows.push({
      app: 'spec-lint',
      level: '.kiro/specs',
      mode: 'findings',
      result: String(t.findings),
      detail: `${fmt(t.criteria)} criteria read in ${t.specs} specs, ${fmt(t.skipped)} items not read`,
      ms,
    });
  }

  return { rows, failures };
}

export function renderTable(rows: Row[]): string {
  const head = ['app', 'level', 'mode', 'result', 'detail', 'time'];
  const body = rows.map((r) => [r.app, r.level, r.mode, r.result, r.detail, `${r.ms.toFixed(0)} ms`]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i]!.length)));
  const line = (cells: string[]): string => cells.map((c, i) => c.padEnd(widths[i]!)).join('  ').trimEnd();
  return [line(head), line(widths.map((w) => '-'.repeat(w))), ...body.map(line)].join('\n');
}
