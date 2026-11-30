import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HINTS, coachStep } from '../src/coach';
import { glowTiles, strongTile } from '../src/glow';
import { GUIDED, SAY, SEAL_MEANING, cardsStep, guideStep, hasGuide } from '../src/guide';
import type { GuideInput } from '../src/guide';
import { footprints } from '../src/intent';
import { LEVELS, NIGHT_1, NIGHT_2, PROLOGUE } from '../src/levels';
import { runNight } from '../src/night';
import { freshPlan, insertCard, placeItem } from '../src/plan';
import type { Plan, Selection } from '../src/plan';
import { SEAL_IDS, SEAL_RULE } from '../src/seals';
import { MemoryStorage } from './fixtures/services';
import { Progress } from '../src/storage';

const must = <T>(value: T | null): T => {
  if (value === null) throw new Error('expected a value');
  return value;
};
const input = (over: Partial<GuideInput> = {}): GuideInput => ({ phase: 'plan', plan: freshPlan(PROLOGUE), selection: null, read: false, losses: 0, ...over });
const salt: Selection = { kind: 'item', type: 'salt' };
const withSalt = (x: number, y: number): Plan => must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', x, y));
const id = (over: Partial<GuideInput>) => guideStep(PROLOGUE, input(over))?.id;

describe('first-night: the guide', () => {
  it('F2.1: the Prologue and Night I have a guide, and no other night does', () => {
    expect(LEVELS.filter(hasGuide).map((l) => l.id)).toEqual(['prologue', 'night1']);
    expect([...GUIDED]).toEqual(['prologue', 'night1']);
    expect(guideStep(NIGHT_1, { ...input(), plan: freshPlan(NIGHT_1) })).toBeNull();
    expect(guideStep(NIGHT_2, { ...input(), plan: freshPlan(NIGHT_2) })).toBeNull();
  });

  it('F2.1: the seven steps come in order, each with its sentence, its spotlight and its aim', () => {
    // A first-time player: reads the page, rings, loses, takes the salt, taps the tile, rings again, wins.
    const walk: [Partial<GuideInput>, string][] = [
      [{}, 'spec'],
      [{ read: true }, 'ring'],
      [{ phase: 'night', read: true }, 'watch'],
      [{ phase: 'lost', read: true, losses: 1 }, 'lost'],
      [{ read: true, losses: 1 }, 'salt'],
      [{ read: true, losses: 1, selection: salt }, 'tile'],
      [{ read: true, losses: 1, plan: withSalt(4, 3) }, 'again'],
      [{ phase: 'night', read: true, losses: 1, plan: withSalt(4, 3) }, 'watch'],
      [{ phase: 'won', read: true, losses: 1, plan: withSalt(4, 3) }, 'dawn'],
    ];
    expect(walk.map(([over]) => id(over))).toEqual(walk.map(([, expected]) => expected));
    const at = (over: Partial<GuideInput>) => guideStep(PROLOGUE, input(over))!;
    expect(at({})).toMatchObject({ text: 'This is the wisp\u2019s spec. Every bell, it does this line.', aim: { kind: 'page', actor: 'wisp' }, spot: 'aim', dim: true });
    expect(at({ read: true })).toMatchObject({ text: 'Ring midnight with nothing placed, and watch.', aim: { kind: 'ring' }, spot: 'aim' });
    expect(at({ phase: 'lost', losses: 1 })).toMatchObject({ aim: { kind: 'retry' }, spot: 'verdict' });
    expect(at({ read: true, losses: 1 })).toMatchObject({ text: 'Salt blocks a ghost. Tap the salt.', aim: { kind: 'tool', type: 'salt' }, spot: 'aim' });
    expect(at({ read: true, losses: 1, selection: salt })).toMatchObject({ text: 'Now tap a glowing tile.', aim: { kind: 'tile', x: 4, y: 3 }, spot: 'board' });
    expect(at({ read: true, losses: 1, plan: withSalt(4, 3) })).toMatchObject({ text: 'Ring midnight again.', aim: { kind: 'ring' }, spot: 'aim' });
    expect(at({ phase: 'won', losses: 1 })).toMatchObject({ aim: { kind: 'next' }, spot: 'verdict' });
  });

  it('F2.2: while the night replays a note says to watch, without a spotlight, and nothing in the guide runs on a timer', () => {
    expect(guideStep(PROLOGUE, input({ phase: 'night' }))).toMatchObject({ id: 'watch', text: 'Watch. Each bell, the wisp does its line.', spot: null, dim: false, aim: null });
    for (const file of ['src/guide.ts', 'src/screens/spotlight.ts', 'src/glow.ts']) {
      let source = '';
      try {
        source = readFileSync(join(import.meta.dirname, '..', file), 'utf8');
      } catch {
        continue;
      }
      expect(source, file).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|Date\.now|performance\.now/);
    }
  });

  it('F2.3: the first ring may lose, the note after it points at Try again, and a second loss says where the salt goes', () => {
    const empty = runNight(PROLOGUE, freshPlan(PROLOGUE));
    expect(empty.outcome).toBe('lost');
    expect(guideStep(PROLOGUE, input({ phase: 'lost', losses: 1 }))).toMatchObject({ id: 'lost', text: SAY.lost, aim: { kind: 'retry' } });
    expect(guideStep(PROLOGUE, input({ phase: 'lost', losses: 2 }))).toMatchObject({
      id: 'lost-again',
      text: 'Not there. Follow the footprints, and put the salt where they pass through the gap.',
    });
    // A wrong tile does lose, so the second sentence is true: the salt at (6, 5) does not stop the wisp.
    expect(runNight(PROLOGUE, withSalt(6, 5)).outcome).toBe('lost');
  });

  it('F2.4: the strongest tile wins the Prologue, and the wisp\u2019s unblocked path passes through it', () => {
    const strong = must(strongTile(PROLOGUE, freshPlan(PROLOGUE), 'salt'));
    expect(strong).toEqual({ x: HINTS.prologue!.items[0]!.x, y: HINTS.prologue!.items[0]!.y });
    expect(runNight(PROLOGUE, must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', strong.x, strong.y))).outcome).toBe('won');
    const path = footprints(runNight(PROLOGUE, freshPlan(PROLOGUE)), Infinity)[0]!.prints;
    expect(path.some((p) => p.x === strong.x && p.y === strong.y)).toBe(true);
    // It is the only tile of the gap column the wisp can pass through: every other tile in the wall's column is a wall.
    const glow = glowTiles(PROLOGUE, freshPlan(PROLOGUE), salt);
    expect(glow.filter((t) => t.x === 4)).toEqual([{ x: 4, y: 3 }]);
    // Every tile that wins lies on that path, and the losing tiles are not the strongest.
    const winning = glow.filter((t) => runNight(PROLOGUE, withSalt(t.x, t.y)).outcome === 'won');
    expect(winning.length).toBeGreaterThan(0);
    for (const t of winning) expect(path.some((p) => p.x === t.x && p.y === t.y)).toBe(true);
    expect(winning).toContainEqual(strong);
  });

  it('F2.5: the guide follows the board and never traps the player', () => {
    // Salt taken before the first ring: the tile step, not the spec step.
    expect(id({ selection: salt })).toBe('tile');
    // Salt placed before the first ring: ring (without the word again).
    expect(guideStep(PROLOGUE, input({ plan: withSalt(4, 3) }))).toMatchObject({ id: 'again', text: 'Ring midnight and watch.' });
    // Rung with the page unread, or after a loss with the page unread: the page is not asked for again.
    expect(id({ losses: 1 })).toBe('salt');
    // A wrong tile, then Try again: the salt is on the board and the next step is to ring, which is always possible.
    expect(id({ losses: 1, plan: withSalt(6, 5) })).toBe('again');
    // Every state of the plan phase has a step with an aim.
    for (const read of [false, true]) {
      for (const losses of [0, 1, 2]) {
        for (const selection of [null, salt]) {
          for (const plan of [freshPlan(PROLOGUE), withSalt(4, 3)]) {
            // The one salt is either on the board or in hand, never both.
            if (selection && plan.items.length > 0) continue;
            const s = guideStep(PROLOGUE, { phase: 'plan', plan, selection, read, losses })!;
            expect(s.aim, JSON.stringify({ read, losses, selection, items: plan.items.length })).not.toBeNull();
          }
        }
      }
    }
  });

  it('F2.1: the dawn step says in one sentence what each seal means, in the order of the seals', () => {
    const text = guideStep(PROLOGUE, input({ phase: 'won' }))!.text;
    expect(text.match(/\./g)).toHaveLength(2);
    let at = -1;
    for (const seal of SEAL_IDS) {
      const found = text.indexOf(SEAL_MEANING[seal]);
      expect(found, seal).toBeGreaterThan(at);
      at = found;
      expect(SEAL_RULE[seal].length).toBeGreaterThan(0);
    }
  });

  it('F7.1: Night I\u2019s card step points at the first card, then at the slot the coach wants, and ends with the first inserted card', () => {
    const level = NIGHT_1;
    const placed = must(placeItem(level, freshPlan(level), 'bell', 4, 3));
    const coach = (plan: Plan, selection: Selection | null) => coachStep(level, { phase: 'plan', plan, selection });
    // With the bell not yet placed the coach is on the bell: no card step.
    expect(cardsStep(level, { phase: 'plan', plan: freshPlan(level), selection: null }, coach(freshPlan(level), null))).toBeNull();
    const first = must(cardsStep(level, { phase: 'plan', plan: placed, selection: null }, coach(placed, null)));
    expect(first).toMatchObject({ id: 'cards', text: SAY.cards, aim: { kind: 'card', index: 0 }, spot: 'aim', dim: true });
    const card: Selection = { kind: 'card', card: 0 };
    expect(cardsStep(level, { phase: 'plan', plan: placed, selection: card }, coach(placed, card))).toMatchObject({
      id: 'cards-slots',
      text: SAY.cards,
      aim: { kind: 'slot', actor: 'wisp', at: 0 },
      spot: 'book',
    });
    const second: Selection = { kind: 'card', card: 1 };
    expect(cardsStep(level, { phase: 'plan', plan: placed, selection: second }, coach(placed, second))).toMatchObject({ aim: { kind: 'slot', actor: 'wisp-2', at: 0 } });
    const inserted = must(insertCard(level, placed, 0, 'wisp', 0));
    expect(cardsStep(level, { phase: 'plan', plan: inserted, selection: null }, coach(inserted, null))).toBeNull();
    expect(cardsStep(level, { phase: 'night', plan: placed, selection: null }, null)).toBeNull();
    expect(cardsStep(PROLOGUE, { phase: 'plan', plan: freshPlan(PROLOGUE), selection: null }, null)).toBeNull();
    expect(SAY.cards).toBe('A card is a new line. Tap a card, then tap where it goes in a spec. Lines higher up win.');
  });

  it('F2.6: the guide of a level is remembered once finished or skipped, and comes back when it is asked for', () => {
    const storage = new MemoryStorage();
    const progress = new Progress(storage);
    expect(progress.guideDone('prologue')).toBe(false);
    progress.markGuideDone('prologue');
    progress.markGuideDone('prologue');
    expect(progress.guideDone('prologue')).toBe(true);
    expect(progress.guideDone('night1')).toBe(false);
    expect(storage.getItem('mw.guide')).toBe('["prologue"]');
    expect(new Progress(storage).guideDone('prologue')).toBe(true);
    progress.resetGuide('prologue');
    expect(progress.guideDone('prologue')).toBe(false);
    storage.setItem('mw.guide', 'not json');
    expect(progress.guideDone('prologue')).toBe(false);
  });

  it('F2.8: the guide changes no level: the Prologue and Night I are as the solver knows them', () => {
    expect(PROLOGUE.items).toEqual(['salt']);
    expect(PROLOGUE.cards).toEqual([]);
    expect(NIGHT_1.cards).toHaveLength(2);
  });
});
