import { HINTS } from './coach';
import type { LevelDef } from './levels';
import { floorTiles, isFreeTile } from './plan';
import type { Plan, Selection } from './plan';
import type { Tile } from './render/surface';
import type { PlacedItem } from './vocab';

/**
 * The tiles that glow while an item is selected (F5.1): every plain floor tile that holds nothing, which is exactly where the item
 * may go. With a card, or with nothing, selected, no tile glows.
 */
export function glowTiles(level: LevelDef, plan: Plan, selection: Selection | null): Tile[] {
  if (selection?.kind !== 'item') return [];
  return floorTiles(level)
    .filter((t) => isFreeTile(level, plan, t.x, t.y))
    .map((t) => ({ x: t.x, y: t.y }));
}

/**
 * The tile that glows strongest: where an item blocks the only way through (F2.4). Only the Prologue says so, because its one lesson is
 * where the salt goes; on the other nights finding the tile is the puzzle. It is the tile of the coach's own solution for the level.
 */
export function strongTile(level: LevelDef, plan: Plan, type: PlacedItem): Tile | null {
  if (level.id !== 'prologue') return null;
  const wanted = HINTS[level.id]?.items.find((i) => i.type === type);
  return wanted && isFreeTile(level, plan, wanted.x, wanted.y) ? { x: wanted.x, y: wanted.y } : null;
}
