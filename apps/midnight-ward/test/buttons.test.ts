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
  it('A7.1: Ring midnight is a brass hand bell on the desk with its words on a paper label, and it rocks when it is pressed (object-ui O2)', () => {
    const { services } = testServices();
    screen = mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const ring = root.querySelector<HTMLButtonElement>('#ring')!;
    expect(ring.className).toBe('bell-object');
    expect(ring.textContent).toBe('Ring midnight');
    const art = ring.querySelector('svg.bell-art')!;
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.textContent).toBe('');
    // It is not blood red: brass is a dark amber, and the clapper is brass too.
    expect(art.outerHTML).not.toMatch(/8c1c13|blood/);
    // It rocks when pressed, and sinks 1 px.
    expect(css).toMatch(/\.bell-object:active:not\(:disabled\) \.bell-art \{ animation: bell-ring \.55s/);
    expect(css).toMatch(/\.bell-object:active:not\(:disabled\) \{ transform: translateY\(1px\)/);
  });

  it('A7.1: the primary objects are the bell on the play screen and a written line in the ledger and on the ending: Ring midnight is the bell, Try again and the way on are page actions (the title\'s primary is the first menu word, U2.2)', () => {
    const title = testServices();
    screen = mountTitle(root, title.services, () => {}, { screen: 'title' });
    expect(root.querySelector('button.primary')!.className).toContain('menu-item primary');
    screen.destroy();
    root.replaceChildren();
    const play = testServices();
    screen = mountPlay(root, play.services, () => {}, { screen: 'night', id: 'night1' });
    expect(root.querySelector('#ring')!.className).toBe('bell-object');
    const play2 = readFileSync(join(import.meta.dirname, '../src/screens/play.ts'), 'utf8');
    expect(play2).toContain("pageAction(doc, 'button', 'Try again')");
    expect(play2).toContain("pageAction(doc, 'button', words)");
  });

  it('A7.2: no button is a plate: the secondary ones are ink, the primary ones are written or an object, and the amber focus ring stays', () => {
    expect(css).not.toMatch(/\.btn\b/);
    expect(rule('.page-action')).not.toMatch(/border: [1-9]|background: [^n]|box-shadow|gradient/);
    expect(css).toMatch(/button:focus-visible, a:focus-visible, canvas:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--amber\)/);
    expect(css).not.toMatch(/outline: none/);
    expect(css).toContain('.dock .hk-replay button {');
    expect(css).toContain('.dock .hk-replay .hk-play {');
  });

  it('A7.4: the buttons keep their size: 36 px, 44 px on a coarse pointer, and every one still says what it does in words (an icon button in its name)', () => {
    expect(css).toMatch(/\.page-action \{[^}]*min-height: 40px/);
    expect(css).toMatch(/\.ink \{[^}]*min-height: 36px/);
    expect(css).toContain('.page-action, .tool, .card { min-height: 44px; }');
    expect(css).toContain('.ink { min-height: 44px; }');
    const { services } = testServices();
    screen = mountPlay(root, services, () => {}, { screen: 'night', id: 'night1' });
    const words = [...root.querySelectorAll('.dock .bell-object, .dock .ink')].map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(words).toEqual(['Ask the ghost', 'Clear board', 'Ring midnight', 'Back to planning']);
    for (const button of root.querySelectorAll('.bell-object, .page-action')) expect((button.getAttribute('aria-label') ?? button.textContent ?? '').trim().length, button.className).toBeGreaterThan(0);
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
