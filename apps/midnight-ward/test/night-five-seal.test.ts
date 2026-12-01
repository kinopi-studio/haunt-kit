// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Screen } from '../src/app';
import { LEVELS } from '../src/levels';
import { challengeName } from '../src/screens/dom';
import { GLYPH, STROKE } from '../src/screens/glyphs';
import { mountLevels } from '../src/screens/levels';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const rule = (selector: string): string => new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

let host: HTMLElement;
let screen: Screen | null = null;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  host = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = null;
});

const nights = (setup: (rig: ReturnType<typeof testServices>) => void = () => {}): HTMLElement[] => {
  const rig = testServices();
  setup(rig);
  screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
  return [...host.querySelectorAll<HTMLElement>('.folios > li')];
};

describe('the challenge seal on the level select', () => {
  it('N4.2: every page has a small challenge seal, a picture with no word, in three states that differ in shape: dashed, outlined and filled', () => {
    const pages = nights((rig) => {
      rig.services.progress.markCleared('night1');
      rig.services.progress.markCleared('night2');
      rig.services.progress.markChallengeBeaten('night2-challenge');
    });
    expect(pages).toHaveLength(LEVELS.length);
    const seals = pages.map((p) => p.querySelector<HTMLElement>('.challenge-seal')!);
    expect(seals.every(Boolean)).toBe(true);
    expect(seals.map((s) => s.className.replace('challenge-seal ', ''))).toEqual(['locked', 'open', 'earned', 'locked', 'locked', 'locked']);
    for (const seal of seals) {
      expect(seal.textContent, 'a picture and no word').toBe('');
      expect(seal.querySelector('svg.wax-art')).not.toBeNull();
      expect(seal.closest('a.folio'), 'not inside the link of the page').toBeNull();
    }
    // Locked is a faint impression with a padlock, open a deeper one with a star, earned wax with a star: three shapes, from the picture itself.
    const paint = (s: HTMLElement): string => (s.querySelector('path[fill="#6c3f10"]') ? 'wax' : /stroke-opacity="0\.75"/.test(s.innerHTML) ? 'deep' : 'faint');
    expect(seals.map(paint)).toEqual(['faint', 'deep', 'wax', 'faint', 'faint', 'faint']);
    expect(css).not.toMatch(/\.folios \.challenge-seal\.(locked|open|earned)\s*\{[^}]*(border|radial-gradient)/);
    expect(rule('.folios .challenge-seal')).not.toMatch(/8c1c13|blood/);
  });

  it('N4.2: the target is at least 36 px, and 44 px on touch, and the seal has the amber focus ring', () => {
    expect(rule('.folios .challenge-seal')).toMatch(/width: 40px; height: 40px/);
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse.slice(0, coarse.indexOf('\n}\n'))).toContain('.folios .challenge-seal { width: 44px; height: 44px; }');
    expect(css).toMatch(/\.challenge-seal:focus-visible[^{]*\{ outline: 2px solid var\(--amber\)/);
  });

  it('N4.3: each seal has an accessible name and a caption that say its state: locked until the night is survived, not yet beaten, earned', () => {
    const pages = nights((rig) => {
      rig.services.progress.markCleared('night1');
      rig.services.progress.markCleared('night2');
      rig.services.progress.markChallengeBeaten('night2-challenge');
    });
    const names = pages.map((p) => p.querySelector('.challenge-seal')!.getAttribute('aria-label'));
    expect(names).toEqual([
      'Challenge, locked until Prologue is survived',
      'Challenge, not yet beaten',
      'Challenge seal, earned',
      'Challenge, locked until Night III is survived',
      'Challenge, locked until Night IV is survived',
      'Challenge, locked until Night V is survived',
    ]);
    for (const page of pages) {
      const seal = page.querySelector<HTMLElement>('.challenge-seal')!;
      expect(seal.dataset.tip).toBe(seal.getAttribute('aria-label'));
      expect(seal.dataset.tipPos).toBe('end');
    }
    expect(challengeName('open', 'Night I')).toBe('Challenge, not yet beaten');
  });

  it('N4.4: an open or beaten seal is a link to its challenge, and a locked one is no link and takes the focus', () => {
    const pages = nights((rig) => {
      rig.services.progress.markCleared('prologue');
      rig.services.progress.markCleared('night1');
      rig.services.progress.markChallengeBeaten('night1-challenge');
    });
    const seals = pages.map((p) => p.querySelector<HTMLElement>('.challenge-seal')!);
    expect(seals.slice(0, 2).map((s) => [s.tagName, s.getAttribute('href')])).toEqual([['A', '#/night/prologue-challenge'], ['A', '#/night/night1-challenge']]);
    for (const seal of seals.slice(2)) {
      expect(seal.tagName).toBe('SPAN');
      expect(seal.hasAttribute('href')).toBe(false);
      expect(seal.getAttribute('role')).toBe('img');
      expect(seal.tabIndex).toBe(0);
    }
  });

  it('N4.5: a seal reads the progress that was kept before a reload', () => {
    const first = testServices();
    first.services.progress.markCleared('night3');
    first.services.progress.markChallengeBeaten('night3-challenge');
    const second = testServices({ storage: first.storage });
    screen = mountLevels(host, second.services, () => {}, { screen: 'nights' });
    expect(host.querySelector('.folios > li:nth-child(4) .challenge-seal')!.classList.contains('earned')).toBe(true);
  });

  it('N4.8: the seal follows the Interface rules: no caption word on the page, no key: value, the star and the lock drawn in glyphs.ts, engraved', () => {
    const pages = nights((rig) => rig.services.progress.markCleared('night1'));
    for (const page of pages) {
      const visible = [...page.querySelectorAll<HTMLElement>('*')].filter((e) => !e.classList.contains('sr-only')).flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? ''));
      expect(visible.join(' '), 'no word says Challenge on the page').not.toMatch(/challenge/i);
    }
    for (const seal of host.querySelectorAll<HTMLElement>('.challenge-seal')) {
      expect(seal.getAttribute('aria-label')).not.toMatch(/^[\w ]+: /);
      expect(seal.innerHTML).not.toMatch(/<text|font-/);
    }
    for (const name of ['challenge', 'lock'] as const) {
      expect(GLYPH[name]).toContain(`stroke-width="${STROKE}"`);
      expect(GLYPH[name]).toContain('aria-hidden="true"');
      expect(GLYPH[name]).toContain('currentColor');
    }
    const glyphs = readFileSync(join(import.meta.dirname, '../../../packages/haunt-kit/src/ui/paper/glyphs.ts'), 'utf8');
    expect(glyphs).toMatch(/challenge: \{ contour:/);
    expect(glyphs).toMatch(/lock: \{\s+contour:/);
    expect(readFileSync(join(import.meta.dirname, '../src/screens/dom.ts'), 'utf8')).not.toMatch(/<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3\.6l/);
  });
});
