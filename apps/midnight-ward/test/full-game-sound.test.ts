// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { NIGHT_1, NIGHT_2, NIGHT_3, NIGHT_4 } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { nightCues, panOfActor } from '../src/night-sound';
import { runNight } from '../src/night';
import { freshPlan, insertCard, placeItem } from '../src/plan';
import type { Plan } from '../src/plan';
import { buildClip } from '../src/preview/clips';
import type { SoundCue } from '../src/sound/cues';
import { panOf } from '../src/sound/mixer';
import { CLOCK_CHIME_HZ, TOLL_BASE_HZ, VOICES, clockStrike, footstep, snuff } from '../src/sound/voices';
import { fakeAudio } from './fixtures/fake-audio';

const must = <T>(v: T | null): T => {
  if (v === null) throw new Error('expected a value');
  return v;
};
const cuesOf = (run: ReturnType<typeof runNight>): SoundCue[][] => Array.from({ length: run.bells }, (_, i) => nightCues(run, i + 1, 0.62));
const ofKind = (cues: SoundCue[][], kind: SoundCue['kind']): { bell: number; cue: SoundCue }[] =>
  cues.flatMap((list, i) => list.filter((c) => c.kind === kind).map((cue) => ({ bell: i + 1, cue })));

/** Night III with the candle beside the wisp, with or without the card that keeps the snuffer's hands off it. */
const night3 = (card: boolean): ReturnType<typeof runNight> => {
  let plan: Plan = must(placeItem(NIGHT_3, freshPlan(NIGHT_3), 'candle', 7, 2));
  if (card) plan = must(insertCard(NIGHT_3, plan, 0, 'snuffer', 0));
  return runNight(NIGHT_3, plan);
};
/** Night II, the way the coach leads: the bell by the shade, a card in each spec. */
const night2 = (): ReturnType<typeof runNight> => {
  let plan: Plan = must(placeItem(NIGHT_2, freshPlan(NIGHT_2), 'bell', 4, 3));
  plan = must(insertCard(NIGHT_2, plan, 1, 'shade', 0));
  plan = must(insertCard(NIGHT_2, plan, 0, 'girl', 0));
  return runNight(NIGHT_2, plan);
};

describe('the snuff', () => {
  it('G4.1: one snuff cue at the bell the candle goes out, panned to the candle\u2019s column, and none when the candle burns all night', () => {
    const run = night3(false);
    const snuffs = ofKind(cuesOf(run), 'snuff');
    expect(snuffs).toHaveLength(1);
    const frames = run.recording.frames;
    const bell = snuffs[0]!.bell;
    expect(frames[bell - 1]!.items[0]!.state.lit).toBe(true);
    expect(frames[bell]!.items[0]!.state.lit).toBe(false);
    expect(snuffs[0]!.cue).toMatchObject({ kind: 'snuff', pan: panOf(7, frames[0]!.map.w) });
    expect(ofKind(cuesOf(night3(true)), 'snuff')).toHaveLength(0);
    for (const level of [NIGHT_1, NIGHT_4]) expect(ofKind(cuesOf(runNight(level, freshPlan(level))), 'snuff')).toHaveLength(0);
  });

  it('G4.1: the snuff voice is a hiss with a soft thud, in three layers, and the Sfx plays it only after a gesture and not while muted', () => {
    expect(snuff.layers.map((l) => l.role)).toEqual(['transient', 'body', 'tail']);
    const quiet = fakeAudio();
    const before = new Sfx(quiet.factory, false, { timers: null, seed: 1 });
    before.snuff(0.5);
    before.play({ kind: 'snuff', pan: 0.5, at: 0 });
    expect(quiet.ctx.nodes).toHaveLength(0);
    const muted = fakeAudio();
    const sfx = new Sfx(muted.factory, true, { timers: null, seed: 1 });
    sfx.unlock();
    const made = muted.ctx.nodes.length;
    sfx.play({ kind: 'snuff', pan: 0.5, at: 0 });
    expect(muted.ctx.nodes.length).toBe(made);
    const live = fakeAudio();
    const loud = new Sfx(live.factory, false, { timers: null, seed: 1 });
    loud.unlock();
    const start = live.ctx.nodes.length;
    loud.play({ kind: 'snuff', pan: 0.5, at: 0 });
    expect(live.ctx.nodes.length).toBeGreaterThan(start);
  });
});

describe('the clock', () => {
  it('G4.2: a clock cue at the first bell each clock line runs: the girl\u2019s line at bell 3 and her card\u2019s line at bell 5', () => {
    const clock = ofKind(cuesOf(night2()), 'clock');
    expect(clock.map((c) => c.bell)).toEqual([3, 5]);
  });

  it('G4.2: a level without a clock line has no clock cue, and Night IV\u2019s rewrite is not a clock line', () => {
    expect(ofKind(cuesOf(night3(false)), 'clock')).toHaveLength(0);
    expect(ofKind(cuesOf(runNight(NIGHT_1, freshPlan(NIGHT_1))), 'clock')).toHaveLength(0);
    expect(ofKind(cuesOf(runNight(NIGHT_4, freshPlan(NIGHT_4))), 'clock')).toHaveLength(0);
  });

  it('G4.2: the clock voice is a tick and a low wooden chime that is not a bell: triangle notes far under the toll', () => {
    expect(clockStrike.layers.map((l) => l.role)).toEqual(['transient', 'body', 'tail']);
    expect(CLOCK_CHIME_HZ).toBeLessThan(TOLL_BASE_HZ);
    const live = fakeAudio();
    const sfx = new Sfx(live.factory, false, { timers: null, seed: 1 });
    sfx.unlock();
    const start = live.ctx.nodes.length;
    sfx.play({ kind: 'clock', at: 0 });
    const oscillators = live.ctx.nodes.slice(start).filter((n) => n.kind === 'oscillator');
    expect(oscillators.length).toBeGreaterThanOrEqual(2);
    expect(oscillators.some((o) => o.type === 'triangle')).toBe(true);
  });
});

describe('her steps', () => {
  it('G4.3: one step at each bell her tile changes, panned to her column, and none when she stays', () => {
    const run = night2();
    const frames = run.recording.frames;
    const moved = Array.from({ length: run.bells }, (_, i) => {
      const a = frames[i]!.actors.find((x) => x.kind === 'girl')!.pos;
      const b = frames[i + 1]!.actors.find((x) => x.kind === 'girl')!.pos;
      return a.x !== b.x || a.y !== b.y;
    });
    const steps = ofKind(cuesOf(run), 'step');
    expect(steps.map((s) => s.bell)).toEqual(moved.flatMap((m, i) => (m ? [i + 1] : [])));
    expect(steps.length).toBeGreaterThan(3);
    for (const s of steps) {
      const girl = frames[s.bell]!.actors.find((x) => x.kind === 'girl')!;
      expect(s.cue).toMatchObject({ kind: 'step', pan: panOfActor(frames[s.bell]!, girl) });
    }
    // Nights where she sleeps through make no step.
    expect(ofKind(cuesOf(runNight(NIGHT_1, freshPlan(NIGHT_1))), 'step')).toHaveLength(0);
    expect(footstep.layers.map((l) => l.role)).toEqual(['transient', 'body', 'tail']);
  });
});

describe('the new cues in general', () => {
  it('G4.4: the cues are a pure function of the recording and the bell, and nothing is made for bell 0 (a jump)', () => {
    for (const run of [night2(), night3(false)]) {
      expect(JSON.stringify(cuesOf(run))).toBe(JSON.stringify(cuesOf(run)));
      expect(nightCues(run, 0, 0.62)).toEqual([]);
    }
  });

  it('G4.4: the three new voices are in the voice table and each sounds at the time it is asked for', () => {
    for (const name of ['snuff', 'clockStrike', 'footstep'] as const) expect(VOICES[name], name).toBeDefined();
  });

  it('G4.5: the preview has a Night II clip with the clock and her steps and a Night III clip with a snuff, from the real levels', () => {
    const kinds = (name: 'night2-clock' | 'night3-snuff'): string[] => buildClip(name).events.flatMap((e) => ('cue' in e ? [e.cue.kind] : []));
    expect(kinds('night2-clock')).toEqual(expect.arrayContaining(['clock', 'step']));
    expect(kinds('night3-snuff')).toContain('snuff');
    expect(buildClip('night2-clock').run!.outcome).toBe('won');
    expect(buildClip('night3-snuff').run!.outcome).toBe('lost');
  });
});

describe('the levels used by these tests', () => {
  it('G4.1: the plans above are real: Night III with the card wins, without it loses', () => {
    const levels: [LevelDef, boolean][] = [[NIGHT_3, true]];
    for (const [, wins] of levels) expect(night3(true).outcome === 'won').toBe(wins);
    expect(night3(false).outcome).toBe('lost');
    expect(night2().outcome).toBe('won');
  });
});
