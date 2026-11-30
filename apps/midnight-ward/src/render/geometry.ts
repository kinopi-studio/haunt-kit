/** Heights of the walls, in tiles. A tall back wall, medium side and inner walls, a low front wall. */
export const WALL_BACK = 1.7;
export const WALL_SIDE = 0.7;
export const WALL_FRONT = 0.26;
/** How thick the outer walls are drawn, in tiles. A map's wall tiles are whole tiles; the outer ones are drawn as thinner slabs against the floor. */
export const WALL_THICKNESS = 0.34;

/** The height of the wall block in row `y` of a map `rows` tall. */
export function wallHeight(rows: number, y: number): number {
  if (y === 0) return WALL_BACK;
  if (y === rows - 1) return WALL_FRONT;
  return WALL_SIDE;
}

/** The floor area of a wall block drawn as a slab, in tiles. */
export interface SlabRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * The slab an interior wall block is drawn as (F6.1): as thick as the outer walls, centred on the line of the wall, so that a wall
 * with a gap reads as a wall and the tile beside it as floor. A block with wall neighbours north or south only is a vertical wall;
 * east or west only, a horizontal one. A block on the edge of the map, a pillar and a junction keep their whole tile: `null`.
 * Only the picture is thinner. A wall tile is still a whole tile for movement, hit testing and the solver.
 */
export function interiorSlab(map: { w: number; h: number; walls: ReadonlySet<number> }, x: number, y: number): SlabRect | null {
  if (x <= 0 || y <= 0 || x >= map.w - 1 || y >= map.h - 1 || !map.walls.has(y * map.w + x)) return null;
  const wall = (dx: number, dy: number): boolean => map.walls.has((y + dy) * map.w + x + dx);
  const vertical = wall(0, -1) || wall(0, 1);
  const horizontal = wall(-1, 0) || wall(1, 0);
  const margin = (1 - WALL_THICKNESS) / 2;
  if (vertical && !horizontal) return { x0: x + margin, x1: x + 1 - margin, y0: y, y1: y + 1 };
  if (horizontal && !vertical) return { x0: x, x1: x + 1, y0: y + margin, y1: y + 1 - margin };
  return null;
}
