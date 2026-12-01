// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mountPlay } from '../src/screens/play';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const css = read('apps/midnight-ward/src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};
/** The calm block: what is switched off under reduced motion. */
const calm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));

let screen: Screen | undefined;
afterEach(() => {
  screen?.destroy();
  screen = undefined;
});
const play = (id = 'night1') => {
  document.body.innerHTML = '<div id="app"></div>';
  const host = document.getElementById('app')!;
  const rig = testServices();
  screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
  return { host, rig };
};

describe('object-ui: Ring midnight is a real object', () => {
  it('O2.1: #ring is a button with the name Ring midnight, an engraved brass bell and the words on a paper label, at the right end of the dock', () => {
    const { host } = play();
    const ring = host.querySelector<HTMLButtonElement>('#ring')!;
    expect(ring.tagName).toBe('BUTTON');
    expect(ring.type).toBe('button');
    expect(ring.textContent).toBe('Ring midnight');
    expect(ring.querySelector('.bell-label')!.textContent).toBe('Ring midnight');
    const art = ring.querySelector('svg.bell-art')!;
    expect(art.getAttribute('aria-hidden')).toBe('true');
    // An engraving: a thick contour, fine lines that follow the metal, and hatching on the shaded side.
    expect(art.querySelectorAll('path.dome, path.wood, path.collar').length).toBe(3);
    expect(art.querySelector('path.hatch')!.getAttribute('d')!.split('M').length - 1).toBeGreaterThanOrEqual(3);
    const weights = new Set([...art.querySelectorAll('[stroke-width]')].map((n) => n.getAttribute('stroke-width')));
    expect(weights.size).toBeGreaterThanOrEqual(3);
    expect(host.querySelector('.dock-plan')!.lastElementChild).toBe(ring);
    // The words are not read twice: the picture says nothing to assistive technology.
    expect(art.textContent).toBe('');
  });

  it('O2.2: the bell has no plate: no gradient, no radius box, no box shadow and no glow, only a dark shadow on the wood', () => {
    for (const selector of ['.bell-object', '.bell-art', '.bell-label']) {
      const body = rule(selector);
      expect(body, selector).not.toMatch(/gradient\(|border-radius|box-shadow|text-shadow|border:\s*[1-9]/);
      expect(body, selector).not.toMatch(/rgba\((242, 165, 65|232, 184, 90|255, 2)/);
    }
    expect(rule('.bell-object')).toMatch(/filter: drop-shadow\(0 3px 2px rgba\(0, 0, 0, \.55\)\)/);
    const { host } = play();
    expect(host.querySelector('svg.bell-art')!.outerHTML).not.toMatch(/Gradient|filter=/);
  });

  it('O2.3: hover and focus tilt the bell by at most 6 degrees; a press rocks it by at most 20 degrees in at most 0.6 s', () => {
    const tilt = /\.bell-object:hover:not\(:disabled\) \.bell-art \{ transform: rotate\((\d+)deg\)/.exec(css);
    expect(tilt).not.toBeNull();
    expect(Number(tilt![1])).toBeGreaterThan(0);
    expect(Number(tilt![1])).toBeLessThanOrEqual(6);
    expect(css).toMatch(/@media \(hover: hover\) \{ \.bell-object:hover/);
    expect(css).toMatch(/\.bell-object:focus-visible \.bell-art \{ transform: rotate\(5deg\)/);
    const press = /\.bell-object:active:not\(:disabled\) \.bell-art \{ animation: bell-ring (\.\d+)s/.exec(css);
    expect(Number(press![1])).toBeLessThanOrEqual(0.6);
    const keyframes = css.slice(css.indexOf('@keyframes bell-ring'), css.indexOf('}', css.indexOf('@keyframes bell-ring') + 200));
    const angles = [...keyframes.matchAll(/rotate\((-?\d+)deg\)/g)].map((m) => Math.abs(Number(m[1])));
    expect(Math.max(...angles)).toBeLessThanOrEqual(20);
    expect(Math.max(...angles)).toBeGreaterThan(6);
  });

  it('O2.3: its click rings midnight, as it did: the night begins and the bell tolls', () => {
    const { host } = play();
    expect(host.querySelector<HTMLElement>('.dock')!.dataset.phase).toBe('plan');
    host.querySelector<HTMLButtonElement>('#ring')!.click();
    expect(host.querySelector<HTMLElement>('.dock')!.dataset.phase).toBe('night');
  });

  it('O2.4: disabled, the bell lies on its side and is dimmed by opacity, with no grey filter', () => {
    const body = rule('.bell-object:disabled .bell-art');
    const turn = /rotate\((\d+)deg\)/.exec(body);
    expect(Number(turn![1])).toBeGreaterThanOrEqual(80);
    expect(Number(turn![1])).toBeLessThanOrEqual(90);
    expect(body).toMatch(/opacity: \.\d+/);
    expect(css.slice(css.indexOf('.bell-object {'), css.indexOf('.bell-object:disabled .bell-label'))).not.toMatch(/grayscale|saturate\(0|sepia\(1\)/);
    expect(body).not.toMatch(/grayscale/);
  });

  it('O2.5: it is the strongest object of the screen: a drawing of at least 56 by 64 px, a target of at least 44 px, and the amber focus outline', () => {
    const art = rule('.bell-art');
    expect(Number(/width: (\d+)px/.exec(art)![1])).toBeGreaterThanOrEqual(56);
    expect(Number(/height: (\d+)px/.exec(art)![1])).toBeGreaterThanOrEqual(64);
    const body = rule('.bell-object');
    expect(body).toMatch(/min-width: 44px/);
    expect(Number(/min-height: (\d+)px/.exec(body)![1])).toBeGreaterThanOrEqual(44);
    expect(css).toMatch(/button:focus-visible, a:focus-visible[^{]*\{ outline: 2px solid var\(--amber\); outline-offset: 2px/);
    // No other drawing of a control on the play screen is as large: the icons are 18 to 28 px.
    for (const selector of ['.ink svg', '.tool svg', '.toggle .icon, .toggle .icon svg']) expect(Number(/width: (\d+)px/.exec(rule(selector))![1]), selector).toBeLessThan(56);
  });

  it('O2.6: under reduced motion the tilt and the swing are off, and the bell still lies on its side when it is disabled', () => {
    expect(calm).toContain('.bell-object:active:not(:disabled) .bell-art { animation: none; }');
    expect(calm).toContain('.bell-object:hover:not(:disabled) .bell-art, .bell-object:focus-visible .bell-art { transform: none; }');
    expect(calm).toMatch(/\.bell-art, \.bell-label \{ transition: none; \}/);
    expect(calm).not.toContain('.bell-object:disabled');
  });

  it('O2.7: it is the same on every night, and #ring is still there for the coach and the guide to point at', () => {
    const seen = new Set<string>();
    for (const id of ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5']) {
      const { host } = play(id);
      seen.add(host.querySelector('#ring')!.outerHTML);
      screen!.destroy();
    }
    expect(seen.size).toBe(1);
  });
});
