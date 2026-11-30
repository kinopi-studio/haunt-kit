import { bookModel, bookState, explain, printRule } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { makeNames } from '../src/content';
import { closestSetup, hintFor } from '../src/hint';
import { PROLOGUE } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { INK_LEVELS } from '../src/levels-ink';
import { runNight } from '../src/night';
import { levelSetups, minimumPieces, planOfSetup } from '../src/pieces';
import { cardRule, freshPlan, insertCard, isBlankCard, levelActors, offeredRules, placeItem, removeCard, writeCard } from '../src/plan';
import type { Plan } from '../src/plan';
import { sealsOf } from '../src/seals';
import { bookViewOf } from '../src/screens/book-view';
import { createRegistry } from '../src/vocab';
import { lossText } from '../src/wording';

const registry = createRegistry();
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};

// The Prologue with one blank card: the salt that saves her, and a line to write that need not matter.
const WRITTEN: LevelDef = {
  ...PROLOGUE,
  id: 'prologue-written',
  name: 'Prologue written',
  blanks: [{ conds: [{ cond: 'bell_near' }, { cond: 'girl_near' }], acts: ['stay', 'toward_girl'] }],
};
const [NIGHT_5_INK, NIGHT_4_CHALLENGE_INK] = INK_LEVELS as [LevelDef, LevelDef];
const ruleOf = (level: LevelDef, cond: string, act: string): ReturnType<typeof cardRule> =>
  must(offeredRules(level)[0]!.find((r) => r.cond === cond && r.act === act));

/** The winning salt of the Prologue, and the blank card written and put at line `at` of the wisp. */
function withWritten(cond: string, act: string, at: number): Plan {
  const salt = levelSetups(PROLOGUE).setups[0]!.items[0]!;
  let plan = must(placeItem(WRITTEN, freshPlan(WRITTEN), 'salt', salt.x, salt.y));
  plan = must(writeCard(WRITTEN, plan, 0, ruleOf(WRITTEN, cond, act)));
  return must(insertCard(WRITTEN, plan, 0, 'wisp', at));
}

describe('rule-forge: a written line is read like a printed card', () => {
  it('W4.6: a written line that never fires gives the never-fired sentence and the ash mark, and costs the Clean spec seal', () => {
    const run = runNight(WRITTEN, withWritten('bell_near', 'stay', 0));
    expect(run.outcome).toBe('won');
    const names = makeNames(levelActors(WRITTEN));
    const found = explain(run.recording, registry, { actorName: names.name, tickWord: 'bell', originNote: { card: 'your card' } });
    const never = found.findings.find((f) => f.kind === 'never_true');
    expect(never?.kind === 'never_true' && never.line.text).toBe('IF the bell is near, THEN THE wisp SHALL stay still.');
    expect(found.sentences.join(' ')).toContain('never fired');
    expect(found.sentences.join(' ')).toContain('(your card)');
    // The mark at dawn is ash, on the line that was written.
    const last = run.recording.frames.at(-1)!;
    const line = last.actors.find((a) => a.id === 'wisp')!.lines[0]!;
    expect(line.written).toBe(true);
    expect(bookState(run.recording, run.bells, { final: true }).marks.get(line.id)).toBe('ash');
    const report = sealsOf(run, minimumPieces(WRITTEN), names);
    expect(report.survive.earned).toBe(true);
    expect(report.clean).toEqual({ earned: false, why: 'Your card at line 1 of Wisp never fired.' });
  });

  it('W4.6: a written line that a line above shadows gives the shadowed sentence and the mould mark', () => {
    // Below `THE wisp SHALL move toward the girl`, which is always true: the written line is true when she is near, and never runs.
    // No salt: the wisp walks to her, so the written line is true once she is near, and the line above runs first.
    let plan = must(writeCard(WRITTEN, freshPlan(WRITTEN), 0, ruleOf(WRITTEN, 'girl_near', 'stay')));
    plan = must(insertCard(WRITTEN, plan, 0, 'wisp', 1));
    const run = runNight(WRITTEN, plan);
    const names = makeNames(levelActors(WRITTEN));
    const found = explain(run.recording, registry, { actorName: names.name, tickWord: 'bell', originNote: { card: 'your card' } });
    const shadowed = found.findings.find((f) => f.kind === 'shadowed');
    expect(shadowed?.kind === 'shadowed' && shadowed.line.text).toBe('IF the girl is near, THEN THE wisp SHALL stay still.');
    expect(found.sentences.find((s) => s.includes('shadowed it'))).toContain('Line 2 of Wisp (your card) never fired: line 1 was true first');
    const id = run.recording.frames.at(-1)!.actors.find((a) => a.id === 'wisp')!.lines[1]!.id;
    const marks = Array.from({ length: run.recording.traces.length + 1 }, (_, c) => bookState(run.recording, c).marks.get(id));
    expect(marks).toContain('shadowed');
  });

  it('W4.6: a written line that reaches her is the line the loss names, and the replay keeps the flag in every frame', () => {
    const run = runNight(WRITTEN, { ...must(insertCard(WRITTEN, freshPlan(WRITTEN), 0, 'wisp', 0)), inks: [ruleOf(WRITTEN, 'girl_near', 'toward_girl')] });
    expect(run.outcome).toBe('lost');
    const text = lossText(run).sentences.join(' ');
    expect(text).toContain('IF the girl is near, THEN THE wisp SHALL move toward the girl.');
    for (const frame of run.recording.frames) expect(frame.actors.find((a) => a.id === 'wisp')!.lines[0]!.written).toBe(true);
  });

  it('W4.5: the spec book marks the written line and only that line', () => {
    const run = runNight(WRITTEN, withWritten('bell_near', 'stay', 0));
    const view = bookViewOf(run.recording.frames[0]!, registry, makeNames(levelActors(WRITTEN)));
    const model = bookModel(view);
    const rows = model.actors.flatMap((a) => a.rows).flatMap((r) => (r.kind === 'line' ? [r] : []));
    expect(rows.filter((r) => r.written).map((r) => r.text)).toEqual(['IF the bell is near, THEN THE wisp SHALL stay still.']);
    expect(rows.filter((r) => r.written).every((r) => r.classes.includes('hk-written') && r.origin === 'card' && r.removable === false)).toBe(true);
    expect(rows.filter((r) => !r.written).every((r) => !r.classes.includes('hk-written'))).toBe(true);
    expect(printRule('wisp', cardRule(WRITTEN, freshPlan(WRITTEN), 0), registry)).toBe('IF the bell is near, THEN THE wisp SHALL stay still.');
  });
});

describe('rule-forge: the hint still points at a line', () => {
  /** Does what a step-3 hint says: writes the blank card with the words of the closest surviving setup, then puts the card where it says. */
  function follow(level: LevelDef, plan: Plan, step3: ReturnType<typeof hintFor>): Plan {
    const target = must(step3.target);
    if (target.kind === 'tile') {
      let next = plan;
      if (target.take) return { ...plan, items: plan.items.filter((p) => !(p.x === target.x && p.y === target.y)) };
      if (next.items.filter((p) => p.type === target.item).length >= level.items.filter((t) => t === target.item).length) next = { ...next, items: next.items.filter((p) => p.type !== target.item) };
      return must(placeItem(level, next, target.item, target.x, target.y));
    }
    if (target.kind === 'card') {
      let next = removeCard(plan, target.index);
      if (isBlankCard(level, target.index)) next = must(writeCard(level, next, target.index, must(must(closestSetup(level, plan)).cards.find((c) => c.card === target.index)?.rule)));
      return must(insertCard(level, next, target.index, target.actor, target.at));
    }
    if (target.kind === 'remove') {
      const entry = must(plan.lists[target.actor]![target.at]);
      return entry.t === 'card' ? removeCard(plan, entry.c) : plan;
    }
    return plan;
  }

  for (const level of INK_LEVELS) {
    it(`W4.7: from every plan of a setup less one piece, or with a blank card wrongly written or placed, the third hint of ${level.name} leads to a win`, () => {
      const { setups } = levelSetups(level);
      const starts: Plan[] = [freshPlan(level)];
      for (const setup of setups.slice(0, 12)) {
        const whole = planOfSetup(level, setup);
        starts.push(whole);
        // The same setup with its blank card taken out, with other words, and in another place.
        for (const c of setup.cards.filter((x) => x.rule)) {
          starts.push(removeCard(whole, c.card));
          const other = must(offeredRules(level)[0]!.find((r) => JSON.stringify(r) !== JSON.stringify(c.rule)));
          starts.push(must(writeCard(level, whole, c.card, other)));
          const actors = levelActors(level).map((a) => a.id).filter((id) => id !== c.actor);
          starts.push(must(insertCard(level, removeCard(whole, c.card), c.card, actors[0]!, 0)));
        }
      }
      let named = 0;
      for (const start of starts) {
        let plan = start;
        let won = runNight(level, plan).outcome === 'won';
        for (let i = 0; i < 8 && !won; i++) {
          const hint = hintFor(level, plan, 3);
          expect(hint.text.length).toBeGreaterThan(10);
          expect(hint.target, hint.text).not.toBeNull();
          if (hint.target?.kind === 'card' && isBlankCard(level, hint.target.index)) {
            named++;
            // The words to write, or the card to move, and the line, are in the text.
            expect(hint.text).toMatch(/blank card/);
            expect(hint.text).toContain(`line ${hint.target.at + 1} of`);
            if (hint.text.startsWith('Write')) expect(hint.text).toMatch(/^Write \u201cIF .+, THEN THE ghost SHALL .+\.\u201d on the blank card/);
          }
          if (hint.target?.kind === 'ring') break;
          plan = follow(level, plan, hint);
          won = runNight(level, plan).outcome === 'won';
        }
        expect(runNight(level, plan).outcome, JSON.stringify(start)).toBe('won');
      }
      expect(named).toBeGreaterThan(0);
    });
  }

  it('W4.7: step 3 names the words of a blank card, then the line, for a plan that has only the bell', () => {
    const level = NIGHT_5_INK;
    const setup = levelSetups(level).setups.find((s) => s.cards.some((c) => c.rule?.cond === 'candle_near' && c.rule.act === 'stay'))!;
    let plan = freshPlan(level);
    for (const item of setup.items) plan = must(placeItem(level, plan, item.type, item.x, item.y));
    const wisp = must(setup.cards.find((c) => !c.rule));
    plan = must(insertCard(level, plan, wisp.card, wisp.actor, wisp.at));
    const hint = hintFor(level, plan, 3);
    expect(hint.text).toMatch(/^Write \u201cIF .+, THEN THE ghost SHALL .+\.\u201d on the blank card and put it at line \d+ of /);
    expect(hint.target).toMatchObject({ kind: 'card', index: 1 });
    // Written right, in the wrong place: it says to move the card, with no words to write.
    const closest = must(closestSetup(level, plan));
    expect(setup).toBeDefined();
    const right = must(writeCard(level, plan, 1, must(closest.cards.find((c) => c.rule)!.rule)));
    const hint2 = hintFor(level, right, 3);
    expect(hint2.text).toMatch(/^Take the blank card and put it at line \d+ of /);
    expect(NIGHT_4_CHALLENGE_INK.cards).toEqual([]);
  });
});
