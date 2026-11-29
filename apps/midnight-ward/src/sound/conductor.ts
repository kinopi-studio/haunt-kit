// The conductor plays the sequencer. It owns one gain for each scene of the music (so that a scene can fade out as one),
// schedules phrases on the clock, and does the cuts: dawn cuts the night, a capture stops everything dead.
import { INSTRUMENTS, STINGERS, SUSTAINED, bend } from './instruments';
import { PHRASE_SECONDS, REWRITE_LEAD, compose, phraseLength } from './music';
import type { Note, Scene } from './music';
import { mixSeed } from './random';
import type { Rig } from './synth';

/** How a scene fades in and out, in seconds. */
export const FADE = { in: 1.5, out: 1.2, intoNight: 0.5, dawnCut: 0.03, deadStop: 0.005 } as const;
/** How long the reverb is cut when the music stops dead, in seconds: until just before the hit. */
export const DEAD_AIR = 0.12;
/** A held note is not played again while one of the same pitch has more than this long left. */
export const OVERLAP = 0.9;
/**
 * Sudden stings are this much softer under reduced motion: -7 dB before the compressor, which flattens a loud sting by
 * about half of it, so that the sound that comes out is at least 3 dB softer (`scripts/audio-preview.mjs` measures it).
 */
export const REDUCED_STING = 10 ** (-7 / 20);

export interface ConductorOptions {
  /** The seed of the phrases. */
  seed: number;
  now: () => number;
  /** False while the Music setting is off: no music is scheduled. */
  musicOn: () => boolean;
  /** True under reduced motion: the stings are softer. */
  reduced: () => boolean;
}

interface SceneBus {
  scene: Scene;
  gain: GainNode;
}

export class Conductor {
  private current: SceneBus | null = null;
  private night: SceneBus | null = null;
  private tail: SceneBus | null = null;
  private nextPhrase = 0;
  private index = 0;
  private readonly sting: GainNode;
  private readonly ringing = new Map<string, number>();
  /** The last few scene buses, including those that are fading out: a capture silences all of them. */
  private recent: SceneBus[] = [];
  /** Every note that was scheduled, for the tests: [scene, voice, midi, start]. */
  readonly log: { scene: Scene; note: Note; at: number }[] = [];

  constructor(
    private readonly rig: Rig,
    private readonly options: ConductorOptions,
  ) {
    // The stingers (chimes, birds, the capture) are not music: they go to the sfx bus, so Music off does not mute them.
    this.sting = rig.ctx.createGain();
    this.sting.connect(rig.mixer.sfx);
  }

  /** The scene that is playing, or null. */
  get scene(): Scene | null {
    return this.night ? 'night' : (this.current?.scene ?? this.tail?.scene ?? null);
  }

  private level(): number {
    return this.options.reduced() ? REDUCED_STING : 1;
  }

  private open(scene: Scene, at: number, fadeIn: number): SceneBus {
    const gain = this.rig.ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + fadeIn);
    gain.connect(this.rig.mixer.music);
    const bus = { scene, gain };
    this.recent = [...this.recent.slice(-5), bus];
    return bus;
  }

  private fadeOut(bus: SceneBus | null, at: number, seconds: number): void {
    if (!bus) return;
    bus.gain.gain.cancelScheduledValues(at);
    bus.gain.gain.setTargetAtTime(0, at, seconds / 4);
  }

  /** Starts a scene that repeats (`title` or `planning`). The scene that was playing fades out. */
  setScene(scene: 'title' | 'planning', at = this.options.now()): void {
    if (this.night === null && this.current?.scene === scene) return;
    this.fadeOut(this.current, at, FADE.out);
    this.fadeOut(this.night, at, FADE.out);
    this.night = null;
    this.current = this.open(scene, at, FADE.in);
    this.nextPhrase = at;
    this.index = 0;
  }

  /** The night begins: whatever was playing fades under the first pulse. */
  enterNight(at = this.options.now()): void {
    if (this.night) return;
    this.fadeOut(this.current, at, FADE.intoNight + 0.4);
    this.current = null;
    this.night = this.open('night', at, FADE.intoNight);
  }

  /** A bell is rung: the notes of its phrase are played now. */
  bell(bell: number, safe: boolean, at = this.options.now()): void {
    this.enterNight(at);
    if (!this.options.musicOn()) return;
    this.play('night', compose('night', bell, this.options.seed, { safe }), at, this.night);
  }

  /** The rewrite of Night IV: a reversed swell that peaks `lead` seconds from `at`, when the red ink appears, and the bend. */
  rewrite(lead = REWRITE_LEAD, at = this.options.now()): void {
    const k = Math.max(0.1, lead) / REWRITE_LEAD;
    const notes = compose('rewrite', 6, this.options.seed).map((n) => ({ ...n, t: n.t * k, dur: n.voice === 'rswell' ? n.dur * k : n.dur }));
    this.play('rewrite', notes, at, null);
  }

  /** Dawn: the night's tension cuts at once, the motif resolves, chimes and birds. */
  dawn(at = this.options.now()): void {
    this.fadeOut(this.night, at, FADE.dawnCut * 4);
    this.fadeOut(this.current, at, FADE.dawnCut * 4);
    this.night = null;
    this.current = null;
    this.rig.mixer.duck(at);
    this.tail = this.open('dawn', at, 0.05);
    this.play('dawn', compose('dawn', 12, this.options.seed), at, this.tail);
  }

  /** A capture: the music stops dead, then the cluster, the boom, the reversed swell and the ring. */
  loss(at = this.options.now()): void {
    for (const bus of this.recent) {
      bus.gain.gain.cancelScheduledValues(at);
      bus.gain.gain.setTargetAtTime(0, at, FADE.deadStop);
    }
    this.night = null;
    this.current = null;
    this.tail = null;
    this.rig.mixer.blackout(at, DEAD_AIR);
    this.rig.mixer.duck(at);
    this.play('loss', compose('loss', 12, this.options.seed), at, null);
  }

  /** Stops all the music, fading over `seconds`. */
  stop(at = this.options.now(), seconds = FADE.out): void {
    for (const bus of [this.current, this.night, this.tail]) this.fadeOut(bus, at, seconds);
    this.current = null;
    this.night = null;
    this.tail = null;
  }

  /** Schedules the phrases of a repeating scene that start before `until`. */
  pump(until: number): void {
    const bus = this.current;
    if (!bus || (bus.scene !== 'title' && bus.scene !== 'planning')) return;
    const now = this.options.now();
    if (!this.options.musicOn()) {
      this.nextPhrase = Math.max(this.nextPhrase, until);
      return;
    }
    if (this.nextPhrase < now - 1) this.nextPhrase = now;
    const length = phraseLength(bus.scene) || PHRASE_SECONDS;
    while (this.nextPhrase < until) {
      const notes = compose(bus.scene, 0, mixSeed(this.options.seed, this.index++));
      this.play(bus.scene, notes, this.nextPhrase, bus);
      this.nextPhrase += length;
    }
  }

  private play(scene: Scene, notes: Note[], base: number, bus: SceneBus | null): void {
    const music = this.options.musicOn();
    const level = this.level();
    for (const note of notes) {
      const at = base + note.t;
      if (note.voice === 'bend') {
        if (music) bend(this.rig, note, at, level);
        continue;
      }
      const stinger = STINGERS.includes(note.voice);
      if (!stinger && (!music || !bus)) continue;
      if (SUSTAINED.includes(note.voice)) {
        const key = `${note.voice}:${note.midi}`;
        if ((this.ringing.get(key) ?? -Infinity) - at > OVERLAP) continue;
        this.ringing.set(key, at + note.dur);
      }
      // The sudden things (the capture's cluster, boom and swell, and the rewrite's swell) are softer under reduced motion.
      const sudden = note.voice === 'cluster' || note.voice === 'boom' || (note.voice === 'rswell' && (scene === 'loss' || scene === 'rewrite'));
      INSTRUMENTS[note.voice](this.rig, stinger ? this.sting : bus!.gain, note, at, sudden ? level : 1);
      this.log.push({ scene, note, at });
    }
  }
}
