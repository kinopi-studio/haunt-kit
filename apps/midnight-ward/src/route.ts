/** The screens of the game. */
export type Route =
  | { screen: 'title' }
  | { screen: 'nights' }
  | { screen: 'night'; id: string }
  | { screen: 'ending' }
  /** The editor, with a drawing when the hash holds a share code (the code is not checked here: the screen reads it). */
  | { screen: 'draw'; code?: string }
  /** A drawn night in play, from a share code. */
  | { screen: 'drawn'; code: string };

export const TITLE: Route = { screen: 'title' };

/**
 * Reads the URL hash: `#/` is the title, `#/nights` the level select, `#/night/<id>` a level, `#/ending` the last page, `#/draw` the
 * editor, `#/draw/<code>` the editor with a drawing and `#/drawn/<code>` a drawn night in play. Anything else,
 * including a level id that does not exist, is the title.
 */
export function parseRoute(hash: string, levelIds: readonly string[]): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/nights') return { screen: 'nights' };
  if (path === '/ending') return { screen: 'ending' };
  if (path === '/draw') return { screen: 'draw' };
  const drawn = /^\/(draw|drawn)\/([^/]+)$/.exec(path);
  if (drawn) {
    let code = drawn[2]!;
    try {
      code = decodeURIComponent(code);
    } catch {
      /* the code stays as written, and the screen says it cannot be read */
    }
    return drawn[1] === 'draw' ? { screen: 'draw', code } : { screen: 'drawn', code };
  }
  const match = /^\/night\/([^/]+)$/.exec(path);
  if (match) {
    let id: string;
    try {
      id = decodeURIComponent(match[1]!);
    } catch {
      return TITLE;
    }
    if (levelIds.includes(id)) return { screen: 'night', id };
  }
  return TITLE;
}

/** The hash that shows a route. `parseRoute(hashFor(route))` gives the route back. */
export function hashFor(route: Route): string {
  switch (route.screen) {
    case 'title':
      return '#/';
    case 'nights':
      return '#/nights';
    case 'ending':
      return '#/ending';
    case 'night':
      return `#/night/${encodeURIComponent(route.id)}`;
    case 'draw':
      return route.code === undefined ? '#/draw' : `#/draw/${encodeURIComponent(route.code)}`;
    case 'drawn':
      return `#/drawn/${encodeURIComponent(route.code)}`;
  }
}

export function sameRoute(a: Route, b: Route): boolean {
  return hashFor(a) === hashFor(b);
}
