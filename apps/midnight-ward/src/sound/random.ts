// The only source of randomness in the sound code. It is seeded and it is passed in, so that a test or an offline render
// gets the same sound twice. Nothing under `sound/` calls `Math.random` or reads the clock.
import { mulberry32 } from '../render/rng';

/** A source of numbers in [0, 1). */
export type Random = () => number;

/** A seeded source (mulberry32). */
export const seeded = (seed: number): Random => mulberry32(seed);

/** A number from `a` up to (not including) `b`. */
export const range = (random: Random, a: number, b: number): number => a + (b - a) * random();

/** One entry of a list. */
export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** Two seeds made into one, so that every phrase and every voice has a stream of its own. */
export const mixSeed = (a: number, b: number): number => {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
};
