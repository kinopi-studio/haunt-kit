// Old parchment, painted from a seed (parchment P1). Pure: seeded noise in, pixels out. No DOM, no clock, no `Math.random`.
// `screens/parchment.ts` shows the pixels to the page.
import { hash2, mulberry32, seedOf } from './rng';

/** The two classes of picture. A picture is stretched to the size of a surface, so a class is chosen by the shape of its surfaces. */
export type ParchmentKind = 'wide' | 'page';

/** The size of a picture of each class, in pixels. */
export const PARCHMENT_SIZE: Record<ParchmentKind, { width: number; height: number }> = {
  wide: { width: 384, height: 72 },
  page: { width: 320, height: 240 },
};

/** How many variants each class has. */
export const PARCHMENT_VARIANTS = 6;

/** The seed of a variant. */
export const parchmentSeed = (kind: ParchmentKind, index: number): number => seedOf(`parchment ${kind} ${index}`);

export interface Painted {
  width: number;
  height: number;
  /** RGBA, not premultiplied, row by row: the order of an `ImageData`. */
  data: Uint8ClampedArray;
}

type Rgb = readonly [number, number, number];
/** The vellum between its lightest and its darkest, the brown of foxing and the dark of a burnt edge. */
const LIGHT: Rgb = [236, 220, 178];
const DARK: Rgb = [219, 197, 149];
const FOX: Rgb = [172, 112, 58];
const BURN: Rgb = [116, 76, 36];
const TIDE: Rgb = [170, 128, 72];

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Value noise on a lattice of `cell` pixels, bilinear with a smooth step: one number in [0, 1) for each pixel. */
function field(rnd: () => number, w: number, h: number, cell: number): Float32Array {
  const cols = Math.ceil(w / cell) + 2;
  const rows = Math.ceil(h / cell) + 2;
  const lattice = new Float32Array(cols * rows);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
  const xi = new Int32Array(w);
  const xt = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const f = x / cell;
    xi[x] = Math.floor(f);
    xt[x] = smooth(f - xi[x]!);
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = y / cell;
    const iy = Math.floor(f);
    const ty = smooth(f - iy);
    const r0 = iy * cols;
    const r1 = r0 + cols;
    for (let x = 0; x < w; x++) {
      const i = xi[x]!;
      const t = xt[x]!;
      const top = lattice[r0 + i]! + (lattice[r0 + i + 1]! - lattice[r0 + i]!) * t;
      const bottom = lattice[r1 + i]! + (lattice[r1 + i + 1]! - lattice[r1 + i]!) * t;
      out[y * w + x] = top + (bottom - top) * ty;
    }
  }
  return out;
}

/** A line of waves: two scales of smooth noise along one side of the paper, in pixels. */
function wave(rnd: () => number, length: number, amp1: number, period1: number, amp2: number, period2: number): Float32Array {
  const make = (period: number): ((x: number) => number) => {
    const n = Math.ceil(length / period) + 2;
    const v = Array.from({ length: n }, () => rnd() * 2 - 1);
    return (x) => {
      const f = x / period;
      const i = Math.floor(f);
      return lerp(v[i]!, v[i + 1]!, smooth(f - i));
    };
  };
  const a = make(period1);
  const b = make(period2);
  return Float32Array.from({ length }, (_, x) => a(x) * amp1 + b(x) * amp2);
}

/**
 * Paints one parchment: a base of two scales of mottle and a grain, fibres, foxing and sometimes a tide line, then a burnt edge and a softly
 * wavy silhouette with a chip or two, written in the alpha. The same seed and kind give the same pixels.
 */
export function paintParchment(seed: number, kind: ParchmentKind): Painted {
  const { width: w, height: h } = PARCHMENT_SIZE[kind];
  const rnd = mulberry32(seed);
  const n = w * h;

  // 1. The base: a coarse mottle, a finer one and the tooth of the paper.
  const coarse = field(rnd, w, h, 24);
  const fine = field(rnd, w, h, 8);
  const rgb = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = clamp(0.62 * coarse[i]! + 0.38 * fine[i]!, 0, 1);
      const grain = (hash2(x, y, seed) - 0.5) * 7;
      rgb[i * 3] = lerp(LIGHT[0], DARK[0], m) + grain;
      rgb[i * 3 + 1] = lerp(LIGHT[1], DARK[1], m) + grain;
      rgb[i * 3 + 2] = lerp(LIGHT[2], DARK[2], m) + grain * 0.9;
    }
  }

  // 2. Fibres: short curved hairs, some lighter and some darker than the sheet.
  const fibres = Math.round(n / 2000) + Math.floor(rnd() * 10);
  for (let k = 0; k < fibres; k++) {
    let x = rnd() * w;
    let y = rnd() * h;
    let angle = rnd() * Math.PI * 2;
    const curl = (rnd() - 0.5) * 0.28;
    const length = 5 + rnd() * 13;
    const strength = 3 + rnd() * 4;
    const light = rnd() < 0.5;
    for (let s = 0; s < length; s++) {
      const px = Math.round(x);
      const py = Math.round(y);
      if (px >= 0 && px < w && py >= 0 && py < h) {
        const i = (py * w + px) * 3;
        const d = strength * Math.sin((Math.PI * (s + 0.5)) / length);
        if (light) {
          rgb[i] = rgb[i]! + d;
          rgb[i + 1] = rgb[i + 1]! + d;
          rgb[i + 2] = rgb[i + 2]! + d * 0.8;
        } else {
          rgb[i] = rgb[i]! - d;
          rgb[i + 1] = rgb[i + 1]! - d * 0.9;
          rgb[i + 2] = rgb[i + 2]! - d * 0.7;
        }
      }
      angle += curl;
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }

  // 3. A tide line on half of the sheets: the dry edge of an old water stain, a faint darker rim round a faintly darker field.
  if (rnd() < 0.5) {
    const cx = w * (0.2 + rnd() * 0.6);
    const cy = h * (0.2 + rnd() * 0.6);
    const ax = Math.min(w, h * 1.6) * (0.28 + rnd() * 0.22);
    const ay = ax * (0.6 + rnd() * 0.4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const dd = Math.hypot((x - cx) / ax, (y - cy) / ay) + (coarse[i]! - 0.5) * 0.12;
        const t = Math.exp(-(((dd - 1) / 0.05) ** 2)) * 0.1 + (dd < 1 ? 0.03 : 0);
        if (t > 0.002) {
          rgb[i * 3] = lerp(rgb[i * 3]!, TIDE[0], t);
          rgb[i * 3 + 1] = lerp(rgb[i * 3 + 1]!, TIDE[1], t);
          rgb[i * 3 + 2] = lerp(rgb[i * 3 + 2]!, TIDE[2], t);
        }
      }
    }
  }

  // 4. Foxing: brown spots with a faint halo, more of them near the edges.
  const spots = Math.round(8 + (n / 77000) * 4 + rnd() * 6);
  for (let k = 0; k < spots; k++) {
    let x = rnd() * w;
    let y = rnd() * h;
    if (rnd() < 0.55) {
      const side = Math.floor(rnd() * 4);
      const near = 6 + rnd() * 16;
      if (side === 0) y = near;
      else if (side === 1) y = h - near;
      else if (side === 2) x = near;
      else x = w - near;
    }
    const r = 1.2 + rnd() * 3.3;
    const alpha = 0.2 + rnd() * 0.2;
    const sigma = r / 1.6;
    const reach = Math.ceil(sigma * 4.2);
    for (let py = Math.max(0, Math.floor(y) - reach); py <= Math.min(h - 1, Math.floor(y) + reach); py++) {
      for (let px = Math.max(0, Math.floor(x) - reach); px <= Math.min(w - 1, Math.floor(x) + reach); px++) {
        const d2 = (px - x) ** 2 + (py - y) ** 2;
        const t = alpha * Math.exp(-d2 / (2 * sigma * sigma)) + alpha * 0.22 * Math.exp(-d2 / (2 * (sigma * 2.6) ** 2));
        const i = (py * w + px) * 3;
        rgb[i] = lerp(rgb[i]!, FOX[0], t);
        rgb[i + 1] = lerp(rgb[i + 1]!, FOX[1], t);
        rgb[i + 2] = lerp(rgb[i + 2]!, FOX[2], t);
      }
    }
  }

  // 5. The silhouette: the distance of every pixel inside the edge. Each side wanders a little, the corners are rounded and a chip is bitten out here and there.
  const e0 = 1.3;
  const top = wave(rnd, w, 1.3, 42, 0.6, 13);
  const bottom = wave(rnd, w, 1.3, 38, 0.6, 12);
  const left = wave(rnd, h, 1.2, 36, 0.55, 11);
  const right = wave(rnd, h, 1.2, 40, 0.55, 12);
  const dist = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dt = y + 0.5 - (e0 + top[x]!);
      const db = h - y - 0.5 - (e0 + bottom[x]!);
      const dl = x + 0.5 - (e0 + left[y]!);
      const dr = w - x - 0.5 - (e0 + right[y]!);
      dist[y * w + x] = Math.min(dt, db, dl, dr);
    }
  }
  for (const [cornerX, cornerY] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    const rc = 2 + rnd() * 2.5;
    const cx = cornerX === 0 ? e0 + rc : w - e0 - rc;
    const cy = cornerY === 0 ? e0 + rc : h - e0 - rc;
    for (let y = cornerY === 0 ? 0 : Math.ceil(cy); y < (cornerY === 0 ? Math.ceil(cy) : h); y++) {
      for (let x = cornerX === 0 ? 0 : Math.ceil(cx); x < (cornerX === 0 ? Math.ceil(cx) : w); x++) {
        const i = y * w + x;
        dist[i] = Math.min(dist[i]!, rc - Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
      }
    }
  }
  const chips = 1 + Math.floor(rnd() * 3);
  for (let k = 0; k < chips; k++) {
    const side = Math.floor(rnd() * 4);
    const radius = 2.4 + rnd() * 2.6;
    const along = 0.1 + rnd() * 0.8;
    const cx = side === 2 ? 0 : side === 3 ? w : along * w;
    const cy = side === 0 ? 0 : side === 1 ? h : along * h;
    const reach = Math.ceil(radius) + 6;
    for (let y = Math.max(0, Math.floor(cy) - reach); y <= Math.min(h - 1, Math.floor(cy) + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx) - reach); x <= Math.min(w - 1, Math.floor(cx) + reach); x++) {
        const i = y * w + x;
        dist[i] = Math.min(dist[i]!, Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - radius);
      }
    }
  }

  // 6. The burnt edge and the alpha.
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const d = dist[i]!;
    const inside = d < 0 ? 0 : d;
    const handled = 0.09 * Math.exp(-inside / 14) * (0.5 + coarse[i]!);
    const ridge = 0.1 * Math.exp(-(((inside - 2.2) / 1.1) ** 2));
    const burn = clamp(0.62 * Math.exp(-inside / 4.2) + handled + ridge, 0, 0.85);
    data[i * 4] = lerp(rgb[i * 3]!, BURN[0], burn);
    data[i * 4 + 1] = lerp(rgb[i * 3 + 1]!, BURN[1], burn);
    data[i * 4 + 2] = lerp(rgb[i * 3 + 2]!, BURN[2], burn);
    data[i * 4 + 3] = clamp(d + 0.5, 0, 1) * 255;
  }
  return { width: w, height: h, data };
}
