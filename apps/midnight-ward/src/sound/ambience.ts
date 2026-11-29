// The room. Two quiet beds (a room tone and wind at the window) run all the time, and now and then something happens
// out of sight: a creak, a knock, a drip, a curtain, the house settling. The events are planned by a pure function from a
// random source, so that the same seed gives the same house.
import { burst, defineVoice, tone } from './synth';
import type { Rig, Voice } from './synth';
import { pick, range } from './random';
import type { Random } from './random';
import { PAN_WIDTH } from './mixer';

export const EVENT_KINDS = ['creak', 'knock', 'drip', 'curtain', 'settle'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** The gap between two events, in seconds, and the wait before the first. */
export const EVENT_GAP = { min: 10, max: 25 } as const;
export const FIRST_GAP = { min: 4, max: 10 } as const;

export interface AmbientEvent {
  /** When it happens, in seconds on the sound clock. */
  t: number;
  kind: EventKind;
  /** -0.8 to 0.8. */
  pan: number;
}

/** The levels of the two beds at their own gain, before the bus. They are meant to be nearly inaudible. */
export const BED = { room: 0.02, wind: 0.045 } as const;

/** The next event after `after`: a gap of 10 to 25 s (4 to 10 s for the first), a kind other than `last`, a pan. */
export function nextEvent(random: Random, after: number, last?: EventKind, first = false): AmbientEvent {
  const gap = first ? range(random, FIRST_GAP.min, FIRST_GAP.max) : range(random, EVENT_GAP.min, EVENT_GAP.max);
  const kind = pick(
    random,
    EVENT_KINDS.filter((k) => k !== last),
  );
  return { t: after + gap, kind, pan: range(random, -PAN_WIDTH, PAN_WIDTH) };
}

/** Every event that starts in `[from, until)`, the first one a first-gap after `from`. Pure. */
export function planEvents(random: Random, from: number, until: number, last?: EventKind): AmbientEvent[] {
  const events: AmbientEvent[] = [];
  let event = nextEvent(random, from, last, true);
  while (event.t < until) {
    events.push(event);
    event = nextEvent(random, event.t, event.kind);
  }
  return events;
}

// ---- the events, as voices on the ambience bus. Each is far quieter than a toll. ----

interface Pan {
  pan?: number;
}

/** A floorboard under a foot: a stick-slip groan (a low saw, pulsed fast, through a narrow band) and a soft tick. */
export const creak: Voice<Pan> = defineVoice<Pan>(
  'creak',
  [
    {
      role: 'transient',
      play: (rig, at, _o, out) => void burst(rig, out, { at, attack: 0.002, decay: 0.03, peak: 0.03, filter: { type: 'bandpass', hz: 700, q: 1.2 } }),
    },
    {
      role: 'body',
      play(rig, at, _o, out) {
        const length = range(rig.random, 0.45, 0.8);
        const hz = range(rig.random, 70, 110);
        const osc = rig.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(hz, at);
        osc.frequency.linearRampToValueAtTime(hz * range(rig.random, 1.2, 1.6), at + length * 0.6);
        osc.frequency.linearRampToValueAtTime(hz * 0.9, at + length);
        const band = rig.ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = range(rig.random, 650, 1000);
        band.Q.value = 5;
        const gain = rig.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(0.035, at + 0.12);
        gain.gain.linearRampToValueAtTime(0.0001, at + length);
        // The stick-slip: the level is pulsed by a fast square wave.
        const pulse = rig.ctx.createOscillator();
        pulse.type = 'square';
        pulse.frequency.value = range(rig.random, 22, 38);
        const depth = rig.ctx.createGain();
        depth.gain.value = 0.015;
        pulse.connect(depth);
        depth.connect(gain.gain);
        osc.connect(band);
        band.connect(gain);
        gain.connect(out);
        osc.start(at);
        pulse.start(at);
        osc.stop(at + length + 0.05);
        pulse.stop(at + length + 0.05);
      },
    },
    {
      role: 'tail',
      play: (rig, at, _o, out) => void tone(rig, out, { type: 'triangle', hz: 62, endHz: 55, glide: 1, at: at + 0.1, attack: 0.15, decay: 0.9, peak: 0.03, wet: 0.5 }),
    },
  ],
  'ambience',
);

/** Someone knocking, far away: two or three dull taps. */
export const knock: Voice<Pan> = defineVoice<Pan>(
  'knock',
  [
    {
      role: 'transient',
      play: (rig, at, _o, out) => void burst(rig, out, { at, attack: 0.001, decay: 0.012, peak: 0.04, filter: { type: 'lowpass', hz: 900, q: 0.7 } }),
    },
    {
      role: 'body',
      play(rig, at, _o, out) {
        const taps = 2 + Math.floor(rig.random() * 2);
        let t = at;
        for (let i = 0; i < taps; i++) {
          tone(rig, out, { hz: range(rig.random, 150, 190), endHz: 85, glide: 0.07, at: t, attack: 0.003, decay: 0.14, peak: range(rig.random, 0.03, 0.042), wet: 0.4 });
          burst(rig, out, { at: t, attack: 0.001, decay: 0.01, peak: 0.025, filter: { type: 'lowpass', hz: 700, q: 0.7 } });
          t += range(rig.random, 0.22, 0.42);
        }
      },
    },
    {
      role: 'tail',
      play: (rig, at, _o, out) => void burst(rig, out, { kind: 'brown', at: at + 0.05, attack: 0.1, decay: 0.7, peak: 0.02, filter: { type: 'lowpass', hz: 350, q: 0.5 }, wet: 0.7 }),
    },
  ],
  'ambience',
);

/** A drip, somewhere in the walls: a quick rising blip and a ring in the reverb, and a smaller one after it. */
export const drip: Voice<Pan> = defineVoice<Pan>(
  'drip',
  [
    {
      role: 'transient',
      play: (rig, at, _o, out) => void burst(rig, out, { at, attack: 0.0008, decay: 0.004, peak: 0.02, filter: { type: 'highpass', hz: 4200, q: 0.7 } }),
    },
    {
      role: 'body',
      play(rig, at, _o, out) {
        const hz = range(rig.random, 800, 1250);
        tone(rig, out, { hz, endHz: hz * 1.7, glide: 0.04, at, attack: 0.002, decay: 0.11, peak: 0.042, wet: 0.8 });
        tone(rig, out, { hz: hz * 1.04, endHz: hz * 1.7, glide: 0.04, at: at + 0.38, attack: 0.002, decay: 0.09, peak: 0.02, wet: 0.9 });
      },
    },
    {
      role: 'tail',
      play: (rig, at, _o, out) => void tone(rig, out, { hz: 1500, at: at + 0.01, attack: 0.02, decay: 1.4, peak: 0.01, wet: 1 }),
    },
  ],
  'ambience',
);

/** A curtain stirring at the window: a slow swish of soft noise. */
export const curtain: Voice<Pan> = defineVoice<Pan>(
  'curtain',
  [
    {
      role: 'transient',
      play: (rig, at, _o, out) => void burst(rig, out, { kind: 'pink', at, attack: 0.08, decay: 0.15, peak: 0.02, filter: { type: 'bandpass', hz: 2200, q: 0.6 } }),
    },
    {
      role: 'body',
      play: (rig, at, _o, out) => void burst(rig, out, { kind: 'pink', at: at + 0.05, attack: 0.5, decay: 0.9, peak: 0.04, filter: { type: 'bandpass', hz: 1600, endHz: 650, q: 0.6 } }),
    },
    {
      role: 'tail',
      play: (rig, at, _o, out) => void burst(rig, out, { kind: 'brown', at: at + 0.4, attack: 0.3, decay: 1, peak: 0.03, filter: { type: 'lowpass', hz: 500, q: 0.5 }, wet: 0.5 }),
    },
  ],
  'ambience',
);

/** The house settling: a low sound that falls, a soft thump and a short groan after it. */
export const settle: Voice<Pan> = defineVoice<Pan>(
  'settle',
  [
    {
      role: 'transient',
      play: (rig, at, _o, out) => void burst(rig, out, { kind: 'brown', at, attack: 0.005, decay: 0.09, peak: 0.04, filter: { type: 'lowpass', hz: 220, q: 0.7 } }),
    },
    {
      role: 'body',
      play: (rig, at, _o, out) => void tone(rig, out, { hz: 82, endHz: 46, glide: 0.7, at, attack: 0.02, decay: 0.8, peak: 0.042 }),
    },
    {
      role: 'tail',
      play: (rig, at, _o, out) => void tone(rig, out, { type: 'triangle', hz: 132, endHz: 108, glide: 0.5, at: at + 0.25, attack: 0.1, decay: 0.45, peak: 0.02, wet: 0.5 }),
    },
  ],
  'ambience',
);

export const EVENT_VOICES: Record<EventKind, Voice<Pan>> = { creak, knock, drip, curtain, settle };

/**
 * The ambience: the two beds, and the events. `pump(until)` starts the beds on the first call and plays every event that
 * starts before `until`. A pump that arrives late (the sound was off for a while) plans again from now instead of
 * playing the events it missed.
 */
export class Ambience {
  private started = false;
  private next: AmbientEvent | null = null;
  private last: EventKind | undefined;
  private nodes: { stop(at: number): void }[] = [];

  constructor(
    private readonly rig: Rig,
    private readonly random: Random,
    private readonly now: () => number,
  ) {}

  get running(): boolean {
    return this.started;
  }

  /** The events played so far, for a test. */
  readonly played: AmbientEvent[] = [];

  pump(until: number): void {
    const now = this.now();
    if (!this.started) this.begin(now);
    if (!this.next || this.next.t < now - 0.5) this.next = nextEvent(this.random, now, this.last, true);
    while (this.next.t < until) {
      const event = this.next;
      EVENT_VOICES[event.kind].play(this.rig, Math.max(event.t, now), { pan: event.pan });
      this.played.push(event);
      this.last = event.kind;
      this.next = nextEvent(this.random, event.t, event.kind);
    }
  }

  /** Stops the beds. The next `pump` starts them again. */
  stop(at: number): void {
    for (const node of this.nodes) node.stop(at);
    this.nodes = [];
    this.started = false;
  }

  private begin(at: number): void {
    this.started = true;
    const { ctx, mixer, noise } = this.rig;
    const lfo = (hz: number, depth: number, target: AudioParam): OscillatorNode => {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      const amount = ctx.createGain();
      amount.gain.value = depth;
      osc.connect(amount);
      amount.connect(target);
      osc.start(at);
      this.nodes.push({ stop: (t) => osc.stop(t) });
      return osc;
    };

    // Room tone: brown noise, low-passed, with its level drifting by a fifth over half a minute.
    const room = noise.source('brown', at, 1, undefined, true);
    const roomFilter = ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 180;
    roomFilter.Q.value = 0.5;
    const roomGain = ctx.createGain();
    roomGain.gain.value = BED.room;
    room.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(mixer.ambience);
    lfo(0.03, BED.room * 0.2, roomGain.gain);

    // Wind: pink noise through a band that wanders between about 220 and 620 Hz, rising and falling in level.
    const wind = noise.source('pink', at, 1, undefined, true);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = BED.wind;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(mixer.ambience);
    lfo(0.05, 200, windFilter.frequency);
    lfo(0.037, BED.wind * 0.5, windGain.gain);
    this.nodes.push({ stop: (t) => (room.stop(t), wind.stop(t)) });
  }
}
