import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { DUCK_GAIN, MIX, Mixer, PAN_WIDTH, REVERB_SECONDS, SAFETY_CEILING, makeImpulse, panOf, safety } from '../src/sound/mixer';
import { seeded } from '../src/sound/random';
import { FakeNode, FakeParam, fakeAudio, param } from './fixtures/fake-audio';

const rig = (options: Parameters<typeof fakeAudio>[0] = {}) => {
  const made = fakeAudio(options);
  const mixer = new Mixer(made.asContext, seeded(3));
  return { ...made, mixer };
};
const db = (gain: number) => 20 * Math.log10(gain);

describe('the mixer graph', () => {
  it('S1.1 - three buses go to a master, then a compressor, then a safety stage, then the destination', () => {
    const { ctx, mixer } = rig();
    expect(ctx.ofKind('compressor')).toHaveLength(1);
    expect(ctx.ofKind('shaper')).toHaveLength(1);
    const out = (n: unknown) => (n as FakeNode).outputs;
    expect(out(mixer.master)).toEqual([mixer.compressor]);
    expect(out(mixer.compressor)).toEqual([mixer.safetyStage]);
    expect(out(mixer.safetyStage)).toEqual([ctx.destination]);
    // The music and the ambience reach the master through their duck stage, the sfx bus directly.
    expect(out(mixer.sfx)).toContain(mixer.master);
    expect(out(mixer.music)).toEqual([mixer.musicDuck]);
    expect(out(mixer.musicDuck)).toContain(mixer.master);
    expect(out(mixer.ambience)).toEqual([mixer.ambienceDuck]);
    expect(out(mixer.ambienceDuck)).toContain(mixer.master);
  });

  it('S1.1 - nothing but the safety stage connects to the destination, and every node reaches the master or is a source', () => {
    const { ctx, mixer } = rig();
    expect(ctx.into(ctx.destination)).toEqual([mixer.safetyStage as unknown as FakeNode]);
    for (const node of ctx.nodes) {
      if (node === (mixer.safetyStage as unknown as FakeNode)) continue;
      expect(ctx.reaches(node, ctx.destination), node.kind).toBe(true);
    }
  });

  it('S1.1 - the safety stage is straight below its knee and never passes 0.85 of full scale, for any input', () => {
    expect(SAFETY_CEILING).toBe(0.85);
    expect(safety(0.3)).toBeCloseTo(0.3, 12);
    expect(safety(-0.5)).toBeCloseTo(-0.5, 12);
    fc.assert(fc.property(fc.double({ min: -50, max: 50, noNaN: true }), (x) => Math.abs(safety(x)) <= SAFETY_CEILING));
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return safety(lo) <= safety(hi);
      }),
    );
    const { mixer } = rig();
    const curve = (mixer.safetyStage as unknown as { curve: Float32Array }).curve;
    expect(Math.max(...curve)).toBeLessThanOrEqual(SAFETY_CEILING);
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(-SAFETY_CEILING);
  });

  it('S1.1 - the master is below full scale and the compressor settings are set', () => {
    const { mixer } = rig();
    expect(mixer.master.gain.value).toBe(MIX.master);
    expect(MIX.master).toBeLessThan(1);
    expect(mixer.compressor.ratio.value).toBeGreaterThan(1);
    expect(mixer.compressor.threshold.value).toBeLessThan(0);
  });

  it('S1.6 - the mixer is built on whatever context it is given', () => {
    const a = rig();
    const b = rig({ sampleRate: 44100 });
    expect(a.ctx.nodes.length).toBe(b.ctx.nodes.length);
  });
});

describe('the reverb', () => {
  it('S1.2 - it is a convolver with a generated stereo impulse of 2.5 s that returns to the master', () => {
    const { ctx, mixer } = rig();
    expect(ctx.ofKind('convolver')).toHaveLength(1);
    const impulse = (mixer.reverb as unknown as { buffer: AudioBuffer }).buffer;
    expect(impulse.numberOfChannels).toBe(2);
    expect(impulse.duration).toBeCloseTo(REVERB_SECONDS, 2);
    expect(ctx.into(mixer.reverbReturn as unknown as FakeNode)).toEqual([mixer.reverb as unknown as FakeNode]);
    expect((mixer.reverbReturn as unknown as FakeNode).outputs).toEqual([mixer.master]);
  });

  it('S1.2 - the sfx and music buses send into it, and so does the ambience at a lower level', () => {
    const { ctx, mixer } = rig();
    const sends = ctx.into(mixer.reverbIn as unknown as FakeNode);
    expect(sends).toHaveLength(3);
    const levels = sends.map((s) => param(s, 'gain').value);
    expect(levels).toEqual([MIX.send.sfx, MIX.send.music, MIX.send.ambience]);
    expect(MIX.send.ambience).toBeLessThan(MIX.send.music);
  });

  it('S1.2 - the impulse is the same for the same seed, differs for another, and gets darker as it decays', () => {
    const { asContext } = fakeAudio();
    const a = makeImpulse(asContext, seeded(5)).getChannelData(0);
    const b = makeImpulse(asContext, seeded(5)).getChannelData(0);
    const c = makeImpulse(asContext, seeded(6)).getChannelData(0);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    // The share of the energy that is in the highest frequencies: a first difference over the signal.
    const brightness = (data: Float32Array, from: number, to: number) => {
      let diff = 0;
      let power = 1e-30;
      for (let i = Math.floor(from * 48000) + 1; i < Math.floor(to * 48000); i++) {
        diff += (data[i]! - data[i - 1]!) ** 2;
        power += data[i]! ** 2;
      }
      return diff / power;
    };
    expect(brightness(a, 0.05, 0.4)).toBeGreaterThan(brightness(a, 1.8, 2.3) * 2);
    // It decays: the last half second is far quieter than the first.
    const energy = (from: number, to: number) => a.slice(Math.floor(from * 48000), Math.floor(to * 48000)).reduce((s, v) => s + v * v, 0);
    expect(energy(2, 2.5)).toBeLessThan(energy(0, 0.5) * 0.01);
    // Pre-delay: the first millisecond is silent.
    expect(a.slice(0, 48).every((v) => v === 0)).toBe(true);
  });
});

describe('pan', () => {
  it('S1.3 - the left column is -0.8, the right column is +0.8 and the middle is 0', () => {
    expect(panOf(0, 9)).toBeCloseTo(-PAN_WIDTH, 12);
    expect(panOf(8, 9)).toBeCloseTo(PAN_WIDTH, 12);
    expect(panOf(4, 9)).toBeCloseTo(0, 12);
    expect(panOf(3, 1)).toBe(0);
  });

  it('S1.3 - pan is monotone in x and stays within the width, for any board', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 30 }), (columns) => {
        let last = -Infinity;
        for (let x = 0; x < columns; x++) {
          const p = panOf(x, columns);
          if (p < last || Math.abs(p) > PAN_WIDTH + 1e-12) return false;
          last = p;
        }
        return true;
      }),
    );
  });

  it('S1.3 - input(pan) is a stereo panner into the sfx bus, and no pan or a centre pan is the bus itself', () => {
    const { ctx, mixer } = rig();
    expect(mixer.input()).toBe(mixer.sfx);
    expect(mixer.input(0)).toBe(mixer.sfx);
    const node = mixer.input(-0.6) as unknown as FakeNode;
    expect(node.kind).toBe('panner');
    expect(param(node, 'pan').value).toBe(-0.6);
    expect(node.outputs).toEqual([mixer.sfx]);
    expect(ctx.ofKind('panner')).toHaveLength(1);
  });

  it('S1.3 - a context without a stereo panner falls back to the bus and does not throw', () => {
    const { mixer } = rig({ noPanner: true });
    expect(mixer.input(0.5)).toBe(mixer.sfx);
  });
});

describe('ducking', () => {
  it('S1.4 - music and ambience fall by 6 dB (to within half a dB) for 1.5 s and then come back', () => {
    const { mixer } = rig();
    mixer.duck(20);
    for (const bus of [mixer.musicDuck, mixer.ambienceDuck]) {
      const g = param(bus, 'gain');
      expect(g.valueAt(19.9)).toBe(1);
      expect(Math.abs(db(g.valueAt(20.4)) - -6)).toBeLessThan(0.5);
      expect(Math.abs(db(g.valueAt(21.4)) - -6)).toBeLessThan(0.5);
      expect(g.valueAt(24)).toBeGreaterThan(0.99);
    }
    expect(db(DUCK_GAIN)).toBeCloseTo(-6, 6);
  });

  it('S1.4 - the sfx bus is never ducked', () => {
    const { mixer } = rig();
    mixer.duck(20);
    expect(param(mixer.sfx, 'gain').events).toHaveLength(0);
  });

  it('S1.4 - a second duck inside the first extends it and does not go lower', () => {
    const { mixer } = rig();
    mixer.duck(20);
    mixer.duck(21);
    const g = param(mixer.musicDuck, 'gain');
    // Between the old release (21.5) and the new one (22.5) the level is still down.
    expect(Math.abs(db(g.valueAt(22.2)) - -6)).toBeLessThan(0.5);
    for (let t = 20; t < 26; t += 0.05) expect(g.valueAt(t)).toBeGreaterThanOrEqual(DUCK_GAIN - 1e-9);
    expect(g.valueAt(26)).toBeGreaterThan(0.99);
  });

  it('S1.4 - a later duck after the first has ended is a separate duck', () => {
    const { mixer } = rig();
    mixer.duck(20);
    mixer.duck(30);
    const g = param(mixer.musicDuck, 'gain');
    expect(g.valueAt(27)).toBeGreaterThan(0.99);
    expect(Math.abs(db(g.valueAt(30.5)) - -6)).toBeLessThan(0.5);
  });
});

describe('the switches', () => {
  it('S1.5 - Sound off takes the master to 0 and on brings it back; Music off takes only the music bus to 0', () => {
    const { ctx, mixer } = rig();
    mixer.setSound(false);
    const m = param(mixer.master, 'gain');
    expect(m.valueAt(ctx.currentTime + 0.2)).toBeLessThan(0.001);
    mixer.setSound(true);
    expect(m.valueAt(ctx.currentTime + 0.2)).toBeCloseTo(MIX.master, 3);
    mixer.setMusic(false);
    expect(param(mixer.music, 'gain').valueAt(ctx.currentTime + 0.2)).toBeLessThan(0.001);
    expect(m.valueAt(ctx.currentTime + 0.2)).toBeCloseTo(MIX.master, 3);
    expect(param(mixer.ambience, 'gain').value).toBe(MIX.ambience);
    expect(mixer.sound).toBe(true);
    expect(mixer.musicEnabled).toBe(false);
  });
});

it('S1.1 - the fake param evaluates a ramp and a target as the Web Audio spec does', () => {
  const p = new FakeParam('x', 1);
  p.setTargetAtTime(0, 1, 1);
  expect(p.valueAt(2)).toBeCloseTo(Math.exp(-1), 6);
  const q = new FakeParam('y', 0);
  q.setValueAtTime(0, 0).linearRampToValueAtTime(1, 2);
  expect(q.valueAt(1)).toBeCloseTo(0.5, 6);
});
