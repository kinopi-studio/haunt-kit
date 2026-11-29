// What a night sounds like, bell by bell. A pure function of the recorded night and the bell, so that the play screen and
// the offline render (`scripts/audio-preview.mjs`) make the same cues. It reads the recording and nothing else.
import { bookState, distance } from 'haunt-kit';
import type { Actor, World } from 'haunt-kit';
import type { NightRun } from './night';
import type { SoundCue } from './sound/cues';
import { panOf } from './sound/mixer';
import { REWRITE_LEAD } from './sound/music';
import { GHOST_KINDS, NEAR } from './vocab';

const isGhost = (a: Actor): boolean => (GHOST_KINDS as readonly string[]).includes(a.kind);

/** The girl is safe when no ghost is within her reach (the distance at which `the girl is near` is true). */
export function girlIsSafe(frame: World): boolean {
  const girl = frame.actors.find((a) => a.kind === 'girl');
  if (!girl) return true;
  return frame.actors.every((a) => !isGhost(a) || distance(a.pos, girl.pos) > NEAR.girl);
}

const CLOCK_CONDITIONS = ['tick_after', 'tick_is'];

/** The ids of the lines that read the clock and ran at bell `cursor`. */
function clockLinesFired(recording: NightRun['recording'], cursor: number): number[] {
  const frame = recording.frames[cursor]!;
  const isClockLine = new Set(frame.actors.flatMap((a) => a.lines.filter((l) => CLOCK_CONDITIONS.includes(l.rule.cond)).map((l) => l.id)));
  return (recording.traces[cursor - 1]?.turns ?? []).flatMap((t) => (t.firedId != null && isClockLine.has(t.firedId) ? [t.firedId] : []));
}

/** The ids of the clock lines that ran at any bell before `cursor`. */
function clockLinesBefore(recording: NightRun['recording'], cursor: number): Set<number> {
  const ids = new Set<number>();
  for (let bell = 1; bell < cursor; bell++) for (const id of clockLinesFired(recording, bell)) ids.add(id);
  return ids;
}

/** Where an actor is heard from: -0.8 at the left column to +0.8 at the right. */
export const panOfActor = (frame: World, actor: Actor): number => panOf(actor.pos.x, frame.map.w);

/** Seconds between two bells at a replay speed (1 or 2). The play screen's bar uses the same numbers. */
export const stepSeconds = (speed: number, reduced: boolean): number => ((speed === 2 ? 260 : 620) + (reduced ? 100 : 0)) / 1000;

/** How long after the bell the dawn comes in, so that the twelfth strike is heard first. */
export const DAWN_DELAY = 0.7;

/**
 * The cues of bell `cursor` (1 to the number of bells). Times are in seconds after the bell. `step` is the time to the next
 * bell, used to start the rewrite's swell early enough to peak at the moment the red ink appears.
 */
export function nightCues(run: NightRun, cursor: number, step: number): SoundCue[] {
  const { recording } = run;
  if (cursor < 1 || cursor > run.bells) return [];
  const frame = recording.frames[cursor]!;
  const before = recording.frames[cursor - 1]!;
  const atEnd = cursor === run.bells;
  const lost = atEnd && run.outcome === 'lost';
  const won = atEnd && run.outcome === 'won';
  const state = bookState(recording, cursor);
  const cues: SoundCue[] = [{ kind: 'bell', at: 0, bell: cursor, safe: girlIsSafe(frame), music: !lost }];

  // Each ghost moves, or stays: a breath, panned to where it is.
  let n = 0;
  for (const actor of frame.actors) {
    if (!isGhost(actor)) continue;
    const was = before.actors.find((a) => a.id === actor.id);
    const moved = !was || was.pos.x !== actor.pos.x || was.pos.y !== actor.pos.y;
    cues.push({ kind: 'ghost', at: 0.05 + 0.03 * n++, pan: panOfActor(frame, actor), moved });
  }

  // Each line that ran rings once, at the pitch of its page. A line that was true but shadowed is muffled.
  const page = (id: string): number => frame.actors.findIndex((a) => a.id === id);
  let slot = 0;
  for (const fired of state.fired) {
    const actor = frame.actors.find((a) => a.id === fired.actor)!;
    cues.push({ kind: 'ink', at: 0.12 + 0.1 * slot++, page: page(fired.actor), pan: panOfActor(frame, actor) });
  }
  for (const actor of frame.actors) {
    for (const line of actor.lines) {
      if (state.marks.get(line.id) !== 'shadowed') continue;
      cues.push({ kind: 'shadowed', at: 0.12 + 0.1 * slot++, page: page(actor.id), pan: panOfActor(frame, actor) });
    }
  }

  // A candle that was lit a bell ago and is out now has been snuffed: a hiss, panned to the candle.
  before.items.forEach((item, i) => {
    const now = frame.items[i];
    if (item.type === 'candle' && item.state.lit === true && now && now.state.lit !== true) {
      cues.push({ kind: 'snuff', at: 0.1, pan: panOf(now.pos.x, frame.map.w) });
    }
  });

  // The first bell at which a line that reads the clock runs: a tick and a low chime.
  if (clockLinesFired(recording, cursor).some((id) => !clockLinesBefore(recording, cursor).has(id))) cues.push({ kind: 'clock', at: 0.2 });

  // The girl walks: one soft step, panned to her column, and none when she stays where she is.
  const girlNow = frame.actors.find((a) => a.kind === 'girl');
  const girlWas = before.actors.find((a) => a.kind === 'girl');
  if (girlNow && girlWas && (girlNow.pos.x !== girlWas.pos.x || girlNow.pos.y !== girlWas.pos.y)) {
    cues.push({ kind: 'step', at: 0.18, pan: panOfActor(frame, girlNow) });
  }

  // The wisp of Night IV writes a new first line at a bell: the swell starts before it, to peak when the red ink appears.
  if (cursor < run.bells && bookState(recording, cursor + 1).written.length > 0) {
    const lead = Math.min(REWRITE_LEAD, step * 0.9);
    cues.push({ kind: 'rewrite', at: Math.max(0, step - lead), lead });
  }

  if (lost) cues.push({ kind: 'sting', at: 0.05 });
  if (won) cues.push({ kind: 'dawn', at: DAWN_DELAY });
  return cues.sort((a, b) => a.at - b.at);
}

/** A line burns this many milliseconds after the dawn begins, and each one 120 ms after the one before. */
export const BURN_DELAY_MS = 450;
export const BURN_STAGGER_MS = 120;

/** The lines that burn to ash at dawn, in the order they burn, and when (milliseconds after the dawn begins). */
export function burnPlan(frame: World, marks: ReadonlyMap<number, string>): { actor: string; lineId: number; delayMs: number }[] {
  const plan: { actor: string; lineId: number; delayMs: number }[] = [];
  let order = 0;
  for (const actor of frame.actors) {
    for (const line of actor.lines) {
      const delayMs = BURN_STAGGER_MS * order++ + BURN_DELAY_MS;
      if (marks.get(line.id) === 'ash') plan.push({ actor: actor.id, lineId: line.id, delayMs });
    }
  }
  return plan;
}

/** The lines that burn at the dawn of a won night, with when each burns. */
export function dawnBurns(run: NightRun): { actor: string; lineId: number; delayMs: number }[] {
  if (run.outcome !== 'won') return [];
  return burnPlan(run.recording.frames[run.bells]!, bookState(run.recording, run.bells, { final: true }).marks);
}

/** One burning line at dawn: a crackle at the pan of its actor. */
export function burnCue(frame: World, actorId: string, at: number): SoundCue {
  const actor = frame.actors.find((a) => a.id === actorId);
  return { kind: 'burn', at, pan: actor ? panOfActor(frame, actor) : 0 };
}
