import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Colour arithmetic for the contrast tests: the colours are read from the stylesheet, not typed again. */
export const css = readFileSync(join(import.meta.dirname, '../../src/styles.css'), 'utf8');

export type Rgba = [number, number, number, number];
export const hex = (h: string): Rgba => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];
export const colour = (text: string): Rgba => {
  const t = text.trim();
  if (t.startsWith('#')) return hex(t);
  const m = /rgba?\(([^)]+)\)/.exec(t)!;
  const [r, g, b, a] = m[1]!.split(',').map((n) => Number(n.trim()));
  return [r!, g!, b!, a ?? 1];
};
export const variable = (name: string): string => new RegExp(`${name}: ([^;]+);`).exec(css)![1]!.trim();
/** `top` laid over `under`, as the browser composites them. */
export const over = (top: Rgba, under: Rgba): Rgba => {
  const a = top[3] + under[3] * (1 - top[3]);
  const k = (i: 0 | 1 | 2) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a;
  return [k(0), k(1), k(2), a];
};
export const lum = (c: Rgba): number => c.slice(0, 3).reduce((s, v, i) => {
  const x = v / 255;
  return s + (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!;
}, 0);
export const ratio = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

/** The data URI of a variable as SVG text, and the most opaque its drawing can be (its colour matrix: alpha = k * a + b, at a = 1). */
export function drawing(name: string): { svg: string; maxAlpha: number; colour: Rgba } {
  const uri = new RegExp(`${name}: url\\("data:image/svg\\+xml,([^"]+)"\\)`).exec(css)![1]!;
  const svg = decodeURIComponent(uri);
  const values = /feColorMatrix values='([^']+)'/.exec(svg)![1]!.split(/\s+/).map(Number);
  const [r, g, b] = [values[4]!, values[9]!, values[14]!].map((v) => Math.round(v * 255));
  return { svg, maxAlpha: values[18]! + values[19]!, colour: [r!, g!, b!, 1] };
}

/** The darkest the paper can be: the corner shade, the ruled line, the stain and the grain all at their most opaque, one on the other. */
export function darkestPaper(): Rgba {
  let c = colour(variable('--paper'));
  c = over([150, 105, 45, 0.16], c);
  c = over([92, 62, 28, 0.1], c);
  const stain = drawing('--paper-stain');
  c = over([stain.colour[0], stain.colour[1], stain.colour[2], stain.maxAlpha], c);
  const noise = drawing('--paper-noise');
  return over([noise.colour[0], noise.colour[1], noise.colour[2], noise.maxAlpha], c);
}

