import { ARROW_BOX, penArrow } from './quill';

// Where a guide's arrow goes (parchment PM5.4): chosen so that its path crosses no text. Pure: boxes in, a plan out. Moved from Midnight Ward's spotlight
// (parchment-everywhere PE1.1) so that Scare Cue's tutorial routes its arrow the same way.

export type Side = 'above' | 'below' | 'left' | 'right';

/** A box in window pixels. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How much room the arrow needs above the aim, in pixels. Nearer the top of the window the arrow comes from below. */
export const ARROW_ROOM = 110;
/** The distance from the edge of the pen circle to the tip of the arrow. */
export const ARROW_GAP = 5;
/** The lengths an arrow may have, longest first: it is shortened before it is given up. */
export const ARROW_LENGTHS = [72, 56, 40, 28] as const;
/** How far a line of text is thickened when an arrow is checked against it, and how far from the window's edge an arrow stays. */
const CLEAR = 4;
const EDGE = 4;

/** The side the arrow comes from: above the aim, unless there is no room for it there. */
export const arrowSide = (aim: { y: number }): Side => (aim.y >= ARROW_ROOM ? 'above' : 'below');

/** The turn of the arrow's box for each side, in degrees: it is drawn pointing down. */
const TURN: Record<Side, number> = { above: 0, below: 180, left: -90, right: 90 };

/** Where an arrow of `length` goes: its box, its turn, and its path and its tip in window pixels. */
export interface ArrowPlan {
  side: Side;
  length: number;
  /** The unturned box's left and top: the arrow is turned about the middle of it. */
  left: number;
  top: number;
  turn: number;
  tip: { x: number; y: number };
  /** The centre line, 24 points, in window pixels. */
  path: { x: number; y: number }[];
  /** The points of the two strokes of the head, in window pixels. */
  head: { x: number; y: number }[];
}

/** The plan of an arrow of `length` on `side` of an aim (its centre, and the half width and half height of its circle). */
export function placeArrow(seed: number, aim: { x: number; y: number }, half: { w: number; h: number }, side: Side, length: number): ArrowPlan {
  const { tip, line, wings } = penArrow(seed, length);
  const turn = (TURN[side] * Math.PI) / 180;
  const cx = ARROW_BOX / 2;
  const cy = length / 2;
  const turned = (p: { x: number; y: number }): { x: number; y: number } => ({
    x: cx + (p.x - cx) * Math.cos(turn) - (p.y - cy) * Math.sin(turn),
    y: cy + (p.x - cx) * Math.sin(turn) + (p.y - cy) * Math.cos(turn),
  });
  const target =
    side === 'above' ? { x: aim.x, y: aim.y - half.h - ARROW_GAP }
    : side === 'below' ? { x: aim.x, y: aim.y + half.h + ARROW_GAP }
    : side === 'left' ? { x: aim.x - half.w - ARROW_GAP, y: aim.y }
    : { x: aim.x + half.w + ARROW_GAP, y: aim.y };
  const t = turned(tip);
  const left = target.x - t.x;
  const top = target.y - t.y;
  return { side, length, left, top, turn: TURN[side], tip: target, path: line.map((p) => ({ x: left + turned(p).x, y: top + turned(p).y })), head: wings.map((p) => ({ x: left + turned(p).x, y: top + turned(p).y })) };
}

/** True when a point, thickened by `reach`, lies in the box. */
export const within = (p: { x: number; y: number }, b: Box, reach: number): boolean => p.x > b.left - reach && p.x < b.right + reach && p.y > b.top - reach && p.y < b.bottom + reach;

/**
 * The arrow goes through empty space (parchment PM5.4): the lengths are tried from the longest down and at each length the sides in order (the preferred one, then above, below, right and left). The first plan whose path crosses no box of `avoid` and stays in the window is returned. When no side is
 * free the arrow is not drawn (`null`) and the circle alone points. `avoid` holds the line boxes of every text on the screen.
 */
export function routeArrow(
  seed: number,
  aim: { x: number; y: number },
  half: { w: number; h: number },
  prefer: Side | undefined,
  view: { width: number; height: number },
  avoid: readonly Box[],
): ArrowPlan | null {
  const first = prefer ?? arrowSide(aim);
  const order = [first, ...(['above', 'below', 'right', 'left'] as const).filter((s) => s !== first)];
  // Longest first: a free side at full length is better than a stub on the preferred side, so every side is tried at one length before the arrow is shortened.
  for (const length of ARROW_LENGTHS) {
    for (const side of order) {
      const plan = placeArrow(seed, aim, half, side, length);
      const inWindow = [...plan.path, ...plan.head].every((p) => p.x >= EDGE && p.y >= EDGE && p.x <= view.width - EDGE && p.y <= view.height - EDGE);
      if (!inWindow) continue;
      // The path is sampled in 24 points; between two of them the box of the segment is checked as well, so that a thin line of text cannot slip between.
      const dense = plan.path.flatMap((p, i) => (i === 0 ? [p] : [{ x: (plan.path[i - 1]!.x + p.x) / 2, y: (plan.path[i - 1]!.y + p.y) / 2 }, p]));
      if ([...dense, ...plan.head].some((p) => avoid.some((b) => within(p, b, CLEAR)))) continue;
      return plan;
    }
  }
  return null;
}
