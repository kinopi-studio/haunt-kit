/**
 * The hand (object-ui O1.5, O3.1, O6.2, O8.1): every mark that looks drawn by a person comes from the kit's paper layer (`packages/haunt-kit/src/ui/paper/quill.ts`,
 * parchment-everywhere PE1) and is re-exported here, so that the game and the other two apps draw with one pen. This file keeps what only this game uses:
 * the hatching of a wall tile and the chalk marks.
 */
import { paperMarks, svgUrl } from 'haunt-kit';

export { ARROW_BOX, MANICULE, brush, drypoint, marginLine, penArrow, penCircle, penLoop, seedOf, wobble } from 'haunt-kit';
export { chalkLoop, chalkTicks } from '../render/chalk';

/**
 * The marks of the stylesheet as `--name: url(...)` declarations: the kit's paper marks and the hatching of a wall tile.
 * `node scripts/gen-marks.mjs --write` puts them between `marks:begin` and `marks:end`, and a test makes them again.
 */
export function markDeclarations(): string[] {
  const hatch = svgUrl(
    8,
    8,
    `<path d="M-1 7.6L7.4 -1M1.4 9L9 1.4" fill="none" stroke="rgba(232,217,181,.16)" stroke-width="1" stroke-linecap="round"/>`,
  );
  return [...paperMarks(), `--wall-hatch: ${hatch};`];
}
