import { seedOf, wobble } from './hand';

/**
 * The bell that is `Ring midnight` (object-ui O2.1): a brass hand bell with a turned wooden handle, drawn as an engraving. A thick
 * dark contour, fine lines that follow the metal, hatching on the shaded side, and a clapper under the lip. The brass and the wood are
 * flat colours, not gradients; the curves are moved a little by the hand (`wobble`) so that no line is true. The picture is decoration:
 * the button's name is the words on its paper label.
 */
const INK = '#1d1209';
const BRASS = '#c98a36';
const BRASS_DARK = '#86521a';
const WOOD = '#5b3a1f';

const w = (name: string, d: string): string => wobble(d, seedOf(`bell ${name}`), 0.35);
const thick = `stroke="${INK}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"`;
/** A fine line: the width and the colour are its own, so that no attribute is written twice. */
const fine = (width = 1, color = INK): string => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"`;

export const BELL_ART =
  `<svg class="bell-art" viewBox="0 0 64 72" aria-hidden="true" focusable="false">` +
  `<ellipse class="shadow" cx="32" cy="68.4" rx="23" ry="3" fill="#000" opacity=".5"/>` +
  `<path class="wood" fill="${WOOD}" ${thick} d="${w('handle', 'M28.8 4.2C30.2 2 33.8 2 35.2 4.2C36.4 6 35.4 8.4 34.2 10L34.6 18.5C36.4 19.6 37 21.6 36.4 24L27.6 24C27 21.6 27.6 19.6 29.4 18.5L29.8 10C28.6 8.4 27.6 6 28.8 4.2Z')}"/>` +
  `<path class="grain" ${fine(1, '#c69a62')} d="${w('grain', 'M30.8 5.8C31.4 5.2 32.8 5.2 33.4 5.8M31.2 11.5L31.5 17M33.4 12.5L33.6 17.4')}"/>` +
  `<path class="dome" fill="${BRASS}" ${thick} d="${w('dome', 'M22.4 28.8C22.8 36 18.5 44 11.5 50C8.4 52.6 7.6 54.6 8.2 56.8C20 59 44 59 55.8 56.8C56.4 54.6 55.6 52.6 52.5 50C45.5 44 41.2 36 41.6 28.8Z')}"/>` +
  `<path class="collar" fill="${BRASS_DARK}" ${thick} d="${w('collar', 'M23 24.4H41L41.8 28.9H22.2Z')}"/>` +
  `<path class="lip" ${fine()} d="${w('lip', 'M10 52.4C22 55 42 55 54 52.4')}"/>` +
  `<path class="shine" ${fine(1.3, '#f3d79a')} d="${w('shine', 'M25.6 33C25.2 40 21.6 46 16 50.6')}"/>` +
  `<path class="hatch" ${fine(0.9, '#4a2a0c')} d="${w('hatch', 'M38.4 34.5L42.4 45M41.2 33.5L46.6 46.5M44 35.5L50.6 49M47 41.5L52.4 52M16 57.2L17.4 54.4M23 58.2L24 55.4M31 58.6L31.4 55.6')}"/>` +
  `<path class="clapper-stem" ${fine(1.6)} d="${w('stem', 'M32 58V61')}"/>` +
  `<circle class="clapper" cx="32.2" cy="64.2" r="3.2" fill="${BRASS_DARK}" ${thick}/>` +
  `</svg>`;
