import type { Random } from './random';
import { seeded } from './random';

/** The levels of the mix. These are the numbers that `scripts/audio-preview.mjs` measures. */
export const MIX = {
  master: 0.75,
  sfx: 1,
  music: 0.9,
  ambience: 1,
  /** How much of each bus goes into the reverb. */
  send: { sfx: 0.28, music: 0.22, ambience: 0.08 },
  reverbReturn: 0.8,
} as const;

export const COMPRESSOR = { threshold: -20, knee: 16, ratio: 4, attack: 0.006, release: 0.25 } as const;

/** The safety stage never lets a sample pass this (0.85 of full scale, -1.4 dBFS). */
export const SAFETY_CEILING = 0.85;
/** The safety stage is a straight line up to here and bends smoothly to the ceiling after it. */
export const SAFETY_KNEE = 0.6;

/** Music and ambience duck by this much under a toll, a capture or a dawn, and for this long. */
export const DUCK = { db: -6, holdSeconds: 1.5, attack: 0.03, release: 0.25 } as const;
export const DUCK_GAIN = 10 ** (DUCK.db / 20);

export const REVERB_SECONDS = 2.5;
/** The widest pan: the left column is -0.8, the right column +0.8. */
export const PAN_WIDTH = 0.8;

/** The pan of something at column `x` of a board `columns` wide: -0.8 at the left column, +0.8 at the right, 0 in the middle. */
export function panOf(x: number, columns: number): number {
  if (columns <= 1) return 0;
  return Math.max(-1, Math.min(1, (x / (columns - 1)) * 2 - 1)) * PAN_WIDTH;
}

/** One side of the safety curve: a straight line, then a smooth bend that never passes the ceiling. */
export function safety(x: number): number {
  const a = Math.abs(x);
  const y = a <= SAFETY_KNEE ? a : SAFETY_KNEE + (SAFETY_CEILING - SAFETY_KNEE) * Math.tanh((a - SAFETY_KNEE) / (SAFETY_CEILING - SAFETY_KNEE));
  return Math.sign(x) * y;
}

/**
 * The impulse of the reverb: stereo, dark decaying noise from a seeded source. The tail darkens as it decays (a
 * one-pole low-pass whose cut-off falls from 6 kHz to 700 Hz) and has 6 ms of pre-delay.
 */
export function makeImpulse(ctx: BaseAudioContext, random: Random, seconds = REVERB_SECONDS): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(16, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  const pre = Math.floor(rate * 0.006);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let y = 0;
    for (let i = pre; i < length; i++) {
      const t = (i - pre) / rate;
      const along = Math.min(1, t / seconds);
      const cutoff = 6000 * Math.pow(700 / 6000, along);
      const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
      const fadeOut = Math.min(1, (seconds - t) / 0.2);
      y += alpha * ((random() * 2 - 1) - y);
      data[i] = y * Math.exp(-t / 0.55) * Math.max(0, fadeOut);
    }
  }
  return buffer;
}

/**
 * The mixer: three buses (`sfx`, `music`, `ambience`), a master gain, a compressor and a safety stage in front of the
 * destination, and a reverb send. Every voice connects to a bus, or to the reverb through its own send.
 *
 *   voices -> sfx ------------------------------> master -> compressor -> safety -> destination
 *   music  -> music -> musicDuck --------------->   ^
 *   ambience -> ambience -> ambienceDuck ------->   |
 *   each bus (after its duck) -> send -> reverbIn -> convolver -> reverbReturn -> master
 */
export class Mixer {
  readonly sfx: GainNode;
  readonly music: GainNode;
  readonly ambience: GainNode;
  readonly musicDuck: GainNode;
  readonly ambienceDuck: GainNode;
  readonly master: GainNode;
  readonly compressor: DynamicsCompressorNode;
  readonly safetyStage: WaveShaperNode;
  readonly reverbIn: GainNode;
  readonly reverb: ConvolverNode;
  readonly reverbReturn: GainNode;
  private soundOn = true;
  private musicOn = true;
  private duckedUntil = -Infinity;

  constructor(
    private readonly ctx: BaseAudioContext,
    random: Random = seeded(1),
  ) {
    const gain = (value: number): GainNode => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    this.master = gain(MIX.master);
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = COMPRESSOR.threshold;
    this.compressor.knee.value = COMPRESSOR.knee;
    this.compressor.ratio.value = COMPRESSOR.ratio;
    this.compressor.attack.value = COMPRESSOR.attack;
    this.compressor.release.value = COMPRESSOR.release;
    this.safetyStage = ctx.createWaveShaper();
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) curve[i] = safety((i / (curve.length - 1)) * 2 - 1);
    this.safetyStage.curve = curve;
    this.safetyStage.oversample = '2x';
    this.master.connect(this.compressor);
    this.compressor.connect(this.safetyStage);
    this.safetyStage.connect(ctx.destination);

    this.reverbIn = gain(1);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeImpulse(ctx, random);
    this.reverbReturn = gain(MIX.reverbReturn);
    this.reverbIn.connect(this.reverb);
    this.reverb.connect(this.reverbReturn);
    this.reverbReturn.connect(this.master);

    this.sfx = gain(MIX.sfx);
    this.music = gain(MIX.music);
    this.ambience = gain(MIX.ambience);
    this.musicDuck = gain(1);
    this.ambienceDuck = gain(1);
    this.sfx.connect(this.master);
    this.music.connect(this.musicDuck);
    this.musicDuck.connect(this.master);
    this.ambience.connect(this.ambienceDuck);
    this.ambienceDuck.connect(this.master);
    this.send(this.sfx, MIX.send.sfx);
    this.send(this.musicDuck, MIX.send.music);
    this.send(this.ambienceDuck, MIX.send.ambience);
  }

  private send(from: AudioNode, level: number): void {
    const node = this.ctx.createGain();
    node.gain.value = level;
    from.connect(node);
    node.connect(this.reverbIn);
  }

  /**
   * A way into a bus for a voice (the sfx bus, or the ambience bus): the bus itself, or a stereo panner on the way to it
   * when `pan` is given. A context without a stereo panner gets the bus.
   */
  input(pan?: number, bus: 'sfx' | 'ambience' = 'sfx'): AudioNode {
    const target = bus === 'sfx' ? this.sfx : this.ambience;
    if (pan === undefined || pan === 0 || typeof this.ctx.createStereoPanner !== 'function') return target;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(target);
    return panner;
  }

  /** A reverb send of one voice: a gain from `from` into the reverb. */
  wet(from: AudioNode, level: number): GainNode {
    const node = this.ctx.createGain();
    node.gain.value = level;
    from.connect(node);
    node.connect(this.reverbIn);
    return node;
  }

  /**
   * Ducks the music and the ambience by 6 dB from `at` for 1.5 s. A second duck inside the first keeps the depth and
   * moves the release: ducks do not stack.
   */
  duck(at: number): void {
    for (const g of [this.musicDuck.gain, this.ambienceDuck.gain]) {
      if (this.duckedUntil > at) g.cancelScheduledValues(this.duckedUntil);
      g.setTargetAtTime(DUCK_GAIN, at, DUCK.attack);
      g.setTargetAtTime(1, at + DUCK.holdSeconds, DUCK.release);
    }
    this.duckedUntil = at + DUCK.holdSeconds;
  }

  /**
   * Cuts the reverb return for `seconds` from `at`: what is ringing in the room stops, so that a sound that stops dead
   * is dead. The return comes back before the next sound hits.
   */
  blackout(at: number, seconds: number): void {
    const g = this.reverbReturn.gain;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(0, at, 0.004);
    g.setTargetAtTime(MIX.reverbReturn, at + seconds, 0.03);
  }

  /** Turns all sound on or off at once, in 20 ms. */
  setSound(on: boolean): void {
    this.soundOn = on;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(on ? MIX.master : 0, this.ctx.currentTime, 0.01);
  }

  /** Turns the music on or off, in 20 ms. Ambience and effects go on. */
  setMusic(on: boolean): void {
    this.musicOn = on;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(on ? MIX.music : 0, this.ctx.currentTime, 0.01);
  }

  get sound(): boolean {
    return this.soundOn;
  }
  get musicEnabled(): boolean {
    return this.musicOn;
  }
}
