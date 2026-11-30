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
  /** A broom: sweep the board clean. */
  broom: glyph('<path d="M19.5 3.5 13.2 10.5"/><path d="M9.5 10.8l4.4 3.3c.4.3.5.8.2 1.2L11.6 19.5H4c1.7-1.2 3.1-3.5 3.6-6.2z"/><path d="M9.3 16.3l1.1 1.6M6.6 17.6l.8 1.3"/>'),
  /** A pencil: planning. */
  pencil: glyph('<path d="M5 19.5l.9-3.9L16.6 4.9a1.9 1.9 0 0 1 2.7 0l.2.2a1.9 1.9 0 0 1 0 2.7L8.9 18.6z"/><path d="M14.8 6.7l2.5 2.5"/>'),
  /** The ghost: a hood, two hollow eyes and a hem of three points. Its voice is the hint, and a night that was hinted is marked with it. */
  ghost: glyph('<path d="M5.5 20V10.3C5.5 6.4 8.1 3.6 12 3.6s6.5 2.8 6.5 6.7V20l-2.2-1.8-2.1 1.8-2.2-1.8-2.2 1.8-2.1-1.8z"/><path d="M9.4 10.2v1.4M14.6 10.2v1.4"/>'),
  /** The ghost with a question mark: asking it for a hint. */
  ghostAsk: glyph('<path d="M3.5 20.5V12.3c0-3.5 2.2-6 5.5-6s5.5 2.5 5.5 6v8.2l-1.9-1.6-1.8 1.6-1.9-1.6-1.9 1.6-1.9-1.6z"/><path d="M6.9 12v1.2M11.1 12v1.2"/><path d="M16.2 5.4a2.3 2.3 0 1 1 3.5 2c-.8.5-1.2.9-1.2 1.8M18.5 12v.1"/>'),
  /** A tick: a card that is in a spec, the seal Clean spec, a night that is cleared. */
  tick: glyph('<path d="M5.5 12.8l4.2 4.2L18.6 7.6"/>'),
  /** One piece of a setup (an item or a card): a small jigsaw piece. */
  piece: glyph('<path d="M6 9h3.2a2.1 2.1 0 1 1 4.2 0H17v3.3a2.1 2.1 0 1 1 0 4.2V19.5H6z"/>'),
  /** A plus: an open line in a spec page, where a card can be written. */
  plus: glyph('<path d="M12 6.5v11M6.5 12h11"/>'),
  /** A chevron down: there is more below. */
  more: glyph('<path d="M7 10l5 5 5-5"/>'),
  /** A card and an arrow to a ruled line: pick up a card, then choose the line it goes on. */
  tapCard: glyph('<path d="M3 6.5h7.5v11H3z"/><path d="M12.5 12h3.2M14.3 10.2l1.8 1.8-1.8 1.8"/><path d="M17.8 8.5h3.2M17.8 12h3.2M17.8 15.5h3.2"/>'),
  play: glyph('<path d="M8 5.5v13L18.5 12z"/>'),
  pause: glyph('<path d="M9 6v12M15 6v12"/>'),
  /** A circular arrow: play the night again. */
  replay: glyph('<path d="M5.5 12a6.5 6.5 0 1 0 2-4.7"/><path d="M5.5 4.8v3.8H9.3"/>'),
  stepBack: glyph('<path d="M14.5 6 8.5 12l6 6"/>'),
  stepForward: glyph('<path d="M9.5 6l6 6-6 6"/>'),
  toStart: glyph('<path d="M6.5 6v12M18 6.5v11L9.5 12z"/>'),
  toEnd: glyph('<path d="M17.5 6v12M6 6.5v11L14.5 12z"/>'),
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
