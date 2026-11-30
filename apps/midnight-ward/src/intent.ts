import type { LevelDef } from './levels';
import type { NightRun } from './night';

/** One footprint: the tile a ghost steps onto, and the direction of the step (a unit step on one axis). */
export interface Print {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Where one ghost will walk with the plan on the board. `blocked` is true when it stops before the trail is as long as asked. */
export interface Trail {
  actor: string;
  prints: Print[];
  blocked: boolean;
}

/** How many moves a trail shows on every night. */
export const TRAIL_MOVES = 3;

/** How many moves a trail shows on a level: the whole path in the Prologue (F4.4), three moves elsewhere (F4.1). */
export const trailLimit = (level: LevelDef): number => (level.id === 'prologue' ? Infinity : TRAIL_MOVES);

/**
 * The footprints of every ghost, read from a run of the plan on the board (the engine's own, so no movement rule is written twice).
 * A trail is the ghost's next `limit` moves. It ends after the first bell in which a ghost that has started to move stays where it
 * is, and says so with `blocked`. A ghost that waits for the clock before it moves is waited for. The girl leaves no prints.
 */
export function footprints(run: NightRun, limit: number): Trail[] {
  const { frames } = run.recording;
  const trails: Trail[] = [];
  for (const first of frames[0]!.actors) {
    if (first.kind === 'girl') continue;
    const prints: Print[] = [];
    let blocked = false;
    let before = first.pos;
    for (let bell = 1; bell < frames.length && prints.length < limit; bell++) {
      const now = frames[bell]!.actors.find((a) => a.id === first.id)?.pos;
      if (!now) break;
      if (now.x === before.x && now.y === before.y) {
        if (prints.length > 0) {
          blocked = true;
          break;
        }
        continue;
      }
      prints.push({ x: now.x, y: now.y, dx: Math.sign(now.x - before.x), dy: Math.sign(now.y - before.y) });
      before = now;
    }
    trails.push({ actor: first.id, prints, blocked });
  }
  return trails;
}
