import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseGrid, run } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { HINTS, hasCoach } from '../src/coach';
import { levelInfo } from '../src/content';
import { LEVELS, NIGHT_2, NIGHT_3, buildWorld } from '../src/levels';
import type { CardInsert, LevelDef } from '../src/levels';
import { runNight } from '../src/night';
import { levelSetups, planOfSetup } from '../src/pieces';
import { freshPlan, insertCard, levelActors, placeItem } from '../src/plan';
import { PAGE_MARKS } from '../src/screens/icons';
import { emptyBoard, solveLevel } from '../src/solve';
import { LEGEND, createRegistry, makeItem } from '../src/vocab';
import { bruteForce } from './fixtures/brute-force';

const here = import.meta.dirname;
const NEW_NIGHTS: readonly LevelDef[] = [NIGHT_2, NIGHT_3];

describe('Nights II and III are levels', () => {
  it('G2.1: the levels are the Prologue and Nights I to V in order, and the fixtures file is gone', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']);
    expect(existsSync(join(here, 'fixtures/extra-levels.ts'))).toBe(false);
    for (const file of readdirSync(here).filter((f) => f.endsWith('.test.ts') && f !== 'full-game-levels.test.ts')) {
      expect(readFileSync(join(here, file), 'utf8'), file).not.toContain('extra-levels');
    }
  });

  it('G2.2: Night II: the girl walks to the window once the clock has struck 3, the shade wakes within 3 steps, and the cards act on both edges', () => {
    const world = buildWorld(NIGHT_2);
    const girl = world.actors.find((a) => a.kind === 'girl')!;
    const shade = world.actors.find((a) => a.kind === 'shade')!;
    expect(girl.lines.map((l) => l.rule)).toEqual([{ kw: 'WHEN', cond: 'tick_after', act: 'toward_window', n: 3 }]);
    expect(shade.lines.map((l) => [l.rule.cond, l.rule.act])).toEqual([
      ['girl_near', 'toward_girl'],
      ['always', 'stay'],
    ]);
    expect(world.markers.window).toHaveLength(1);
    expect(NIGHT_2.cards.map((c) => c.cond).sort()).toEqual(['bell_near', 'tick_after']);
  });

  it('G2.2: the clock card works only above the girl\u2019s walking line: below it, "has struck 5" never runs, because "has struck 3" stays true', () => {
    const level = NIGHT_2;
    const clock = level.cards.findIndex((c) => c.cond === 'tick_after');
    const bell = level.cards.findIndex((c) => c.cond === 'bell_near');
    const girl = levelActors(level).find((a) => a.kind === 'girl')!;
    const fired = (at: number): number => {
      // The bell beside the shade, and its card at line 1 of the shade: the girl lives to the fifth bell.
      let plan = placeItem(level, freshPlan(level), 'bell', 4, 3)!;
      plan = insertCard(level, plan, bell, 'shade', 0)!;
      plan = insertCard(level, plan, clock, girl.id, at)!;
      const night = runNight(level, plan);
      const line = night.recording.frames[0]!.actors.find((a) => a.id === girl.id)!.lines[at]!;
      return night.stats.get(line.id)!.fired;
    };
    expect(fired(0)).toBeGreaterThan(0);
    expect(fired(1)).toBe(0);
  });

  it('G2.3: Night III: the snuffer snuffs a lit candle that is near, and the wisp is held still only while a lit candle is near', () => {
    const world = buildWorld(NIGHT_3);
    const snuffer = world.actors.find((a) => a.kind === 'snuffer')!;
    const wisp = world.actors.find((a) => a.kind === 'wisp')!;
    expect(snuffer.lines.map((l) => l.rule.act)).toEqual(['snuff', 'toward_girl', 'toward_candle']);
    expect(wisp.lines.map((l) => [l.rule.cond, l.rule.act])).toEqual([
      ['candle_near', 'stay'],
      ['always', 'toward_girl'],
    ]);
  });

  it('G2.3: Night III: with the candle beside the wisp and no card, the snuffer puts it out and the wisp walks on; with the card at line 1 of the snuffer the candle burns all night', () => {
    const item = makeItem('candle', 7, 2);
    const registry = createRegistry();
    const lit = (cards: CardInsert[]): { lit: boolean; status: string } => {
      const world = buildWorld(NIGHT_3, [item], cards, registry);
      run(world, registry);
      return { lit: world.items[0]!.state.lit === true, status: world.status };
    };
    expect(lit([])).toEqual({ lit: false, status: 'violated' });
    expect(lit([{ actor: 'snuffer', at: 0, rule: NIGHT_3.cards[0]! }])).toEqual({ lit: true, status: 'complete' });
  });

  it('G2.4: each of Nights II and III has a card, a spec file, a theme line and lesson, a coach, and an ink drawing for its page', () => {
    for (const level of NEW_NIGHTS) {
      expect(level.cards.length, level.id).toBeGreaterThanOrEqual(1);
      expect(existsSync(join(here, '../specs', `${level.id.replace('night', 'night-')}.md`)), level.id).toBe(true);
      const info = levelInfo(level);
      expect(info.concept.length, level.id).toBeGreaterThan(3);
      expect(info.lesson.length, level.id).toBeGreaterThan(40);
      expect(hasCoach(level), level.id).toBe(true);
      expect(PAGE_MARKS[level.id], level.id).toContain('<svg');
    }
  });

  it('G2.4: the coach of each new night leads to a setup that wins', () => {
    for (const level of NEW_NIGHTS) {
      const hint = HINTS[level.id]!;
      expect(buildWorld(level).status).toBe('running');
      const items = hint.items.map((i) => makeItem(i.type, i.x, i.y));
      const inserts: CardInsert[] = hint.cards.map((c) => ({ actor: c.actor, at: c.at, rule: level.cards[c.card]! }));
      // Cards go in by ascending position, as `toInserts` does.
      const registry = createRegistry();
      const built = buildWorld(level, items, inserts.sort((a, b) => a.at - b.at), registry);
      run(built, registry);
      expect(built.status, level.id).toBe('complete');
    }
  });

  it('G2.5: the new nights use only words of the vocabulary file, and the kit knows no Midnight Ward word', () => {
    const registry = createRegistry();
    for (const level of NEW_NIGHTS) expect(() => buildWorld(level, [], [], registry), level.id).not.toThrow();
    const kit = join(here, '../../../packages/haunt-kit/src');
    // Comments may quote a phrase as an example; the code may not name a Midnight Ward thing.
    const words = /\b(?:shade|snuffer|wisp|candle)s?\b/i;
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
    for (const file of walk(kit)) expect(words.exec(readFileSync(file, 'utf8'))?.[0], file).toBeUndefined();
  });

  it('G2.6: fewer than 15% of the setups survive, at least 2 do, and the empty board loses', () => {
    for (const level of NEW_NIGHTS) {
      const { solutions, total } = solveLevel(level);
      expect(solutions, level.id).toBeGreaterThanOrEqual(2);
      expect((100 * solutions) / total, `${level.id}: ${solutions} of ${total}`).toBeLessThan(15);
      expect(emptyBoard(level), level.id).toBe('violated');
    }
  });

  it('G2.6: every card is used by some surviving setup, and every card can be put where it never fires', () => {
    for (const level of NEW_NIGHTS) {
      const { setups } = levelSetups(level);
      const first = setups[0]!;
      level.cards.forEach((_, card) => {
        // Not every card has to win: the wrong card of Night III only has to be a card a player may try.
        const used = setups.some((s) => s.cards.some((c) => c.card === card));
        expect(used, `${level.id} card ${card} appears in a surviving setup`).toBe(true);
        let dead = false;
        for (const actor of levelActors(level)) {
          const base = planOfSetup(level, { ...first, cards: [] });
          const lines = base.lists[actor.id]!.length;
          for (let at = 0; at <= lines && !dead; at++) {
            const plan = insertCard(level, base, card, actor.id, at);
            if (!plan) continue;
            const night = runNight(level, plan);
            const world = buildWorld(level, [], [{ actor: actor.id, at, rule: level.cards[card]! }]);
            const id = world.actors.find((a) => a.id === actor.id)!.lines[at]!.id;
            if (night.stats.get(id)?.fired === 0) dead = true;
          }
        }
        expect(dead, `${level.id} card ${card} can be placed where it never fires`).toBe(true);
      });
    }
  });

  it('G2.7: the counts equal a brute-force search written with plain loops (not the kit\u2019s generator), and a second run of the solver', () => {
    for (const level of NEW_NIGHTS) {
      const brute = bruteForce(level);
      const solved = solveLevel(level);
      const again = solveLevel(level);
      expect([brute.wins, brute.total], level.id).toEqual([solved.solutions, solved.total]);
      expect([again.solutions, again.total]).toEqual([solved.solutions, solved.total]);
    }
  });

  it('G8.2: every night is on the map of the level select with a free tile for each item', () => {
    for (const level of LEVELS) {
      expect(parseGrid(level.rows, LEGEND).free.length, level.id).toBeGreaterThan(level.items.length);
    }
  });
});
