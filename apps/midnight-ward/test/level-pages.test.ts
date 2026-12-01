// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountLevels } from '../src/screens/levels';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
let root: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => vi.useRealTimers());
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};

describe('the level select', () => {
  it('A8.4: each night is a page, in the paper style of the cards, on the desk, and none is locked', () => {
    const { services } = testServices();
    mountLevels(root, services, () => {}, { screen: 'nights' });
    const pages = [...root.querySelectorAll<HTMLAnchorElement>('a.folio')];
    expect(pages).toHaveLength(6);
    for (const page of pages) {
      expect(page.getAttribute('href')).toMatch(/^#\/night\//);
      expect(page.getAttribute('aria-disabled')).toBeNull();
      expect(page.querySelector('.folio-numeral')!.textContent!.length).toBeGreaterThan(0);
      expect(page.querySelector('.folio-concept')!.textContent!.length).toBeGreaterThan(0);
      expect(page.querySelector('.folio-lesson')!.textContent!.length).toBeGreaterThan(0);
    }
    const folio = rule('.folio');
    expect(folio).toContain('background: var(--tex, var(--parch-page-0))');
    expect(folio).not.toContain('clip-path');
    expect(folio).toContain('color: var(--ink-paper)');
    expect(folio).toContain('transform: rotate(var(--tilt, 0deg))');
    // The page rests on the dark desk of the body, and casts its shadow on it.
    expect(rule('.folios')).toContain('filter: drop-shadow');
  });

  it('A8.4: the pages are crooked, each a different way, and lift on hover and on keyboard focus', () => {
    const tilts = [...css.matchAll(/\.folios li:nth-child\((\d)\) \.folio \{ --tilt: (-?[\d.]+)deg; --tex: var\(--parch-page-\d\); \}/g)].map((m) => Number(m[2]));
    expect(tilts).toHaveLength(6);
    expect(new Set(tilts).size).toBe(6);
    for (const t of tilts) expect(Math.abs(t)).toBeLessThanOrEqual(2);
    expect(css).toMatch(/\.folio:hover, \.folio:focus-visible \{ transform: translateY\(-8px\) rotate\(0deg\) scale\(1\.03\)/);
    // Under reduced motion they do not move.
    const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(css.slice(at, css.indexOf('\n}\n', at))).toContain('.folio:hover, .folio:focus-visible { transform: none; }');
    // Focus is shown inside the page, because the edge is clipped.
    expect(css).toContain('.folio:focus-visible::before { content: ""; position: absolute; inset: 6px;');
  });

  it('A8.4: a cleared night has a wax stamp with a tick, and the others an empty dashed seal; both say their state in words for assistive technology', () => {
    const { services } = testServices();
    services.progress.markCleared('night1');
    mountLevels(root, services, () => {}, { screen: 'nights' });
    const pages = [...root.querySelectorAll<HTMLElement>('a.folio')];
    expect(pages.map((p) => p.querySelector('.folio-stamp')!.classList.contains('empty'))).toEqual([true, false, true, true, true, true]);
    const stamp = pages[1]!.querySelector('.folio-stamp')!;
    // A cleared night is wax (a filled blob); a night not cleared is a blind impression in the paper (an outline, no fill).
    expect(stamp.querySelector('svg.wax-art path[fill="#7a4a14"]')).not.toBeNull();
    expect(pages[0]!.querySelector('.folio-stamp')!.querySelector('svg.wax-art')).not.toBeNull();
    expect(pages[0]!.querySelector('.folio-stamp')!.querySelector('path[fill="#7a4a14"]')).toBeNull();
    expect(stamp.getAttribute('data-tip')).toBe('Cleared');
    expect(pages[1]!.querySelector('.folio-state')!.textContent).toBe('Cleared');
    expect(pages[0]!.querySelector('.folio-state')!.textContent).toBe('Not yet cleared');
    expect(rule('.folio-stamp.empty')).not.toMatch(/border|dashed|background/);
    // The stamp is wax of the seal's colours, not blood red.
    expect(rule('.folio-stamp')).not.toMatch(/blood|8c1c13/);
    expect(rule('.folio-stamp')).not.toContain('gradient');
  });

  it('A8.5: the level select has the same sound button, the same back button and the same desk as the other screens', () => {
    const { services } = testServices();
    mountLevels(root, services, () => {}, { screen: 'nights' });
    expect(root.querySelector('button.mute')).not.toBeNull();
    expect(root.querySelector('a.back')!.className).toBe('ink back');
    expect(css).not.toMatch(/\.nights-screen \{[^}]*background/);
    const hasPaper = [rule('.card'), rule('.folio')].every((r) => /var\(--(tex|parch-page-\d|parch-wide-\d)/.test(r));
    expect(hasPaper).toBe(true);
  });
});
