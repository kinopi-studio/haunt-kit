/**
 * The hand (object-ui O1.5, O3.1, O6.2, O8.1): every mark that looks drawn by a person comes from here, made from a seed.
 * The same seed gives the same mark on every visit, so a page never changes under the player and a test can read it. Nothing in
 * this module calls `Math.random`, reads the clock or touches the page: each function returns a string (an SVG path, a polygon) or
 * a list of points.
 */
import { mulberry32, seedOf } from './rng';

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
 * `shape` is the exponent of the curve: 2 is an ellipse, 4 a rounded rectangle, which goes round a wide thing (a line of words) with less room.
 */
export function penCircle(seed: number, w: number, h: number, loops = 3, shape = 2): string[] {
  const rnd = mulberry32(seed);
  const out: string[] = [];
  const cx = w / 2;
  const cy = h / 2;
  // The pen drifts by 12 % of the radius. Round a rounded rectangle (`shape` over 2) it drifts by no more than 7 px, so that a loop does not wander onto what it surrounds.
  const drift = shape > 2 ? Math.min(0.12, 7 / (Math.max(w, h) / 2)) : 0.12;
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
      const spiral = 1 + drift * t * (k % 2 === 0 ? 1 : -1);
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const cu = shape === 2 ? c : Math.sign(c) * Math.abs(c) ** (2 / shape);
      const su = shape === 2 ? sn : Math.sign(sn) * Math.abs(sn) ** (2 / shape);
      pts.push({ x: cx + cu * rx * spiral + wobbleX, y: cy + su * ry * spiral + wobbleY });
    }
    out.push(smooth(pts));
  }
  return out;
}

/**
 * One thin pen loop in a box of `w` by `h` (parchment PM5.2): a single line that runs a little more than once round, so that it overlaps itself once.
 * The radius swells as the hand goes round and comes back as it closes, so that the end of the line crosses the start exactly once. It drifts and
 * wobbles by a seeded hand. `shape` is the exponent of the curve (2 an ellipse, 4 a rounded rectangle, which goes round a wide thing).
 */
export function penLoop(seed: number, w: number, h: number, shape = 2): string {
  const rnd = mulberry32(seed);
  const cx = w / 2;
  const cy = h / 2;
  const swell = shape > 2 ? Math.min(0.07, 4 / (Math.max(w, h) / 2)) : 0.07;
  const rx = w / 2 - 3 + (rnd() - 0.5) * 1.5;
  const ry = h / 2 - 3 + (rnd() - 0.5) * 1.5;
  const start = -Math.PI * (0.35 + rnd() * 0.5);
  const turns = 1.1 + rnd() * 0.04;
  const count = 28;
  const pts: Pt[] = [];
  let wobbleX = 0;
  let wobbleY = 0;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const a = start + Math.PI * 2 * turns * t;
    wobbleX = wobbleX * 0.5 + (rnd() - 0.5) * 0.45;
    wobbleY = wobbleY * 0.5 + (rnd() - 0.5) * 0.45;
    // The line is round at the start; it swells a little as the hand goes round; and over the last tenth of a turn, where it lies beside its own start, it comes
    // from outside the start to inside it, so that the end crosses the start once and cleanly.
    const ramp = Math.min(1, Math.max(0, (t - 1 / turns) / (1 - 1 / turns)));
    const rise = Math.min(1, Math.max(0, (t - (1 / turns - 0.18)) / 0.18));
    const radius = 1 + 0.03 * Math.sin(Math.PI * t) + swell * (rise * rise * (3 - 2 * rise)) * (1 - 2 * ramp);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const cu = shape === 2 ? c : Math.sign(c) * Math.abs(c) ** (2 / shape);
    const su = shape === 2 ? sn : Math.sign(sn) * Math.abs(sn) ** (2 / shape);
    pts.push({ x: cx + cu * rx * radius + wobbleX, y: cy + su * ry * radius + wobbleY });
  }
  return smooth(pts);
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

/** The size of the box of an arrow at its full length: 72 wide and 72 tall. */
export const ARROW_BOX = 72;

/**
 * A curved quill arrow in a box 72 wide and `length` tall (72 at most), pointing down from the top to a tip near the foot. The shaft is a filled stroke
 * that is 2.6 px thick where the pen lands and comes to a point; the head is two thin strokes (parchment PM5.3). `shaft` is to be filled, `head` to be
 * stroked 1.8 px, `tip` is where the point is and `line` is the centre line sampled in 24 points, all in the box's own coordinates.
 */
export function penArrow(seed: number, length = ARROW_BOX): { shaft: string; head: string; tip: Pt; line: Pt[]; wings: Pt[] } {
  const rnd = mulberry32(seed);
  const k = length / ARROW_BOX;
  const bend = (rnd() < 0.5 ? -1 : 1) * (11 + rnd() * 7) * Math.sqrt(k);
  const p0: Pt = { x: 36 + (rnd() - 0.5) * 3, y: 6 * k };
  const p1: Pt = { x: 36 + bend, y: 24 * k };
  const p2: Pt = { x: 36 - bend * 0.8, y: 42 * k };
  const p3: Pt = { x: 36 + (rnd() - 0.5) * 2, y: 61 * k };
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
    const half = lerp(1.3, 0.2, t) * (0.9 + rnd() * 0.2);
    const c = at(t);
    left.push({ x: c.x + nx * half, y: c.y + ny * half });
    right.push({ x: c.x - nx * half, y: c.y - ny * half });
  }
  const shaft = `${left.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('')}${right
    .reverse()
    .map((p) => `L${n(p.x)} ${n(p.y)}`)
    .join('')}Z`;
  const tip = at(1);
  // The two strokes of the head: from the outer end, by a bend, to the tip. Their points are kept so that the route of the arrow can keep them off the text too.
  const wings: Pt[] = [];
  const wing = (side: number): string => {
    const ex = tip.x + side * (9 + rnd() * 2);
    const ey = tip.y - 10 - rnd() * 2;
    const bx = tip.x + side * 3.5;
    const by = tip.y - 3.5;
    for (const t of [0, 0.35, 0.7, 1]) {
      const u = 1 - t;
      wings.push({ x: u * u * ex + 2 * u * t * bx + t * t * (tip.x + 0.3), y: u * u * ey + 2 * u * t * by + t * t * (tip.y + 1.5) });
    }
    return `M${n(ex)} ${n(ey)}Q${n(bx)} ${n(by)} ${n(tip.x + 0.3)} ${n(tip.y + 1.5)}`;
  };
  const line = Array.from({ length: 24 }, (_, i) => at(i / 23));
  const head = `${wing(-1)}${wing(1)}`;
  return { shaft, head, tip: { x: tip.x, y: tip.y + 1.5 }, line, wings };
}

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
 * A manicule, the small pointing hand of a manuscript, in a box of 32 by 20 that points to the right: a cuff, the back of the hand,
 * three curled fingers and one finger out. `contour` is drawn thick and `fine` thin.
 */
export const MANICULE: { contour: string; fine: string } = {
  contour:
    'M1.6 5.6L5.6 5.2L6.4 15L2.4 15.5ZM6.2 6.4C9.2 5.4 12 5.6 14.6 6.4L23.4 6.3C26 6.3 27.8 7.4 29.6 8.7C30.5 9.4 30.2 10.5 29.1 10.8C26.8 11.3 24.4 11.1 22.2 11.1C22.4 12.5 21 13.3 19.4 13C19.6 14.6 18 15.3 16.6 14.6C16.4 16 14.6 16.5 13.2 15.6C11.4 16.6 8.6 15.9 6.4 14.6',
  fine: 'M14.8 6.7C15.6 8.2 15.8 9.7 15.2 11M18.2 11.1C19 12 19.3 12.6 19.3 13M15.2 11.2C16.4 11.6 17.5 11.4 18.3 11.1M22.6 8.4L27 8.6',
};

/** A data URI for `css`: an SVG drawn once and used as a mask or a background (nothing is a file). */
export const svgUrl = (width: number, height: number, inner: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${inner}</svg>`)}")`;

/** The stroke of an ink circle in a box of `w` by `h`, as an SVG that is used as a mask: one thin loop that overlaps itself once (parchment PM5.2). */
export function ringSvg(seed: number, w: number, h: number): string {
  return svgUrl(w, h, `<path d="${penLoop(seed, w, h)}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`);
}

/** The hand-drawn underline as a mask (`fill` is only its shape) or, with a colour, as an image of its own. */
export const lineSvg = (seed: number, width: number, height: number, fill = '#000', taper = 0.3): string => svgUrl(width, height, `<path d="${brush(seed, width, height, taper)}" fill="${fill}"/>`);

/**
 * A tile of drypoint ruling (parchment PM2.2): four lines, 23 px apart, that waver a little and are not all equally faint, in the dark tone of the
 * paper itself and never above 0.25 opaque. The first and the last point of a line are at the same height, so that the tile joins itself.
 */
export function drypoint(seed: number): { width: number; height: number; lines: string[]; opacity: number[] } {
  const rnd = mulberry32(seed);
  const width = 256;
  const lines: string[] = [];
  const opacity: number[] = [];
  for (let k = 0; k < 4; k++) {
    const y = 22.2 + 23 * k;
    const pts: string[] = [];
    for (let x = 0; x <= width; x += 16) {
      const dy = x === 0 || x === width ? 0 : (rnd() - 0.5) * 0.7;
      pts.push(`${x === 0 ? 'M' : 'L'}${x} ${n(y + dy)}`);
    }
    lines.push(pts.join(''));
    opacity.push(Math.round((0.15 + rnd() * 0.09) * 100) / 100);
  }
  return { width, height: 92, lines, opacity };
}

/** The single thin red-brown margin line of the ledger (parchment PM2.3): a vertical line that wanders by a third of a pixel, as a tile 3 px wide and 256 px tall. */
export function marginLine(seed: number): string {
  const rnd = mulberry32(seed);
  const pts: string[] = [];
  for (let y = 0; y <= 256; y += 16) pts.push(`${y === 0 ? 'M' : 'L'}${n(y === 0 || y === 256 ? 1.5 : 1.5 + (rnd() - 0.5) * 0.6)} ${y}`);
  return pts.join('');
}

/** How many ticks the replay rule is engraved with: one for each hour of a clock (twelve), and a stop at the start. */
export const RULE_TICKS = 12;

/**
 * The replay rule (parchment-everywhere PE2.3): a brass bar with a lit top edge and a dark lower edge and engraved hatching at both ends (`bar`, to lie under
 * the whole width of the control), and `RULE_TICKS` engraved ticks, every sixth one longer, after a stop at the start (`ticks`, to lie over the thumb's travel,
 * so that a tick is where the thumb stops). Each is the inner markup of an SVG; the first is 400 x 12 and the second 1200 x 20, stretched in width only.
 */
export function replayRule(seed: number): { bar: string; ticks: string } {
  const rnd = mulberry32(seed);
  const wave = (y: number): string => {
    let d = '';
    for (let x = 0; x <= 400; x += 25) d += `${x === 0 ? 'M' : 'L'}${x} ${n(y + (rnd() - 0.5) * 0.3)}`;
    return d;
  };
  const hatch = [0, 1, 2, 3].map((i) => `M${3 + i * 3.4} 8L${7 + i * 3.4} 4M${397 - i * 3.4} 8L${393 - i * 3.4} 4`).join('');
  const bar =
    `<path d="M0 4.2H400V8H0Z" fill="#9a7630"/>` +
    `<path d="${wave(4.4)}" fill="none" stroke="#e6c374" stroke-width=".9" vector-effect="non-scaling-stroke"/>` +
    `<path d="${wave(8.1)}" fill="none" stroke="#3d2a0c" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
    `<path d="${hatch}" fill="none" stroke="#3d2a0c" stroke-width=".7" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  let marks = `<path class="stop" d="M1.5 2V18M1.5 10H9" fill="none" stroke="#e6c374" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  for (let i = 1; i <= RULE_TICKS; i++) {
    const x = Math.min(1198.5, i * 100 + (rnd() - 0.5) * 1.2);
    const long = i % 6 === 0;
    const top = (long ? 1.5 : 3.5) + (rnd() - 0.5) * 0.8;
    const bottom = (long ? 18.5 : 16.5) + (rnd() - 0.5) * 0.8;
    marks += `<path class="tick" d="M${n(x)} ${n(top)}L${n(x + (rnd() - 0.5) * 0.6)} ${n(bottom)}" fill="none" stroke="#e6c374" stroke-width="${long ? 1.7 : 1.3}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  }
  return { bar, ticks: marks };
}

/**
 * The marks of the stylesheet as `--name: url(...)` declarations: the underline of an ink action, the ink circles, the ink line of an open slot, and the
 * ruling and margin line of a ledger. An app adds its own marks to these (Midnight Ward adds the hatching of a wall tile). Midnight Ward's
 * `node scripts/gen-marks.mjs --write` puts them in its stylesheet; the kit's paper theme writes them at run time.
 */
export function paperMarks(): string[] {
  const rule = drypoint(seedOf('drypoint'));
  // One line of the same tile, for a heading that is two lines tall: its single line is the lowest.
  const ruling1 = `<path d="${rule.lines[3]!.replace(/(\d+\.?\d*) (\d+\.?\d*)(?=[ML]|$)/g, (_m, x, y) => `${x} ${Math.round((Number(y) - 69) * 100) / 100}`)}" fill="none" stroke="#6e4c24" stroke-opacity="${rule.opacity[3]}" stroke-width=".9"/>`;
  const ruling = rule.lines.map((d, i) => `<path d="${d}" fill="none" stroke="#6e4c24" stroke-opacity="${rule.opacity[i]}" stroke-width=".9"/>`).join('');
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
    `--drypoint: ${svgUrl(256, 92, ruling)};`,
    `--drypoint-one: ${svgUrl(256, 23, ruling1)};`,
    `--replay-bar: ${svgUrl(400, 12, replayRule(seedOf('replay rule')).bar)};`,
    `--replay-ticks: ${svgUrl(1200, 20, replayRule(seedOf('replay rule')).ticks)};`,
    `--margin-line: ${svgUrl(3, 256, `<path d="${marginLine(seedOf('margin line'))}" fill="none" stroke="#8a3b28" stroke-opacity=".6" stroke-width="1.1"/>`)};`,
  ];
}
