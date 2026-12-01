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

/** The weight of the contour of an icon, in viewBox units (the icons are drawn on a 24 x 24 grid). At 20 px it is about 1.75 px. */
export const STROKE = 2.1;
/** The weight of the fine inner lines, and of the hatching. */
export const FINE = 1.05;
export const HATCH = 0.85;
/** How far the hand moves a point of an icon, in viewBox units. */
export const WOBBLE = 0.25;

/** The parts of an engraved icon: the contour, the fine lines and the hatching, each a path `d` (several sub-paths may share one). */
export interface Engraving {
  contour: string;
  fine?: string;
  hatch?: string;
}

const FRAME =
  'viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

/** One group of an engraving: `d` moved by the hand and drawn at `width`. */
const part = (name: string, kind: string, d: string | undefined, width: number): string =>
  d ? `<g class="${kind}" stroke-width="${width}"><path d="${wobble(d, seedOf(`${name} ${kind}`), WOBBLE)}"/></g>` : '';

/** Draws an engraving: the contour thick, the fine lines thin, the hatching thinnest, in the one svg frame. */
export function engrave(name: string, art: Engraving): string {
  return `<svg ${FRAME}>${part(name, 'contour', art.contour, STROKE)}${part(name, 'fine', art.fine, FINE)}${part(name, 'hatch', art.hatch, HATCH)}</svg>`;
}

/** An icon from markup that is already drawn (a contour only): kept for an icon that is made elsewhere. */
export const glyph = (body: string): string => `<svg ${FRAME}><g class="contour" stroke-width="${STROKE}">${body}</g></svg>`;

const ART = {
  /** A back arrow: a thick head and a thin shaft. */
  back: { contour: 'M11.6 6.2 5.8 12l5.8 5.8', fine: 'M6.4 12H19' },
  /** A cross, thick in one stroke and thin in the other, as a pen makes it: fold away, dismiss, skip, remove. */
  close: { contour: 'M6.4 6.6l11.2 10.8', fine: 'M17.6 6.4 6.5 17.5' },
  /** A slip of paper with a folded corner and a question mark: the tutorial. */
  tutorial: {
    contour: 'M6 4.5h8.2l3.8 3.8v11.2H6z',
    fine: 'M14.2 4.5v3.8H18M10 11.6a2 2 0 1 1 3.1 1.6c-.7.4-1.1.8-1.1 1.6M12 17v.1',
    hatch: 'M7.6 18l2.2-2.2M7.6 15.6l1.2-1.2M10.2 18.6l2.4-2.4',
  },
  /** An eraser: wipe the board, every item and card goes back to the tray. */
  eraser: {
    contour: 'M14.8 4.6l4.6 4.6c.6.6.6 1.6 0 2.2L11.6 19.2H6.8L4.5 16.9c-.6-.6-.6-1.6 0-2.2l8.1-8.1c.6-.6 1.6-.6 2.2 0z',
    fine: 'M9.6 8.9l6.1 6.1M12 19.2h8',
    hatch: 'M6.4 16.4l1.8 1.8M8.4 14.4l2.8 2.8M10.6 12.4l3.2 3.2',
  },
  /** A turn back: go back to planning. */
  undo: { contour: 'M9.5 6.5 4.5 11l5 4.5M4.8 11H15a4.5 4.5 0 0 1 0 9h-4', fine: 'M15 13.6a2.3 2.3 0 0 1 0 4.6' },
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
  /** A four-pointed star: the challenge of a night. */
  challenge: { contour: 'M12 3.6l2.2 6.2 6.2 2.2-6.2 2.2L12 20.4l-2.2-6.2L3.6 12l6.2-2.2z', fine: 'M12 8.2v7.6M8.2 12h7.6' },
  /** A quill: write a line on a blank card, and the level written in ink. */
  quill: {
    contour: 'M19.6 4.4c-6.2.1-11 3.6-12.1 9.7l-.9 4.3 4.3-.9c6-1.2 9.6-5.9 9.7-12.1z',
    fine: 'M4.5 19.5 14 10M9.6 15.4l3.6-.7',
    hatch: 'M10.6 12.6l3-3.6M13 14.2l3.6-4M15.2 15.2l2.6-3',
  },
  /** A padlock: a challenge that is not open yet. */
  lock: {
    contour: 'M7 11h10v8.4H7zM9 11V8.4a3 3 0 0 1 6 0V11',
    fine: 'M12 14.4v1.8',
    hatch: 'M8.6 17.8l1.6-1.8M10.6 18.6l2.2-2.4M13 18.8l2.2-2.2',
  },
  /** A tick, thick where the pen lands and thin where it lifts: a card that is in a spec, the seal Clean spec, a night that is cleared. */
  tick: { contour: 'M5.5 12.8l4.2 4.2', fine: 'M9.7 17 18.6 7.6' },
  /** One piece of a setup (an item or a card): a small jigsaw piece. */
  piece: {
    contour: 'M6 9h3.2a2.1 2.1 0 1 1 4.2 0H17v3.3a2.1 2.1 0 1 1 0 4.2V19.5H6z',
    fine: 'M7.4 11.4h3',
    hatch: 'M7.6 18l2-2.2M9.6 18.4l2.4-2.6M12 18.6l2.6-3',
  },
  /** A proofreader's caret with a stem: an open line in a spec page, where a card can be written (`insert here`). */
  caret: { contour: 'M5.5 18 12 10l6.5 8', fine: 'M12 10V4.5' },
  /** A plus: one stroke thick and one thin. */
  plus: { contour: 'M12 6.5v11', fine: 'M6.5 12h11' },
  play: { contour: 'M8 5.5v13L18.5 12z', fine: 'M10.6 9.4v5.2' },
  pause: { contour: 'M9 6v12', fine: 'M15 6v12' },
  /** A circular arrow: play the night again. */
  replay: { contour: 'M5.5 12a6.5 6.5 0 1 0 2-4.7M5.5 4.8v3.8H9.3', fine: 'M8.6 12a3.4 3.4 0 1 0 1-2.4' },
  stepBack: { contour: 'M14.5 6 8.5 12l6 6', fine: 'M16.4 7.6 11.4 12l5 4.4' },
  stepForward: { contour: 'M9.5 6l6 6-6 6', fine: 'M7.6 7.6 12.6 12l-5 4.4' },
  toStart: { contour: 'M18 6.5v11L9.5 12z', fine: 'M6.5 6v12' },
  toEnd: { contour: 'M6 6.5v11L14.5 12z', fine: 'M17.5 6v12' },
  /** A pencil: draw a night. */
  pencil: { contour: 'M5 19.2l.9-4L16.4 4.7a1.9 1.9 0 0 1 2.7 0l.2.2a1.9 1.9 0 0 1 0 2.7L8.8 18.1z', fine: 'M14.4 6.7l2.9 2.9M5.9 15.2l2.9 2.9' },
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
  /** Three dots joined: share the night as a link. */
  share: {
    contour: 'M8.7 12a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM19.7 6.2a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM19.7 17.8a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0z',
    fine: 'M8.5 11l7-3.8M8.5 13l7 3.8',
  },
  /** An arrow up to a line: a taller room. */
  taller: { contour: 'M12 18.5V6.5M7 11l5-5 5 5', fine: 'M5 20.5h14' },
  /** An arrow down to a line: a shorter room. */
  shorter: { contour: 'M12 5.5v12M7 13l5 5 5-5', fine: 'M5 3.5h14' },
  /** A minus: one less. */
  minus: { contour: 'M6.5 12h11', fine: 'M8 14.4h8' },
  /** One more: a tally stroke and a small cross beside it, as the pen adds to a count. */
  more: { contour: 'M10.2 5.2 9.4 18.8', fine: 'M13.6 9.8v5.6M10.8 12.6h5.6' },
  /** One less: two tally strokes struck through. */
  less: { contour: 'M8.4 6.4 7.6 17.6M12.4 6.2l-.8 11.2', fine: 'M5.2 12.8 16.4 10.8' },
} as const satisfies Record<string, Engraving>;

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
