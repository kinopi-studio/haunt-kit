import type { Random } from './random';
import { range, seeded } from './random';

export type NoiseKind = 'white' | 'brown' | 'pink';

/** The length of a stored noise buffer, in seconds. Voices play pieces of it from a random offset. */
export const NOISE_SECONDS = 4;
/** The first part of a stored buffer is the other half of the loop seam: a loop runs from here to the end. */
export const NOISE_SEAM = 0.1;

/**
 * White, brown and pink noise, made once for a context from a seed and then played from random offsets, so that a voice
 * costs a source node and not a buffer. The buffers are loopable: the end is crossfaded into the start.
 */
export class NoiseBank {
  private readonly buffers = new Map<NoiseKind, AudioBuffer>();
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly seed = 7,
  ) {}

  buffer(kind: NoiseKind): AudioBuffer {
    let buffer = this.buffers.get(kind);
    if (!buffer) {
      buffer = makeNoise(this.ctx, kind, this.seed + kind.length);
      this.buffers.set(kind, buffer);
    }
    return buffer;
  }

  /**
   * A source of noise started at `at` for `seconds`, from a random place in the buffer when `random` is given.
   * `loop` plays it until it is stopped.
   */
  source(kind: NoiseKind, at: number, seconds: number, random?: Random, loop = false): AudioBufferSourceNode {
    const buffer = this.buffer(kind);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const room = Math.max(0, buffer.duration - Math.min(seconds, buffer.duration));
    const offset = random && !loop ? range(random, 0, room) : 0;
    if (loop) {
      source.loopStart = NOISE_SEAM;
      source.loopEnd = buffer.duration;
      source.start(at);
    } else source.start(at, offset, Math.min(seconds, buffer.duration));
    return source;
  }
}

/** One buffer of noise at a fixed level (an RMS of 0.25, clamped to [-1, 1]). */
export function makeNoise(ctx: BaseAudioContext, kind: NoiseKind, seed: number, seconds = NOISE_SECONDS): AudioBuffer {
  const length = Math.max(8, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const random = seeded(seed);
  const white = (): number => random() * 2 - 1;
  if (kind === 'white') {
    for (let i = 0; i < length; i++) data[i] = white();
  } else if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + 0.02 * white()) / 1.02;
      data[i] = last;
    }
  } else {
    // Paul Kellet's economy pink filter.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = white();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  }
  // Loop seam: the last tenth of a second fades into the first tenth, and a loop restarts after that first tenth.
  const seam = Math.min(Math.floor(ctx.sampleRate * NOISE_SEAM), length >> 2);
  for (let i = 0; i < seam; i++) {
    const a = i / seam;
    const tail = length - seam + i;
    data[tail] = data[tail]! * Math.cos((a * Math.PI) / 2) + data[i]! * Math.sin((a * Math.PI) / 2);
  }
  // Remove the offset, then set the RMS.
  let sum = 0;
  for (let i = 0; i < length; i++) sum += data[i]!;
  const mean = sum / length;
  let power = 0;
  for (let i = 0; i < length; i++) {
    data[i] = data[i]! - mean;
    power += data[i]! * data[i]!;
  }
  const gain = 0.25 / Math.max(1e-9, Math.sqrt(power / length));
  for (let i = 0; i < length; i++) data[i] = Math.max(-1, Math.min(1, data[i]! * gain));
  return buffer;
}
