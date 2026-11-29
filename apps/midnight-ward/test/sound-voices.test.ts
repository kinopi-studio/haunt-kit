import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Sfx } from '../src/audio';
import { Mixer } from '../src/sound/mixer';
import { NoiseBank } from '../src/sound/noise';
import { seeded } from '../src/sound/random';
import type { Rig } from '../src/sound/synth';
import { INK_HZ, STILL_LEVEL, THUD_AFTER, TOLL_BASE_HZ, TOLL_CENTS, TOLL_DECAY, TOLL_PARTIALS, VOICES, ink, inkHz, insert, muffled, paper, quill, toll, tollHz, tollLevel, whoosh, wood, crackle, click, page } from '../src/sound/voices';
import { FakeNode, fakeAudio, param } from './fixtures/fake-audio';

const rigOf = (seed = 2) => {
  const made = fakeAudio();
  const mixer = new Mixer(made.asContext, seeded(1));
  const rig: Rig = { ctx: made.asContext, mixer, noise: new NoiseBank(made.asContext), random: seeded(seed), bend: null };
  const base = made.ctx.nodes.length;
  /** The nodes a voice made. */
  const made_ = () => made.ctx.nodes.slice(base);
  return { ...made, mixer, rig, made: made_, reverbIn: mixer.reverbIn as unknown as FakeNode };
};

/** The oscillators of a list of nodes, as [hz, started, stopped, type]. */
const oscs = (nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'oscillator').map((o) => ({ hz: param(o, 'frequency').value, start: o.started!, stop: o.stoppedAt!, type: o.type as string }));
const sources = (nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'source');
/** The peak of each envelope gain (a gain with at least two automation events) in the nodes. */
const peaks = (nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'gain' && param(n, 'gain').events.length >= 2).map((n) => param(n, 'gain').peak);
const sends = (ctx: ReturnType<typeof rigOf>['ctx'], reverbIn: FakeNode, nodes: FakeNode[]) => nodes.filter((n) => n.kind === 'gain' && n.outputs.includes(reverbIn) && ctx.nodes.includes(n));

describe('the layers of a voice', () => {
  const full = ['toll', 'paper', 'quill', 'insert', 'wood', 'whoosh', 'ink', 'crackle', 'page'] as const;

  it('S4.1 - every important voice has a transient, a body and a tail layer', () => {
    for (const name of full) expect(VOICES[name].layers.map((l) => l.role), name).toEqual(['transient', 'body', 'tail']);
  });

  it('S4.1 - the click and the muffled tone have a transient and a body, and the muffled tone has no tail', () => {
    expect(click.layers.map((l) => l.role)).toEqual(['transient', 'body']);
    expect(muffled.layers.map((l) => l.role)).toEqual(['transient', 'body']);
  });

  it('S4.1 - every voice makes sound from at least two layers: noise or tone, at the time it was asked for, and never in the past', () => {
    for (const [name, voice] of Object.entries(VOICES)) {
      const { rig, made } = rigOf();
      (voice as { play(rig: Rig, at: number, o: object): void }).play(rig, 20, {});
      const started = made().filter((n) => n.started !== null);
      expect(started.length, name).toBeGreaterThanOrEqual(2);
      expect(Math.min(...started.map((n) => n.started!)), name).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('the bell', () => {
  it('S4.1 - a toll is a strike click, five inharmonic partials with a low hum, and a long tail through the reverb', () => {
    const { rig, made, ctx, reverbIn } = rigOf();
    toll.play(rig, 20, { bell: 1 });
    const nodes = made();
    // transient: short bursts of noise that start with the toll
    const bursts = sources(nodes);
    expect(bursts.length).toBeGreaterThanOrEqual(2);
    expect(bursts.every((s) => s.started === 20 && (s.duration as number) < 0.1)).toBe(true);
    // body: the partials at the bell ratios
    const hz = oscs(nodes).map((o) => o.hz);
    for (const [ratio] of TOLL_PARTIALS) expect(hz).toContain(TOLL_BASE_HZ * ratio);
    expect(TOLL_PARTIALS.map(([r]) => r)).toContain(2.76);
    expect(TOLL_PARTIALS.some(([r]) => Math.abs(r - Math.round(r)) > 0.2)).toBe(true);
    // tail: a hum an octave down and reverb sends, and something still sounding well after the strike
    expect(hz).toContain(TOLL_BASE_HZ / 2);
    expect(sends(ctx, reverbIn, nodes).length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...oscs(nodes).map((o) => o.stop))).toBeGreaterThan(20 + 3);
  });

  it('S4.1 - the high partials die before the low ones', () => {
    const { rig, made } = rigOf();
    toll.play(rig, 20, { bell: 3 });
    const body = oscs(made()).filter((o) => TOLL_PARTIALS.some(([r]) => Math.abs(o.hz - tollHz(3) * r) < 1e-6));
    const byHz = [...body].sort((a, b) => a.hz - b.hz);
    for (let i = 1; i < byHz.length; i++) expect(byHz[i]!.stop).toBeLessThanOrEqual(byHz[i - 1]!.stop);
  });

  it('S4.1 - the twelve bells are all different in pitch, and the twelfth is the loudest and rings longest', () => {
    const pitches = Array.from({ length: 12 }, (_, i) => tollHz(i + 1));
    expect(new Set(pitches.map((p) => p.toFixed(3))).size).toBe(12);
    expect(TOLL_CENTS).toHaveLength(12);
    expect(TOLL_DECAY).toHaveLength(12);
    expect(Math.max(...pitches) / Math.min(...pitches)).toBeLessThan(1.03);
    const levels = Array.from({ length: 12 }, (_, i) => tollLevel(i + 1));
    expect(levels[11]).toBe(Math.max(...levels));
    expect(levels.slice(0, 11).every((l, i) => i === 0 || l >= levels[i - 1]!)).toBe(true);
    expect(TOLL_DECAY[11]).toBe(Math.max(...TOLL_DECAY));
    // The graphs differ too: a bell 2 and a bell 5 do not play the same oscillators.
    const a = rigOf();
    toll.play(a.rig, 20, { bell: 2 });
    const b = rigOf();
    toll.play(b.rig, 20, { bell: 5 });
    expect(oscs(a.made()).map((o) => o.hz)).not.toEqual(oscs(b.made()).map((o) => o.hz));
    const loud = rigOf();
    toll.play(loud.rig, 20, { bell: 12 });
    const soft = rigOf();
    toll.play(soft.rig, 20, { bell: 11 });
    expect(Math.max(...peaks(loud.made()))).toBeGreaterThan(Math.max(...peaks(soft.made())));
  });
});

describe('cards and items', () => {
  it('S4.2 - a picked-up card is paper: at least three bursts of band-passed noise, one after another', () => {
    const { rig, made } = rigOf();
    paper.play(rig, 20, {});
    const bands = made().filter((n) => n.kind === 'biquad' && n.type === 'bandpass');
    expect(bands.length).toBeGreaterThanOrEqual(3);
    const starts = sources(made()).map((s) => s.started!);
    expect(new Set(starts.map((s) => s.toFixed(4))).size).toBeGreaterThanOrEqual(4);
    for (const band of bands) {
      const hz = param(band, 'frequency').value;
      expect(hz).toBeGreaterThan(1000);
      expect(hz).toBeLessThan(6000);
    }
  });

  it('S4.3 - an inserted card is a quill scratch, then a soft low thud after it', () => {
    const { rig, made } = rigOf();
    insert.play(rig, 20, {});
    const nodes = made();
    const thud = oscs(nodes).filter((o) => o.hz < 200);
    expect(thud.length).toBeGreaterThanOrEqual(1);
    expect(thud.every((o) => o.start === 20 + THUD_AFTER)).toBe(true);
    const scratches = sources(nodes).filter((s) => (s.started as number) < 20 + THUD_AFTER - 0.04);
    expect(scratches.length).toBeGreaterThanOrEqual(4);
    // the scratch is high noise
    const highs = nodes.filter((n) => n.kind === 'biquad' && n.type === 'bandpass' && param(n, 'frequency').value > 3000);
    expect(highs.length).toBeGreaterThanOrEqual(4);
    // The scratch has ended before the thud begins.
    const lastScratch = Math.max(...scratches.map((s) => s.started as number));
    expect(lastScratch).toBeLessThan(20 + THUD_AFTER);
  });

  it('S4.3 - the quill alone is only the scratch', () => {
    const { rig, made } = rigOf();
    quill.play(rig, 20, {});
    expect(oscs(made())).toHaveLength(0);
    expect(sources(made()).length).toBeGreaterThanOrEqual(5);
  });

  it('S4.4 - an item put down is a wood tap, panned by x; picking it up taps higher', () => {
    const a = rigOf();
    wood.play(a.rig, 20, { pan: -0.8 });
    const panner = a.made().find((n) => n.kind === 'panner')!;
    expect(param(panner, 'pan').value).toBe(-0.8);
    const down = oscs(a.made()).map((o) => o.hz);
    const b = rigOf();
    wood.play(b.rig, 20, { pan: 0.8, lift: true });
    expect(param(b.made().find((n) => n.kind === 'panner'), 'pan').value).toBe(0.8);
    const up = oscs(b.made()).map((o) => o.hz);
    expect(up[0]).toBeGreaterThan(down[0]!);
    // a short noise click and a resonant body
    expect(sources(a.made()).length).toBeGreaterThanOrEqual(1);
    expect(down.length).toBeGreaterThanOrEqual(2);
  });
});

describe('ghosts', () => {
  it('S4.5 - a moving ghost is a breathy whoosh of noise whose band sweeps up, panned by x', () => {
    const { rig, made } = rigOf();
    whoosh.play(rig, 20, { pan: 0.5, moved: true });
    const nodes = made();
    expect(param(nodes.find((n) => n.kind === 'panner'), 'pan').value).toBe(0.5);
    const sweeps = nodes.filter((n) => n.kind === 'biquad' && param(n, 'frequency').events.length > 0);
    expect(sweeps.length).toBeGreaterThanOrEqual(1);
    const band = sweeps.find((n) => n.type === 'bandpass')!;
    const events = param(band, 'frequency').events;
    expect(events.at(-1)!.value).toBeGreaterThan(events[0]!.value * 2);
  });

  it('S4.5 - a ghost that stays still is at least 6 dB quieter', () => {
    const moving = rigOf();
    whoosh.play(moving.rig, 20, { moved: true });
    const still = rigOf();
    whoosh.play(still.rig, 20, { moved: false });
    const sum = (nodes: FakeNode[]) => peaks(nodes).reduce((s, v) => s + v, 0);
    const ratio = sum(still.made()) / sum(moving.made());
    expect(20 * Math.log10(ratio)).toBeLessThanOrEqual(-6);
    expect(STILL_LEVEL).toBeLessThanOrEqual(0.5);
  });
});

describe('lines', () => {
  it('S4.6 - a fired line is a glassy ink tone, with one pitch for each spec page', () => {
    expect(INK_HZ.length).toBeGreaterThanOrEqual(3);
    expect(new Set(INK_HZ).size).toBe(INK_HZ.length);
    expect([...INK_HZ].sort((a, b) => a - b)).toEqual([...INK_HZ]);
    for (let p = 0; p < 3; p++) {
      const { rig, made } = rigOf();
      ink.play(rig, 20, { page: p });
      expect(oscs(made()).map((o) => o.hz)).toContain(inkHz(p));
      // glassy: an inharmonic partial above the fundamental
      expect(oscs(made()).some((o) => Math.abs(o.hz / inkHz(p) - 2.76) < 1e-9)).toBe(true);
    }
    expect(inkHz(99)).toBe(INK_HZ.at(-1));
    expect(inkHz(-3)).toBe(INK_HZ[0]);
  });

  it('S4.6 - an ink tone is panned to the ghost that ran the line', () => {
    const { rig, made } = rigOf();
    ink.play(rig, 20, { page: 1, pan: -0.8 });
    expect(param(made().find((n) => n.kind === 'panner'), 'pan').value).toBe(-0.8);
  });

  it('S4.6 - a shadowed line is a muffled, choked tone: lower, shorter and darker than the ink tone, with no reverb tail', () => {
    const a = rigOf();
    ink.play(a.rig, 20, { page: 1 });
    const b = rigOf();
    muffled.play(b.rig, 20, { page: 1 });
    const glass = oscs(a.made())[0]!;
    const dull = oscs(b.made())[0]!;
    expect(dull.hz).toBeLessThan(glass.hz);
    expect(Math.max(...oscs(b.made()).map((o) => o.stop))).toBeLessThan(Math.max(...oscs(a.made()).map((o) => o.stop)) - 0.5);
    const filter = b.made().find((n) => n.kind === 'biquad' && n.type === 'lowpass' && param(n, 'frequency').value < 1000);
    expect(filter).toBeDefined();
    expect(sends(b.ctx, b.reverbIn, b.made())).toHaveLength(0);
    expect(sends(a.ctx, a.reverbIn, a.made()).length).toBeGreaterThan(0);
    // a choke: the envelope falls to silence quickly
    const gain = b.made().find((n) => n.kind === 'gain' && param(n, 'gain').events.length >= 2)!;
    expect(param(gain, 'gain').events.at(-1)!.time - 20).toBeLessThan(0.2);
  });

  it('S4.7 - the dawn burn is a quiet crackle of three or more tiny ticks', () => {
    const { rig, made } = rigOf();
    crackle.play(rig, 20, {});
    const ticks = sources(made()).filter((s) => (s.duration as number) < 0.05);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...peaks(made()))).toBeLessThanOrEqual(0.12);
  });
});

describe('buttons and pages', () => {
  it('S4.8 - a click is short and subtle, and a page turn is a longer sweep of paper', () => {
    const c = rigOf();
    click.play(c.rig, 20, {});
    const p = rigOf();
    page.play(p.rig, 20, {});
    expect(Math.max(...peaks(c.made()))).toBeLessThanOrEqual(0.15);
    const end = (nodes: FakeNode[]) => Math.max(...nodes.filter((n) => n.kind === 'gain' && param(n, 'gain').events.length >= 2).map((n) => param(n, 'gain').events.at(-1)!.time));
    expect(end(c.made()) - 20).toBeLessThan(0.08);
    expect(end(p.made()) - 20).toBeGreaterThan(0.25);
    const sweep = p.made().find((n) => n.kind === 'biquad' && param(n, 'frequency').events.length > 0)!;
    expect(param(sweep, 'frequency').events.at(-1)!.value).toBeGreaterThan(param(sweep, 'frequency').events[0]!.value * 2);
  });
});

describe('the voices through Sfx', () => {
  it('S1.3 - the ghost, item and ink methods pan the sound they are given', () => {
    const made = fakeAudio();
    const sfx = new Sfx(made.factory, false, { timers: null, seed: 3 });
    sfx.unlock();
    sfx.ghost(-0.8, true);
    sfx.place(0.8);
    sfx.ink(1, 0.4);
    const pans = made.ctx.ofKind('panner').map((p) => param(p, 'pan').value);
    expect(pans).toEqual([-0.8, 0.8, 0.4]);
  });

  it('S4.9 - a toll ducks the music and the ambience', () => {
    const made = fakeAudio();
    const sfx = new Sfx(made.factory, false, { timers: null });
    sfx.unlock();
    sfx.toll(1, 4);
    const duck = param(sfx.mixer!.musicDuck, 'gain');
    expect(duck.valueAt(made.ctx.currentTime + 0.8)).toBeCloseTo(0.501, 2);
  });

  it('S2.4 - the same seed makes the same sounds', () => {
    const run = (seed: number) => {
      const made = fakeAudio();
      const sfx = new Sfx(made.factory, false, { timers: null, seed });
      sfx.unlock();
      sfx.pickCard();
      sfx.insert();
      sfx.page();
      return made.ctx.ofKind('source').map((s) => [s.started, s.startOffset]);
    };
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
  });
});

describe('the sound sources', () => {
  const dir = join(import.meta.dirname, '../src/sound');
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));

  it('S6.5 - nothing under sound/ or render/ calls Math.random, nothing under sound/ reads the clock, and nothing loads a file', () => {
    expect(files.length).toBeGreaterThan(5);
    const render = join(import.meta.dirname, '../src/render');
    for (const file of readdirSync(render).filter((f) => f.endsWith('.ts'))) {
      expect(readFileSync(join(render, file), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), file).not.toMatch(/Math\.random/);
    }
    for (const name of ['audio.ts', 'main.ts', 'app.ts']) {
      expect(readFileSync(join(import.meta.dirname, '../src', name), 'utf8'), name).not.toMatch(/fetch\(|decodeAudioData|new Audio\(|\.(mp3|ogg|wav)['"]/);
    }
    for (const file of files) {
      const text = readFileSync(join(dir, file), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(text, file).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
      expect(text, file).not.toMatch(/fetch\(|decodeAudioData|new Audio\(|XMLHttpRequest|\.(mp3|ogg|wav)\b/);
    }
  });
});
