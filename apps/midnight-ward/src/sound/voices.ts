// The sound effects. Each is a voice: a list of layers (a transient, a body and a tail) that play at one time.
import { burst, cents, defineVoice, tone } from './synth';
import type { Rig, Voice } from './synth';
import { range } from './random';

// ---- the bell ----

/** Bell partials as ratios of the base note and their loudness. The ratios are inharmonic, like cast bronze. */
export const TOLL_BASE_HZ = 196;
export const TOLL_PARTIALS: readonly (readonly [ratio: number, gain: number])[] = [
  [1, 1],
  [2.01, 0.5],
  [2.76, 0.35],
  [5.4, 0.18],
  [8.9, 0.08],
];
/** How far each of the twelve bells is tuned from the base note, in cents. No two are the same. */
export const TOLL_CENTS: readonly number[] = [0, -9, 13, -4, 17, -12, 6, -17, 10, -6, 15, -22];
/** How long each bell rings, in seconds. The twelfth rings longest. */
export const TOLL_DECAY: readonly number[] = [2.0, 2.2, 1.9, 2.3, 2.1, 2.4, 2.0, 2.3, 2.2, 2.5, 2.4, 4.2];

const clampBell = (bell: number): number => Math.max(1, Math.min(12, Math.round(bell)));
/** The pitch of a bell, in Hz. */
export const tollHz = (bell: number): number => TOLL_BASE_HZ * cents(TOLL_CENTS[clampBell(bell) - 1]!);
/** How loud a bell is: a little more at each bell, and the twelfth the most. */
export const tollLevel = (bell: number): number => (clampBell(bell) === 12 ? 1.25 : 0.88 + 0.012 * clampBell(bell));
/** How much of a toll's body goes into the reverb. */
export const TOLL_WET = 0.35;

export interface TollOptions {
  bell?: number;
  strength?: number;
  pan?: number;
}

export const toll: Voice<TollOptions> = defineVoice<TollOptions>('toll', [
  {
    // The strike: a click of the clapper on bronze.
    role: 'transient',
    play(rig, at, o, out) {
      const level = (o.strength ?? 1) * tollLevel(o.bell ?? 1);
      burst(rig, out, { at, attack: 0.001, decay: 0.012, peak: 0.2 * level, filter: { type: 'bandpass', hz: 3200, q: 1.1 } });
      burst(rig, out, { at, attack: 0.001, decay: 0.03, peak: 0.07 * level, filter: { type: 'bandpass', hz: 900, q: 1.5 } });
    },
  },
  {
    // The body: the inharmonic partials. The high ones die first.
    role: 'body',
    play(rig, at, o, out) {
      const bell = clampBell(o.bell ?? 1);
      const level = (o.strength ?? 1) * tollLevel(bell);
      const base = tollHz(bell);
      const decay = TOLL_DECAY[bell - 1]!;
      TOLL_PARTIALS.forEach(([ratio, gain], i) => {
        tone(rig, out, { hz: base * ratio, at, attack: 0.006, decay: decay / (1 + 0.5 * i), peak: 0.13 * gain * level, wet: TOLL_WET * (i < 3 ? 0.6 : 1) });
      });
    },
  },
  {
    // The tail: a low hum under the bell and two slow, slightly flat partials that ring on in the reverb.
    role: 'tail',
    play(rig, at, o, out) {
      const bell = clampBell(o.bell ?? 1);
      const level = (o.strength ?? 1) * tollLevel(bell);
      const base = tollHz(bell);
      const decay = TOLL_DECAY[bell - 1]!;
      tone(rig, out, { hz: base / 2, at: at + 0.02, attack: 0.12, decay: decay + 0.8, peak: 0.05 * level, wet: 0.2 });
      tone(rig, out, { hz: base * 2.01 * cents(-7), at, attack: 0.02, decay: decay * 1.5, peak: 0.03 * level, wet: 0.9 });
      tone(rig, out, { hz: base * 1.505 * cents(5), at, attack: 0.02, decay: decay * 1.4, peak: 0.025 * level, wet: 0.9 });
    },
  },
]);

// ---- cards ----

export interface PanOnly {
  pan?: number;
}

/** A card picked up: paper. Three soft bursts of band-passed noise, like a sheet sliding on a sheet. */
export const paper: Voice<PanOnly> = defineVoice<PanOnly>('paper', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.002, decay: 0.014, peak: 0.1, filter: { type: 'highpass', hz: 2600, q: 0.7 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      let t = at + 0.012;
      for (let i = 0; i < 3; i++) {
        const length = range(rig.random, 0.04, 0.085);
        const hz = range(rig.random, 1500, 4600);
        burst(rig, out, { at: t, attack: 0.012, decay: length, peak: range(rig.random, 0.1, 0.17), filter: { type: 'bandpass', hz, endHz: hz * range(rig.random, 0.7, 1.4), q: 0.8 } });
        t += length + range(rig.random, 0.02, 0.05);
      }
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      burst(rig, out, { kind: 'brown', at: at + 0.05, attack: 0.03, decay: 0.16, peak: 0.1, filter: { type: 'lowpass', hz: 900, q: 0.5 }, wet: 0.25 });
    },
  },
]);

const quillStrokes = (rig: Rig, at: number, out: AudioNode): void => {
  // A quill moves in short strokes: a few bursts of high noise whose pitch rises and falls.
  const strokes = 4 + Math.floor(rig.random() * 3);
  let t = at;
  for (let i = 0; i < strokes; i++) {
    const length = range(rig.random, 0.03, 0.06);
    const hz = range(rig.random, 3200, 5200);
    burst(rig, out, { at: t, attack: 0.006, decay: length, peak: range(rig.random, 0.16, 0.26), filter: { type: 'bandpass', hz, endHz: hz * range(rig.random, 0.75, 1.3), q: 1.4 }, wet: 0.08 });
    t += length + range(rig.random, 0.008, 0.025);
  }
};

/** The scratch of a quill, alone. */
export const quill: Voice<PanOnly> = defineVoice<PanOnly>('quill', [
  { role: 'transient', play: (rig, at, _o, out) => void burst(rig, out, { at, attack: 0.001, decay: 0.01, peak: 0.12, filter: { type: 'bandpass', hz: 6200, q: 1.2 } }) },
  { role: 'body', play: (rig, at, _o, out) => quillStrokes(rig, at + 0.008, out) },
  { role: 'tail', play: (rig, at, _o, out) => void burst(rig, out, { at: at + 0.15, attack: 0.05, decay: 0.2, peak: 0.04, filter: { type: 'bandpass', hz: 3800, q: 0.8 }, wet: 0.35 }) },
]);

/** How long after the scratch the thud comes, in seconds. */
export const THUD_AFTER = 0.3;

/** A card inserted into a spec: the quill scratches the line in, then the card lands with a soft thud. */
export const insert: Voice<PanOnly> = defineVoice<PanOnly>('insert', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.001, decay: 0.01, peak: 0.12, filter: { type: 'bandpass', hz: 6200, q: 1.2 } });
      // The landing: a short knock of noise before the body of the thud.
      burst(rig, out, { at: at + THUD_AFTER, attack: 0.001, decay: 0.02, peak: 0.2, filter: { type: 'lowpass', hz: 420, q: 0.7 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      quillStrokes(rig, at + 0.008, out);
      tone(rig, out, { hz: 95, endHz: 52, glide: 0.12, at: at + THUD_AFTER, attack: 0.003, decay: 0.16, peak: 0.45 });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      tone(rig, out, { hz: 150, endHz: 90, glide: 0.2, at: at + THUD_AFTER, attack: 0.004, decay: 0.3, peak: 0.12, wet: 0.5 });
      burst(rig, out, { kind: 'brown', at: at + THUD_AFTER, attack: 0.01, decay: 0.25, peak: 0.1, filter: { type: 'lowpass', hz: 300, q: 0.5 }, wet: 0.4 });
    },
  },
]);

// ---- items ----

export interface TapOptions extends PanOnly {
  /** Picking an item up taps a little higher than putting it down. */
  lift?: boolean;
}

/** An item put down on the desk: a wood tap. */
export const wood: Voice<TapOptions> = defineVoice<TapOptions>('wood', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.0008, decay: 0.006, peak: 0.34, filter: { type: 'bandpass', hz: 1900, q: 1.4 } });
    },
  },
  {
    role: 'body',
    play(rig, at, o, out) {
      const k = o.lift ? cents(200) : 1;
      tone(rig, out, { hz: 440 * k, endHz: 215 * k, glide: 0.06, at, attack: 0.002, decay: 0.12, peak: 0.5 });
      tone(rig, out, { type: 'triangle', hz: 660 * k, endHz: 610 * k, glide: 0.05, at, attack: 0.002, decay: 0.07, peak: 0.16 });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      tone(rig, out, { hz: 130, endHz: 88, glide: 0.1, at, attack: 0.004, decay: 0.2, peak: 0.1, wet: 0.35 });
    },
  },
]);

// ---- ghosts ----

export interface WhooshOptions extends PanOnly {
  /** False for a ghost that stays where it is. */
  moved?: boolean;
}

/** How much of a moving ghost's level a ghost that stays still keeps: -9 dB. */
export const STILL_LEVEL = 0.35;

/** A ghost moving: a soft breathy whoosh. A ghost that stays still barely breathes. */
export const whoosh: Voice<WhooshOptions> = defineVoice<WhooshOptions>('whoosh', [
  {
    role: 'transient',
    play(rig, at, o, out) {
      const k = o.moved === false ? STILL_LEVEL : 1;
      burst(rig, out, { kind: 'pink', at, attack: 0.02, decay: 0.07, peak: 0.07 * k, filter: { type: 'bandpass', hz: 1300, q: 1 } });
    },
  },
  {
    role: 'body',
    play(rig, at, o, out) {
      const k = o.moved === false ? STILL_LEVEL : 1;
      const hz = range(rig.random, 450, 650);
      burst(rig, out, { kind: 'pink', at, attack: 0.13, decay: 0.34, peak: 0.2 * k, filter: { type: 'bandpass', hz, endHz: hz * 2.6, q: 0.9 } });
    },
  },
  {
    role: 'tail',
    play(rig, at, o, out) {
      const k = o.moved === false ? STILL_LEVEL : 1;
      burst(rig, out, { kind: 'brown', at: at + 0.1, attack: 0.15, decay: 0.5, peak: 0.1 * k, filter: { type: 'lowpass', hz: 700, q: 0.5 }, wet: 0.5 });
    },
  },
]);

// ---- lines ----

/** The glassy pitch of each spec page: D minor pentatonic, upward, in reading order. */
export const INK_HZ: readonly number[] = [587.33, 698.46, 783.99, 880, 1046.5, 1174.66];
/** The pitch of a page's ink tone. A page beyond the list takes the last pitch. */
export const inkHz = (page: number): number => INK_HZ[Math.max(0, Math.min(INK_HZ.length - 1, Math.floor(page)))]!;

export interface InkOptions extends PanOnly {
  page?: number;
}

/** A line fires: a short glassy tone of ink. One pitch for each spec page. */
export const ink: Voice<InkOptions> = defineVoice<InkOptions>('ink', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.001, decay: 0.006, peak: 0.1, filter: { type: 'highpass', hz: 5200, q: 0.7 } });
    },
  },
  {
    role: 'body',
    play(rig, at, o, out) {
      const hz = inkHz(o.page ?? 0);
      tone(rig, out, { hz, at, attack: 0.003, decay: 0.34, peak: 0.22, wet: 0.3 });
      tone(rig, out, { hz: hz * 2.76, at, attack: 0.002, decay: 0.12, peak: 0.08 });
      tone(rig, out, { hz: hz * 1.004, at, attack: 0.004, decay: 0.28, peak: 0.09 });
    },
  },
  {
    role: 'tail',
    play(rig, at, o, out) {
      const hz = inkHz(o.page ?? 0);
      tone(rig, out, { hz: hz * 2, at: at + 0.01, attack: 0.02, decay: 1.1, peak: 0.035, wet: 1 });
    },
  },
]);

/** A line that is true but shadowed: a muffled, choked tone, lower and shorter than the glass, with no tail. */
export const muffled: Voice<InkOptions> = defineVoice<InkOptions>('muffled', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.001, decay: 0.012, peak: 0.12, filter: { type: 'lowpass', hz: 500, q: 0.7 } });
    },
  },
  {
    role: 'body',
    play(rig, at, o, out) {
      const hz = inkHz(o.page ?? 0) / 2;
      tone(rig, out, { type: 'triangle', hz, endHz: hz * 0.93, glide: 0.09, at, attack: 0.004, decay: 0.09, peak: 0.28, filter: { type: 'lowpass', hz: 620, q: 0.9 } });
    },
  },
]);

// ---- the dawn burn, buttons and pages ----

/** A line burns to ash at dawn: a quiet crackle of tiny ticks over a faint bed. */
export const crackle: Voice<PanOnly> = defineVoice<PanOnly>('crackle', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      const ticks = 3 + Math.floor(rig.random() * 3);
      for (let i = 0; i < ticks; i++) {
        burst(rig, out, { at: at + range(rig.random, 0, 0.22), attack: 0.0008, decay: range(rig.random, 0.003, 0.009), peak: range(rig.random, 0.05, 0.11), filter: { type: 'highpass', hz: range(rig.random, 2200, 4200), q: 0.7 } });
      }
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      burst(rig, out, { kind: 'pink', at, attack: 0.03, decay: 0.24, peak: 0.035, filter: { type: 'bandpass', hz: 1400, q: 0.6 } });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      burst(rig, out, { kind: 'brown', at: at + 0.1, attack: 0.1, decay: 0.4, peak: 0.03, filter: { type: 'lowpass', hz: 600, q: 0.5 }, wet: 0.4 });
    },
  },
]);

/** A button: a subtle click. */
export const click: Voice<PanOnly> = defineVoice<PanOnly>('click', [
  { role: 'transient', play: (rig, at, _o, out) => void burst(rig, out, { at, attack: 0.0008, decay: 0.011, peak: 0.12, filter: { type: 'bandpass', hz: 2500, q: 1.8 } }) },
  { role: 'body', play: (rig, at, _o, out) => void tone(rig, out, { hz: 190, endHz: 120, glide: 0.03, at, attack: 0.002, decay: 0.03, peak: 0.07 }) },
]);

/** A page turned: a sweep of paper, a flutter and a soft tick as it lands. */
export const page: Voice<PanOnly> = defineVoice<PanOnly>('page', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.002, decay: 0.02, peak: 0.1, filter: { type: 'bandpass', hz: 2200, q: 0.8 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      const gain = burst(rig, out, { at: at + 0.015, attack: 0.07, decay: 0.2, peak: 0.16, filter: { type: 'bandpass', hz: 900, endHz: 3500, q: 0.7 } });
      // The flutter of the paper: the level jumps a little a few times.
      for (let i = 0; i < 4; i++) gain.gain.setValueAtTime(range(rig.random, 0.05, 0.16), at + 0.05 + i * 0.05 + range(rig.random, 0, 0.02));
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      burst(rig, out, { at: at + 0.3, attack: 0.002, decay: 0.03, peak: 0.07, filter: { type: 'bandpass', hz: 1500, q: 1 }, wet: 0.2 });
      burst(rig, out, { kind: 'brown', at: at + 0.28, attack: 0.02, decay: 0.2, peak: 0.05, filter: { type: 'lowpass', hz: 700, q: 0.5 }, wet: 0.3 });
    },
  },
]);

// ---- Nights II and III: the snuff, the clock and her steps ----

/** A candle put out: a short hiss of damp air, a soft thud of the cup coming down, and a thin tail. Panned to the candle. */
export const snuff: Voice<PanOnly> = defineVoice<PanOnly>('snuff', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.001, decay: 0.014, peak: 0.16, filter: { type: 'bandpass', hz: 1500, q: 1.2 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      // The hiss: pink noise that falls in pitch, the way a flame is smothered.
      burst(rig, out, { kind: 'pink', at: at + 0.01, attack: 0.012, decay: 0.26, peak: 0.2, filter: { type: 'bandpass', hz: 3400, endHz: 1200, q: 0.8 } });
      // The thud of brass on wax.
      tone(rig, out, { hz: 170, endHz: 96, glide: 0.07, at: at + 0.015, attack: 0.002, decay: 0.12, peak: 0.34 });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      burst(rig, out, { kind: 'brown', at: at + 0.12, attack: 0.1, decay: 0.45, peak: 0.05, filter: { type: 'lowpass', hz: 500, q: 0.5 }, wet: 0.45 });
    },
  },
]);

/** How high the chime is: a low wooden note, far under the bells (the toll's base is 196 Hz) and not a bronze one. */
export const CLOCK_CHIME_HZ = 146.83;

/** The clock has struck: a dry tick of the escapement, then a low wooden chime of two soft, close notes. */
export const clockStrike: Voice<PanOnly> = defineVoice<PanOnly>('clock', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.0006, decay: 0.006, peak: 0.26, filter: { type: 'highpass', hz: 3800, q: 0.8 } });
      burst(rig, out, { at: at + 0.09, attack: 0.0006, decay: 0.006, peak: 0.18, filter: { type: 'highpass', hz: 3200, q: 0.8 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      tone(rig, out, { type: 'triangle', hz: CLOCK_CHIME_HZ, at: at + 0.18, attack: 0.004, decay: 0.55, peak: 0.26, wet: 0.25 });
      tone(rig, out, { type: 'triangle', hz: CLOCK_CHIME_HZ * 1.335, at: at + 0.3, attack: 0.004, decay: 0.7, peak: 0.2, wet: 0.3 });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      tone(rig, out, { hz: CLOCK_CHIME_HZ * 2.76, at: at + 0.18, attack: 0.006, decay: 0.9, peak: 0.03, wet: 0.7 });
    },
  },
]);

/** One bare step on boards: a soft thump, a small creak of wood and a short room tail. Quiet: she is barefoot. */
export const footstep: Voice<PanOnly> = defineVoice<PanOnly>('footstep', [
  {
    role: 'transient',
    play(rig, at, _o, out) {
      burst(rig, out, { at, attack: 0.001, decay: 0.012, peak: 0.1, filter: { type: 'bandpass', hz: 700, q: 1.0 } });
    },
  },
  {
    role: 'body',
    play(rig, at, _o, out) {
      tone(rig, out, { hz: 118, endHz: 70, glide: 0.06, at, attack: 0.003, decay: 0.1, peak: 0.24 });
      burst(rig, out, { kind: 'pink', at: at + 0.04, attack: 0.02, decay: 0.07, peak: 0.03, filter: { type: 'bandpass', hz: 1800, endHz: 1100, q: 2 } });
    },
  },
  {
    role: 'tail',
    play(rig, at, _o, out) {
      tone(rig, out, { hz: 90, endHz: 62, glide: 0.1, at: at + 0.01, attack: 0.01, decay: 0.2, peak: 0.05, wet: 0.35 });
    },
  },
]);

/** Every voice of the game by name. */
export const VOICES = { toll, paper, quill, insert, wood, whoosh, ink, muffled, crackle, click, page, snuff, clockStrike, footstep } as const;
