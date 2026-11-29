// How a ghost moves between two tiles: it eases (slow, fast, slow), and the places it was a moment ago stay behind it as
// up to three fading copies. Both are functions of the time since the move began, so a scrub or a redraw gives the same picture.

export const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** How much later each copy trails the one in front of it, in milliseconds. */
export const TRAIL_LAG_MS = 48;
/** The opacity of the first, second and third copy. */
export const TRAIL_ALPHA = [0.28, 0.16, 0.08] as const;
/** The trail stays this long after the ghost arrives, so that the copies catch up instead of vanishing. */
export const TRAIL_TAIL_MS = TRAIL_LAG_MS * TRAIL_ALPHA.length + 20;

export interface Move {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** When the move began, in milliseconds. */
  start: number;
}

export interface Ghosting {
  x: number;
  y: number;
  alpha: number;
}

/** The position along a move at a time. */
export function along(m: Move, now: number, tickMs: number): { x: number; y: number } {
  const k = tickMs <= 0 ? 1 : clamp01((now - m.start) / tickMs);
  const e = ease(k);
  return { x: m.fromX + (m.toX - m.fromX) * e, y: m.fromY + (m.toY - m.fromY) * e };
}

/**
 * The copies left behind by a ghost that is moving: the places it was 48, 96 and 144 ms ago, each fainter than the last.
 * There are none under reduced motion, none for a ghost that is not moving, and none once the copies have caught up.
 */
export function afterimage(m: Move, now: number, tickMs: number, reduced: boolean): Ghosting[] {
  if (reduced || tickMs <= 0) return [];
  if (m.fromX === m.toX && m.fromY === m.toY) return [];
  if (now - m.start >= tickMs + TRAIL_TAIL_MS || now < m.start) return [];
  const here = along(m, now, tickMs);
  const copies: Ghosting[] = [];
  TRAIL_ALPHA.forEach((alpha, i) => {
    const at = along(m, now - (i + 1) * TRAIL_LAG_MS, tickMs);
    if (Math.abs(at.x - here.x) + Math.abs(at.y - here.y) < 0.02) return;
    copies.push({ x: at.x, y: at.y, alpha });
  });
  return copies;
}
