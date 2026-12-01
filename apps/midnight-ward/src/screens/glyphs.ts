/**
 * The icon set of the interface (ui-craft U11, object-ui O6). Every icon is drawn here as inline SVG and is an engraving, not a row of
 * even strokes: a thick contour, a fine inner line, and, on the larger icons, small cross-hatching for shade. The curves are moved a
 * little by a seeded hand (`wobble`), so that no line is quite true, and the same icon is the same on every visit. `currentColor` is
 * the ink, so that the surface decides the colour (parchment ink on the desk, dark ink on paper, teal for the ghost). There is no emoji
 * and no icon font.
 *
 * An icon is decoration: it carries `aria-hidden`, and the control or status that holds it carries the accessible name.
 */
import { seedOf, wobble } from './hand';

import { UI_ART, engrave } from 'haunt-kit';
import type { Engraving } from 'haunt-kit';

// The engraving engine and the generic marks (arrows, a cross, a tick, the play controls, a pen, a padlock) live in the kit's paper layer
// (parchment-everywhere PE1); this file adds the pictures of this game to them.
export { FINE, HATCH, STROKE, WOBBLE, engrave, glyph } from 'haunt-kit';
export type { Engraving } from 'haunt-kit';

const OWN = {
  /** The ghost: a hood, two hollow eyes and a hem of three points. Its voice is the hint, and a night that was hinted is marked with it. */
  ghost: {
    contour: 'M5.5 20V10.3C5.5 6.4 8.1 3.6 12 3.6s6.5 2.8 6.5 6.7V20l-2.2-1.8-2.1 1.8-2.2-1.8-2.2 1.8-2.1-1.8z',
    fine: 'M9.4 10.2v1.4M14.6 10.2v1.4M10.6 14.4c.8.6 2 .6 2.8 0',
    hatch: 'M15.6 8.4l1.4 4M15.2 11.6l1.8 4.6M13.6 7l2.8 6',
  },
  /** The ghost with a question mark: asking it for a hint. */
  ghostAsk: {
    contour: 'M3.5 20.5V12.3c0-3.5 2.2-6 5.5-6s5.5 2.5 5.5 6v8.2l-1.9-1.6-1.8 1.6-1.9-1.6-1.9 1.6-1.9-1.6zM16.2 5.4a2.3 2.3 0 1 1 3.5 2c-.8.5-1.2.9-1.2 1.8M18.5 12v.1',
    fine: 'M6.9 12v1.2M11.1 12v1.2M7.4 15.4c.6.4 1.6.4 2.2 0',
    hatch: 'M11.8 9.4l1 3.2M10.8 14l1.6 3.4M12.4 11.6l.9 3',
  },
  /** A wall of bricks: the wall pen. */
  wall: { contour: 'M4 5.5h16v13H4z', fine: 'M4 9.8h16M4 14.2h16M10 5.5v4.3M15.5 9.8v4.4M8.5 14.2v4.3' },
  /** Floorboards: the pen that takes a wall or a piece away. */
  floor: { contour: 'M4.5 4.5h15v15h-15z', fine: 'M4.5 9.5h15M4.5 14.5h15M11 4.5v5M8.5 14.5v5M14.5 9.5v5' },
  /** An iron bed: a head, a foot and a pillow. */
  bed: {
    contour: 'M4 18.5V6.5M4 14h16.5v4.5M20.5 18.5v-4',
    fine: 'M7 14v-2.6a1.6 1.6 0 0 1 1.6-1.6H15a3.5 3.5 0 0 1 3.5 3.5V14M7.6 11.6h.1',
    hatch: 'M9.4 16l-.6 1.8M12 16l-.6 1.8M14.6 16l-.6 1.8',
  },
  /** An arched window with a cross bar: the window pen. */
  window: {
    contour: 'M6.5 20V10.2a5.5 5.5 0 0 1 11 0V20z',
    fine: 'M12 4.7V20M6.5 12.6h11',
    hatch: 'M7.8 18.4l2.2-2.2M7.8 15.6l1.6-1.4M13.4 18.6l2.6-2.6',
  },
  /** A lit candle on a dish. */
  candle: {
    contour: 'M9.5 11h5v8.4h-5zM7 19.4h10',
    fine: 'M12 2.8c1.9 2.5 1.9 4.2 0 5.7-1.9-1.5-1.9-3.2 0-5.7z',
    hatch: 'M13.1 12.2l.8.6M13.1 14.2l.8.6M13.1 16.2l.8.6',
  },
  /** The wisp: a hood with a pointed crown, two hollow eyes and a hem of three points. */
  wisp: {
    contour: 'M12 3c-3.4 0-5.5 2.7-5.5 6.3V20l2-1.6 1.7 1.6 1.8-1.6 1.8 1.6 1.7-1.6 2 1.6V9.3C18.5 5.7 15.4 3 12 3z',
    fine: 'M9.8 9.8v1.3M14.2 9.8v1.3',
    hatch: 'M14.8 12.6l1.2 3.4M13.4 11.8l1 2.8M16 9.8l.8 2.2',
  },
  /** The shade: tall and narrow, with long arms hanging down. */
  shade: {
    contour: 'M12 2.5c-2.4 0-3.8 2-3.8 4.8V21l1.9-2.2 1.9 2.4 1.9-2.4 1.9 2.2V7.3c0-2.8-1.4-4.8-3.8-4.8z',
    fine: 'M10.4 7v1.2M13.6 7v1.2M8.2 12 6.2 17M15.8 12l2 5',
  },
  /** The snuffer: a short bent figure with a long pole and a cap. */
  snuffer: {
    contour: 'M11.7 7.6a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM7 20v-5a3.2 3.2 0 0 1 3.2-3.2H12V20M16 20V6.5M14 4.2h4l-1 2.3h-2z',
    fine: 'M8.6 7.4v.4M10.4 7.4v.4',
  },
} as const satisfies Record<string, Engraving>;

const ART = { ...UI_ART, ...OWN } as const;

/** The drawings before the hand moves them, for a test that measures how far it moved them. */
export const ENGRAVINGS: Record<string, Engraving> = ART;

export type GlyphName = keyof typeof ART;

export const GLYPH = Object.fromEntries(Object.entries(ART).map(([name, art]) => [name, engrave(name, art)])) as Record<GlyphName, string>;

/** The marks pressed into the wax seals: a sunrise, a feather and a tick, engraved like the rest of the set. */
export const SEAL_ART = {
  survive: {
    contour: 'M3.5 17.5h17M7 17.5a5 5 0 0 1 10 0',
    fine: 'M12 5.5v2.6M5.2 9.6l1.8 1.8M18.8 9.6l-1.8 1.8',
    hatch: 'M6 20l2-1.6M10 20.4l2.4-1.8M14.4 20.2l2.4-1.6',
  },
  lean: {
    contour: 'M19 4.5c-8 .2-12.5 4.6-12.5 11l-2 4 3.6-1.6c5.8-.4 10.9-4.2 10.9-13.4z',
    fine: 'M6.8 17.4 14.5 9.5',
    hatch: 'M10 14.6l4.2-3.6M12.6 15.6l4-4M15 13.8l1.8-2',
  },
} as const satisfies Record<string, Engraving>;

/**
 * Hints given by the ghost: `total` small candles in a row, `lit` of them with a flame (a hint given) and the others a bare stub (a hint to
 * come). A count is read by shape, not by colour. Each candle is a `.pip-mark` with the class `on` or `off`.
 */
export function candles(total: number, lit: number): string {
  const marks = Array.from({ length: total }, (_, i) => {
    const on = i < lit;
    const x = i * 9;
    const body = `M${x + 2.4} 6.2h4.2v7.2H${x + 2.4}z`;
    const flame = on ? `<path d="M${x + 4.5} 0.9c1.7 1.8 1.7 3.1 0 4.1-1.7-1-1.7-2.3 0-4.1z" fill="currentColor" stroke-width="1"/>` : `<path d="M${x + 4.5} 4.4v1.8" stroke-width="1"/>`;
    return `<g class="pip-mark ${on ? 'on' : 'off'}"><path d="${wobble(body, seedOf(`candle ${i}`), 0.15)}" fill="${on ? 'currentColor' : 'none'}" stroke-width="1.2"/>${flame}</g>`;
  }).join('');
  const width = Math.max(total, 1) * 9;
  return `<svg class="pips-row" viewBox="0 0 ${width} 14" width="${width}" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${marks}</svg>`;
}

/** Pieces left in the tray: `total` tally strokes, `left` of them solid and the others an outline struck through (a piece placed). */
export function ticks(total: number, left: number): string {
  const marks = Array.from({ length: total }, (_, i) => {
    const x = i * 7;
    const stroke = wobble(`M${x + 2.2} 1.4L${x + 4.2} 1L${x + 3.4} 12.8L${x + 2.2} 12.4Z`, seedOf(`tick ${i}`), 0.2);
    if (i < left) return `<path class="pip-mark on" d="${stroke}" fill="currentColor" stroke-width="1"/>`;
    return `<g class="pip-mark off"><path d="${stroke}" stroke-width="1"/><path d="M${x} 7.8l6.4-1.8" stroke-width="1.1"/></g>`;
  }).join('');
  const width = Math.max(total, 1) * 7;
  return `<svg class="pips-row ticks" viewBox="0 0 ${width} 14" width="${width}" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${marks}</svg>`;
}

/** An alias kept for the code that still counts with pips: a count of hints is candles. */
export const pips = candles;

/**
 * A count as ink tally marks: four strokes and a slash through them make five. A count of 0 is nothing. The strokes lean a little and
 * differ in length, as a scribbled tally in the margin of a ledger; the slash is the thin one.
 */
export function tallyMarks(count: number): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return '';
  const groups = Math.ceil(n / 5);
  const parts: string[] = [];
  for (let g = 0; g < groups; g++) {
    const here = Math.min(5, n - g * 5);
    const x0 = g * 17;
    for (let i = 0; i < Math.min(here, 4); i++) {
      const lean = ((g * 4 + i) % 3) * 0.3 - 0.3;
      parts.push(`<path d="M${n2(x0 + 2 + i * 3.6 + lean)} 2.5l${n2(-lean)} 11" stroke-width="1.7"/>`);
    }
    if (here === 5) parts.push(`<path d="M${x0 - 0.5} 11.5L${x0 + 14} 4.5" stroke-width="1.1"/>`);
  }
  const width = groups * 17 - 3;
  return `<svg class="tally-row" viewBox="0 0 ${width} 16" width="${width}" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round">${parts.join('')}</svg>`;
}

const n2 = (value: number): string => String(Math.round(value * 100) / 100);

/** `count` piece glyphs in a row. */
export function pieceRow(count: number): string {
  return Array.from({ length: count }, () => `<span class="piece">${GLYPH.piece}</span>`).join('');
}
