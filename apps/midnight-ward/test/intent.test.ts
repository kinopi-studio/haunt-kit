import { describe, expect, it } from 'vitest';
import { TRAIL_MOVES, footprints, trailLimit } from '../src/intent';
import { LEVELS, NIGHT_1, NIGHT_4, PROLOGUE } from '../src/levels';
import { runNight } from '../src/night';
import { freshPlan, insertCard, placeItem } from '../src/plan';
import type { Plan } from '../src/plan';
import { drawTrails } from '../src/render/floor';
import { fakeContext } from './fixtures/fake-canvas';

const must = <T>(value: T | null): T => {
  if (value === null) throw new Error('expected a value');
  return value;
};
const trailsOf = (level = PROLOGUE, plan: Plan = freshPlan(level)) => footprints(runNight(level, plan), trailLimit(level));
const tiles = (trail: { prints: { x: number; y: number }[] }) => trail.prints.map((p) => [p.x, p.y]);

describe('first-night: footprints', () => {
  it('F4.1: a trail is read from the engine\u2019s own run: each print is where the ghost stood after a bell', () => {
    const run = runNight(NIGHT_1, freshPlan(NIGHT_1));
    const trails = footprints(run, TRAIL_MOVES);
    expect(trails.map((t) => t.actor)).toEqual(['wisp', 'wisp-2']);
    for (const trail of trails) {
      expect(trail.prints).toHaveLength(3);
      trail.prints.forEach((print, i) => {
        const frame = run.recording.frames[i + 1]!;
        const at = frame.actors.find((a) => a.id === trail.actor)!.pos;
        expect([print.x, print.y]).toEqual([at.x, at.y]);
      });
    }
    // The girl leaves no prints, and no night shows more than three moves except the Prologue.
    expect(trails.some((t) => t.actor === 'girl')).toBe(false);
    expect(trailLimit(NIGHT_1)).toBe(3);
    expect(trailLimit(PROLOGUE)).toBe(Infinity);
  });

  it('F4.2: the trails follow the plan: a bell beside the wisps and a card at line 1 stop both, and taking them back gives the walk again', () => {
    const bare = trailsOf(NIGHT_1);
    let plan = must(placeItem(NIGHT_1, freshPlan(NIGHT_1), 'bell', 2, 2));
    expect(trailsOf(NIGHT_1, plan).map(tiles)).toEqual(bare.map(tiles));
    plan = must(insertCard(NIGHT_1, plan, 0, 'wisp', 0));
    plan = must(insertCard(NIGHT_1, plan, 1, 'wisp-2', 0));
    const guarded = trailsOf(NIGHT_1, plan);
    expect(guarded.map(tiles)).not.toEqual(bare.map(tiles));
    // The first wisp is within 2 steps of the bell from the start, so its card holds it where it stands: no prints at all.
    expect(guarded[0]!.prints).toEqual([]);
    expect(trailsOf(NIGHT_1, freshPlan(NIGHT_1)).map(tiles)).toEqual(bare.map(tiles));
  });

  it('F4.3: a trail stops where the ghost would be blocked, and says so', () => {
    const salt = must(placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', 4, 3));
    const [wisp] = trailsOf(PROLOGUE, salt);
    // The wisp cannot pass the salt, so it goes round the wall the other way and stops against it at (5, 1): the last print.
    expect(tiles(wisp!).at(-1)).toEqual([5, 1]);
    expect(wisp!.blocked).toBe(true);
    expect(tiles(wisp!).some(([x, y]) => x === 4 && y === 3)).toBe(false);
  });

  it('F4.3: a ghost that never moves has no prints and is not marked blocked; a held ghost shows at most three moves', () => {
    const held = trailsOf(NIGHT_4, must(insertCard(NIGHT_4, must(placeItem(NIGHT_4, freshPlan(NIGHT_4), 'bell', 5, 4)), 0, 'wisp', 0)));
    expect(held[0]!.prints.length).toBeLessThanOrEqual(TRAIL_MOVES);
    const still = footprints(runNight(PROLOGUE, freshPlan(PROLOGUE)), 0);
    expect(still[0]!.prints).toEqual([]);
    expect(still[0]!.blocked).toBe(false);
  });

  it('F4.4: on the Prologue the trail is the whole path, through the gap to the girl', () => {
    const [wisp] = trailsOf(PROLOGUE);
    expect(wisp!.prints.length).toBeGreaterThan(TRAIL_MOVES);
    expect(tiles(wisp!)).toContainEqual([4, 3]);
    expect(tiles(wisp!).at(-1)).toEqual([1, 1]);
  });

  it('F4.5: the trail is the run of the plan on the board and nothing else: the same plan gives the same trail, and only the Prologue shows more than 3 moves', () => {
    for (const level of LEVELS) {
      const a = trailsOf(level);
      expect(trailsOf(level)).toEqual(a);
      if (level.id !== 'prologue') for (const t of a) expect(t.prints.length).toBeLessThanOrEqual(TRAIL_MOVES);
    }
  });

  it('F4.6: drawing: two feet for each print, fainter along the trail, and a bar across the last print of a blocked trail', () => {
    const { ctx, calls } = fakeContext();
    drawTrails(ctx, [{ actor: 'wisp', blocked: true, prints: [{ x: 1, y: 1, dx: 1, dy: 0 }, { x: 2, y: 1, dx: 1, dy: 0 }] }], 128);
    expect(calls.filter((c) => c[0] === 'ellipse')).toHaveLength(4);
    const fills = calls.filter((c) => c[0] === 'set:fillStyle').map((c) => String(c[1]));
    expect(fills[0]).not.toBe(fills[1]);
    expect(calls.filter((c) => c[0] === 'stroke')).toHaveLength(1);
    const open = fakeContext();
    drawTrails(open.ctx, [{ actor: 'wisp', blocked: false, prints: [{ x: 1, y: 1, dx: 1, dy: 0 }] }], 128);
    expect(open.calls.some((c) => c[0] === 'stroke')).toBe(false);
  });
});
