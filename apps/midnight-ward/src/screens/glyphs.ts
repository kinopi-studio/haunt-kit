/**
 * The icon set of the interface (ui-craft U11). Every icon is drawn here as inline SVG in the ink-and-engraving style of the seals:
 * one line weight (`STROKE`), round ends and joins, no fill but the ink itself, `currentColor` for the ink so that the surface
 * decides the colour (parchment ink on the desk, dark ink on paper, teal for the ghost). There is no emoji and no icon font.
 *
 * An icon is decoration: it carries `aria-hidden`, and the control or status that holds it carries the accessible name.
 */

/** The one line weight of every icon, in viewBox units (the icons are drawn on a 24 x 24 grid). */
export const STROKE = 1.8;

/** Wraps the drawing of an icon in the one svg frame: a 24 x 24 grid, `currentColor` ink, round ends and joins, `STROKE` wide. */
export const glyph = (body: string): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const GLYPH = {
  /** A back arrow: a chevron with a short tail. */
  back: glyph('<path d="M19 12H6.5M11.5 6.5 6 12l5.5 5.5"/>'),
  /** A cross: fold away, dismiss, skip, remove. */
  close: glyph('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  /** A slip of paper with a folded corner and a question mark: the tutorial. */
  tutorial: glyph('<path d="M6 4.5h8.2l3.8 3.8v11.2H6z"/><path d="M14.2 4.5v3.8H18"/><path d="M10 11.6a2 2 0 1 1 3.1 1.6c-.7.4-1.1.8-1.1 1.6M12 17v.1"/>'),
  /** An eraser: wipe the board, every item and card goes back to the tray. */
  eraser: glyph('<path d="M14.8 4.6l4.6 4.6c.6.6.6 1.6 0 2.2L11.6 19.2H6.8L4.5 16.9c-.6-.6-.6-1.6 0-2.2l8.1-8.1c.6-.6 1.6-.6 2.2 0z"/><path d="M9.6 8.9l6.1 6.1M11.6 19.2h8.4"/>'),
  /** A turn back: go back to planning. */
  undo: glyph('<path d="M9.5 6.5 4.5 11l5 4.5"/><path d="M4.5 11H15a4.5 4.5 0 0 1 0 9h-4"/>'),
  /** The ghost: a hood, two hollow eyes and a hem of three points. Its voice is the hint, and a night that was hinted is marked with it. */
  ghost: glyph('<path d="M5.5 20V10.3C5.5 6.4 8.1 3.6 12 3.6s6.5 2.8 6.5 6.7V20l-2.2-1.8-2.1 1.8-2.2-1.8-2.2 1.8-2.1-1.8z"/><path d="M9.4 10.2v1.4M14.6 10.2v1.4"/>'),
  /** The ghost with a question mark: asking it for a hint. */
  ghostAsk: glyph('<path d="M3.5 20.5V12.3c0-3.5 2.2-6 5.5-6s5.5 2.5 5.5 6v8.2l-1.9-1.6-1.8 1.6-1.9-1.6-1.9 1.6-1.9-1.6z"/><path d="M6.9 12v1.2M11.1 12v1.2"/><path d="M16.2 5.4a2.3 2.3 0 1 1 3.5 2c-.8.5-1.2.9-1.2 1.8M18.5 12v.1"/>'),
  /** A four-pointed star: the challenge of a night. */
  challenge: glyph('<path d="M12 3.6l2.2 6.2 6.2 2.2-6.2 2.2L12 20.4l-2.2-6.2L3.6 12l6.2-2.2z"/>'),
  /** A quill: write a line on a blank card, and the level written in ink. */
  quill: glyph('<path d="M19.6 4.4c-6.2.1-11 3.6-12.1 9.7l-.9 4.3 4.3-.9c6-1.2 9.6-5.9 9.7-12.1z"/><path d="M4.5 19.5 14 10M9.6 15.4l3.6-.7"/>'),
  /** A padlock: a challenge that is not open yet. */
  lock: glyph('<rect x="6.5" y="11" width="11" height="8.4" rx="1.4"/><path d="M9 11V8.4a3 3 0 0 1 6 0V11M12 14.4v1.8"/>'),
  /** A tick: a card that is in a spec, the seal Clean spec, a night that is cleared. */
  tick: glyph('<path d="M5.5 12.8l4.2 4.2L18.6 7.6"/>'),
  /** One piece of a setup (an item or a card): a small jigsaw piece. */
  piece: glyph('<path d="M6 9h3.2a2.1 2.1 0 1 1 4.2 0H17v3.3a2.1 2.1 0 1 1 0 4.2V19.5H6z"/>'),
  /** A proofreader's caret with a stem: an open line in a spec page, where a card can be written (`insert here`). */
  caret: glyph('<path d="M5.5 18 12 10l6.5 8M12 10V4.5"/>'),
  /** A plus: an open line in a spec page, where a card can be written. */
  plus: glyph('<path d="M12 6.5v11M6.5 12h11"/>'),
  play: glyph('<path d="M8 5.5v13L18.5 12z"/>'),
  pause: glyph('<path d="M9 6v12M15 6v12"/>'),
  /** A circular arrow: play the night again. */
  replay: glyph('<path d="M5.5 12a6.5 6.5 0 1 0 2-4.7"/><path d="M5.5 4.8v3.8H9.3"/>'),
  stepBack: glyph('<path d="M14.5 6 8.5 12l6 6"/>'),
  stepForward: glyph('<path d="M9.5 6l6 6-6 6"/>'),
  toStart: glyph('<path d="M6.5 6v12M18 6.5v11L9.5 12z"/>'),
  toEnd: glyph('<path d="M17.5 6v12M6 6.5v11L14.5 12z"/>'),
  /** A pencil: draw a night. */
  pencil: glyph('<path d="M5 19.2l.9-4L16.4 4.7a1.9 1.9 0 0 1 2.7 0l.2.2a1.9 1.9 0 0 1 0 2.7L8.8 18.1z"/><path d="M14.4 6.7l2.9 2.9M5.9 15.2l2.9 2.9"/>'),
  /** A wall of bricks: the wall pen. */
  wall: glyph('<rect x="4" y="5.5" width="16" height="13" rx="1"/><path d="M4 9.8h16M4 14.2h16M10 5.5v4.3M15.5 9.8v4.4M8.5 14.2v4.3"/>'),
  /** Floorboards: the pen that takes a wall or a piece away. */
  floor: glyph('<rect x="4.5" y="4.5" width="15" height="15" rx="1"/><path d="M4.5 9.5h15M4.5 14.5h15M11 4.5v5M8.5 14.5v5M14.5 9.5v5"/>'),
  /** An iron bed: a head, a foot and a pillow. */
  bed: glyph('<path d="M4 18.5V6.5M4 14h16.5v4.5M20.5 18.5v-4"/><path d="M7 14v-2.6a1.6 1.6 0 0 1 1.6-1.6H15a3.5 3.5 0 0 1 3.5 3.5V14"/><path d="M7.6 11.6h.1"/>'),
  /** An arched window with a cross bar: the window pen. */
  window: glyph('<path d="M6.5 20V10.2a5.5 5.5 0 0 1 11 0V20zM12 4.7V20M6.5 12.6h11"/>'),
  /** A lit candle on a dish. */
  candle: glyph('<path d="M12 2.8c1.9 2.5 1.9 4.2 0 5.7-1.9-1.5-1.9-3.2 0-5.7z"/><path d="M9.5 11h5v8.4h-5zM7 19.4h10"/>'),
  /** The wisp: a hood with a pointed crown, two hollow eyes and a hem of three points. */
  wisp: glyph('<path d="M12 3c-3.4 0-5.5 2.7-5.5 6.3V20l2-1.6 1.7 1.6 1.8-1.6 1.8 1.6 1.7-1.6 2 1.6V9.3C18.5 5.7 15.4 3 12 3z"/><path d="M9.8 9.8v1.3M14.2 9.8v1.3"/>'),
  /** The shade: tall and narrow, with long arms hanging down. */
  shade: glyph('<path d="M12 2.5c-2.4 0-3.8 2-3.8 4.8V21l1.9-2.2 1.9 2.4 1.9-2.4 1.9 2.2V7.3c0-2.8-1.4-4.8-3.8-4.8z"/><path d="M10.4 7v1.2M13.6 7v1.2M8.2 12 6.2 17M15.8 12l2 5"/>'),
  /** The snuffer: a short bent figure with a long pole and a cap. */
  snuffer: glyph('<circle cx="9.5" cy="7.6" r="2.2"/><path d="M7 20v-5a3.2 3.2 0 0 1 3.2-3.2h1.8V20"/><path d="M16 20V6.5M14 4.2h4l-1 2.3h-2z"/>'),
  /** Three dots joined: share the night as a link. */
  share: glyph('<circle cx="6.5" cy="12" r="2.2"/><circle cx="17.5" cy="6.2" r="2.2"/><circle cx="17.5" cy="17.8" r="2.2"/><path d="M8.5 11l7-3.8M8.5 13l7 3.8"/>'),
  /** An arrow up to a line: a taller room. */
  taller: glyph('<path d="M12 18.5V6.5M7 11l5-5 5 5M5 20.5h14"/>'),
  /** An arrow down to a line: a shorter room. */
  shorter: glyph('<path d="M12 5.5v12M7 13l5 5 5-5M5 3.5h14"/>'),
  /** A minus: one less. */
  minus: glyph('<path d="M6.5 12h11"/>'),
} as const;

export type GlyphName = keyof typeof GLYPH;

/** An svg of `total` small pips in a row, `filled` of them solid and the others an outline: a count that is read by shape, not by colour. */
export function pips(total: number, filled: number): string {
  const circles = Array.from({ length: total }, (_, i) => {
    const solid = i < filled;
    return `<circle class="${solid ? 'on' : 'off'}" cx="${4 + i * 8}" cy="4" r="2.6" fill="${solid ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5"/>`;
  }).join('');
  return `<svg class="pips-row" viewBox="0 0 ${Math.max(total, 1) * 8} 8" width="${Math.max(total, 1) * 8}" height="8" aria-hidden="true" focusable="false">${circles}</svg>`;
}

/**
 * A count as ink tally marks: four strokes and a slash through them make five. A count of 0 is nothing. The marks are drawn with
 * the line weight of the set, as a scribbled tally in the margin of a ledger.
 */
export function tallyMarks(count: number): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return '';
  const groups = Math.ceil(n / 5);
  const parts: string[] = [];
  for (let g = 0; g < groups; g++) {
    const here = Math.min(5, n - g * 5);
    const x0 = g * 17;
    for (let i = 0; i < Math.min(here, 4); i++) parts.push(`<path d="M${x0 + 2 + i * 3.6} 2.5v11"/>`);
    if (here === 5) parts.push(`<path d="M${x0 - 0.5} 11.5L${x0 + 14} 4.5"/>`);
  }
  const width = groups * 17 - 3;
  return `<svg class="tally-row" viewBox="0 0 ${width} 16" width="${width}" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">${parts.join('')}</svg>`;
}

/** `count` piece glyphs in a row. */
export function pieceRow(count: number): string {
  return Array.from({ length: count }, () => `<span class="piece">${GLYPH.piece}</span>`).join('');
}
