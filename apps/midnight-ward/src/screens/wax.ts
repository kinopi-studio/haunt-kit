import { mulberry32 } from '../render/rng';

/**
 * Wax seals (parchment PM4). A seal is an inline SVG of a poured blob of dark amber wax with a raised rim and its emblem in relief, or, when it is not
 * earned, a blind impression: the outline of the blob and of the emblem pressed into the paper, a light edge and a dark edge. Every seal has its own
 * blob, from a seed. There is no gradient: the shape, the offset copies and a half rim say the relief. Pure strings; nothing here touches the page.
 */

export type WaxState = 'earned' | 'blind' | 'open';

interface Pt {
  x: number;
  y: number;
}

const n = (value: number): string => String(Math.round(value * 100) / 100);

/** The points of a poured blob of mean radius `r` about (20, 20): 14 points on a circle, each moved in and out by up to 12 percent, and the whole a little squashed. */
export function blobPoints(seed: number, r: number): Pt[] {
  const rnd = mulberry32(seed);
  const squash = 0.92 + rnd() * 0.16;
  const turn = rnd() * Math.PI * 2;
  return Array.from({ length: 14 }, (_, i) => {
    const a = turn + (i / 14) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const radius = r * (0.88 + rnd() * 0.24);
    return { x: 20 + Math.cos(a) * radius, y: 20 + Math.sin(a) * radius * squash };
  });
}

/** A closed smooth path through points: quadratic curves from midpoint to midpoint. */
function closed(pts: readonly Pt[]): string {
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[pts.length - 1]!, pts[0]!);
  let d = `M${n(start.x)} ${n(start.y)}`;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % pts.length]!);
    d += `Q${n(p.x)} ${n(p.y)} ${n(m.x)} ${n(m.y)}`;
  }
  return `${d}Z`;
}

/** The closed path of a blob. */
export const blob = (seed: number, r: number): string => closed(blobPoints(seed, r));

/** An open path along the points of a blob that lie between two angles (in degrees, clockwise from the right, y down). */
function arc(pts: readonly Pt[], from: number, to: number): string {
  const inside = pts.filter((p) => {
    const a = ((Math.atan2(p.y - 20, p.x - 20) * 180) / Math.PI + 360) % 360;
    return from <= to ? a >= from && a <= to : a >= from || a <= to;
  });
  if (inside.length < 2) return '';
  let d = `M${n(inside[0]!.x)} ${n(inside[0]!.y)}`;
  for (let i = 1; i < inside.length - 1; i++) {
    const p = inside[i]!;
    const q = inside[i + 1]!;
    d += `Q${n(p.x)} ${n(p.y)} ${n((p.x + q.x) / 2)} ${n((p.y + q.y) / 2)}`;
  }
  const last = inside[inside.length - 1]!;
  return `${d}L${n(last.x)} ${n(last.y)}`;
}

/** The drawing inside an emblem (an engraved icon of a 24 x 24 grid), without its `<svg>` wrapper. */
const innerOf = (svg: string): string => /^<svg[^>]*>([\s\S]*)<\/svg>$/.exec(svg.trim())?.[1] ?? '';

/** The emblem at the middle of the seal, 19 units wide, moved by (dx, dy), in the ink `colour`. */
const emblemAt = (svg: string, colour: string, dx: number, dy: number, opacity = 1): string =>
  `<g transform="translate(${n(10.4 + dx)} ${n(10.4 + dy)}) scale(.8)" color="${colour}" opacity="${opacity}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${innerOf(svg)}</g>`;

/**
 * One seal. `emblem` is the `<svg>` of an engraved icon. `earned` is wax; `blind` and `open` are impressions in the paper (`open` is the deeper one,
 * a seal that can be earned now). The same seed gives the same blob.
 */
export function waxSeal(seed: number, emblem: string, state: WaxState): string {
  const open = '<svg class="wax-art" viewBox="0 0 40 40" aria-hidden="true" focusable="false">';
  if (state !== 'earned') {
    const outline = blobPoints(seed, 15.5);
    const d = closed(outline);
    const deep = state === 'open';
    const light = deep ? 0.75 : 0.5;
    const dark = deep ? 0.55 : 0.34;
    const impression = (dx: number, dy: number, colour: string, opacity: number): string =>
      `<g transform="translate(${dx} ${dy})" fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke-width="1.1"/></g>${emblemAt(emblem, colour, dx, dy, opacity)}`;
    return `${open}${impression(-0.7, -0.7, '#fff3d2', light)}${impression(0.7, 0.8, '#3a2814', dark)}</svg>`;
  }
  const outer = blobPoints(seed, 16.5);
  const inner = blobPoints(seed + 1, 13.4);
  return (
    `${open}` +
    `<path d="${closed(outer)}" transform="translate(1.1 1.5)" fill="#2a1608" fill-opacity=".38"/>` +
    `<path d="${closed(outer)}" fill="#7a4a14"/>` +
    `<path d="${closed(inner)}" fill="#86521a" stroke="#4e2c0a" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="${arc(outer, 190, 290)}" fill="none" stroke="#c4883a" stroke-width="1.4" stroke-linecap="round" stroke-opacity=".85"/>` +
    `<path d="${arc(inner, 10, 110)}" fill="none" stroke="#3a1f08" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".6"/>` +
    emblemAt(emblem, '#3a1f08', 0.7, 0.8, 0.85) +
    emblemAt(emblem, '#d9a65c', -0.6, -0.7, 0.8) +
    emblemAt(emblem, '#6a3e10', 0, 0) +
    '</svg>'
  );
}
