// The clips of `node scripts/audio-preview.mjs`: what plays, and when. A clip is a timeline built from the real levels
// and the real recorded nights, with the same cues the play screen makes. `runTimeline` plays one on any `Sfx` by
// stepping a clock by hand, so that the same code that runs in the page renders offline.
import type { BoardChoice } from 'haunt-kit';
import type { Sfx } from '../audio';
import { NIGHT_1, NIGHT_4 } from '../levels';
import type { LevelDef } from '../levels';
import { runNight } from '../night';
import { floorTiles, freshPlan, insertCard, placeItem } from '../plan';
import type { Plan } from '../plan';
import type { NightRun } from '../night';
import { burnCue, dawnBurns, nightCues, stepSeconds } from '../night-sound';
import { levelChoices } from '../solve';
import type { SoundCue } from '../sound/cues';
import type { StepClock } from '../sound/clock';

export const CLIP_NAMES = ['title', 'planning', 'night1-loss', 'night1-win', 'night4-rewrite'] as const;
export type ClipName = (typeof CLIP_NAMES)[number];

export const SAMPLE_RATE = 44100;
/** The seed of every clip, so that two renders are the same. The game seeds from the time. */
export const SEED = 20260;

export type TimelineEvent = { t: number } & ({ scene: 'title' | 'planning' | 'night' } | { cue: SoundCue });

export interface Clip {
  name: ClipName;
  seconds: number;
  events: TimelineEvent[];
  /** The part of the clip that is the night (from Ring midnight to a second after the last bell), or the whole clip. */
  window: [from: number, to: number];
  /** The night that plays, if any. */
  run: NightRun | null;
}

/** The plan that equals a choice of the solver: the items on their tiles, the cards inserted in card order. */
export function planOfChoice(level: LevelDef, choice: BoardChoice): Plan {
  const tiles = floorTiles(level);
  let plan = freshPlan(level);
  level.items.forEach((type, k) => {
    const tile = tiles[choice.tiles[k]!]!;
    plan = placeItem(level, plan, type, tile.x, tile.y) ?? plan;
  });
  choice.cards.forEach((place, c) => {
    if (place) plan = insertCard(level, plan, c, place.actor, place.at) ?? plan;
  });
  return plan;
}

/**
 * The night of a level that the clip plays: for a win, the first winning plan in which a line burns at dawn (or the first
 * winning plan); for a loss, the losing plan that lasts the most bells.
 */
export function pickRun(level: LevelDef, outcome: 'won' | 'lost'): NightRun {
  if (outcome === 'won') {
    let first: NightRun | null = null;
    for (const choice of levelChoices(level).choices()) {
      const run = runNight(level, planOfChoice(level, choice));
      if (run.outcome !== 'won') continue;
      if (run.burned > 0) return run;
      first ??= run;
    }
    if (!first) throw new Error(`${level.name} has no winning plan`);
    return first;
  }
  let best: NightRun | null = null;
  for (const choice of levelChoices(level).choices()) {
    const run = runNight(level, planOfChoice(level, choice));
    if (run.outcome === 'lost' && (best === null || run.bells > best.bells)) best = run;
  }
  if (!best) throw new Error(`${level.name} has no losing plan`);
  return best;
}

/** The events of a night that begins at `ring` seconds: Ring midnight, then a bell every replay step (620 ms). */
function nightEvents(run: NightRun, ring: number): { events: TimelineEvent[]; lastBell: number } {
  const step = stepSeconds(1, false);
  const events: TimelineEvent[] = [{ t: ring, scene: 'night' }];
  for (let bell = 1; bell <= run.bells; bell++) {
    const t = ring + (bell - 1) * step;
    for (const cue of nightCues(run, bell, step)) events.push({ t, cue });
  }
  const lastBell = ring + (run.bells - 1) * step;
  const frame = run.recording.frames[run.bells]!;
  for (const burning of dawnBurns(run)) events.push({ t: lastBell + burning.delayMs / 1000, cue: burnCue(frame, burning.actor, 0) });
  return { events, lastBell };
}

export function buildClip(name: ClipName): Clip {
  switch (name) {
    case 'title':
      return { name, seconds: 20, events: [{ t: 0, scene: 'title' }], window: [0, 20], run: null };
    case 'planning':
      return { name, seconds: 20, events: [{ t: 0, scene: 'planning' }], window: [0, 20], run: null };
    case 'night1-loss':
    case 'night1-win': {
      const run = pickRun(NIGHT_1, name === 'night1-loss' ? 'lost' : 'won');
      const ring = 2;
      const { events, lastBell } = nightEvents(run, ring);
      return { name, seconds: 25, events: [{ t: 0, scene: 'planning' }, ...events], window: [ring, lastBell + 1], run };
    }
    case 'night4-rewrite': {
      const run = pickRun(NIGHT_4, 'won');
      const { events } = nightEvents(run, 0.5);
      return { name, seconds: 10, events: [{ t: 0, scene: 'planning' }, ...events], window: [0, 10], run };
    }
  }
}

/** How often the sound system is pumped while a timeline is stepped, in seconds. */
export const STEP = 0.05;

/**
 * Plays a clip on a sound system whose clock is `clock`: steps the clock, fires each event at its time, and pumps what
 * schedules ahead (the ambience and the music). Call it before an offline context renders.
 */
export function runTimeline(sfx: Sfx, clock: StepClock, clip: Clip): void {
  sfx.unlock();
  let t = 0;
  const advance = (to: number): void => {
    while (t + STEP < to) {
      t += STEP;
      clock.set(t);
      sfx.pump();
    }
    t = to;
    clock.set(to);
    sfx.pump();
  };
  const events = [...clip.events].sort((a, b) => a.t - b.t);
  for (const event of events) {
    advance(event.t);
    if ('scene' in event) sfx.scene(event.scene);
    else sfx.play(event.cue, event.t);
  }
  advance(clip.seconds);
}
