import { parseGrid, run } from 'haunt-kit';
import type { Rule } from 'haunt-kit';
import { buildWorld } from '../../src/levels';
import type { CardInsert, LevelDef } from '../../src/levels';
import { LEGEND, createRegistry, makeItem } from '../../src/vocab';
import type { PlacedItem } from '../../src/vocab';

/** Every choice of a level, listed by plain loops that do not use the kit's `boardChoices`, and run with the kit's `run`. */
export function bruteForce(level: LevelDef): { wins: number; total: number; minPieces: number } {
  const registry = createRegistry();
  const free = parseGrid(level.rows, LEGEND).free;
  const lines = new Map(buildWorld(level).actors.map((a) => [a.id, a.lines.length]));
  let wins = 0;
  let total = 0;
  let minPieces = Infinity;

  const tryCards = (items: { type: PlacedItem; tile: number }[]): void => {
    const inserts: (CardInsert | null)[] = [];
    const added = new Map<string, number>();
    const next = (c: number): void => {
      if (c === level.cards.length) {
        total++;
        const world = buildWorld(level, items.map((i) => makeItem(i.type, free[i.tile]!.x, free[i.tile]!.y)), inserts.filter((i): i is CardInsert => i !== null), registry);
        run(world, registry);
        if (world.status === 'complete') {
          wins++;
          minPieces = Math.min(minPieces, items.length + inserts.filter((i) => i !== null).length);
        }
        return;
      }
      inserts.push(null);
      next(c + 1);
      inserts.pop();
      for (const [actor, count] of lines) {
        const top = count + (added.get(actor) ?? 0);
        for (let at = 0; at <= top; at++) {
          inserts.push({ actor, at, rule: level.cards[c] as Rule });
          added.set(actor, (added.get(actor) ?? 0) + 1);
          next(c + 1);
          added.set(actor, added.get(actor)! - 1);
          inserts.pop();
        }
      }
    };
    next(0);
  };

  const place = (k: number, chosen: { type: PlacedItem; tile: number }[]): void => {
    if (k === level.items.length) return tryCards(chosen);
    const type = level.items[k]!;
    const before = chosen[k - 1];
    const start = before && before.type === type ? before.tile + 1 : 0;
    for (let tile = start; tile < free.length; tile++) {
      if (chosen.some((c) => c.tile === tile)) continue;
      place(k + 1, [...chosen, { type, tile }]);
    }
  };
  place(0, []);
  return { wins, total, minPieces };
}
