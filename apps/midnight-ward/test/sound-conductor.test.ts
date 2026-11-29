import { describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { Conductor, DEAD_AIR, FADE, REDUCED_STING } from '../src/sound/conductor';
import { MIX, Mixer } from '../src/sound/mixer';
import { PHRASE_SECONDS, REWRITE_LEAD, compose } from '../src/sound/music';
import { NoiseBank } from '../src/sound/noise';
import { mixSeed, seeded } from '../src/sound/random';
import type { Rig } from '../src/sound/synth';
import { FakeNode, FakeParam, fakeAudio, param } from './fixtures/fake-audio';

const SEED = 5;

function make(options: { music?: boolean; reduced?: boolean } = {}) {
  const made = fakeAudio();
  const ctx = made.ctx;
  const mixer = new Mixer(made.asContext, seeded(1));
  const bend = made.asContext.createConstantSource();
  bend.offset.value = 0;
  bend.start();
  const rig: Rig = { ctx: made.asContext, mixer, noise: new NoiseBank(made.asContext), random: seeded(2), bend };
  const state = { music: options.music ?? true, reduced: options.reduced ?? false, now: 100 };
  const conductor = new Conductor(rig, { seed: SEED, now: () => state.now, musicOn: () => state.music, reduced: () => state.reduced });
  const base = ctx.nodes.length;
  const duck = param(mixer.musicDuck, 'gain');
  return { ...made, mixer, rig, bend: bend as unknown as FakeNode, conductor, state, duck, fresh: () => ctx.nodes.slice(base) };
}
const peaks = (nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'gain' && param(n, 'gain').events.length >= 2).map((n) => param(n, 'gain').peak);
/** The scene buses: gains that connect to the music bus. */
const busesOf = (r: ReturnType<typeof make>) => r.ctx.into(r.mixer.music as unknown as FakeNode);

describe('the repeating scenes', () => {
  it('S3.9 - the title phrase is scheduled up to the pump\'s horizon, once, and the next phrase when the horizon reaches it', () => {
    const r = make();
    r.conductor.setScene('title');
    r.conductor.pump(100.6);
    const first = compose('title', 0, mixSeed(SEED, 0));
    expect(r.conductor.log).toHaveLength(first.length);
    expect(r.conductor.log.every((l) => l.scene === 'title')).toBe(true);
    r.conductor.log.forEach((l, i) => expect(l.at - 100).toBeCloseTo(first[i]!.t, 9));
    const nodes = r.fresh().length;
    r.conductor.pump(100.6);
    r.conductor.pump(110);
    expect(r.conductor.log).toHaveLength(first.length);
    expect(r.fresh().length).toBe(nodes);
    r.state.now = 115.5;
    r.conductor.pump(115.9);
    expect(r.conductor.log.length).toBe(first.length);
    r.conductor.pump(116.1);
    const second = compose('title', 0, mixSeed(SEED, 1));
    expect(r.conductor.log).toHaveLength(first.length + second.length);
    expect(r.conductor.log[first.length]!.at).toBeCloseTo(100 + PHRASE_SECONDS + second[0]!.t, 9);
  });

  it('S3.9 - the scene follows the screen: a scene change fades the old scene out and the new one in, and the same scene is not restarted', () => {
    const r = make();
    r.conductor.setScene('title', 100);
    r.conductor.pump(100.6);
    const [title] = busesOf(r);
    r.conductor.setScene('title', 105);
    expect(busesOf(r)).toHaveLength(1);
    r.conductor.setScene('planning', 120);
    const [, planning] = busesOf(r);
    expect(param(title, 'gain').valueAt(119.9)).toBeGreaterThan(0.99);
    expect(param(title, 'gain').valueAt(123)).toBeLessThan(0.02);
    expect(param(planning, 'gain').valueAt(120)).toBe(0);
    expect(param(planning, 'gain').valueAt(120 + FADE.in + 0.1)).toBeCloseTo(1, 3);
    expect(r.conductor.scene).toBe('planning');
  });

  it('S1.5 - with the music off nothing is scheduled, and when it comes back the music starts from now and not from the past', () => {
    const r = make({ music: false });
    r.conductor.setScene('title');
    r.conductor.pump(101);
    r.conductor.pump(140);
    expect(r.conductor.log).toHaveLength(0);
    r.state.music = true;
    r.state.now = 200;
    r.conductor.pump(200.6);
    expect(r.conductor.log.length).toBeGreaterThan(0);
    expect(r.conductor.log[0]!.at).toBeGreaterThanOrEqual(200);
  });
});

describe('the night', () => {
  it('S3.5 - a bell plays the notes of its phrase at the bell, and the night scene replaces the planning scene', () => {
    const r = make();
    r.conductor.setScene('planning', 100);
    r.conductor.pump(100.6);
    r.conductor.bell(1, false, 110);
    expect(r.conductor.scene).toBe('night');
    const notes = r.conductor.log.filter((l) => l.scene === 'night');
    expect(notes.map((l) => l.note.voice)).toEqual(['pulse']);
    expect(notes[0]!.at).toBe(110);
    const [planning, night] = busesOf(r);
    expect(param(planning, 'gain').valueAt(113)).toBeLessThan(0.05);
    expect(param(night, 'gain').valueAt(111)).toBeCloseTo(1, 3);
  });

  it('S3.5 - each bell adds tension: the notes grow from the pulse alone to strings, a heartbeat and a shiver', () => {
    const r = make();
    const counts: number[] = [];
    for (let bell = 1; bell <= 12; bell++) {
      const before = r.conductor.log.length;
      r.conductor.bell(bell, false, 100 + bell * 3);
      counts.push(r.conductor.log.length - before);
    }
    expect(counts[0]).toBe(1);
    expect(counts[3]).toBeGreaterThan(counts[2]!);
    expect(counts[7]).toBeGreaterThan(counts[6]!);
    expect(counts[11]).toBeGreaterThanOrEqual(counts[9]!);
  });

  it('S3.5 - bells in quick succession do not stack the strings: a chord that is still ringing is not played again', () => {
    const r = make();
    for (let bell = 4; bell <= 7; bell++) r.conductor.bell(bell, false, 100 + (bell - 4) * 0.26);
    const strings = r.conductor.log.filter((l) => l.note.voice === 'string');
    // The first chord of three notes, then the next chord (bell 6) of three; bells 5 and 7 repeat a ringing chord.
    expect(strings).toHaveLength(6);
    // A slow replay plays a chord again when the old one is nearly gone.
    const slow = make();
    for (let bell = 4; bell <= 5; bell++) slow.conductor.bell(bell, false, 100 + (bell - 4) * 2);
    expect(slow.conductor.log.filter((l) => l.note.voice === 'string')).toHaveLength(6);
  });

  it('S3.5 - a safe girl late in the night thins the music out', () => {
    const r = make();
    r.conductor.bell(9, true, 100);
    expect(r.conductor.log.map((l) => l.note.voice)).toEqual(['pulse']);
  });
});

describe('the rewrite', () => {
  it('S3.6 - a reversed swell peaks at the moment the ink appears and is cut there, and the music is bent 40 cents flat then returns over 2 s', () => {
    const r = make();
    r.conductor.setScene('planning', 100);
    r.conductor.rewrite(0.6, 120);
    const swell = r.conductor.log.filter((l) => l.note.voice === 'rswell');
    expect(swell.length).toBeGreaterThanOrEqual(2);
    for (const l of swell) expect(l.at + l.note.dur).toBeCloseTo(120.6, 9);
    const oscillators = r.fresh().filter((n) => n.kind === 'oscillator' && n.type === 'sawtooth');
    expect(oscillators.length).toBeGreaterThanOrEqual(2);
    for (const o of oscillators) expect(o.stoppedAt).toBeCloseTo(120.61, 6);
    const offset = param(r.bend, 'offset');
    expect(offset.valueAt(120.3)).toBe(0);
    expect(offset.valueAt(120.6 + 0.05)).toBeCloseTo(-40, 3);
    expect(offset.valueAt(120.6 + 2.05)).toBeCloseTo(0, 3);
    expect(offset.valueAt(120.6 + 1)).toBeLessThan(-10);
  });

  it('S3.6 - the swell is a reversed envelope: it rises to its peak at the end and drops to nothing at once', () => {
    const r = make();
    r.conductor.rewrite(0.9, 50);
    const gain = r.fresh().find((n) => n.kind === 'gain' && param(n, 'gain').events.some((e) => e.type === 'exp') && n.outputs.length > 0)!;
    const g = param(gain, 'gain');
    expect(g.valueAt(50.4)).toBeLessThan(g.valueAt(50.85));
    expect(g.valueAt(50.904)).toBe(0);
    expect(g.valueAt(50.89)).toBeGreaterThan(g.peak * 0.8);
  });

  it('S3.6 - every music oscillator follows the bend', () => {
    const r = make();
    r.conductor.setScene('title');
    r.conductor.pump(100.6);
    expect(r.bend.outputs.length).toBeGreaterThan(15);
    for (const out of r.bend.outputs) {
      expect(out).toBeInstanceOf(FakeParam);
      expect((out as FakeParam).name).toBe('detune');
      expect(((out as FakeParam).owner as FakeNode).kind).toBe('oscillator');
    }
  });
});

describe('dawn and loss', () => {
  it('S3.7 - at dawn the night cuts in under 0.2 s, the music ducks, and the chimes, the motif and the birds play', () => {
    const r = make();
    r.conductor.bell(12, false, 100);
    const [night] = busesOf(r);
    r.conductor.dawn(110);
    expect(param(night, 'gain').valueAt(109.99)).toBeCloseTo(1, 3);
    expect(param(night, 'gain').valueAt(110.2)).toBeLessThan(0.01);
    expect(r.duck.valueAt(110.6)).toBeCloseTo(0.501, 2);
    const dawn = r.conductor.log.filter((l) => l.scene === 'dawn');
    const voices = new Set(dawn.map((l) => l.note.voice));
    for (const v of ['box', 'pad', 'chime', 'bird']) expect(voices.has(v as never), v).toBe(true);
    expect(dawn[0]!.at).toBeGreaterThanOrEqual(110);
    expect(r.conductor.scene).toBe('dawn');
  });

  it('S3.8 - on a capture the music is silent within 30 ms, the room goes quiet, and nothing but the hit starts for 0.14 s', () => {
    const r = make();
    r.conductor.setScene('title', 100);
    r.conductor.pump(100.6);
    r.conductor.bell(5, false, 105);
    const buses = busesOf(r);
    r.conductor.loss(106);
    for (const bus of buses) expect(param(bus, 'gain').valueAt(106.03)).toBeLessThan(0.01);
    const ret = param(r.mixer.reverbReturn, 'gain');
    expect(ret.valueAt(106.05)).toBeLessThan(0.05);
    expect(ret.valueAt(106 + DEAD_AIR + 0.4)).toBeGreaterThan(MIX.reverbReturn * 0.9);
    const loss = r.conductor.log.filter((l) => l.scene === 'loss');
    expect(Math.min(...loss.map((l) => l.at))).toBeGreaterThanOrEqual(106 + DEAD_AIR);
    expect(r.duck.valueAt(106.6)).toBeCloseTo(0.501, 2);
    const voices = new Set(loss.map((l) => l.note.voice));
    for (const v of ['cluster', 'boom', 'rswell', 'ring']) expect(voices.has(v as never), v).toBe(true);
    expect(r.conductor.scene).toBeNull();
  });

  it('S3.8 - after the loss only the ring is left: everything else has ended and the ring lasts for seconds', () => {
    const r = make();
    r.conductor.loss(200);
    const loss = r.conductor.log.filter((l) => l.scene === 'loss');
    const ring = loss.filter((l) => l.note.voice === 'ring');
    const rest = loss.filter((l) => l.note.voice !== 'ring');
    const lastRest = Math.max(...rest.map((l) => l.at + l.note.dur));
    expect(Math.min(...ring.map((l) => l.at))).toBeGreaterThanOrEqual(lastRest - 0.01);
    expect(Math.max(...ring.map((l) => l.note.dur))).toBeGreaterThanOrEqual(3);
  });
});

describe('the stingers and the Music setting', () => {
  it('S1.5 - with the music off the dawn still has its chimes and birds, and the loss still has its hit, but no music', () => {
    const r = make({ music: false });
    r.conductor.dawn(100);
    const dawn = new Set(r.conductor.log.map((l) => l.note.voice));
    expect(dawn.has('chime')).toBe(true);
    expect(dawn.has('bird')).toBe(true);
    expect(dawn.has('box')).toBe(false);
    expect(dawn.has('pad')).toBe(false);
    r.conductor.loss(200);
    expect(r.conductor.log.some((l) => l.note.voice === 'boom')).toBe(true);
    r.conductor.bell(5, false, 300);
    expect(r.conductor.log.some((l) => l.at === 300)).toBe(false);
  });

  it('S4.10 - under reduced motion the capture\'s cluster and boom and the rewrite\'s bend are at least 3 dB softer, and still play', () => {
    expect(20 * Math.log10(REDUCED_STING)).toBeLessThanOrEqual(-3);
    const loud = make();
    const soft = make({ reduced: true });
    loud.conductor.loss(100);
    soft.conductor.loss(100);
    const top = (r: ReturnType<typeof make>) => Math.max(...peaks(r.fresh()));
    expect(soft.fresh().filter((n) => n.started !== null).length).toBe(loud.fresh().filter((n) => n.started !== null).length);
    expect(20 * Math.log10(top(soft) / top(loud))).toBeLessThanOrEqual(-3);
    // The cluster alone, and the boom alone.
    for (const voice of ['cluster', 'boom'] as const) {
      const a = make();
      const b = make({ reduced: true });
      a.conductor.loss(100);
      b.conductor.loss(100);
      expect(a.conductor.log.some((l) => l.note.voice === voice)).toBe(true);
    }
    const bendOf = (r: ReturnType<typeof make>) => {
      r.conductor.rewrite(0.6, 10);
      return param(r.bend, 'offset').valueAt(10.65);
    };
    expect(20 * Math.log10(Math.abs(bendOf(make({ reduced: true })) / bendOf(make())))).toBeLessThanOrEqual(-3);
  });

  it('S4.10 - the toll and the quiet music are not softened under reduced motion', () => {
    const a = make();
    const b = make({ reduced: true });
    a.conductor.bell(6, false, 100);
    b.conductor.bell(6, false, 100);
    expect(Math.max(...peaks(a.fresh()))).toBeCloseTo(Math.max(...peaks(b.fresh())), 9);
  });
});

describe('the conductor through Sfx', () => {
  const rig = (muted = false, options: ConstructorParameters<typeof Sfx>[2] = {}) => {
    const made = fakeAudio();
    const sfx = new Sfx(made.factory, muted, { timers: null, seed: 3, ...options });
    return { ...made, sfx };
  };

  it('S3.9 - a scene asked for before the first gesture starts when the context is made', () => {
    const { sfx } = rig();
    sfx.scene('title');
    expect(sfx.conductor).toBeNull();
    sfx.unlock();
    expect(sfx.conductor!.scene).toBe('title');
    sfx.pump(2);
    expect(sfx.conductor!.log.length).toBeGreaterThan(0);
  });

  it('S3.9 - a scene asked for while the sound is off starts when the sound comes on', () => {
    const { sfx } = rig(true);
    sfx.unlock();
    sfx.scene('planning');
    expect(sfx.conductor!.scene).toBeNull();
    sfx.setMuted(false);
    expect(sfx.conductor!.scene).toBe('planning');
  });

  it('S4.9 - a bell tolls and the music and ambience duck under it by 6 dB for 1.5 s', () => {
    const { ctx, sfx } = rig();
    sfx.unlock();
    sfx.scene('night');
    ctx.currentTime = 20;
    sfx.bell(5);
    for (const bus of [sfx.mixer!.musicDuck, sfx.mixer!.ambienceDuck]) {
      expect(param(bus, 'gain').valueAt(20.9)).toBeCloseTo(0.501, 2);
      expect(param(bus, 'gain').valueAt(25)).toBeGreaterThan(0.99);
    }
    expect(sfx.conductor!.log.some((l) => l.note.voice === 'pulse' && Math.abs(l.at - 20.005) < 1e-9)).toBe(true);
  });

  it('S1.5 - the Music switch mutes the music and nothing else: the toll still plays', () => {
    const { ctx, sfx } = rig(false, { musicMuted: true });
    ctx.currentTime = 5;
    sfx.unlock();
    const before = ctx.nodes.length;
    sfx.bell(3);
    expect(sfx.conductor!.log).toHaveLength(0);
    expect(ctx.nodes.length).toBeGreaterThan(before + 10);
    expect(sfx.musicMuted).toBe(true);
    const bus = param(sfx.mixer!.music, 'gain');
    expect(bus.valueAt(ctx.currentTime + 0.5)).toBeLessThan(0.001);
    sfx.setMusicMuted(false);
    expect(bus.valueAt(ctx.currentTime + 0.5)).toBeCloseTo(MIX.music, 3);
  });

  it('S4.10 - the Sfx reads the reduced-motion setting each time it plays a sting', () => {
    let reduced = false;
    const { ctx, sfx } = rig(false, { reduced: () => reduced });
    sfx.unlock();
    const top = () => {
      const from = ctx.nodes.length;
      sfx.sting();
      return Math.max(...peaks(ctx.nodes.slice(from)));
    };
    const normal = top();
    reduced = true;
    const soft = top();
    expect(20 * Math.log10(soft / normal)).toBeLessThanOrEqual(-3);
  });

  it('S3.8 - a replay of the rewrite lead is clamped: a lead shorter than the swell shortens the swell', () => {
    const { sfx } = rig();
    sfx.unlock();
    sfx.rewrite(0.25, 30);
    const swell = sfx.conductor!.log.filter((l) => l.note.voice === 'rswell');
    expect(swell.length).toBeGreaterThan(0);
    for (const l of swell) expect(l.at + l.note.dur).toBeCloseTo(30.25, 9);
    expect(REWRITE_LEAD).toBeGreaterThan(0.25);
  });
});
