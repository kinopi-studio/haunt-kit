/**
 * The hand (object-ui O1.5, O3.1, O6.2, O8.1): every mark that looks drawn by a person comes from here, made from a seed.
 * The same seed gives the same mark on every visit, so a page never changes under the player and a test can read it. Nothing in
 * this module calls `Math.random`, reads the clock or touches the page: each function returns a string (an SVG path, a polygon) or
 * a list of points.
 */
import { mulberry32, seedOf } from '../render/rng';

export { seedOf };

/** A number as short text: two decimals at most, no trailing zeros. */
const n = (value: number): string => String(Math.round(value * 100) / 100);

interface Pt {
  x: number;
  y: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * A brush stroke as a filled shape in a box of `width` by `height`: a line that wanders a little, thick where the pen lands (the left,
 * `height` high) and thinner where it lifts (the right, `taper` of that). The shape starts blunt and ends in a point, as an ink line
 * does. `taper` is between 0 and 1.
 */
export function brush(seed: number, width: number, height: number, taper = 0.3): string {
  const rnd = mulberry32(seed);
  const steps = 12;
  const top: Pt[] = [];
  const bottom: Pt[] = [];
  let drift = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    drift = drift * 0.6 + (rnd() - 0.5) * 0.16 * height;
    const centre = height * 0.5 + drift;
    // Thick at the start, thin at the end, with the pressure of the hand moving a little along it.
    const pressure = lerp(0.8, taper * 0.8, t ** 1.2) * (0.88 + rnd() * 0.24);
    const half = Math.max(0.15, (height * pressure) / 2) * (i === steps ? 0.25 : 1);
    const x = t * width;
    top.push({ x, y: Math.max(0, centre - half) });
    bottom.push({ x, y: Math.min(height, centre + half) });
  }
  const forward = top.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('');
  const back = bottom
    .slice()
    .reverse()
    .map((p) => `L${n(p.x)} ${n(p.y)}`)
    .join('');
  return `${forward}${back}Z`;
}

/**
 * A pen circle in a box of `w` by `h`: `loops` open ellipses that overlap and do not quite close. Each loop starts at another place,
 * drifts in radius as the hand tires and leaves a small gap where the pen lifts. Draw them as strokes, the first one thickest.
 */
export function penCircle(seed: number, w: number, h: number, loops = 3): string[] {
  const rnd = mulberry32(seed);
  const out: string[] = [];
  const cx = w / 2;
  const cy = h / 2;
  for (let k = 0; k < loops; k++) {
    const rx = w / 2 - 3 - k * 1.2 + (rnd() - 0.5) * 2;
    const ry = h / 2 - 3 - k * 1.2 + (rnd() - 0.5) * 2;
    const start = -Math.PI * (0.35 + rnd() * 0.5) + k * 0.7;
    const sweep = Math.PI * 2 * (1.05 + rnd() * 0.07);
    const count = 22;
    const pts: Pt[] = [];
    let wobbleX = 0;
    let wobbleY = 0;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const a = start + sweep * t;
      wobbleX = wobbleX * 0.5 + (rnd() - 0.5) * 2.2;
      wobbleY = wobbleY * 0.5 + (rnd() - 0.5) * 2.2;
      // The loop spirals a little outward, as a hand does, so the end does not meet the start.
      const spiral = 1 + 0.12 * t * (k % 2 === 0 ? 1 : -1);
      pts.push({ x: cx + Math.cos(a) * rx * spiral + wobbleX, y: cy + Math.sin(a) * ry * spiral + wobbleY });
    }
    out.push(smooth(pts));
  }
  return out;
}

/** A smooth open path through points: quadratic curves from midpoint to midpoint. */
function smooth(pts: readonly Pt[]): string {
  if (pts.length < 3) return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('');
  let d = `M${n(pts[0]!.x)} ${n(pts[0]!.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    d += `Q${n(p.x)} ${n(p.y)} ${n((p.x + q.x) / 2)} ${n((p.y + q.y) / 2)}`;
  }
  const last = pts[pts.length - 1]!;
  return `${d}L${n(last.x)} ${n(last.y)}`;
}

/**
 * A curved arrow in a box of 72 by 72 that points down, from the top (36, 6) to a tip near (36, 63). The shaft is a filled brush shape,
 * thick at the tail and thin at the head; the head is two short strokes. `shaft` is to be filled and `head` to be stroked.
 */
export function penArrow(seed: number): { shaft: string; head: string } {
  const rnd = mulberry32(seed);
  const bend = (rnd() < 0.5 ? -1 : 1) * (11 + rnd() * 7);
  const p0: Pt = { x: 36 + (rnd() - 0.5) * 3, y: 6 };
  const p1: Pt = { x: 36 + bend, y: 24 };
  const p2: Pt = { x: 36 - bend * 0.8, y: 42 };
  const p3: Pt = { x: 36 + (rnd() - 0.5) * 2, y: 61 };
  const at = (t: number): Pt => {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  };
  const left: Pt[] = [];
  const right: Pt[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = at(Math.max(0, t - 0.01));
    const b = at(Math.min(1, t + 0.01));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const half = lerp(2.4, 0.7, t) * (0.9 + rnd() * 0.2);
    const c = at(t);
    left.push({ x: c.x + nx * half, y: c.y + ny * half });
    right.push({ x: c.x - nx * half, y: c.y - ny * half });
  }
  const shaft = `${left.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('')}${right
    .reverse()
    .map((p) => `L${n(p.x)} ${n(p.y)}`)
    .join('')}Z`;
  const tip = at(1);
  const wing = (side: number): string => `M${n(tip.x + side * (10 + rnd() * 2))} ${n(tip.y - 11 - rnd() * 2)}Q${n(tip.x + side * 4)} ${n(tip.y - 4)} ${n(tip.x + 0.4)} ${n(tip.y + 2)}`;
  return { shaft, head: `${wing(-1)}${wing(1)}` };
}

/** How the edge of a piece of paper is cut: a small, even deckle, or a tear with larger bites on every side. */
export type EdgeKind = 'deckled' | 'torn';

/** The seeds and kinds of the six edges of `styles.css` (`--edge-0` to `--edge-5`). Four are deckled and two are torn. */
export const EDGES: readonly { seed: number; kind: EdgeKind }[] = [
  { seed: 11, kind: 'deckled' },
  { seed: 23, kind: 'deckled' },
  { seed: 37, kind: 'deckled' },
  { seed: 41, kind: 'deckled' },
  { seed: 53, kind: 'torn' },
  { seed: 67, kind: 'torn' },
];

const fromEnd = (px: number): string => (px === 0 ? '100%' : `calc(100% - ${px}px)`);

/**
 * The outline of a piece of paper as a `clip-path` polygon. The points run clockwise round the box: along the top edge in percent
 * with a depth in pixels, down the right edge, back along the bottom and up the left. A deckled edge is a small even fray of 0 to 3 px;
 * a torn edge has uneven steps and bites of up to 7 px.
 */
export function edge(seed: number, kind: EdgeKind): string {
  const rnd = mulberry32(seed);
  const depth = kind === 'torn' ? 7 : 3;
  const bite = (): number => {
    const base = Math.floor(rnd() * (depth + 1));
    // A tear now and then takes a larger bite.
    return kind === 'torn' && rnd() < 0.18 ? Math.min(depth, base + 2) : base;
  };
  const along = (): number[] => {
    const xs = [0];
    const step = kind === 'torn' ? () => 2 + Math.floor(rnd() * 6) : () => 5;
    for (let x = step(); x < 100; x += step()) xs.push(x);
    return xs;
  };
  const side = (): number[] => {
    const ys: number[] = [];
    const count = kind === 'torn' ? 9 : 7;
    for (let i = 0; i < count; i++) ys.push(Math.round(((i + 0.5) * 100) / count));
    return ys;
  };
  const pts: string[] = [];
  for (const x of along()) pts.push(`${x}% ${bite()}px`);
  pts.push(`100% ${bite()}px`);
  for (const y of side()) pts.push(`${fromEnd(Math.min(bite(), 3))} ${y}%`);
  for (const x of along().reverse()) pts.push(`${x}% ${fromEnd(bite())}`);
  pts.push(`0% ${fromEnd(bite())}`);
  for (const y of side().reverse()) pts.push(`${Math.min(bite(), 3)}px ${y}%`);
  return `polygon(${pts.join(', ')})`;
}

/** The six edges of the stylesheet, as `--edge-N: polygon(...)` declarations in order. */
export const edgeDeclarations = (): string[] => EDGES.map(({ seed, kind }, i) => `--edge-${i}: ${edge(seed, kind)};`);

/**
 * Moves every point of a path by a seeded offset of at most `amount` units, so that an engraved curve is not quite true. Relative
 * commands are corrected by the offset of the point they start from, so the drawn point never strays from where it was by more than
 * `amount`. The radii, the rotation and the flags of an arc are left alone, and so is the closing of a path.
 */
export function wobble(d: string, seed: number, amount = 0.25): string {
  const rnd = mulberry32(seed);
  const jitter = (): Pt => ({ x: (rnd() * 2 - 1) * amount, y: (rnd() * 2 - 1) * amount });
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const sizes: Record<string, number> = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4, a: 7, z: 0 };
  let out = '';
  let prev: Pt = { x: 0, y: 0 };
  let startJ: Pt = { x: 0, y: 0 };
  let i = 0;
  while (i < tokens.length) {
    const cmd = tokens[i]!;
    i++;
    const key = cmd.toLowerCase();
    const relative = cmd === key;
    const size = sizes[key] ?? 0;
    out += cmd;
    if (size === 0) {
      prev = startJ;
      continue;
    }
    let first = true;
    // An implicit repeat of a command (`l 1 2 3 4`) takes the same number of parameters again.
    while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i]!)) {
      const params = tokens.slice(i, i + size).map(Number);
      i += size;
      const next: number[] = [];
      let end = prev;
      if (key === 'h' || key === 'v') {
        const j = jitter();
        const axis = key === 'h' ? 'x' : 'y';
        next.push(params[0]! + (relative ? j[axis] - prev[axis] : j[axis]));
        end = { ...prev, [axis]: j[axis] };
      } else if (key === 'a') {
        const j = jitter();
        next.push(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!);
        next.push(params[5]! + (relative ? j.x - prev.x : j.x), params[6]! + (relative ? j.y - prev.y : j.y));
        end = j;
      } else {
        for (let k = 0; k < size; k += 2) {
          const j = jitter();
          next.push(params[k]! + (relative ? j.x - prev.x : j.x), params[k + 1]! + (relative ? j.y - prev.y : j.y));
          if (k + 2 >= size) end = j;
        }
      }
      if (key === 'm' && first) startJ = end;
      first = false;
      prev = end;
      out += `${out.endsWith(cmd) ? '' : ' '}${next.map(n).join(' ')}`;
    }
  }
  return out.replace(/ -/g, '-').replace(/([a-zA-Z]) /g, '$1');
}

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

/**
 * A manicule, the small pointing hand of a manuscript, in a box of 32 by 20 that points to the right: a cuff, the back of the hand,
 * three curled fingers and one finger out. `contour` is drawn thick and `fine` thin.
 */
export const MANICULE: { contour: string; fine: string } = {
  contour:
    'M1.6 5.6L5.6 5.2L6.4 15L2.4 15.5ZM6.2 6.4C9.2 5.4 12 5.6 14.6 6.4L23.4 6.3C26 6.3 27.8 7.4 29.6 8.7C30.5 9.4 30.2 10.5 29.1 10.8C26.8 11.3 24.4 11.1 22.2 11.1C22.4 12.5 21 13.3 19.4 13C19.6 14.6 18 15.3 16.6 14.6C16.4 16 14.6 16.5 13.2 15.6C11.4 16.6 8.6 15.9 6.4 14.6',
  fine: 'M14.8 6.7C15.6 8.2 15.8 9.7 15.2 11M18.2 11.1C19 12 19.3 12.6 19.3 13M15.2 11.2C16.4 11.6 17.5 11.4 18.3 11.1M22.6 8.4L27 8.6',
};

/** A data URI for `css`: an SVG drawn once and used as a mask or a background (nothing is a file). */
const svgUrl = (width: number, height: number, inner: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${inner}</svg>`)}")`;

/** The strokes of an ink circle in a box of `w` by `h`, as an SVG that is used as a mask: three loops, the first the thickest. */
function ringSvg(seed: number, w: number, h: number): string {
  const widths = [2.6, 2, 1.5];
  const loops = penCircle(seed, w, h, 3)
    .map((d, i) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${widths[i]}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`)
    .join('');
  return svgUrl(w, h, loops);
}

/** The hand-drawn underline as a mask (`fill` is only its shape) or, with a colour, as an image of its own. */
const lineSvg = (seed: number, width: number, height: number, fill = '#000', taper = 0.3): string => svgUrl(width, height, `<path d="${brush(seed, width, height, taper)}" fill="${fill}"/>`);

/**
 * The marks of the stylesheet as `--name: url(...)` declarations: the underline of an ink button, the ink circles for a tool, a card and a
 * tile, the ink line of an open slot, the hatching of a wall tile, and the underline of a field in the ink of the surface it is on.
 * `node scripts/gen-marks.mjs --write` puts them between `marks:begin` and `marks:end`, and a test makes them again.
 */
export function markDeclarations(): string[] {
  const hatch = svgUrl(
    8,
    8,
    `<path d="M-1 7.6L7.4 -1M1.4 9L9 1.4" fill="none" stroke="rgba(232,217,181,.16)" stroke-width="1" stroke-linecap="round"/>`,
  );
  return [
    `--ink-line: ${lineSvg(seedOf('ink line'), 200, 8)};`,
    `--ink-line-blue: ${lineSvg(seedOf('ink line blue'), 200, 6, '#27407a')};`,
    `--ink-line-quiet: ${lineSvg(seedOf('ink line quiet'), 200, 5, '#c9b88f', 0.5)};`,
    `--ink-line-label: ${lineSvg(seedOf('ink line label'), 200, 5, '#3d2d19', 0.5)};`,
    `--ink-line-teal: ${lineSvg(seedOf('ink line teal'), 200, 5, '#0a5c52', 0.5)};`,
    `--caret-line: ${lineSvg(seedOf('caret line'), 120, 6, '#000', 0.35)};`,
    `--ink-ring-tool: ${ringSvg(seedOf('ring tool'), 100, 56)};`,
    `--ink-ring-wide: ${ringSvg(seedOf('ring wide'), 240, 48)};`,
    `--ink-ring-square: ${ringSvg(seedOf('ring square'), 60, 60)};`,
    `--wall-hatch: ${hatch};`,
  ];
}
