// The sound of Midnight Ward. Everything is made with the Web Audio API from numbers: no audio file, no existing tune.
// `Sfx` is the one object the screens talk to. It owns the audio context, the mixer and the voices (see `sound/`).
import { Ambience } from './sound/ambience';
import { Mixer } from './sound/mixer';
import { NoiseBank } from './sound/noise';
import { contextClock } from './sound/clock';
import type { Clock } from './sound/clock';
import { mixSeed, seeded } from './sound/random';
import type { Random } from './sound/random';
import type { Rig } from './sound/synth';
import { tone } from './sound/synth';
import type { SoundCue } from './sound/cues';
import { click, crackle, ink, insert, muffled, page, paper, quill, toll, whoosh, wood } from './sound/voices';

export { TOLL_BASE_HZ, TOLL_PARTIALS } from './sound/voices';

/** The dawn chime: a rising run of five notes on a major pentatonic scale, in ratios of D5. */
export const CHIME_BASE_HZ = 587.33;
export const CHIME_RATIOS: readonly number[] = [1, 5 / 4, 3 / 2, 5 / 3, 2];
export const CHIME_GAP_S = 0.14;

/** The capture sting: a sine that falls to nothing, and two triangles a minor second apart. */
export const STING_HZ = { from: 90, to: 30, pair: [233, 247] as const };

/** The sound system looks this far ahead, in seconds, and the timer that pumps it runs this often, in milliseconds. */
export const LOOKAHEAD = 0.6;
export const PUMP_MS = 150;

export type ContextFactory = () => BaseAudioContext | null;

const defaultFactory: ContextFactory = () => {
  const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

/** The two timer functions that pump the system. Injectable, so that a test or an offline render can drive it by hand. */
export interface Timers {
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(id: unknown): void;
}

const realTimers = (): Timers | null =>
  typeof globalThis.setInterval === 'function' ? { setInterval: (fn, ms) => globalThis.setInterval(fn, ms), clearInterval: (id) => globalThis.clearInterval(id as number) } : null;

/** The one place that reads the time, for the seed of a run of the game. Everything under `sound/` takes a seed. */
export const timeSeed = (): number => Date.now() >>> 0;

export interface SfxOptions {
  /** Start with the music off. */
  musicMuted?: boolean;
  /** The random source of the sound. Default: seeded from `seed`. */
  random?: Random;
  /** The seed of the default random source. Default: the time. */
  seed?: number;
  /** True under `prefers-reduced-motion`: sudden stings are softer. Read each time. */
  reduced?: () => boolean;
  /** `null` turns off the timer that pumps the system (an offline render calls `pump` itself). */
  timers?: Timers | null;
  /** Where the time comes from. Default: the audio context's clock. */
  clock?: Clock;
}

/**
 * The game's sounds. Nothing is scheduled until `unlock` has been called from a click, tap or key press, and nothing is
 * scheduled while muted. Where the browser has no Web Audio, every method does nothing.
 */
export class Sfx {
  private ctx: BaseAudioContext | null = null;
  private rig: Rig | null = null;
  private failed = false;
  private mutedNow: boolean;
  private musicOff: boolean;
  private timer: unknown = null;
  private readonly pumpers: ((until: number) => void)[] = [];
  private readonly timers: Timers | null;

  constructor(
    private readonly create: ContextFactory = defaultFactory,
    muted = false,
    private readonly options: SfxOptions = {},
  ) {
    this.mutedNow = muted;
    this.musicOff = options.musicMuted ?? false;
    this.timers = options.timers === undefined ? realTimers() : options.timers;
  }

  get muted(): boolean {
    return this.mutedNow;
  }

  get musicMuted(): boolean {
    return this.musicOff;
  }

  /** True once a context exists, so that sound can play. */
  get ready(): boolean {
    return this.ctx !== null;
  }

  /** The mixer, once there is a context. */
  get mixer(): Mixer | null {
    return this.rig?.mixer ?? null;
  }

  /** The time on the sound clock. */
  now(): number {
    return this.clock?.now() ?? 0;
  }

  private clock: Clock | null = null;
  /** The room: beds and off-screen events. Exists once there is a context. */
  ambience: Ambience | null = null;

  setMuted(muted: boolean): void {
    this.mutedNow = muted;
    this.rig?.mixer.setSound(!muted);
  }

  setMusicMuted(muted: boolean): void {
    this.musicOff = muted;
    this.rig?.mixer.setMusic(!muted);
  }

  /** Creates the audio context, or wakes it up. Call it from a user gesture. */
  unlock(): void {
    if (!this.ctx && !this.failed) {
      try {
        const ctx = this.create();
        if (ctx) this.build(ctx);
        else this.failed = true;
      } catch {
        this.ctx = null;
        this.rig = null;
        this.failed = true;
      }
    }
    // A browser may suspend the context again (a hidden tab, a phone call), so a later gesture wakes it up.
    const state: string | undefined = this.ctx?.state;
    if (this.ctx && (state === 'suspended' || state === 'interrupted')) void (this.ctx as AudioContext).resume?.().catch(() => {});
  }

  private build(ctx: BaseAudioContext): void {
    const seed = this.options.seed ?? timeSeed();
    const random = this.options.random ?? seeded(seed);
    const mixer = new Mixer(ctx, random);
    let bend: ConstantSourceNode | null = null;
    if (typeof ctx.createConstantSource === 'function') {
      bend = ctx.createConstantSource();
      bend.offset.value = 0;
      bend.start();
    }
    this.clock = this.options.clock ?? contextClock(ctx);
    this.rig = { ctx, mixer, noise: new NoiseBank(ctx), random, bend };
    this.ctx = ctx;
    mixer.setSound(!this.mutedNow);
    mixer.setMusic(!this.musicOff);
    // The ambience has a stream of its own, so that what the player does does not change when the house creaks.
    this.ambience = new Ambience(this.rig, this.options.random ?? seeded(mixSeed(seed, 11)), () => this.now());
    const ambience = this.ambience;
    this.addPump((until) => ambience.pump(until));
    if (this.timers) this.timer = this.timers.setInterval(() => this.pump(), PUMP_MS);
    this.pump();
  }

  /** Registers something that schedules ahead (the ambience, the conductor). It is called with the time to schedule up to. */
  addPump(fn: (until: number) => void): void {
    this.pumpers.push(fn);
  }

  /** Schedules everything that starts before `until` (default: a little after now). Called by a timer, or by hand offline. */
  pump(until: number = this.now() + LOOKAHEAD): void {
    if (!this.rig || this.mutedNow) return;
    for (const fn of this.pumpers) fn(until);
  }

  /** Stops the timer. */
  dispose(): void {
    if (this.timer !== null) this.timers?.clearInterval(this.timer);
    this.timer = null;
  }

  private audible(): Rig | null {
    return this.rig && !this.mutedNow ? this.rig : null;
  }

  /** The start time of a sound that is played now: a few milliseconds ahead of the clock, so that it is never in the past. */
  private start(at?: number): number {
    return at ?? this.now() + 0.005;
  }

  // ---- the bell ----

  /** The toll of a bell (1 to 12). Music and ambience duck under it. */
  toll(strength = 1, bell = 1, at?: number): void {
    const rig = this.audible();
    if (!rig) return;
    const t = this.start(at);
    toll.play(rig, t, { bell, strength });
    rig.mixer.duck(t);
  }

  // ---- cards and items ----

  /** A card picked up from the tray: paper. */
  pickCard(at?: number): void {
    const rig = this.audible();
    if (rig) paper.play(rig, this.start(at), {});
  }

  /** The scratch of a quill, alone. */
  scratch(at?: number): void {
    const rig = this.audible();
    if (rig) quill.play(rig, this.start(at), {});
  }

  /** A card inserted into a spec: the quill scratches, then a soft thud. */
  insert(at?: number): void {
    const rig = this.audible();
    if (rig) insert.play(rig, this.start(at), {});
  }

  /** An item put down (or, with `lift`, picked up) on the tile at `pan`: a wood tap. */
  place(pan = 0, lift = false, at?: number): void {
    const rig = this.audible();
    if (rig) wood.play(rig, this.start(at), { pan, lift });
  }

  /** A ghost at `pan`: a breathy whoosh, or a much quieter one when it stays still. */
  ghost(pan = 0, moved = true, at?: number): void {
    const rig = this.audible();
    if (rig) whoosh.play(rig, this.start(at), { pan, moved });
  }

  /** A line fires: a glassy ink tone, one pitch for each spec page, panned to the ghost that ran it. */
  ink(page = 0, pan = 0, at?: number): void {
    const rig = this.audible();
    if (rig) ink.play(rig, this.start(at), { page, pan });
  }

  /** A line is shadowed: a muffled, choked tone. */
  shadowed(page = 0, pan = 0, at?: number): void {
    const rig = this.audible();
    if (rig) muffled.play(rig, this.start(at), { page, pan });
  }

  /** A line burns to ash at dawn: a quiet crackle. */
  burn(pan = 0, at?: number): void {
    const rig = this.audible();
    if (rig) crackle.play(rig, this.start(at), { pan });
  }

  /** A button: a subtle click. */
  click(at?: number): void {
    const rig = this.audible();
    if (rig) click.play(rig, this.start(at), {});
  }

  /** A page turned. */
  page(at?: number): void {
    const rig = this.audible();
    if (rig) page.play(rig, this.start(at), {});
  }

  // ---- dawn and loss (replaced by the conductor's scenes) ----

  /** The sting of a capture: a low fall and two notes that disagree. */
  sting(): void {
    const rig = this.audible();
    if (!rig) return;
    const t = this.start();
    const out = rig.mixer.sfx;
    tone(rig, out, { hz: STING_HZ.from, endHz: STING_HZ.to, glide: 0.9, at: t, attack: 0.005, decay: 1.2, peak: 0.6 });
    for (const hz of STING_HZ.pair) tone(rig, out, { type: 'triangle', hz, at: t, attack: 0.005, decay: 2.5, peak: 0.08 });
    rig.mixer.duck(t);
  }

  /** The chime of dawn: five bright bell notes rising. */
  chime(): void {
    const rig = this.audible();
    if (!rig) return;
    const t0 = this.start();
    CHIME_RATIOS.forEach((ratio, i) => tone(rig, rig.mixer.sfx, { hz: CHIME_BASE_HZ * ratio, at: t0 + i * CHIME_GAP_S, attack: 0.01, decay: 1.6, peak: 0.14, wet: 0.5 }));
    rig.mixer.duck(t0);
  }

  /** Brings the night back after a dawn. */
  nightFalls(): void {}

  /** Plays a cue (`base` is the time its own `at` is counted from). */
  play(cue: SoundCue, base = this.now()): void {
    const at = base + cue.at;
    switch (cue.kind) {
      case 'bell':
        this.toll(1, cue.bell, at);
        break;
      case 'ghost':
        this.ghost(cue.pan, cue.moved, at);
        break;
      case 'ink':
        this.ink(cue.page, cue.pan, at);
        break;
      case 'shadowed':
        this.shadowed(cue.page, cue.pan, at);
        break;
      case 'burn':
        this.burn(cue.pan ?? 0, at);
        break;
      case 'sting':
        this.sting();
        break;
      case 'dawn':
        this.chime();
        break;
      case 'rewrite':
        break;
    }
  }
}

/** The gestures that let a page make sound. */
// Pointer events cover mouse, pen and touch (M11.2). `pointerup` and `click` are the ones some phone browsers accept.
export const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'click', 'keydown'] as const;

/**
 * Creates or resumes the audio context on the first click, tap or key press anywhere on the page, and on every later
 * one, because a browser may suspend it again. Nothing happens before a gesture. Returns a function that stops it.
 */
export function installGestureUnlock(doc: Document, sfx: Pick<Sfx, 'unlock'>): () => void {
  const unlock = (): void => sfx.unlock();
  for (const type of UNLOCK_EVENTS) doc.addEventListener(type, unlock, { capture: true, passive: true });
  return () => {
    for (const type of UNLOCK_EVENTS) doc.removeEventListener(type, unlock, { capture: true });
  };
}
