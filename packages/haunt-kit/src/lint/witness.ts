import type { World } from '../world/types';

/** Items of this type (followed by a condition id) mark the conditions that a witness world assumes true. */
export const WITNESS_PREFIX = 'witness:';

/**
 * The condition ids a lint world assumes true. An app's condition tests read this to say whether the condition
 * follows from the witness; the kit has no idea what the conditions mean.
 */
export function witnesses(world: World): string[] {
  const ids: string[] = [];
  for (const item of world.items) {
    if (item.type.startsWith(WITNESS_PREFIX)) ids.push(item.type.slice(WITNESS_PREFIX.length));
  }
  return ids;
}
