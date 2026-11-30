// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { mountLevels } from '../src/screens/levels';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
let root: HTMLElement;
let screen: Screen | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = undefined;
  vi.useRealTimers();
});
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('\n}', at));
};

describe('buttons', () => {
  it('A7.1: Ring midnight is a wax seal with a bell pressed in it, next to its words, in a brass plate', () => {
    const { services } = testServices();
    screen = mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const ring = root.querySelector<HTMLButtonElement>('#ring')!;
    expect(ring.className).toBe('btn primary ring-seal');
    expect(ring.textContent).toBe('Ring midnight');
    const wax = ring.querySelector('.seal-wax')!;
    expect(wax.getAttribute('aria-hidden')).toBe('true');
    expect(wax.querySelector('svg')).not.toBeNull();
    expect(wax.textContent).toBe('');
    // The wax is a lump, not a circle: an uneven radius, lit from the top left, with a pressed ring and a shadow.
    const style = css.slice(css.indexOf('.seal-wax {'), css.indexOf('.seal-wax svg'));
    expect(style).toMatch(/border-radius: 46% 54% 50% 50% \/ 54% 46% 52% 48%/);
    expect(style).toMatch(/radial-gradient\(circle at 34% 28%/);
    expect(style).toContain('inset 0 0 0 3px');
    // It is not blood red: wax is a dark amber-brown.
    expect(style).not.toMatch(/blood|8c1c13/);
    // It sinks when pressed.
    expect(css).toMatch(/\.btn\.ring-seal:active:not\(:disabled\) \.seal-wax \{ transform: scale\(\.94\)/);
    expect(css).toMatch(/\.btn:active:not\(:disabled\) \{ transform: translateY\(1px\)/);
  });

  it('A7.1: the primary buttons are brass on the play screen, in the ledger and on the ending: Ring midnight, Try again and the way on share one look (the title\'s primary is the first menu word, U2.2)', () => {
    expect(rule('.btn.primary')).toMatch(/linear-gradient\(180deg, #f7cf7a/);
    const title = testServices();
    screen = mountTitle(root, title.services, () => {}, { screen: 'title' });
    expect(root.querySelector('button.primary')!.className).toContain('menu-item primary');
    screen.destroy();
    root.replaceChildren();
    const play = testServices();
    screen = mountPlay(root, play.services, () => {}, { screen: 'night', id: 'night1' });
    expect(root.querySelector('#ring')!.className).toContain('btn primary');
    const play2 = readFileSync(join(import.meta.dirname, '../src/screens/play.ts'), 'utf8');
    expect(play2).toContain("el(doc, 'button', 'btn primary', 'Try again')");
    expect(play2).toContain("'btn primary', next ?");
  });

  it('A7.2: the other buttons are leather plates with a thin brass edge, and keep the amber focus ring', () => {
    const btn = rule('.btn');
    expect(btn).toMatch(/border: 1px solid #6b4f26/);
    expect(btn).toContain('var(--paper-noise)');
    expect(btn).toContain('linear-gradient(180deg, #2c231a, #17110d)');
    expect(btn).toContain('inset 0 0 0 1px rgba(232, 184, 90');
    expect(css).toMatch(/button:focus-visible, a:focus-visible, canvas:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--amber\)/);
    expect(css).not.toMatch(/outline: none/);
    expect(css).toContain('.dock .hk-replay button {');
    expect(css).toContain('.dock .hk-replay .hk-play {');
  });

  it('A7.4: the buttons keep their size: 36 px, 44 px on a coarse pointer, and every one still says what it does in words (an icon button in its name)', () => {
    expect(css).toMatch(/\.btn \{[^}]*min-height: 36px/);
    expect(css).toMatch(/\.ink \{[^}]*min-height: 36px/);
    expect(css).toContain('.btn, .tool, .card { min-height: 44px; }');
    expect(css).toContain('.ink { min-height: 44px; }');
    const { services } = testServices();
    screen = mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const words = [...root.querySelectorAll('.dock .btn, .dock .ink')].map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(words).toEqual(['Ask the ghost', 'Clear board', 'Ring midnight', 'Back to planning']);
    for (const button of root.querySelectorAll('.btn')) expect((button.getAttribute('aria-label') ?? button.textContent ?? '').trim().length, button.className).toBeGreaterThan(0);
  });

  it('A8.5: the sound button is the same on the title, the level select and the play screen', () => {
    const labels: string[] = [];
    for (const mount of [mountTitle, mountLevels]) {
      const { services } = testServices();
      root.replaceChildren();
      const s = mount(root, services, () => {}, { screen: 'title' });
      labels.push(root.querySelector('button.mute')!.outerHTML);
      s.destroy();
    }
    const { services } = testServices();
    root.replaceChildren();
    screen = mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    labels.push(root.querySelector('button.mute')!.outerHTML);
    expect(new Set(labels).size).toBe(1);
  });
});
