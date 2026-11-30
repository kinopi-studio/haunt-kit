// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountPlay } from '../src/screens/play';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
let root: HTMLElement;
let screen: Screen;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  screen = mountPlay(root, testServices().services, () => {}, { screen: 'night', id: 'night1' });
});
afterEach(() => {
  screen.destroy();
  vi.useRealTimers();
});
const q = <T extends Element = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
const qa = (s: string) => [...root.querySelectorAll<HTMLElement>(s)];

describe('the bell track', () => {
  it('A7.3: the clock is twelve small bell icons, drawn as inline SVG, and not twelve dots', () => {
    const pips = qa('.pip');
    expect(pips).toHaveLength(12);
    for (const pip of pips) {
      expect(pip.querySelector('svg path')).not.toBeNull();
      expect(pip.querySelector('svg circle')).not.toBeNull();
      expect(pip.textContent).toBe('');
    }
    expect(css).not.toMatch(/\.pip \{[^}]*border-radius: 50%/);
  });

  it('A7.3: a bell that has rung is lit amber, the one that has just rung swings once, and the others are outlines', () => {
    expect(qa('.pip.on')).toHaveLength(0);
    expect(qa('.pip.now')).toHaveLength(0);
    q('#ring').click();
    vi.advanceTimersByTime(700 * 3);
    const lit = qa('.pip.on').length;
    expect(lit).toBeGreaterThanOrEqual(2);
    const now = qa('.pip.now');
    expect(now).toHaveLength(1);
    expect(qa('.pip').indexOf(now[0]!)).toBe(lit - 1);
    expect(css).toMatch(/\.pip\.on svg \{ fill: var\(--amber\)/);
    // A bell that has not rung is an outline, one that has rung is solid (U11.4).
    expect(css).toMatch(/\.pip svg \{[^}]*fill: none/);
    expect(css).toMatch(/\.pip\.now svg \{ animation: bell-swing \.8s ease-out 1; \}/);
    expect(css).toContain('@keyframes bell-swing');
  });

  it('A7.3: the track is hidden from screen readers and the clock says its state in words', () => {
    expect(q('.pips').getAttribute('aria-hidden')).toBe('true');
    expect(q('.clock-state').textContent).toBe('Planning');
    q('#ring').click();
    vi.advanceTimersByTime(1500);
    expect(q('.clock-state').textContent).toMatch(/^Bell \d of 12$/);
    expect(q('.clock').textContent).toContain('Bell');
  });

  it('A7.3: under reduced motion the swing is off', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(css.slice(at, css.indexOf('\n}\n', at))).toContain('.pip.now svg { animation: none; }');
  });

  it('A7.3: after the night is over, no bell swings; planning again puts them all out', () => {
    q('#ring').click();
    vi.advanceTimersByTime(20000);
    q('#back-to-plan').click();
    expect(qa('.pip.on')).toHaveLength(0);
    expect(qa('.pip.now')).toHaveLength(0);
  });
});
