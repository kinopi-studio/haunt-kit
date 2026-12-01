/**
 * The engraved icon set (ui-craft U11, object-ui O6, parchment-everywhere PE1). Every icon is drawn here as inline SVG and is an engraving, not a row of
 * even strokes: a thick contour, a fine inner line, and, on the larger icons, small cross-hatching for tone. The curves are moved a
 * little by a seeded hand (`wobble`), so that no line is quite true, and the same icon is the same on every visit. `currentColor` is
 * the ink, so that the surface decides the colour (parchment ink on the desk, dark ink on paper). There is no emoji
 * and no icon font.
 *
 * An icon is decoration: it carries `aria-hidden`, and the control or status that holds it carries the accessible name.
 */
import { seedOf, wobble } from './quill';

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

/** The marks every app can use: arrows, a cross, a tick, play controls, a pen, a padlock. An app adds its own pictures to these. */
export const UI_ART = {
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
  /** A four-pointed star: a bonus mark. */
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
  /** A circle shaded on one half with a fine hatch: something that is only half true (a line that never takes effect). */
  half: {
    contour: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z',
    fine: 'M12 4.5v15',
    hatch: 'M14.2 8l3-1.4M14.4 11l4.4-1.6M14.4 14l4.2 1.6M14.2 17l2.8 1.6',
  },
  /** A tick, thick where the pen lands and thin where it lifts: a card that is in a spec, the seal Clean spec, a thing that is cleared. */
  tick: { contour: 'M5.5 12.8l4.2 4.2', fine: 'M9.7 17 18.6 7.6' },
  /** One piece of a setup (an item or a card): a small jigsaw piece. */
  piece: {
    contour: 'M6 9h3.2a2.1 2.1 0 1 1 4.2 0H17v3.3a2.1 2.1 0 1 1 0 4.2V19.5H6z',
    fine: 'M7.4 11.4h3',
    hatch: 'M7.6 18l2-2.2M9.6 18.4l2.4-2.6M12 18.6l2.6-3',
  },
  /** A proofreader's caret with a stem: an open line in a spec page, where a card can be written (`insert here`). */
  caret: { contour: 'M5.5 18 12 10l6.5 8', fine: 'M12 10V4.5' },
  /** A plus: two plain strokes that cross, with a small foot on the pen's first stroke. */
  plus: { contour: 'M12 5.5v13M5.5 12h13', fine: 'M10.2 5.6h3.6M10.2 18.4h3.6' },
  play: { contour: 'M8 5.5v13L18.5 12z', fine: 'M10.6 9.4v5.2' },
  pause: { contour: 'M9 6v12', fine: 'M15 6v12' },
  /** A circular arrow: play it again. */
  replay: { contour: 'M5.5 12a6.5 6.5 0 1 0 2-4.7M5.5 4.8v3.8H9.3', fine: 'M8.6 12a3.4 3.4 0 1 0 1-2.4' },
  stepBack: { contour: 'M14.5 6 8.5 12l6 6', fine: 'M16.4 7.6 11.4 12l5 4.4' },
  stepForward: { contour: 'M9.5 6l6 6-6 6', fine: 'M7.6 7.6 12.6 12l-5 4.4' },
  toStart: { contour: 'M18 6.5v11L9.5 12z', fine: 'M6.5 6v12' },
  toEnd: { contour: 'M6 6.5v11L14.5 12z', fine: 'M17.5 6v12' },
  /** A pencil: draw. */
  pencil: { contour: 'M5 19.2l.9-4L16.4 4.7a1.9 1.9 0 0 1 2.7 0l.2.2a1.9 1.9 0 0 1 0 2.7L8.8 18.1z', fine: 'M14.4 6.7l2.9 2.9M5.9 15.2l2.9 2.9' },
  /** Three dots joined: share as a link. */
  share: {
    contour: 'M8.7 12a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM19.7 6.2a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM19.7 17.8a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0z',
    fine: 'M8.5 11l7-3.8M8.5 13l7 3.8',
  },
  /** An arrow up to a line: a taller room. */
  taller: { contour: 'M12 18.5V6.5M7 11l5-5 5 5', fine: 'M5 20.5h14' },
  /** An arrow down to a line: a shorter room. */
  shorter: { contour: 'M12 5.5v12M7 13l5 5 5-5', fine: 'M5 3.5h14' },
  /** A minus: one less. */
  minus: { contour: 'M5.5 12h13', fine: 'M8 14.6h8' },
  /** One more: a tally stroke and a small cross beside it, as the pen adds to a count. */
  more: { contour: 'M10.2 5.2 9.4 18.8', fine: 'M13.6 9.8v5.6M10.8 12.6h5.6' },
  /** One less: two tally strokes struck through. */
  less: { contour: 'M8.4 6.4 7.6 17.6M12.4 6.2l-.8 11.2', fine: 'M5.2 12.8 16.4 10.8' },

} as const satisfies Record<string, Engraving>;

export type UiGlyphName = keyof typeof UI_ART;

export const UI_GLYPH = Object.fromEntries(Object.entries(UI_ART).map(([name, art]) => [name, engrave(name, art)])) as Record<UiGlyphName, string>;

/** An engraved icon as the image of a CSS mask (a data URI): the shape in black, to be filled with the ink of the place it is used. */
export function glyphMask(svg: string): string {
  const plain = svg.replace(/currentColor/g, '#000').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return `url("data:image/svg+xml,${encodeURIComponent(plain)}")`;
}
