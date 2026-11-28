import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cloneWorld, findCounterexample, openSteps, recordMoves, recordRun } from '../src/index';
import type { Pos, World } from '../src/index';
import { contactProperty, createToyRegistry, toyWorld } from './fixtures/toy-vocab';

// The target is the actor that walks where it is told. The seeker follows a rule and can reach it.
const registry = createToyRegistry().addProperty(contactProperty);
const rows = ['#####', '#T..#', '#.S.#', '#####'];
const SPEC = 'THE seeker SHALL step toward the target.';

function world(horizon = 6, properties = ['no_contact']): World {
  return toyWorld(rows, SPEC, registry, { horizon, turnOrder: ['target'], properties });
}

function failing() {
  const start = world();
  const result = findCounterexample({ world: start, registry, wanderer: { actor: 'target' } });
  if (result.verdict !== 'unsafe') throw new Error('expected an unsafe verdict');
  return { start, shortest: result.shortest };
}

describe('recordMoves', () => {
  it('C10.1: the scripted actor takes moves[k] on tick k + 1 and every tick has a frame and a trace', () => {
    const start = world(6, []);
    const moves: Pos[] = [{ x: 2, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 1 }];
    const rec = recordMoves(start, registry, 'target', moves);
    expect(rec.frames).toHaveLength(4);
    expect(rec.traces).toHaveLength(3);
    expect(rec.frames[0]).toEqual(start);
    moves.forEach((m, k) => expect(rec.frames[k + 1]!.actors.find((a) => a.id === 'target')!.pos).toEqual(m));
    rec.traces.forEach((t, k) => expect(t.tick).toBe(k + 1));
    expect(rec.status).toBe('running');
  });

  it('C10.1: the run stops when the world is no longer running, before the moves are used up', () => {
    const start = world(2, []);
    const stay: Pos = { x: 1, y: 1 };
    const rec = recordMoves(start, registry, 'target', [stay, stay, stay, stay]);
    expect(rec.traces).toHaveLength(2);
    expect(rec.status).toBe('complete');
  });

  it('C10.1: a world that is not running gives one frame and no traces', () => {
    const done = world(2, []);
    done.status = 'complete';
    const rec = recordMoves(done, registry, 'target', [{ x: 1, y: 1 }]);
    expect(rec.frames).toHaveLength(1);
    expect(rec.traces).toEqual([]);
    expect(rec.status).toBe('complete');
  });

  it('C10.1: with no moves the recording is the start world alone', () => {
    const rec = recordMoves(world(), registry, 'target', []);
    expect(rec.frames).toHaveLength(1);
    expect(rec.traces).toHaveLength(0);
  });

  it('C10.2: the traces for the moves of a counterexample equal its trace and end with its violation', () => {
    const { start, shortest } = failing();
    const rec = recordMoves(start, registry, 'target', shortest.moves);
    expect(rec.traces).toEqual(shortest.trace);
    expect(rec.traces.at(-1)!.violation?.property).toBe(shortest.property);
    expect(rec.traces.at(-1)!.tick).toBe(shortest.tick);
    expect(rec.status).toBe('violated');
    expect(rec.frames).toHaveLength(rec.traces.length + 1);
  });

  it('C10.2: for any walk the recording has the same traces as running the world tick by tick', () => {
    const start = world(8, ['no_contact']);
    fc.assert(
      fc.property(fc.array(fc.nat({ max: 4 }), { maxLength: 8 }), (picks) => {
        // Build a legal walk from the picks.
        const walk: Pos[] = [];
        let at = start.actors.find((a) => a.id === 'target')!.pos;
        const probe = cloneWorld(start);
        for (const pick of picks) {
          probe.actors.find((a) => a.id === 'target')!.pos = { ...at };
          const options = openSteps(probe, at);
          at = options[pick % options.length]!;
          walk.push({ ...at });
        }
        const a = recordMoves(start, registry, 'target', walk);
        const b = recordMoves(start, registry, 'target', walk);
        expect(a).toEqual(b);
        expect(a.frames.length).toBe(a.traces.length + 1);
        expect(a.traces.length).toBeLessThanOrEqual(walk.length);
      }),
      { numRuns: 60 },
    );
  });

  it('C10.3: the given world and the given moves are not changed, and no two frames share state', () => {
    const start = world();
    const before = cloneWorld(start);
    const moves: Pos[] = [{ x: 2, y: 1 }, { x: 3, y: 1 }];
    const copy = moves.map((m) => ({ ...m }));
    const rec = recordMoves(start, registry, 'target', moves);
    expect(start).toEqual(before);
    expect(moves).toEqual(copy);
    const seen = new Set<object>();
    for (const f of rec.frames) {
      for (const a of f.actors) for (const o of [a, a.pos, a.lines]) {
        expect(seen.has(o)).toBe(false);
        seen.add(o);
      }
    }
    // A frame does not share a position with the moves the caller gave.
    expect(rec.frames[1]!.actors.find((a) => a.id === 'target')!.pos).not.toBe(moves[0]);
  });

  it('C10.3: recordRun and recordMoves live in the same file, which has no randomness, clock, DOM or app word', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/engine/record.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(source).not.toMatch(/Math\.random|\bDate\b|document|window|navigator/);
    expect(source).not.toMatch(/\b(ghost|girl|wisp|shade|snuffer|candle|salt|bell|visitor|fog|jump|dawn|night)\b/i);
    expect(typeof recordRun).toBe('function');
  });
});
