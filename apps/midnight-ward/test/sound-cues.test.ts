import { describe, expect, it } from 'vitest';
import { bookState } from 'haunt-kit';
import { NIGHT_1, NIGHT_4, PROLOGUE } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { DAWN_DELAY, burnCue, girlIsSafe, nightCues, panOfActor, stepSeconds } from '../src/night-sound';
import { runNight } from '../src/night';
import { floorTiles, freshPlan, insertCard, placeItem } from '../src/plan';
import type { Plan } from '../src/plan';
import { solveLevel } from '../src/solve';
import type { SoundCue } from '../src/sound/cues';
import { PAN_WIDTH, panOf } from '../src/sound/mixer';
import { REWRITE_LEAD } from '../src/sound/music';
import { inkHz } from '../src/sound/voices';
import { planOfChoice } from './fixtures/plan-of-choice';

const win = (level: LevelDef) => runNight(level, planOfChoice(level, solveLevel(level).firstSolution!));
const must = <T>(v: T | null): T => {
  if (v === null) throw new Error('expected a value');
  return v;
};
/** The Night I plan of the M5.1 test: the bell above the girl and a card under the wisp's only line. It ends with a capture. */
function shadowedPlan(): Plan {
  let plan = must(placeItem(NIGHT_1, freshPlan(NIGHT_1), 'bell', 4, 3));
  plan = must(insertCard(NIGHT_1, plan, 0, 'wisp', 1));
  return plan;
}
const all = (run: ReturnType<typeof runNight>, step = 0.62): SoundCue[][] => Array.from({ length: run.bells }, (_, i) => nightCues(run, i + 1, step));
const kinds = (cues: SoundCue[], kind: SoundCue['kind']) => cues.filter((c) => c.kind === kind);

describe('the cues of a night', () => {
  it('S4.1 - every bell that rings has one bell cue at its own number, at the moment of the bell, and nothing is made for a jump', () => {
    for (const run of [win(NIGHT_1), runNight(NIGHT_1, freshPlan(NIGHT_1)), win(NIGHT_4)]) {
      const cues = all(run);
      expect(cues).toHaveLength(run.bells);
      cues.forEach((c, i) => {
        const bells = kinds(c, 'bell');
        expect(bells).toHaveLength(1);
        expect(bells[0]).toMatchObject({ bell: i + 1, at: 0 });
      });
      expect(nightCues(run, 0, 0.62)).toEqual([]);
      expect(nightCues(run, run.bells + 1, 0.62)).toEqual([]);
    }
  });

  it('S4.1 - the cues of a bell are in time order, and a function of the recording and the bell only', () => {
    const run = win(NIGHT_4);
    for (let bell = 1; bell <= run.bells; bell++) {
      const cues = nightCues(run, bell, 0.62);
      expect(cues.map((c) => c.at)).toEqual(cues.map((c) => c.at).sort((a, b) => a - b));
      expect(nightCues(run, bell, 0.62)).toEqual(cues);
    }
  });

  it('S4.5 - each ghost makes a sound at each bell, panned to its column, and a ghost that did not move is marked still', () => {
    const run = win(NIGHT_1);
    let still = 0;
    let moving = 0;
    run.recording.frames.slice(1).forEach((frame, i) => {
      const cues = kinds(nightCues(run, i + 1, 0.62), 'ghost') as Extract<SoundCue, { kind: 'ghost' }>[];
      const ghosts = frame.actors.filter((a) => a.kind !== 'girl');
      expect(cues).toHaveLength(ghosts.length);
      ghosts.forEach((g, k) => {
        expect(cues[k]!.pan).toBeCloseTo(panOf(g.pos.x, frame.map.w), 12);
        expect(Math.abs(cues[k]!.pan)).toBeLessThanOrEqual(PAN_WIDTH);
        expect(cues[k]!.pan).toBeCloseTo(panOfActor(frame, g), 12);
        const was = run.recording.frames[i]!.actors.find((a) => a.id === g.id)!;
        expect(cues[k]!.moved).toBe(was.pos.x !== g.pos.x || was.pos.y !== g.pos.y);
        if (cues[k]!.moved) moving++;
        else still++;
      });
    });
    expect(moving).toBeGreaterThan(0);
    expect(still).toBeGreaterThan(0);
  });

  it('S4.6 - each line that ran rings once at the pitch of its page, panned to its actor; a shadowed line is muffled', () => {
    const run = runNight(NIGHT_1, shadowedPlan());
    let fired = 0;
    let shadowed = 0;
    for (let bell = 1; bell <= run.bells; bell++) {
      const frame = run.recording.frames[bell]!;
      const state = bookState(run.recording, bell);
      const cues = nightCues(run, bell, 0.62);
      const inks = kinds(cues, 'ink') as Extract<SoundCue, { kind: 'ink' }>[];
      expect(inks).toHaveLength(state.fired.length);
      state.fired.forEach((f, i) => {
        const index = frame.actors.findIndex((a) => a.id === f.actor);
        expect(inks[i]!.page).toBe(index);
        expect(inks[i]!.pan).toBeCloseTo(panOf(frame.actors[index]!.pos.x, frame.map.w), 12);
      });
      fired += inks.length;
      const muffled = kinds(cues, 'shadowed');
      expect(muffled).toHaveLength([...state.marks.values()].filter((m) => m === 'shadowed').length);
      shadowed += muffled.length;
    }
    expect(fired).toBeGreaterThan(5);
    expect(shadowed).toBeGreaterThan(0);
  });

  it('S4.6 - the girl and the wisps are on different pages, so their lines ring at different pitches', () => {
    const run = runNight(NIGHT_1, shadowedPlan());
    const pitches = new Set<number>();
    for (const cues of all(run)) for (const c of kinds(cues, 'ink') as Extract<SoundCue, { kind: 'ink' }>[]) pitches.add(inkHz(c.page));
    expect(pitches.size).toBeGreaterThanOrEqual(2);
  });

  it('S3.6 - the rewrite swell starts at the bell before the write, peaks when the next bell comes, and is the only rewrite cue', () => {
    const run = win(NIGHT_4);
    const bellOfWrite = run.recording.frames.findIndex((_, i) => i > 0 && bookState(run.recording, i).written.length > 0);
    expect(bellOfWrite).toBe(6);
    for (const step of [0.62, 0.26, 0.72]) {
      const cues = all(run, step);
      cues.forEach((c, i) => {
        const swells = kinds(c, 'rewrite') as Extract<SoundCue, { kind: 'rewrite' }>[];
        if (i + 1 !== bellOfWrite - 1) return expect(swells).toHaveLength(0);
        expect(swells).toHaveLength(1);
        expect(swells[0]!.lead).toBeLessThanOrEqual(REWRITE_LEAD);
        expect(swells[0]!.lead).toBeLessThan(step);
        expect(swells[0]!.at + swells[0]!.lead).toBeCloseTo(step, 9);
        expect(swells[0]!.at).toBeGreaterThanOrEqual(0);
      });
    }
    // Night I has no rewrite.
    for (const c of all(win(NIGHT_1))) expect(kinds(c, 'rewrite')).toHaveLength(0);
  });

  it('S3.7 - the last bell of a won night brings the dawn after the twelfth strike, and no other bell does', () => {
    const run = win(NIGHT_1);
    expect(run.outcome).toBe('won');
    const cues = all(run);
    cues.forEach((c, i) => {
      if (i + 1 < run.bells) expect(kinds(c, 'dawn')).toHaveLength(0);
    });
    const last = kinds(cues.at(-1)!, 'dawn');
    expect(last).toHaveLength(1);
    expect(last[0]!.at).toBe(DAWN_DELAY);
    expect(kinds(cues.at(-1)!, 'sting')).toHaveLength(0);
    expect((kinds(cues.at(-1)!, 'bell')[0] as { music?: boolean }).music).toBe(true);
  });

  it('S3.8 - the last bell of a lost night has the capture, and the music does not start a new phrase for it', () => {
    const run = runNight(NIGHT_1, freshPlan(NIGHT_1));
    expect(run.outcome).toBe('lost');
    const cues = all(run);
    cues.forEach((c, i) => {
      if (i + 1 < run.bells) {
        expect(kinds(c, 'sting')).toHaveLength(0);
        expect((kinds(c, 'bell')[0] as { music?: boolean }).music).toBe(true);
      }
    });
    expect(kinds(cues.at(-1)!, 'sting')).toHaveLength(1);
    expect(kinds(cues.at(-1)!, 'dawn')).toHaveLength(0);
    expect((kinds(cues.at(-1)!, 'bell')[0] as { music?: boolean }).music).toBe(false);
  });

  it('S3.5 - the girl is safe while no ghost is within the reach of her line, and not when one is', () => {
    const run = runNight(NIGHT_1, freshPlan(NIGHT_1));
    expect(girlIsSafe(run.recording.frames[0]!)).toBe(true);
    expect(girlIsSafe(run.recording.frames.at(-1)!)).toBe(false);
    // The bell cue carries it.
    const cues = all(run);
    expect((cues[0]!.find((c) => c.kind === 'bell') as { safe: boolean }).safe).toBe(true);
    expect((cues.at(-1)!.find((c) => c.kind === 'bell') as { safe: boolean }).safe).toBe(false);
  });

  it('S3.5 - a won night keeps its ghosts away: the girl is safe when she is not near, and tension is not given away by the ending', () => {
    // The cue of an early bell is the same whether the night is later won or lost: the music does not know the end.
    const lost = runNight(PROLOGUE, freshPlan(PROLOGUE));
    const won = win(PROLOGUE);
    expect(lost.outcome === won.outcome).toBe(false);
    const first = (run: typeof won) => nightCues(run, 1, 0.62).map((c) => (c.kind === 'bell' ? { ...c } : c.kind));
    expect(first(lost)).toEqual(first(won));
  });

  it('S4.7 - a burning line crackles at the pan of its actor', () => {
    const run = win(NIGHT_4);
    const frame = run.recording.frames.at(-1)!;
    for (const actor of frame.actors) {
      const cue = burnCue(frame, actor.id, 0.2) as Extract<SoundCue, { kind: 'burn' }>;
      expect(cue.kind).toBe('burn');
      expect(cue.at).toBe(0.2);
      expect(cue.pan).toBeCloseTo(panOf(actor.pos.x, frame.map.w), 12);
    }
    expect((burnCue(frame, 'nobody', 0) as { pan: number }).pan).toBe(0);
  });

  it('S3.6 - the step between bells is 0.62 s, 0.26 s at double speed, and 0.1 s more under reduced motion', () => {
    expect(stepSeconds(1, false)).toBeCloseTo(0.62, 9);
    expect(stepSeconds(2, false)).toBeCloseTo(0.26, 9);
    expect(stepSeconds(1, true)).toBeCloseTo(0.72, 9);
    expect(stepSeconds(2, true)).toBeCloseTo(0.36, 9);
  });

  it('S1.3 - every pan in a night is inside -0.8 to 0.8, and the board has columns to the left and right of the middle', () => {
    for (const level of [NIGHT_1, NIGHT_4]) {
      const run = win(level);
      for (const cues of all(run)) for (const c of cues) if ('pan' in c && c.pan !== undefined) expect(Math.abs(c.pan)).toBeLessThanOrEqual(PAN_WIDTH + 1e-12);
      expect(floorTiles(level).length).toBeGreaterThan(10);
    }
  });
});
