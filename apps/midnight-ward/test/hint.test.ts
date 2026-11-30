// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { explain } from 'haunt-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeNames } from '../src/content';
import { MAX_HINTS, closestSetup, hintFor } from '../src/hint';
import type { Hint } from '../src/hint';
import { LEVELS, NIGHT_1, NIGHT_2, NIGHT_3, PROLOGUE } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { runNight } from '../src/night';
import { levelSetups, minimumPieces, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, levelActors, placeItem, removeCard, takeItem } from '../src/plan';
import type { Plan } from '../src/plan';
import { mountPlay } from '../src/screens/play';
import { Progress } from '../src/storage';
import type { Screen } from '../src/app';
import { createRegistry } from '../src/vocab';
import { MemoryStorage, testServices } from './fixtures/services';

const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};
const registry = createRegistry();

/** Does what a step-3 hint says, on a plan. */
function follow(level: LevelDef, plan: Plan, hint: Hint): Plan {
  const target = hint.target;
  if (target?.kind === 'tile' && target.take) return must(takeItem(plan, target.x, target.y)).plan;
  if (target?.kind === 'tile') {
    let next = plan;
    if (next.items.filter((p) => p.type === target.item).length >= level.items.filter((t) => t === target.item).length) {
      const wrong = must(next.items.find((p) => p.type === target.item));
      next = must(takeItem(next, wrong.x, wrong.y)).plan;
    }
    return must(placeItem(level, next, target.item, target.x, target.y));
  }
  if (target?.kind === 'card') return must(insertCard(level, removeCard(plan, target.index), target.index, target.actor, target.at));
  if (target?.kind === 'remove') {
    const entry = must(plan.lists[target.actor]![target.at]);
    return entry.t === 'card' ? removeCard(plan, entry.c) : plan;
  }
  return plan;
}

describe('the hint, as a function of the level and the plan', () => {
  it('G6.2: the first hint says at which bell things go wrong, by running the plan', () => {
    for (const level of LEVELS) {
      const plan = freshPlan(level);
      const run = runNight(level, plan);
      expect(run.outcome, level.id).toBe('lost');
      const hint = hintFor(level, plan, 1);
      expect(hint.step).toBe(1);
      expect(hint.text).toContain(`bell ${run.bells}`);
      expect(hint.target).toBeNull();
    }
  });

  it('G6.3: the second hint names the ghost, the line number and the line, as the explanation (the data of explain_failure) gives them', () => {
    for (const level of LEVELS) {
      const plan = freshPlan(level);
      const run = runNight(level, plan);
      const names = makeNames(levelActors(level));
      const found = explain(run.recording, registry, { actorName: names.name, tickWord: 'bell', originNote: { card: 'your card' } }).findings.find((f) => f.kind === 'violation')!;
      if (found.kind !== 'violation') throw new Error('expected a violation');
      const hint = hintFor(level, plan, 2);
      expect(hint.text, level.id).toContain(names.title(found.turnActor));
      expect(hint.text, level.id).toContain(`line ${found.line!.index + 1}`);
      expect(hint.text, level.id).toContain(found.line!.text);
    }
  });

  it('G6.3: a card of the player that runs the fatal line is named by its line number in its spec, from the recording', () => {
    // Night III: the wrong card (a lit candle near sends the wisp to the girl) at line 1 of the wisp, and a candle that the snuffer
    // never reaches before the wisp does. (Night II had this with the clock card in the shade; now the shade wakes at the first bell.)
    const level = NIGHT_3;
    const plan = must(insertCard(level, must(placeItem(level, freshPlan(level), 'candle', 5, 6)), 1, 'wisp', 0));
    const run = runNight(level, plan);
    expect(run.outcome).toBe('lost');
    const hint = hintFor(level, plan, 2);
    expect(hint.text).toMatch(/line 1: \u201cIF a lit candle is near, THEN THE wisp SHALL move toward the girl/);
  });

  it('G6.4: the third hint names a piece of a surviving setup that is not on the board, and doing what it says brings the board closer, until it survives', () => {
    for (const level of LEVELS) {
      let plan = freshPlan(level);
      let guard = 0;
      while (runNight(level, plan).outcome === 'lost' && guard++ < 8) {
        const hint = hintFor(level, plan, 3);
        expect(hint.step).toBe(3);
        expect(hint.target, `${level.id}: ${hint.text}`).not.toBeNull();
        const before = closestSetup(level, plan)!;
        plan = follow(level, plan, hint);
        const after = closestSetup(level, plan)!;
        expect(after.pieces <= before.pieces + 1, level.id).toBe(true);
      }
      expect(runNight(level, plan).outcome, `${level.id} wins after following the third hint`).toBe('won');
    }
  });

  it('G6.4: from a surviving setup with one piece taken away, the third hint puts back that piece', () => {
    for (const level of LEVELS) {
      const { setups } = levelSetups(level);
      const setup = setups.find((s) => s.pieces >= 2) ?? setups[0]!;
      const full = planOfSetup(level, setup);
      const pieces = [...full.items.map((p) => ({ item: p })), ...setup.cards.map((c) => ({ card: c }))];
      for (const gone of pieces) {
        const plan = 'item' in gone ? must(takeItem(full, gone.item.x, gone.item.y)).plan : removeCard(full, gone.card.card);
        if (runNight(level, plan).outcome === 'won') continue;
        const hint = hintFor(level, plan, 3);
        const target = must(hint.target);
        if ('item' in gone) expect(target, level.id).toMatchObject({ kind: 'tile', x: gone.item.x, y: gone.item.y, item: gone.item.type, take: false });
        else expect(target, level.id).toMatchObject({ kind: 'card', index: gone.card.card });
      }
    }
  });

  it('G6.4: a bell on the wrong tile is a move, and the hint says so', () => {
    const level = NIGHT_1;
    const best = levelSetups(level).setups[0]!;
    const wrong = must(
      Array.from({ length: 7 }, (_, x) => x + 1)
        .flatMap((x) => [1, 2, 6].map((y) => ({ x, y })))
        .find((p) => !best.items.some((i) => i.x === p.x && i.y === p.y) && placeItem(level, freshPlan(level), 'bell', p.x, p.y)),
    );
    let plan = must(placeItem(level, freshPlan(level), 'bell', wrong.x, wrong.y));
    for (const card of best.cards) plan = must(insertCard(level, plan, card.card, card.actor, card.at));
    if (runNight(level, plan).outcome === 'won') return;
    const hint = hintFor(level, plan, 3);
    expect(hint.text).toMatch(/^Move the bell/);
    expect(hint.target).toMatchObject({ kind: 'tile', x: best.items[0]!.x, y: best.items[0]!.y });
  });

  it('G6.2 / G6.4: on a board that already survives, every hint says so and the third points at the ring button', () => {
    const level = PROLOGUE;
    const plan = planOfSetup(level, levelSetups(level).setups[0]!);
    for (let step = 1; step <= MAX_HINTS; step++) expect(hintFor(level, plan, step).text).toMatch(/keeps her safe|nothing reaches her|Ring midnight/);
    expect(hintFor(level, plan, 3).target).toEqual({ kind: 'ring' });
  });

  it('G6.5: no text of the hint is written for a level: hint.ts names no level and no actor kind', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/hint.ts'), 'utf8');
    for (const word of ['prologue', 'night1', 'night2', 'night3', 'night4', 'wisp', 'shade', 'snuffer', 'candle', 'girl']) {
      expect(source.toLowerCase().includes(word) ? word : null, word).toBeNull();
    }
  });

  it('G6.7: the same board gives the same hint, and a step beyond the third is the third', () => {
    for (const level of [NIGHT_2, NIGHT_3]) {
      for (let step = 1; step <= 3; step++) expect(hintFor(level, freshPlan(level), step)).toEqual(hintFor(level, freshPlan(level), step));
    }
    expect(hintFor(NIGHT_2, freshPlan(NIGHT_2), 9)).toEqual(hintFor(NIGHT_2, freshPlan(NIGHT_2), 3));
    expect(hintFor(NIGHT_2, freshPlan(NIGHT_2), 0)).toEqual(hintFor(NIGHT_2, freshPlan(NIGHT_2), 1));
  });

  it('G6.4: the closest setup is the one that shares the most pieces with the board, then the one with the fewest pieces', () => {
    const level = NIGHT_1;
    const setups = levelSetups(level).setups;
    const target = setups[setups.length - 1]!;
    const plan = planOfSetup(level, target);
    const closest = must(closestSetup(level, plan));
    expect(closest.items).toEqual(target.items);
    expect(closest.cards).toEqual(target.cards);
  });
});

describe('the hint on the play screen', () => {
  let root: HTMLElement;
  let screen: Screen | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
  });
  afterEach(() => {
    screen?.destroy();
    screen = null;
    vi.useRealTimers();
  });
  const q = <T extends Element = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const open = (id: string, storage = new MemoryStorage()) => {
    const rig = testServices({ storage });
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
    return { rig, scene: rig.scenes.at(-1)!, storage };
  };

  it('G6.1: Ask the ghost gives one more hint each time, up to three, and then says there are no more', () => {
    open('night2');
    expect(q('#ask').getAttribute('aria-label')).toBe('Ask the ghost');
    expect(q('.hint').hidden).toBe(true);
    const seen: string[] = [];
    for (let i = 1; i <= 3; i++) {
      q('#ask').click();
      expect(q('.hint').hidden).toBe(false);
      expect(q('.hint .tag').getAttribute('aria-label')).toBe(`Hint ${i} of 3`);
      seen.push(q('.hint .text').textContent!);
    }
    expect(new Set(seen).size).toBe(3);
    expect(seen[0]).toBe(hintFor(NIGHT_2, freshPlan(NIGHT_2), 1).text);
    expect(seen[2]).toBe(hintFor(NIGHT_2, freshPlan(NIGHT_2), 3).text);
    expect(q<HTMLButtonElement>('#ask').disabled).toBe(true);
    expect(q('#ask').getAttribute('aria-label')).toBe('No more hints');
    expect(q('.hint').getAttribute('role')).toBe('status');
    expect(q('#live').textContent).toContain('Hint 3 of 3');
  });

  it('G6.1 / G6.7: the third hint points at its tile on the board, and a change of the plan takes the hint away and starts again from the first', () => {
    const { scene } = open('night2');
    q('#ask').click();
    q('#ask').click();
    q('#ask').click();
    const hint = hintFor(NIGHT_2, freshPlan(NIGHT_2), 3);
    const target = hint.target as { x: number; y: number };
    const marks = scene.calls.filter((c) => c[0] === 'setMarks').at(-1)![1] as { coach: { x: number; y: number } | null };
    expect(marks.coach).toEqual({ x: target.x, y: target.y });
    q('[data-tool="bell"]').click();
    scene.hitResult = { tile: { x: 6, y: 6 }, item: null, actor: null };
    q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(q('.hint').hidden).toBe(true);
    expect(q<HTMLButtonElement>('#ask').disabled).toBe(false);
    q('#ask').click();
    expect(q('.hint .tag').getAttribute('aria-label')).toBe('Hint 1 of 3');
    expect(q('.hint .text').textContent).toBe(hintFor(NIGHT_2, runPlanOf(), 1).text);
  });
  const runPlanOf = (): Plan => must(placeItem(NIGHT_2, freshPlan(NIGHT_2), 'bell', 6, 6));

  it('G6.6: asking marks the night hinted for good, and a win after a hint still earns every seal it earns without one', () => {
    const storage = new MemoryStorage();
    const { scene } = open('night3', storage);
    expect(new Progress(storage).hinted('night3')).toBe(false);
    q('#ask').click();
    expect(new Progress(storage).hinted('night3')).toBe(true);
    expect(new Progress(storage).hinted('night1')).toBe(false);
    // Play the smallest surviving setup and ring.
    const small = levelSetups(NIGHT_3).setups.find((s) => s.pieces === minimumPieces(NIGHT_3))!;
    const plan = planOfSetup(NIGHT_3, small);
    for (const piece of plan.items) {
      q(`[data-tool="${piece.type}"]`).click();
      scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
      q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    for (const [actor, list] of Object.entries(plan.lists)) {
      list.forEach((entry, at) => {
        if (entry.t !== 'card') return;
        q(`[data-card="${entry.c}"]`).click();
        q(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`).click();
      });
    }
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    expect(q('.verdict').classList.contains('won')).toBe(true);
    expect(new Progress(storage).sealsFor('night3')).toEqual(['survive', 'lean', 'clean']);
    expect(q('.hint').hidden).toBe(true);
  });
});
