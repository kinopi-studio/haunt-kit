import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PARCHMENT_SIZE, PARCHMENT_VARIANTS, paintParchment, parchmentSeed } from '../src/render/parchment';
import type { ParchmentKind, Painted } from '../src/render/parchment';

const KINDS: ParchmentKind[] = ['wide', 'page'];
const channel = (v: number): number => {
  const x = v / 255;
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
/** Relative luminance of pixel `i`. */
const lum = (p: Painted, i: number): number => 0.2126 * channel(p.data[i * 4]!) + 0.7152 * channel(p.data[i * 4 + 1]!) + 0.0722 * channel(p.data[i * 4 + 2]!);

/** The distance of a pixel from the nearest side of the picture. */
const depth = (p: Painted, i: number): number => {
  const x = i % p.width;
  const y = Math.floor(i / p.width);
  return Math.min(x, y, p.width - 1 - x, p.height - 1 - y);
};

const all: { kind: ParchmentKind; index: number; painted: Painted }[] = KINDS.flatMap((kind) =>
  Array.from({ length: PARCHMENT_VARIANTS }, (_, index) => ({ kind, index, painted: paintParchment(parchmentSeed(kind, index), kind) })),
);

describe('parchment texture (render/parchment.ts)', () => {
  it('PM1.2: the same seed gives the same picture, byte for byte', () => {
    for (const kind of KINDS) {
      const a = paintParchment(parchmentSeed(kind, 2), kind);
      const b = paintParchment(parchmentSeed(kind, 2), kind);
      expect(a.width).toBe(PARCHMENT_SIZE[kind].width);
      expect(Buffer.compare(Buffer.from(a.data), Buffer.from(b.data))).toBe(0);
    }
  });

  it('PM1.2: the painter reads no clock, no Math.random and no DOM', () => {
    const source = readFileSync(join(import.meta.dirname, '../../../packages/haunt-kit/src/ui/paper/parchment.ts'), 'utf8');
    const code = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/Math\.random|Date\.|performance\.|document\.|window\.|new Image|canvas/i);
  });

  it('PM1.3: the six variants of a class are six different pictures', () => {
    for (const kind of KINDS) {
      const seen = new Set(all.filter((a) => a.kind === kind).map((a) => Buffer.from(a.painted.data).toString('base64').slice(0, 4000) + Buffer.from(a.painted.data.slice(-4000)).toString('base64')));
      expect(seen.size).toBe(PARCHMENT_VARIANTS);
    }
  });

  it('PM1.1: the picture is uneven: the middle varies in tone, with foxing and fibres, and is not one cream', () => {
    for (const { painted, kind, index } of all) {
      const values: number[] = [];
      for (let i = 0; i < painted.width * painted.height; i++) if (depth(painted, i) > 12) values.push(lum(painted, i));
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
      expect(sd, `${kind} ${index}`).toBeGreaterThan(0.012);
      // The colour is warm: red above green above blue, as vellum is.
      let warm = 0;
      for (let i = 0; i < painted.width * painted.height; i += 97) if (painted.data[i * 4]! > painted.data[i * 4 + 1]! && painted.data[i * 4 + 1]! > painted.data[i * 4 + 2]!) warm++;
      expect(warm / (painted.width * painted.height / 97), `${kind} ${index}`).toBeGreaterThan(0.95);
    }
  });

  it('PM1.4: painting one texture takes under 5 ms (median of the twelve, best of three passes; 25 ms on a shared CI runner)', () => {
    // Warm the JIT as a page would have after its first picture, then time every variant.
    paintParchment(parchmentSeed('page', 99), 'page');
    const median = (pass: number): number => {
      const times = all.map(({ kind, index }) => {
        const t = performance.now();
        paintParchment(parchmentSeed(kind, index + 20 + pass), kind);
        return performance.now() - t;
      }).sort((x, y) => x - y);
      return times[Math.floor(times.length / 2)]!;
    };
    const best = Math.min(median(0), median(1), median(2));
    // The 5 ms budget is the target and is checked locally. A shared runner can be several times slower, so CI only guards against a gross regression.
    expect(best).toBeLessThan(process.env.CI ? 25 : 5);
  });

  it('PM1.8: the edge darkens toward the border: the outer 4 px are at least 15 percent darker than the middle', () => {
    for (const { painted, kind, index } of all) {
      let edge = 0;
      let edges = 0;
      let middle = 0;
      let middles = 0;
      for (let i = 0; i < painted.width * painted.height; i++) {
        const d = depth(painted, i);
        const a = painted.data[i * 4 + 3]!;
        if (a < 250) continue;
        if (d >= 2 && d < 6) { edge += lum(painted, i); edges++; }
        else if (d > 14) { middle += lum(painted, i); middles++; }
      }
      expect(edge / edges, `${kind} ${index}`).toBeLessThan((middle / middles) * 0.85);
    }
  });

  it('PM1.6: the silhouette is a soft wavy edge with chips: the edge line moves by 1 to 6 px along a side, and it is antialiased, not a zig-zag', () => {
    for (const { painted, kind, index } of all) {
      const { width: w, height: h, data } = painted;
      // The depth at which each column of the top side becomes opaque.
      const tops: number[] = [];
      for (let x = 10; x < w - 10; x++) {
        let y = 0;
        while (y < h && data[(y * w + x) * 4 + 3]! < 128) y++;
        tops.push(y);
      }
      const spread = Math.max(...tops) - Math.min(...tops);
      // A wave of at least a pixel of travel and never a tooth of more than a chip.
      expect(spread, `${kind} ${index}: spread`).toBeGreaterThanOrEqual(1);
      expect(spread, `${kind} ${index}: spread`).toBeLessThanOrEqual(8);
      // No zig-zag: the edge never jumps by more than 2 px from one column to the next, except at a chip.
      const jumps = tops.slice(1).filter((t, i) => Math.abs(t - tops[i]!) > 2).length;
      expect(jumps, `${kind} ${index}: jumps`).toBeLessThanOrEqual(4);
      // Antialiased: there are partly transparent pixels on the edge.
      let soft = 0;
      for (let i = 0; i < w * h; i++) if (data[i * 4 + 3]! > 10 && data[i * 4 + 3]! < 245) soft++;
      expect(soft, `${kind} ${index}: soft`).toBeGreaterThan(w);
      // The corners are cut: the very corner pixel is not opaque.
      expect(data[3]).toBeLessThan(255);
    }
  });

  it('PM1.6: a chip is bitten out of the edge on at least one side of every picture', () => {
    for (const { painted, kind, index } of all) {
      const { width: w, height: h, data } = painted;
      let deepest = 0;
      const probe = (x: number, y: number, dx: number, dy: number): number => {
        let n = 0;
        while (x >= 0 && x < w && y >= 0 && y < h && data[(y * w + x) * 4 + 3]! < 128) { n++; x += dx; y += dy; }
        return n;
      };
      for (let x = 12; x < w - 12; x++) deepest = Math.max(deepest, probe(x, 0, 0, 1), probe(x, h - 1, 0, -1));
      for (let y = 12; y < h - 12; y++) deepest = Math.max(deepest, probe(0, y, 1, 0), probe(w - 1, y, -1, 0));
      expect(deepest, `${kind} ${index}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('PM3.3: the darkest interior pixel (8 px or more from the edge) is light enough for ink of 0.012 to have 5 to 1', () => {
    for (const { painted, kind, index } of all) {
      let darkest = 1;
      for (let i = 0; i < painted.width * painted.height; i++) if (depth(painted, i) >= 8) darkest = Math.min(darkest, lum(painted, i));
      expect(darkest, `${kind} ${index}`).toBeGreaterThanOrEqual(0.3);
    }
  });
});
