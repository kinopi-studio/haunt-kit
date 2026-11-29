import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { Ambience, BED, EVENT_GAP, EVENT_KINDS, EVENT_VOICES, FIRST_GAP, nextEvent, planEvents } from '../src/sound/ambience';
import type { EventKind } from '../src/sound/ambience';
import { PAN_WIDTH, Mixer } from '../src/sound/mixer';
import { NoiseBank } from '../src/sound/noise';
import { seeded } from '../src/sound/random';
import type { Rig } from '../src/sound/synth';
import { toll } from '../src/sound/voices';
import { FakeNode, FakeParam, fakeAudio, param } from './fixtures/fake-audio';

const rigOf = (seed = 4) => {
  const made = fakeAudio();
  const mixer = new Mixer(made.asContext, seeded(1));
  const rig: Rig = { ctx: made.asContext, mixer, noise: new NoiseBank(made.asContext), random: seeded(seed), bend: null };
  const base = made.ctx.nodes.length;
  return { ...made, mixer, rig, made: () => made.ctx.nodes.slice(base) };
};
const peaks = (nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'gain' && param(n, 'gain').events.length >= 2).map((n) => param(n, 'gain').peak);

describe('the beds', () => {
  const started = () => {
    const r = rigOf();
    let now = 100;
    const ambience = new Ambience(r.rig, seeded(9), () => now);
    ambience.pump(100.5);
    return { ...r, ambience, setNow: (t: number) => (now = t) };
  };

  it('S2.1 - the room tone is looped brown noise through a low-pass filter into a quiet gain on the ambience bus, and its level drifts', () => {
    const { made, ctx, mixer } = started();
    const loops = made().filter((n) => n.kind === 'source' && n.loop === true);
    expect(loops).toHaveLength(2);
    const brown = loops[0]!;
    const filter = brown.outputs[0] as FakeNode;
    expect(filter.kind).toBe('biquad');
    expect(filter.type).toBe('lowpass');
    expect(param(filter, 'frequency').value).toBeLessThanOrEqual(220);
    const gain = filter.outputs[0] as FakeNode;
    expect(param(gain, 'gain').value).toBe(BED.room);
    expect(BED.room).toBeLessThan(0.05);
    expect(ctx.reaches(gain, mixer.ambience as unknown as FakeNode)).toBe(true);
    // A slow oscillator moves the level.
    const lfos = made().filter((n) => n.kind === 'oscillator' && param(n, 'frequency').value < 0.1);
    const moves = lfos.filter((l) => (l.outputs[0] as FakeNode).outputs.includes(param(gain, 'gain') as never));
    expect(moves).toHaveLength(1);
  });

  it('S2.2 - the wind is noise through a band-pass whose centre and level follow slow oscillators', () => {
    const { made } = started();
    const pink = made().find((n) => n.kind === 'source' && n.loop === true && ((n.outputs[0] as FakeNode).type as string) === 'bandpass')!;
    const band = pink.outputs[0] as FakeNode;
    const gain = band.outputs[0] as FakeNode;
    const lfos = made().filter((n) => n.kind === 'oscillator' && param(n, 'frequency').value < 0.1);
    const targets = lfos.map((l) => (l.outputs[0] as FakeNode).outputs[0] as FakeParam);
    expect(targets).toContain(param(band, 'frequency'));
    expect(targets).toContain(param(gain, 'gain'));
    expect(lfos.every((l) => param(l, 'frequency').value > 0.01)).toBe(true);
  });

  it('S2.1 - the beds start once, at the first pump, and stop and start again on request', () => {
    const { ambience, made } = started();
    const count = made().length;
    ambience.pump(101);
    expect(made().length).toBe(count);
    expect(ambience.running).toBe(true);
    ambience.stop(102);
    expect(ambience.running).toBe(false);
    ambience.pump(103);
    expect(ambience.running).toBe(true);
  });
});

describe('the events', () => {
  it('S2.3 - the gap between two events is 10 to 25 s, the first is 4 to 10 s in, no kind repeats and pans stay inside 0.8', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), fc.integer({ min: 0, max: 500 }), (seed, from) => {
        const events = planEvents(seeded(seed), from, from + 1200);
        if (events.length < 30) return false;
        events.forEach((e, i) => {
          const gap = e.t - (i === 0 ? from : events[i - 1]!.t);
          const [lo, hi] = i === 0 ? [FIRST_GAP.min, FIRST_GAP.max] : [EVENT_GAP.min, EVENT_GAP.max];
          if (gap < lo || gap > hi) throw new Error(`gap ${gap} at ${i}`);
          if (i > 0 && e.kind === events[i - 1]!.kind) throw new Error('repeat');
          if (!EVENT_KINDS.includes(e.kind)) throw new Error('kind');
          if (Math.abs(e.pan) > PAN_WIDTH) throw new Error('pan');
        });
        return events.every((e) => e.t >= from && e.t < from + 1200);
      }),
      { numRuns: 60 },
    );
  });

  it('S2.3 - events are rare: about one every 17 seconds, never more than one every ten', () => {
    const events = planEvents(seeded(3), 0, 3600);
    const gaps = events.slice(1).map((e, i) => e.t - events[i]!.t);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(25);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeGreaterThan(15);
    expect(mean).toBeLessThan(20);
  });

  it('S2.3 - all five kinds come up, and the kind after another is never the same', () => {
    const events = planEvents(seeded(11), 0, 5000);
    expect(new Set(events.map((e) => e.kind))).toEqual(new Set(EVENT_KINDS));
    for (const kind of EVENT_KINDS) {
      for (let s = 0; s < 40; s++) expect(nextEvent(seeded(s), 0, kind).kind).not.toBe(kind);
    }
  });

  it('S2.4 - the same seed gives the same events, another seed gives others', () => {
    expect(planEvents(seeded(5), 0, 300)).toEqual(planEvents(seeded(5), 0, 300));
    expect(planEvents(seeded(5), 0, 300)).not.toEqual(planEvents(seeded(6), 0, 300));
  });

  it('S2.4 - the random source is injected: a source that always says 0 gives the shortest gaps, and one near 1 the longest', () => {
    const low = planEvents(() => 0, 0, 100);
    expect(low[0]!.t).toBe(FIRST_GAP.min);
    expect(low[1]!.t - low[0]!.t).toBe(EVENT_GAP.min);
    expect(low.every((e) => e.pan === -PAN_WIDTH)).toBe(true);
    const high = planEvents(() => 0.999999, 0, 100);
    expect(high[0]!.t).toBeCloseTo(FIRST_GAP.max, 3);
    expect(high[1]!.t - high[0]!.t).toBeCloseTo(EVENT_GAP.max, 3);
  });

  it('S2.4 - the ambience plays the events its random source plans, on the ambience bus, at their time and pan', () => {
    const r = rigOf();
    let now = 0;
    const ambience = new Ambience(r.rig, seeded(21), () => now);
    const planned = planEvents(seeded(21), 0, 100);
    for (now = 0; now < 100; now += 0.05) ambience.pump(now + 0.6);
    expect(ambience.played.map((e) => [e.kind, e.pan])).toEqual(planned.filter((e) => e.t < 100.5).map((e) => [e.kind, e.pan]));
    expect(ambience.played.length).toBeGreaterThanOrEqual(4);
    // Every event reaches the ambience bus, and none goes to the sfx bus directly.
    expect(r.ctx.into(r.mixer.sfx as unknown as FakeNode).filter((n) => n.kind !== 'gain')).toHaveLength(0);
  });

  it('S2.3 - a pump that comes late plans again from now and does not play the events it missed', () => {
    const r = rigOf();
    let now = 0;
    const ambience = new Ambience(r.rig, seeded(2), () => now);
    ambience.pump(0.6);
    now = 1000;
    ambience.pump(1000.6);
    expect(ambience.played).toHaveLength(0);
    now = 1011;
    ambience.pump(1011.6);
    expect(ambience.played.length).toBeLessThanOrEqual(1);
  });

  it('S2.5 - every event is layered (a transient, a body and a tail) and at least 12 dB quieter than a toll', () => {
    const t = rigOf();
    toll.play(t.rig, 20, { bell: 1 });
    const tollPeak = Math.max(...peaks(t.made()));
    for (const kind of EVENT_KINDS) {
      const voice = EVENT_VOICES[kind];
      expect(voice.layers.map((l) => l.role), kind).toEqual(['transient', 'body', 'tail']);
      for (let seed = 1; seed <= 6; seed++) {
        const r = rigOf(seed);
        voice.play(r.rig, 20, { pan: 0.3 });
        const top = Math.max(...peaks(r.made()), ...r.made().filter((n) => n.kind === 'oscillator').map(() => 0));
        expect(20 * Math.log10(top / tollPeak), `${kind} ${seed}`).toBeLessThanOrEqual(-12);
        expect(r.made().filter((n) => n.started !== null && n.started >= 20).length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('S2.5 - an event voice is panned by its pan and plays on the ambience bus', () => {
    for (const kind of EVENT_KINDS as readonly EventKind[]) {
      const r = rigOf();
      EVENT_VOICES[kind].play(r.rig, 20, { pan: -0.7 });
      const panner = r.made().find((n) => n.kind === 'panner')!;
      expect(param(panner, 'pan').value).toBe(-0.7);
      expect(panner.outputs).toEqual([r.mixer.ambience]);
    }
  });
});

describe('the ambience through Sfx', () => {
  const rig = (options: ConstructorParameters<typeof Sfx>[2] = {}, muted = false) => {
    const made = fakeAudio();
    const sfx = new Sfx(made.factory, muted, { timers: null, ...options });
    return { ...made, sfx };
  };

  it('S2.1 - unlock starts the beds at once', () => {
    const { ctx, sfx } = rig({ seed: 1 });
    sfx.unlock();
    expect(sfx.ambience?.running).toBe(true);
    expect(ctx.ofKind('source').filter((s) => s.loop === true)).toHaveLength(2);
  });

  it('S2.4 - an injected random source decides the events, and the same source gives the same house', () => {
    const run = (source: () => number) => {
      const { ctx, sfx } = rig({ random: source });
      sfx.unlock();
      for (let t = 0; t < 120; t += 0.15) {
        ctx.currentTime = t;
        sfx.pump();
      }
      return sfx.ambience!.played;
    };
    const a = run(seeded(8));
    expect(a).toEqual(run(seeded(8)));
    expect(a.length).toBeGreaterThanOrEqual(5);
    expect(a).not.toEqual(run(seeded(9)));
  });

  it('S2.4 - the default source is seeded: the same seed option gives the same events', () => {
    const run = (seed: number) => {
      const { ctx, sfx } = rig({ seed });
      sfx.unlock();
      for (let t = 0; t < 90; t += 0.15) {
        ctx.currentTime = t;
        sfx.pump();
      }
      return sfx.ambience!.played.map((e) => [e.t, e.kind]);
    };
    expect(run(4)).toEqual(run(4));
    expect(run(4)).not.toEqual(run(5));
  });

  it('S1.5 - while the sound is off the ambience plans nothing, and when it comes on again it starts from now', () => {
    const { ctx, sfx } = rig({ seed: 2 }, true);
    sfx.unlock();
    ctx.currentTime = 500;
    sfx.pump();
    expect(sfx.ambience?.running).toBe(false);
    expect(sfx.ambience!.played).toHaveLength(0);
    sfx.setMuted(false);
    sfx.pump();
    expect(sfx.ambience?.running).toBe(true);
  });

  it('S6.1 - the sound system can be pumped by hand, for an offline render, with no timer at all', () => {
    const { sfx } = rig({ seed: 2 });
    sfx.unlock();
    expect(() => sfx.pump(5)).not.toThrow();
    sfx.dispose();
  });
});
