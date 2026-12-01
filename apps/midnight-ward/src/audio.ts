// The sound of Midnight Ward. Everything is made with the Web Audio API from numbers: no audio file, no existing tune.
// `Sfx` is the one object the screens talk to. It owns the audio context, the mixer and the voices (see `sound/`).
import { Ambience } from './sound/ambience';
import { Conductor } from './sound/conductor';
import { REWRITE_LEAD } from './sound/music';
import { Mixer } from './sound/mixer';
import { NoiseBank } from './sound/noise';
import { contextClock } from './sound/clock';
import type { Clock } from './sound/clock';
import { mixSeed, seeded } from './sound/random';
import type { Random } from './sound/random';
import type { Rig } from './sound/synth';
import type { SoundCue } from './sound/cues';
import { click, clockStrike, crackle, footstep, ink, insert, muffled, page, paper, quill, snuff, toll, whoosh, wood } from './sound/voices';

export { TOLL_BASE_HZ, TOLL_PARTIALS } from './sound/voices';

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
  /** The music. Exists once there is a context. */
  conductor: Conductor | null = null;
  private wanted: 'title' | 'planning' | 'night' | null = null;

  setMuted(muted: boolean): void {
    this.mutedNow = muted;
    this.rig?.mixer.setSound(!muted);
    if (!muted) this.applyScene();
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
    this.conductor = new Conductor(this.rig, { seed: mixSeed(seed, 23), now: () => this.now(), musicOn: () => !this.musicOff, reduced: () => this.options.reduced?.() ?? false });
    const conductor = this.conductor;
    this.addPump((until) => conductor.pump(until));
    this.applyScene();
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

  /** A candle put out at `pan`: a hiss and a soft thud. */
  snuff(pan = 0, at?: number): void {
    const rig = this.audible();
    if (rig) snuff.play(rig, this.start(at), { pan });
  }

  /** The clock has struck: a dry tick and a low wooden chime. */
  clockStruck(at?: number): void {
    const rig = this.audible();
    if (rig) clockStrike.play(rig, this.start(at), {});
  }

  /** One step of the girl on the boards, at `pan`. */
  step(pan = 0, at?: number): void {
    const rig = this.audible();
    if (rig) footstep.play(rig, this.start(at), { pan });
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

  // ---- the music ----

  /** The music follows the screen: `title` (the title and the level select), `planning`, or `night` (from Ring midnight). */
  scene(scene: 'title' | 'planning' | 'night'): void {
    this.wanted = scene;
    this.applyScene();
  }

  private applyScene(): void {
    const conductor = this.conductor;
    if (!conductor || !this.audible() || !this.wanted) return;
    if (this.wanted === 'night') conductor.enterNight(this.now());
    else conductor.setScene(this.wanted, this.now());
  }

  /** A bell of the night: the toll, and the music that goes with it. `safe` is true when the girl is out of danger. */
  bell(bell: number, safe = false, at?: number, music = true): void {
    const t = this.start(at);
    this.wanted = 'night';
    this.toll(1, bell, t);
    if (music && this.audible()) this.conductor?.bell(bell, safe, t);
  }

  /** The rewrite of Night IV: a reversed swell that peaks `lead` seconds from `at`, and a bend of the music. */
  rewrite(lead = REWRITE_LEAD, at?: number): void {
    if (this.audible()) this.conductor?.rewrite(lead, this.start(at));
  }

  /** Dawn: the tension cuts, the motif resolves, chimes and birds. */
  dawn(at?: number): void {
    if (this.audible()) this.conductor?.dawn(this.start(at));
  }

  /** The chime of dawn. */
  chime(): void {
    this.dawn();
  }

  /** The capture: the music stops dead, then a cluster, a boom and a reversed swell, then a ring over silence. */
  sting(at?: number): void {
    if (this.audible()) this.conductor?.loss(this.start(at));
  }

  /** Brings the planning music back after a night. */
  nightFalls(): void {
    this.scene('planning');
  }

  /** Plays a cue (`base` is the time its own `at` is counted from). */
  play(cue: SoundCue, base = this.now() + 0.01): void {
    const at = base + cue.at;
    switch (cue.kind) {
      case 'bell':
        this.bell(cue.bell, cue.safe, at, cue.music !== false);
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
        this.sting(at);
        break;
      case 'dawn':
        this.dawn(at);
        break;
      case 'rewrite':
        this.rewrite(cue.lead, at);
        break;
      case 'snuff':
        this.snuff(cue.pan, at);
        break;
      case 'clock':
        this.clockStruck(at);
        break;
      case 'step':
        this.step(cue.pan, at);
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

/** Makes the subtle click of a button for every press of a primary object on the page (a page action or the bell). Returns a function that stops it. */
export function installButtonClicks(doc: Document, sfx: Pick<Sfx, 'click'>): () => void {
  const onClick = (event: Event): void => {
    const button = event.target instanceof Element ? event.target.closest('button.btn, a.btn, button.page-action, a.page-action, button.bell-object') : null;
    if (button && !(button as HTMLButtonElement).disabled) sfx.click();
  };
  doc.addEventListener('click', onClick, { capture: true, passive: true });
  return () => doc.removeEventListener('click', onClick, { capture: true });
}
