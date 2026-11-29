// The sequencer. `compose(scene, bell, seed)` is a pure function: it returns the notes of one phrase and nothing else
// (no clock, no random source but the seed, no audio). The conductor plays the notes. All the music is original.
//
// The girl's motif is written below as degrees of the scale and seconds. It is a hesitant little tune that wants to
// reach the tonic and does not quite do so; at dawn the same degrees are played in major and it does.
import { mixSeed, seeded } from './random';
import type { Random } from './random';

export type Scene = 'title' | 'planning' | 'night' | 'rewrite' | 'dawn' | 'loss';

export type NoteVoice =
  | 'box' // the music box
  | 'pad' // a soft pad
  | 'string' // the dark, filtered string-like pad of the night
  | 'pulse' // the low pulse
  | 'heart' // a heartbeat thump
  | 'shiver' // a thin high minor second
  | 'chime' // a soft high chime
  | 'bird' // a synthetic bird
  | 'cluster' // a dissonant cluster
  | 'boom' // a low boom
  | 'rswell' // a reversed swell
  | 'ring' // a thin high ring
  | 'bend'; // a control note: bend every music oscillator flat by `detune` cents and let it back over `dur` seconds

export interface Note {
  /** Seconds from the start of the phrase (for the night: from the bell). */
  t: number;
  dur: number;
  /** A MIDI note number. 69 is A4 (440 Hz). */
  midi: number;
  /** 0 to 1. */
  vel: number;
  voice: NoteVoice;
  /** Cents. A music-box note is a few cents off, as a worn comb is. */
  detune: number;
  /** -1 to 1. */
  pan: number;
}

/** D is the tonic of everything. */
export const TONIC = 2;
export const D4 = 62;
export const MINOR: readonly number[] = [0, 2, 3, 5, 7, 8, 10];
export const MAJOR: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/** The seconds a title or planning phrase lasts. */
export const PHRASE_SECONDS = 16;
/** How long before the red ink appears the reversed swell of the rewrite starts. */
export const REWRITE_LEAD = 0.9;
/** The notes of the girl's motif: scale degrees (0 is D), start times in seconds, and how long each rings. */
export const MOTIF = {
  degrees: [4, 2, 3, 1, 2, 0],
  times: [0, 1.1, 2, 3.3, 4.6, 6.4],
  durations: [0.8, 0.8, 0.8, 0.8, 0.8, 1.6],
} as const;

/** The pitch class of a note above the tonic, 0 to 11. */
export const classOf = (midi: number): number => (((midi - TONIC) % 12) + 12) % 12;
export const inScale = (midi: number, scale: readonly number[]): boolean => scale.includes(classOf(midi));
/** The note `degree` steps of `scale` above `base` (negative degrees go down). */
export function degreeToMidi(degree: number, scale: readonly number[], base = D4): number {
  const octave = Math.floor(degree / 7);
  return base + 12 * octave + scale[((degree % 7) + 7) % 7]!;
}

/** Notes that sound only while the scene is the music's own, and are pitched in the scale of the scene. */
export const PITCHED: readonly NoteVoice[] = ['box', 'pad', 'string', 'chime', 'shiver'];

/** The length of a phrase that repeats: 16 s for the title and planning, 0 for the scenes that play once or per bell. */
export function phraseLength(scene: Scene): number {
  return scene === 'title' || scene === 'planning' ? PHRASE_SECONDS : 0;
}

const SCENE_CODE: Record<Scene, number> = { title: 1, planning: 2, night: 3, rewrite: 4, dawn: 5, loss: 6 };

/** A detune that is never zero and never more than `max` cents. */
const wobble = (random: Random, max = 9): number => (random() < 0.5 ? -1 : 1) * (2 + random() * (max - 2));

const note = (n: Partial<Note> & Pick<Note, 't' | 'dur' | 'midi' | 'vel' | 'voice'>): Note => ({ detune: 0, pan: 0, ...n });

/** Two slow chords of the pad: D minor, then B flat. Each is 8 s long and fades in and out over 3 s. */
const PAD_CHORDS: readonly (readonly number[])[] = [
  [50, 57, 65], // D3 A3 F4
  [46, 53, 62], // Bb2 F3 D4
];

function pad(random: Random, vel: number): Note[] {
  const notes: Note[] = [];
  PAD_CHORDS.forEach((chord, i) => {
    chord.forEach((midi) => notes.push(note({ t: i * 8, dur: 8.5, midi, vel: vel * (midi < 52 ? 1 : 0.8), voice: 'pad', detune: wobble(random, 7), pan: (random() - 0.5) * 0.3 })));
  });
  return notes;
}

/** The motif, from `from` to `to` (indices), starting at `at` seconds, on the music box. */
function motif(random: Random, scale: readonly number[], at: number, from: number, to: number, vel: number, base: number, stretch = 1): Note[] {
  const notes: Note[] = [];
  for (let i = from; i < to; i++) {
    notes.push(
      note({
        t: at + (MOTIF.times[i]! - MOTIF.times[from]!) * stretch,
        dur: MOTIF.durations[i]!,
        midi: degreeToMidi(MOTIF.degrees[i]!, scale, base),
        vel: vel * (0.88 + random() * 0.12),
        voice: 'box',
        detune: wobble(random),
        pan: (random() - 0.5) * 0.3,
      }),
    );
  }
  return notes;
}

// The night's chords, one for each pair of bells from the fourth: Dm, B flat, Gm, Am, Dm.
const NIGHT_CHORDS: readonly (readonly number[])[] = [
  [50, 57, 65], // Dm
  [46, 53, 62], // Bb
  [43, 50, 58], // Gm
  [45, 52, 60], // Am
  [38, 45, 53], // low Dm
];
const chordOf = (bell: number): readonly number[] => NIGHT_CHORDS[Math.min(NIGHT_CHORDS.length - 1, Math.floor((bell - 4) / 2))]!;

function compose_title(random: Random): Note[] {
  const notes = pad(random, 0.5);
  // Each phrase has the motif once, whole or in part, somewhere in its first 11 s: the rest is silence.
  const at = 1.5 + random() * 1.5;
  if (random() < 0.5) notes.push(...motif(random, MINOR, at, 0, 6, 0.66, D4 + 12));
  else {
    const from = [0, 1, 3][Math.floor(random() * 3)]!;
    notes.push(...motif(random, MINOR, at + 2 + random() * 3, from, from + 3, 0.62, D4 + 12));
  }
  return notes;
}

function compose_planning(random: Random): Note[] {
  const notes = pad(random, 0.3);
  // An occasional fragment: two or three notes, and not in every phrase.
  if (random() < 0.55) {
    const length = 2 + Math.floor(random() * 2);
    const from = Math.floor(random() * (MOTIF.degrees.length - length + 1));
    notes.push(...motif(random, MINOR, 3 + random() * 8, from, from + length, 0.3, D4 + 12));
  }
  return notes;
}

function compose_night(bell: number, random: Random, safe: boolean): Note[] {
  const b = Math.max(1, Math.min(12, Math.round(bell)));
  const tension = (b - 1) / 11;
  const thin = safe && b >= 8;
  const notes: Note[] = [];
  // The low pulse, from the first bell: D2.
  notes.push(note({ t: 0, dur: 0.5, midi: 38, vel: (0.5 + 0.3 * tension) * (thin ? 0.5 : 1), voice: 'pulse', detune: wobble(random, 6) }));
  if (thin) return notes;
  // The dark strings, from the fourth bell: a chord held for about two and a half seconds.
  if (b >= 4) {
    for (const midi of chordOf(b)) notes.push(note({ t: 0, dur: 2.5, midi, vel: (0.3 + 0.3 * tension) * (midi < 45 ? 1 : 0.85), voice: 'string', detune: wobble(random, 8), pan: (random() - 0.5) * 0.5 }));
  }
  // The heartbeat, from the eighth bell: lub-dub, G1.
  if (b >= 8) {
    notes.push(note({ t: 0, dur: 0.22, midi: 31, vel: 0.7 + 0.2 * tension, voice: 'heart' }));
    notes.push(note({ t: 0.16, dur: 0.2, midi: 31, vel: 0.45 + 0.2 * tension, voice: 'heart' }));
  }
  // From the tenth bell, a thin high minor second (E6 and F6) that will not settle.
  if (b >= 10) {
    notes.push(note({ t: 0.1, dur: 1.4, midi: 88, vel: 0.05 + 0.05 * tension, voice: 'shiver', detune: wobble(random, 12), pan: -0.3 }));
    notes.push(note({ t: 0.1, dur: 1.4, midi: 89, vel: 0.05 + 0.05 * tension, voice: 'shiver', detune: wobble(random, 12), pan: 0.3 }));
  }
  return notes;
}

function compose_rewrite(random: Random): Note[] {
  // A reversed swell of D, A and D an octave up that peaks at REWRITE_LEAD, and the bend at that moment.
  return [
    ...[50, 57, 62].map((midi) => note({ t: 0, dur: REWRITE_LEAD, midi, vel: 0.5, voice: 'rswell' as const, detune: wobble(random, 8) })),
    note({ t: REWRITE_LEAD, dur: 2, midi: 0, vel: 1, voice: 'bend', detune: -40 }),
  ];
}

function compose_dawn(random: Random): Note[] {
  const notes: Note[] = [];
  // A major pad that swells up under the dawn: D3, A3, F#4, D4.
  for (const midi of [50, 57, 66, 74]) notes.push(note({ t: 0.5, dur: 11.5, midi, vel: midi > 70 ? 0.2 : 0.38, voice: 'pad', detune: wobble(random, 6), pan: (random() - 0.5) * 0.4 }));
  // The motif, resolved: the same degrees in major, a little slower, and then the chord it was heading for.
  notes.push(...motif(random, MAJOR, 1, 0, 6, 0.6, D4 + 12, 1.15));
  const end = 1 + MOTIF.times[5]! * 1.15 + 0.6;
  for (const [i, midi] of [74, 78, 81, 86].entries()) notes.push(note({ t: end + i * 0.05, dur: 3, midi, vel: 0.5, voice: 'box', detune: wobble(random, 5), pan: (i - 1.5) * 0.15 }));
  // Soft high chimes: a rising run of the pentatonic (D5 F#5 A5 B5 D6), then a quieter one an octave up.
  [74, 78, 81, 83, 86].forEach((midi, i) => notes.push(note({ t: 0.3 + i * 0.14, dur: 1.6, midi, vel: 0.4, voice: 'chime', detune: wobble(random, 3) })));
  [86, 90, 93, 95].forEach((midi, i) => notes.push(note({ t: 4.4 + i * 0.22, dur: 1.4, midi, vel: 0.2, voice: 'chime', detune: wobble(random, 3), pan: 0.2 })));
  // A few birds, somewhere outside.
  const birds = 4 + Math.floor(random() * 3);
  for (let i = 0; i < birds; i++) notes.push(note({ t: 2.6 + i * 1.4 + random() * 0.9, dur: 0.5, midi: 100 + Math.floor(random() * 9), vel: 0.18 + random() * 0.1, voice: 'bird', pan: (random() - 0.5) * 1.2 }));
  return notes.sort((a, b) => a.t - b.t);
}

function compose_loss(random: Random): Note[] {
  // The music has stopped dead. After a moment of nothing: a cluster of two minor seconds, a low boom, a reversed
  // swell that is cut off, and then a thin ring over silence.
  const hit = 0.14;
  return [
    ...[50, 51, 57, 58].map((midi, i) => note({ t: hit, dur: 1.7, midi, vel: 0.7, voice: 'cluster' as const, detune: wobble(random, 14), pan: (i - 1.5) * 0.25 })),
    note({ t: hit, dur: 1.5, midi: 28, vel: 0.9, voice: 'boom' }),
    ...[54, 61].map((midi) => note({ t: 0.5, dur: 1.1, midi, vel: 0.45, voice: 'rswell' as const, detune: wobble(random, 10) })),
    note({ t: 1.7, dur: 5, midi: 102, vel: 0.3, voice: 'ring', detune: wobble(random, 6), pan: -0.2 }),
    note({ t: 1.75, dur: 5, midi: 108, vel: 0.2, voice: 'ring', detune: wobble(random, 6), pan: 0.25 }),
  ];
}

export interface ComposeOptions {
  /** The girl is out of danger: thin the night out late. */
  safe?: boolean;
}

/** The notes of one phrase of a scene. Pure: the same arguments give the same list. */
export function compose(scene: Scene, bell: number, seed: number, options: ComposeOptions = {}): Note[] {
  const random = seeded(mixSeed(seed, SCENE_CODE[scene] * 97 + (scene === 'night' ? Math.round(bell) : 0)));
  switch (scene) {
    case 'title':
      return compose_title(random);
    case 'planning':
      return compose_planning(random);
    case 'night':
      return compose_night(bell, random, options.safe === true);
    case 'rewrite':
      return compose_rewrite(random);
    case 'dawn':
      return compose_dawn(random);
    case 'loss':
      return compose_loss(random);
  }
}
