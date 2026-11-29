// Small building blocks for voices: an envelope, a tone, a burst of filtered noise. Each takes an absolute start time
// and connects to the node it is given. A voice is a list of layers made from these; none of them reads the clock.
import type { Mixer } from './mixer';
import type { NoiseBank, NoiseKind } from './noise';
import type { Random } from './random';

/** What a voice needs: the context, the mixer, noise, a random source, and a place to hang the detune bend. */
export interface Rig {
  ctx: BaseAudioContext;
  mixer: Mixer;
  noise: NoiseBank;
  random: Random;
  /** A constant source (its `offset` is a number of cents) that every music oscillator's `detune` follows, or null when the context has none. */
  bend: ConstantSourceNode | null;
}

/** The floor of an exponential envelope: -80 dB. */
export const FLOOR = 0.0001;

/** An envelope from silence to `peak` in `attack`, then an exponential fall to silence in `decay`. */
export function envelope(param: AudioParam, at: number, peak: number, attack: number, decay: number): void {
  param.setValueAtTime(FLOOR, at);
  param.exponentialRampToValueAtTime(Math.max(FLOOR * 2, peak), at + Math.max(0.001, attack));
  param.exponentialRampToValueAtTime(FLOOR, at + Math.max(0.001, attack) + decay);
}

export interface ToneOptions {
  type?: OscillatorType;
  hz: number;
  /** The pitch it glides to over `glide` seconds. */
  endHz?: number;
  glide?: number;
  at: number;
  attack?: number;
  decay: number;
  peak: number;
  detune?: number;
  /** A reverb send of this tone, from its gain. */
  wet?: number;
  /** A filter between the oscillator and its gain. */
  filter?: { type: BiquadFilterType; hz: number; q?: number };
  /** The oscillator follows the detune bend (music voices). */
  bends?: boolean;
  /** A node (an LFO, scaled to cents) connected to the oscillator's detune: a wobble. */
  mod?: AudioNode;
}

/** One oscillator with a decaying envelope. Returns its output gain. */
export function tone(rig: Rig, out: AudioNode, o: ToneOptions): GainNode {
  const { ctx } = rig;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.value = o.hz;
  if (o.endHz !== undefined) {
    osc.frequency.setValueAtTime(o.hz, o.at);
    osc.frequency.exponentialRampToValueAtTime(o.endHz, o.at + (o.glide ?? o.decay));
  }
  if (o.detune) osc.detune.value = o.detune;
  if (o.bends && rig.bend) rig.bend.connect(osc.detune);
  if (o.mod) o.mod.connect(osc.detune);
  const gain = ctx.createGain();
  const attack = o.attack ?? 0.004;
  envelope(gain.gain, o.at, o.peak, attack, o.decay);
  if (o.filter) {
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter.type;
    filter.frequency.value = o.filter.hz;
    filter.Q.value = o.filter.q ?? 0.7;
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(out);
  if (o.wet) rig.mixer.wet(gain, o.wet);
  osc.start(o.at);
  osc.stop(o.at + Math.max(0.001, attack) + o.decay + 0.05);
  return gain;
}

export interface BurstOptions {
  kind?: NoiseKind;
  at: number;
  attack?: number;
  decay: number;
  peak: number;
  filter: { type: BiquadFilterType; hz: number; endHz?: number; q?: number };
  wet?: number;
}

/** A burst of filtered noise with a decaying envelope, from a random place in the noise buffer. Returns its output gain. */
export function burst(rig: Rig, out: AudioNode, o: BurstOptions): GainNode {
  const { ctx } = rig;
  const attack = o.attack ?? 0.003;
  const seconds = attack + o.decay + 0.02;
  const source = rig.noise.source(o.kind ?? 'white', o.at, seconds, rig.random);
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter.type;
  filter.frequency.value = o.filter.hz;
  filter.Q.value = o.filter.q ?? 0.8;
  if (o.filter.endHz !== undefined) {
    filter.frequency.setValueAtTime(o.filter.hz, o.at);
    filter.frequency.exponentialRampToValueAtTime(o.filter.endHz, o.at + attack + o.decay);
  }
  const gain = ctx.createGain();
  envelope(gain.gain, o.at, o.peak, attack, o.decay);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  if (o.wet) rig.mixer.wet(gain, o.wet);
  return gain;
}

/** The layers of a sound. A voice plays every layer at the same time. */
export type Role = 'transient' | 'body' | 'tail';

export interface Layer<O> {
  role: Role;
  play(rig: Rig, at: number, options: O, out: AudioNode): void;
}

export interface Voice<O extends { pan?: number }> {
  name: string;
  layers: readonly Layer<O>[];
  play(rig: Rig, at: number, options: O): void;
}

/** A voice from its layers. It is panned (by `options.pan`) as a whole, and plays on the sfx bus unless it says `ambience`. */
export function defineVoice<O extends { pan?: number }>(name: string, layers: readonly Layer<O>[], bus: 'sfx' | 'ambience' = 'sfx'): Voice<O> {
  return {
    name,
    layers,
    play(rig, at, options) {
      const out = rig.mixer.input(options.pan, bus);
      for (const layer of layers) layer.play(rig, at, options, out);
    },
  };
}

/** Cents to a frequency ratio. */
export const cents = (c: number): number => 2 ** (c / 1200);
/** A MIDI note number to Hz. */
export const hzOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
