import { distance } from 'haunt-kit';
import type { GridMap, Pos, Recording } from 'haunt-kit';
import { SHORT_NAMES } from '../check';
import { scared, triggered } from '../level';
import { EXIT_LIGHT, FOG, FOG_MACHINE, JUMP_SCARE, LIGHT, VISITOR } from '../vocab';

/**
 * What the monitor is showing. `standby`: the house before a check. `searching`: the short beat while the
 * check is on screen. `footage`: a failing walk. `clear`: a sample walk of a safe check.
 */
export type MonitorMode = 'standby' | 'searching' | 'footage' | 'clear';

/** Everything the canvas needs to draw one bell. A pure function of a recording and a cursor. */
export interface MonitorFrame {
  mode: MonitorMode;
  bell: number;
  horizon: number;
  map: GridMap;
  visitor: Pos;
  /** Where the visitor stood one bell earlier (the same tile at bell 0). */
  previous: Pos;
  /** The tiles the visitor stood on from bell 0 to now. */
  trail: Pos[];
  jumpScare: Pos;
  fogMachine: Pos;
  exitLight: Pos;
  fogOn: boolean;
  lightOn: boolean;
  /** The jump-scare ran a line that triggers it on this bell. */
  trigger: boolean;
  /** It triggered with a visitor within reach, so the guest got a scare. */
  scared: boolean;
  /** Steps from the visitor to the jump-scare. */
  jumpDistance: number;
  /** A property broke on this bell. */
  violation: { property: string; short: string } | null;
}

/** `20:00:00` plus 5 seconds per bell. */
export function timecode(bell: number): string {
  const total = 5 * bell;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `20:${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

const posOf = (frame: Recording['frames'][number], id: string): Pos => {
  const actor = frame.actors.find((a) => a.id === id);
  if (!actor) throw new Error(`there is no actor "${id}" in the recording`);
  return { x: actor.pos.x, y: actor.pos.y };
};

/** The frame of a recording at a cursor from 0 to the number of bells. Throws a `RangeError` for any other cursor. */
export function monitorFrame(recording: Recording, cursor: number, mode: MonitorMode): MonitorFrame {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= recording.frames.length) {
    throw new RangeError(`cursor ${cursor} is outside 0..${recording.frames.length - 1}`);
  }
  const world = recording.frames[cursor]!;
  const trace = cursor > 0 ? recording.traces[cursor - 1]! : null;
  const visitor = posOf(world, VISITOR);
  const jumpScare = posOf(world, JUMP_SCARE);
  const violation = trace?.violation ?? null;
  return {
    mode,
    bell: cursor,
    horizon: world.horizon,
    map: world.map,
    visitor,
    previous: posOf(recording.frames[Math.max(0, cursor - 1)]!, VISITOR),
    trail: recording.frames.slice(0, cursor + 1).map((f) => posOf(f, VISITOR)),
    jumpScare,
    fogMachine: posOf(world, FOG_MACHINE),
    exitLight: posOf(world, EXIT_LIGHT),
    fogOn: world.items.some((i) => i.type === FOG && i.state.on === true),
    lightOn: !world.items.some((i) => i.type === LIGHT && i.state.on === false),
    trigger: trace !== null && triggered(world, trace),
    scared: trace !== null && scared(world, trace),
    jumpDistance: distance(visitor, jumpScare),
    violation: violation ? { property: violation.property, short: SHORT_NAMES[violation.property] ?? violation.message } : null,
  };
}
