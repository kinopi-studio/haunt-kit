/**
 * The marks on the floor are drawn by hand (object-ui O8): a square is not a perfect dashed square but a loop that wobbles and does not
 * quite close, or four crooked corner ticks. They come from a seed made of the tile, so that the same tile gets the same mark in every
 * frame. Nothing here calls `Math.random` or reads the clock.
 */
import { mulberry32 } from './rng';

export interface Pt {
  x: number;
  y: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * A square on the floor, drawn as a person would chalk it: a loop of four sides that wobbles and does not quite close. Returns the
 * polylines in the tile's own units (`size` is the side of the tile, `inset` how far in from the edge it runs). The wobble is at most
 * `0.08` of a tile.
 */
export function chalkLoop(seed: number, size: number, inset: number): Pt[][] {
  const rnd = mulberry32(seed);
  const a = inset;
  const b = size - inset;
  const w = size * 0.08;
  const corner = (x: number, y: number): Pt => ({ x: x + (rnd() * 2 - 1) * w, y: y + (rnd() * 2 - 1) * w });
  const mid = (x: number, y: number): Pt => ({ x: x + (rnd() * 2 - 1) * w, y: y + (rnd() * 2 - 1) * w });
  const c = [corner(a, a), corner(b, a), corner(b, b), corner(a, b)];
  const m = [mid((a + b) / 2, a), mid(b, (a + b) / 2), mid((a + b) / 2, b), mid(a, (a + b) / 2)];
  // Start at one of the four corners and go round once and a little over, so that the ends cross.
  const first = Math.floor(rnd() * 4);
  const pts: Pt[] = [];
  for (let i = 0; i < 4; i++) pts.push(c[(first + i) % 4]!, m[(first + i) % 4]!);
  const over = { x: lerp(c[first]!.x, m[first]!.x, 0.5), y: lerp(c[first]!.y, m[first]!.y, 0.5) };
  pts.push(c[first]!, over);
  return [pts];
}

/** Four ticks, one in each corner of a tile, each a little crooked. The wobble is at most `0.08` of a tile. */
export function chalkTicks(seed: number, size: number, inset: number, length: number): Pt[][] {
  const rnd = mulberry32(seed);
  const w = size * 0.08;
  const j = (): number => (rnd() * 2 - 1) * w;
  const a = inset;
  const b = size - inset;
  const l = length;
  return [
    [{ x: a + j(), y: a + l + j() }, { x: a + j(), y: a + j() }, { x: a + l + j(), y: a + j() }],
    [{ x: b - l + j(), y: a + j() }, { x: b + j(), y: a + j() }, { x: b + j(), y: a + l + j() }],
    [{ x: b + j(), y: b - l + j() }, { x: b + j(), y: b + j() }, { x: b - l + j(), y: b + j() }],
    [{ x: a + l + j(), y: b + j() }, { x: a + j(), y: b + j() }, { x: a + j(), y: b - l + j() }],
  ];
}

