import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PARCHMENT_VARIANTS, paintParchment, parchmentSeed } from '../../src/render/parchment';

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

/** The lightest and the darkest interior pixels (8 px or more from the edge) of every painted parchment: the papers that text can lie on. */
export function paintedExtremes(): { lightest: Rgba; darkest: Rgba } {
  let lightest: Rgba = [0, 0, 0, 1];
  let darkest: Rgba = [255, 255, 255, 1];
  for (const kind of ['wide', 'page'] as const) {
    for (let index = 0; index < PARCHMENT_VARIANTS; index++) {
      const p = paintParchment(parchmentSeed(kind, index), kind);
      for (let i = 0; i < p.width * p.height; i++) {
        const x = i % p.width;
        const y = Math.floor(i / p.width);
        if (Math.min(x, y, p.width - 1 - x, p.height - 1 - y) < 8) continue;
        const c: Rgba = [p.data[i * 4]!, p.data[i * 4 + 1]!, p.data[i * 4 + 2]!, 1];
        if (lum(c) < lum(darkest)) darkest = c;
        if (lum(c) > lum(lightest)) lightest = c;
      }
    }
  }
  return { lightest, darkest };
}

/** The darkest paper the text can lie on: the darkest interior pixel of the painted parchment. */
export const darkestPaper = (): Rgba => paintedExtremes().darkest;
