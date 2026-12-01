// Where the numerals and the line chips of the actors are drawn. A pure function of their screen positions and sizes: no
// canvas, no time, no random number. Each label starts at the place that belongs to its actor. If another label or a face is
// there, it moves to the nearest free place, so that no two labels overlap and none covers a face (A10.3).

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelRequest {
  key: string;
  /** Centre of the label, and its bottom edge, in canvas pixels (as `Chip`). */
  X: number;
  Y: number;
  w: number;
  h: number;
}

export interface PlacedLabel {
  key: string;
  X: number;
  Y: number;
  /** True when the label was moved from where it belongs. */
  moved: boolean;
}

/** The box of a label with its centre `X` and bottom edge `Y`. */
export function labelBox(X: number, Y: number, w: number, h: number): Box {
  return { x: X - w / 2, y: Y - h, w, h };
}

/** True when two boxes share area, or come closer than `gap` pixels. */
export function overlaps(a: Box, b: Box, gap = 0): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

/** Gap kept between two labels, in pixels. */
export const LABEL_GAP = 3;

const HALF_STEPS_X = 12;
const STEPS_UP = 12;
const STEPS_DOWN = 8;

/**
 * The candidate offsets, in units of half a label's width and of a label's height, nearest first. Upward comes before
 * downward (labels fan out above the actors), and a move straight up comes before a move to the side.
 */
const OFFSETS: { a: number; b: number }[] = (() => {
  const list: { a: number; b: number; cost: number }[] = [];
  for (let a = -HALF_STEPS_X; a <= HALF_STEPS_X; a++) {
    for (let b = -STEPS_UP; b <= STEPS_DOWN; b++) list.push({ a, b, cost: (a * 0.55) ** 2 + (b < 0 ? b * 0.9 : b * 1.3) ** 2 });
  }
  // Ties go to the smaller horizontal move, then up, so that the order does not depend on the sort.
  list.sort((p, q) => p.cost - q.cost || Math.abs(p.a) - Math.abs(q.a) || p.a - q.a || p.b - q.b);
  return list.map(({ a, b }) => ({ a, b }));
})();

/**
 * Places the labels in the order given (the first has the strongest claim on its own place). A label that does not collide
 * stays where it is. One that does moves to the nearest free place that lies inside `bounds`. If no place is free, it stays.
 */
export function layoutLabels(requests: LabelRequest[], obstacles: Box[], bounds: { w: number; h: number }): PlacedLabel[] {
  const taken: Box[] = [];
  const out: PlacedLabel[] = [];
  const free = (box: Box): boolean => !obstacles.some((o) => overlaps(box, o)) && !taken.some((t) => overlaps(box, t, LABEL_GAP));
  const inside = (box: Box): boolean => box.x >= 0 && box.y >= 0 && box.x + box.w <= bounds.w && box.y + box.h <= bounds.h;
  for (const r of requests) {
    let X = r.X;
    let Y = r.Y;
    let moved = false;
    if (!(free(labelBox(r.X, r.Y, r.w, r.h)) && inside(labelBox(r.X, r.Y, r.w, r.h)))) {
      for (const { a, b } of OFFSETS) {
        const x = r.X + a * ((r.w + LABEL_GAP) / 2);
        const y = r.Y + b * (r.h + LABEL_GAP);
        const box = labelBox(x, y, r.w, r.h);
        if (inside(box) && free(box)) {
          X = x;
          Y = y;
          moved = a !== 0 || b !== 0;
          break;
        }
      }
    }
    taken.push(labelBox(X, Y, r.w, r.h));
    out.push({ key: r.key, X, Y, moved });
  }
  return out;
}

/**
 * The outline of a paper tag of `w` by `h` pixels: the corners of the rectangle and points along each side, each moved by a seeded wobble of at most
 * `amount` pixels, so that the edge of a tag is a little wavy and not a rounded rectangle (parchment-everywhere PE2.5). Pure: the same seed gives
 * the same outline. The points go clockwise from the top left, relative to the tag's top left corner.
 */
export function tagOutline(seed: number, w: number, h: number, amount = 1.1): { x: number; y: number }[] {
  let a = seed >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const jitter = (): number => (rnd() * 2 - 1) * amount;
  const across = Math.max(2, Math.round(w / 9));
  const down = Math.max(1, Math.round(h / 9));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < across; i++) out.push({ x: (w * i) / across + jitter() * 0.6, y: jitter() * 0.6 });
  for (let i = 0; i < down; i++) out.push({ x: w + jitter() * 0.6, y: (h * i) / down + jitter() * 0.6 });
  for (let i = 0; i < across; i++) out.push({ x: w - (w * i) / across + jitter() * 0.6, y: h + jitter() * 0.6 });
  for (let i = 0; i < down; i++) out.push({ x: jitter() * 0.6, y: h - (h * i) / down + jitter() * 0.6 });
  return out;
}
