// The instruments of the music: what each kind of note sounds like. An instrument takes the place to send its sound to
// (`out`), a note and a start time, and makes the nodes. Music oscillators follow the detune bend (`bends`).
import type { Note, NoteVoice } from './music';
import { FLOOR, burst, cents, hzOf, tone } from './synth';
import type { Rig } from './synth';
import { range } from './random';

/** The voices that are stingers: they play on the sfx bus, so the Music setting does not mute them. */
export const STINGERS: readonly NoteVoice[] = ['chime', 'bird', 'cluster', 'boom', 'rswell', 'ring', 'bend'];
/** The voices that are held for a time and should not be stacked when they are played again while still sounding. */
export const SUSTAINED: readonly NoteVoice[] = ['pad', 'string'];

export type Instrument = (rig: Rig, out: AudioNode, note: Note, at: number, level: number) => void;

/** A slow wobble: an LFO that moves a detune by `depth` cents at `hz`. */
function wobble(rig: Rig, at: number, stop: number, hz: number, depth: number): GainNode {
  const lfo = rig.ctx.createOscillator();
  lfo.frequency.value = hz;
  const amount = rig.ctx.createGain();
  amount.gain.value = depth;
  lfo.connect(amount);
  lfo.start(at);
  lfo.stop(stop);
  return amount;
}

/** The note's output, panned when it has a pan and the context can pan. */
function panned(rig: Rig, out: AudioNode, pan: number): AudioNode {
  if (Math.abs(pan) < 0.02 || typeof rig.ctx.createStereoPanner !== 'function') return out;
  const panner = rig.ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  panner.connect(out);
  return panner;
}

interface Held {
  type: OscillatorType;
  hz: number;
  detunes: number[];
  at: number;
  dur: number;
  attack: number;
  release: number;
  peak: number;
  filter: { hz: number; endHz?: number; q?: number };
  wet: number;
  vibrato?: { hz: number; depth: number };
}

/** A sustained voice: oscillators through a low-pass, with a slow rise and a slow fall. */
function held(rig: Rig, out: AudioNode, o: Held): void {
  const { ctx } = rig;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = o.filter.hz;
  if (o.filter.endHz !== undefined) {
    filter.frequency.setValueAtTime(o.filter.hz, o.at);
    filter.frequency.linearRampToValueAtTime(o.filter.endHz, o.at + o.dur);
  }
  filter.Q.value = o.filter.q ?? 0.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(FLOOR, o.at);
  gain.gain.linearRampToValueAtTime(o.peak, o.at + o.attack);
  gain.gain.setValueAtTime(o.peak, Math.max(o.at + o.attack, o.at + o.dur - o.release));
  gain.gain.linearRampToValueAtTime(0, o.at + o.dur);
  const vibrato = o.vibrato ? wobble(rig, o.at, o.at + o.dur + 0.05, o.vibrato.hz, o.vibrato.depth) : null;
  for (const detune of o.detunes) {
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.value = o.hz;
    osc.detune.value = detune;
    if (rig.bend) rig.bend.connect(osc.detune);
    vibrato?.connect(osc.detune);
    osc.connect(filter);
    osc.start(o.at);
    osc.stop(o.at + o.dur + 0.05);
  }
  filter.connect(gain);
  gain.connect(out);
  if (o.wet) rig.mixer.wet(gain, o.wet);
}

/** The music box: a struck tine (a click, the note and its octave, a glassy inharmonic partial), a worn comb that wobbles in pitch, and a tail in the room. */
const box: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const hz = hzOf(n.midi);
  const ring = n.dur + 1.1;
  const wow = wobble(rig, at, at + ring + 0.1, range(rig.random, 0.4, 0.62), 5);
  const v = n.vel * level;
  burst(rig, dest, { at, attack: 0.001, decay: 0.008, peak: 0.02 * v, filter: { type: 'highpass', hz: 3200, q: 0.7 } });
  tone(rig, dest, { hz, detune: n.detune, at, attack: 0.003, decay: ring, peak: 0.09 * v, wet: 0.45, bends: true, mod: wow });
  tone(rig, dest, { hz: hz * 2, detune: n.detune, at, attack: 0.003, decay: ring * 0.55, peak: 0.03 * v, wet: 0.45, bends: true, mod: wow });
  tone(rig, dest, { hz: hz * 5.4, detune: n.detune, at, attack: 0.002, decay: 0.22, peak: 0.012 * v, bends: true });
};

/** The soft pad: triangles that drift a few cents apart under a low-pass, rising and falling slowly. */
const padVoice: Instrument = (rig, out, n, at, level) =>
  held(rig, panned(rig, out, n.pan), {
    type: 'triangle',
    hz: hzOf(n.midi),
    detunes: [n.detune - 6, n.detune + 6],
    at,
    dur: n.dur,
    attack: Math.min(3, n.dur * 0.35),
    release: Math.min(3.5, n.dur * 0.4),
    peak: 0.035 * n.vel * level,
    filter: { hz: 900, q: 0.5 },
    wet: 0.3,
    vibrato: { hz: 0.23, depth: 4 },
  });

/** The night's strings: two sawtooths through a dark low-pass that opens a little with the tension, with a slow vibrato. */
const string: Instrument = (rig, out, n, at, level) =>
  held(rig, panned(rig, out, n.pan), {
    type: 'sawtooth',
    hz: hzOf(n.midi),
    detunes: [n.detune - 7, n.detune + 7],
    at,
    dur: n.dur,
    attack: 0.5,
    release: 1,
    peak: 0.11 * n.vel * level,
    filter: { hz: 380 + 1100 * n.vel, endHz: 300 + 800 * n.vel, q: 0.9 },
    wet: 0.35,
    vibrato: { hz: 5.1, depth: 6 },
  });

/** The low pulse: a soft thump with a drop in pitch and a dull click. */
const pulse: Instrument = (rig, out, n, at, level) => {
  const hz = hzOf(n.midi);
  const v = n.vel * level;
  tone(rig, out, { hz: hz * 2.2, endHz: hz, glide: 0.09, detune: n.detune, at, attack: 0.004, decay: 0.55, peak: 0.45 * v, bends: true, wet: 0.2 });
  burst(rig, out, { kind: 'brown', at, attack: 0.002, decay: 0.05, peak: 0.11 * v, filter: { type: 'lowpass', hz: 160, q: 0.7 } });
};

/** A heartbeat thump: a lower, shorter pulse. */
const heart: Instrument = (rig, out, n, at, level) => {
  const hz = hzOf(n.midi);
  const v = n.vel * level;
  tone(rig, out, { hz: hz * 2.4, endHz: hz, glide: 0.05, at, attack: 0.003, decay: 0.2, peak: 0.5 * v, bends: true });
  burst(rig, out, { kind: 'brown', at, attack: 0.002, decay: 0.04, peak: 0.09 * v, filter: { type: 'lowpass', hz: 200, q: 0.7 } });
};

/** A thin high minor second: two sines that beat against each other. */
const shiver: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  tone(rig, dest, { hz: hzOf(n.midi), detune: n.detune, at, attack: 0.35, decay: n.dur, peak: 0.8 * n.vel * level, bends: true, wet: 0.6 });
};

/** A soft high chime: a sine and an inharmonic partial, ringing in the room. */
const chime: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const hz = hzOf(n.midi);
  tone(rig, dest, { hz, detune: n.detune, at, attack: 0.006, decay: n.dur, peak: 0.1 * n.vel * level, wet: 0.55 });
  tone(rig, dest, { hz: hz * 2.76, detune: n.detune, at, attack: 0.004, decay: n.dur * 0.3, peak: 0.03 * n.vel * level, wet: 0.4 });
};

/** A bird: two or three quick syllables, each a fast upward glide, a little different from the one before. */
const bird: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const syllables = 2 + Math.floor(rig.random() * 2);
  let t = at;
  let hz = hzOf(n.midi);
  for (let i = 0; i < syllables; i++) {
    tone(rig, dest, { hz, endHz: hz * range(rig.random, 1.2, 1.5), glide: 0.05, at: t, attack: 0.006, decay: 0.07, peak: 0.2 * n.vel * level, wet: 0.35 });
    tone(rig, dest, { hz: hz * 2, endHz: hz * 2.6, glide: 0.05, at: t, attack: 0.006, decay: 0.05, peak: 0.05 * n.vel * level });
    t += range(rig.random, 0.08, 0.13);
    hz *= range(rig.random, 0.9, 1.12);
  }
};

/** The dissonant cluster: saws and triangles a semitone apart, dark and beating. */
const cluster: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const hz = hzOf(n.midi);
  const v = n.vel * level;
  tone(rig, dest, { type: 'sawtooth', hz, detune: n.detune, at, attack: 0.012, decay: n.dur, peak: 0.1 * v, filter: { type: 'lowpass', hz: 1500, q: 0.7 }, wet: 0.5 });
  tone(rig, dest, { type: 'triangle', hz: hz * 2, detune: -n.detune, at, attack: 0.012, decay: n.dur * 0.8, peak: 0.07 * v, wet: 0.5 });
};

/** The low boom: a sine that falls from 70 Hz to 28 Hz and a rumble of noise. */
const boom: Instrument = (rig, out, n, at, level) => {
  const v = n.vel * level;
  const hz = hzOf(n.midi);
  tone(rig, out, { hz: hz * 2.5, endHz: hz, glide: 0.5, at, attack: 0.006, decay: n.dur, peak: 0.55 * v, wet: 0.25 });
  burst(rig, out, { kind: 'brown', at, attack: 0.004, decay: 0.45, peak: 0.25 * v, filter: { type: 'lowpass', hz: 140, q: 0.6 }, wet: 0.2 });
};

/** A reversed swell: saws and noise that open up and grow louder until the moment they are cut off, as a reversed sound does. */
const rswell: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const { ctx } = rig;
  const peak = 0.11 * n.vel * level;
  const end = at + n.dur;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(260, at);
  filter.frequency.exponentialRampToValueAtTime(3200, end);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(FLOOR, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, FLOOR * 2), end);
  gain.gain.setValueAtTime(0, end + 0.004);
  for (const detune of [n.detune - 8, n.detune + 8]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = hzOf(n.midi);
    osc.detune.value = detune;
    if (rig.bend) rig.bend.connect(osc.detune);
    osc.connect(filter);
    osc.start(at);
    osc.stop(end + 0.01);
  }
  filter.connect(gain);
  gain.connect(dest);
  rig.mixer.wet(gain, 0.5);
  // The breath of the swell: noise whose band opens as it grows.
  burst(rig, dest, { kind: 'white', at, attack: Math.max(0.01, n.dur - 0.05), decay: 0.04, peak: 0.12 * n.vel * level, filter: { type: 'bandpass', hz: 500, endHz: 5000, q: 0.8 } });
};

/** The ring after a capture: two thin sines that take seconds to die. */
const ring: Instrument = (rig, out, n, at, level) => {
  const dest = panned(rig, out, n.pan);
  const hz = hzOf(n.midi);
  tone(rig, dest, { hz, detune: n.detune, at, attack: 0.05, decay: n.dur, peak: 0.16 * n.vel * level, wet: 0.7 });
  tone(rig, dest, { hz: hz * cents(14), at, attack: 0.05, decay: n.dur * 0.8, peak: 0.08 * n.vel * level, wet: 0.7 });
};

/** The bend is a control note, not a sound: every music oscillator goes `detune` cents off and comes back over `dur`. */
export function bend(rig: Rig, note: Note, at: number, level: number): void {
  const offset = rig.bend?.offset;
  if (!offset) return;
  offset.cancelScheduledValues(at);
  offset.setValueAtTime(0, at);
  offset.linearRampToValueAtTime(note.detune * level, at + 0.05);
  offset.linearRampToValueAtTime(0, at + note.dur);
}

export const INSTRUMENTS: Record<Exclude<NoteVoice, 'bend'>, Instrument> = { box, pad: padVoice, string, pulse, heart, shiver, chime, bird, cluster, boom, rswell, ring };
