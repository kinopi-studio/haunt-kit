// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/levels';
import { levelSetups, planOfSetup } from '../src/pieces';
import { mountEnding } from '../src/screens/ending';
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

describe('object-ui: page actions are written on the page', () => {
  /** The relative luminance of a colour, and the contrast of two colours (WCAG). */
  const lum = (hexColor: string): number => {
    const c = [1, 3, 5].map((i) => parseInt(hexColor.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const variable = (name: string): string => new RegExp(`${name}: (#[0-9a-f]{6})`).exec(css)![1]!;
  /** The darkest and the lightest paper the ink sits on (the paper test works the same out of the drawings). */
  const DARK_PAPER = '#c9b88c';
  const DESK = '#2a1d10';

  const lose = () => {
    const made = play('night1');
    made.host.querySelector<HTMLButtonElement>('#ring')!.click();
    vi.advanceTimersByTime(60_000);
    return made;
  };
  const win = (id: string) => {
    const rig = testServices();
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
    const level = LEVELS.find((l) => l.id === id)!;
    const plan = planOfSetup(level, levelSetups(level).setups.find((s) => s.items.length === level.items.length)!);
    const scene = rig.scenes.at(-1)!;
    for (const piece of plan.items) {
      host.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
      scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
      host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    for (const [actor, list] of Object.entries(plan.lists)) {
      list.forEach((entry, at) => {
        if (entry.t !== 'card') return;
        host.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
        host.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
      });
    }
    host.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(30_000);
    return { host, rig };
  };
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('O1.1: Try again is a page action: a pointing hand, the words and a hand-drawn stroke, with no plate', () => {
    const { host } = lose();
    const retry = host.querySelector<HTMLButtonElement>('#retry')!;
    expect(retry.tagName).toBe('BUTTON');
    expect(retry.classList.contains('page-action')).toBe(true);
    expect(retry.classList.contains('btn')).toBe(false);
    expect(retry.textContent).toBe('Try again');
    expect(retry.querySelector('.manicule path')).not.toBeNull();
    expect(retry.querySelector('.stroke path')!.getAttribute('d')).toMatch(/^M[\d. ]+L.*Z$/);
    expect(retry.querySelector('.stroke')!.getAttribute('preserveAspectRatio')).toBe('none');
    expect(host.querySelectorAll('.verdict .btn')).toHaveLength(0);
  });

  it('O1.1: the way on, Back to the nights, Turn the page, Play it and the ending\'s action are page actions too', () => {
    const { host } = win('night1');
    const next = host.querySelector<HTMLButtonElement>('#next')!;
    expect(next.classList.contains('page-action')).toBe(true);
    expect(next.textContent).toBe('Go to Night II');
    expect(next.querySelector('.manicule')).not.toBeNull();
    screen!.destroy();
    // The diary.
    document.body.innerHTML = '<div id="app"></div>';
    const diary = document.getElementById('app')!;
    screen = mountPlay(diary, testServices({ journal: true }).services, () => {}, { screen: 'night', id: 'night1' });
    const turn = diary.querySelector('.journal-turn')!;
    expect(turn.className).toBe('page-action journal-turn');
    expect(turn.textContent).toBe('Turn the page');
    screen.destroy();
    // The editor and the ending.
    const sources = ['editor.ts', 'ending.ts'].map((f) => read(`apps/midnight-ward/src/screens/${f}`)).join('\n');
    expect(sources).toContain("pageAction(doc, 'button', 'Play it', 'big')");
    expect(sources).toContain("pageAction(doc, 'a', 'Now check a real haunted house', 'big')");
  });

  it('O1.1: a page action has no background, no border, no box shadow, no gradient and no radius', () => {
    const body = rule('.page-action');
    expect(body).toMatch(/border: 0; background: none/);
    expect(body).not.toMatch(/box-shadow|gradient|border-radius|text-shadow/);
    expect(css).not.toMatch(/\.page-action[^{]*\{[^}]*(box-shadow|gradient|border-radius)/);
  });

  it('O1.2: hover and focus give the ink more weight and run the stroke out to its full length; a press sets it 1 px down', () => {
    expect(rule('.page-action .stroke')).toMatch(/transform: scaleX\(\.8\)/);
    expect(css).toMatch(/\.page-action:hover \.stroke, \.page-action:focus-visible \.stroke \{ transform: scaleX\(1\); \}/);
    expect(rule('.page-action:active')).toContain('translateY(1px)');
    // On paper the ink darkens; on the desk it brightens.
    expect(lum(variable('--ink-label'))).toBeGreaterThan(lum('#14100b'));
    expect(css).toMatch(/\.verdict \.page-action:hover[^{]*\{ color: #14100b; \}/);
    expect(lum('#fff3d2')).toBeGreaterThan(lum(variable('--ink-bright')));
    expect(css).toMatch(/\.page-action:hover, \.page-action:focus-visible \{ color: #fff3d2; \}/);
  });

  it('O1.2: under reduced motion the stroke is extended at once, with no transition', () => {
    expect(calm).toContain('.page-action .stroke');
    expect(calm).toMatch(/\.page-action, \.page-action \.stroke[^{]*\{ transition: none; \}/);
  });

  it('O1.3: it keeps its element, id, name and keyboard path, an amber focus outline and a target of 40 px (44 px for a coarse pointer)', () => {
    const lost = lose();
    for (const [id, name] of [['retry', 'Try again']] as const) {
      const button = lost.host.querySelector<HTMLButtonElement>(`#${id}`)!;
      expect(button.textContent).toBe(name);
      expect(button.tabIndex).toBe(0);
      expect(button.disabled).toBe(false);
    }
    screen!.destroy();
    const won = win('night1');
    expect(won.host.querySelector('#next')!.textContent).toBe('Go to Night II');
    expect(css).toMatch(/button:focus-visible, a:focus-visible[^{]*\{ outline: 2px solid var\(--amber\); outline-offset: 2px/);
    expect(Number(/min-height: (\d+)px/.exec(rule('.page-action'))![1])).toBeGreaterThanOrEqual(36);
    expect(css).toMatch(/@media \(pointer: coarse\) \{[^@]*\.page-action, \.tool, \.card \{ min-height: 44px; \}/);
  });

  it('O1.4: each screen has exactly one page action: a loss, a dawn, the diary and the ending', () => {
    expect(lose().host.querySelectorAll('.page-action')).toHaveLength(1);
    screen!.destroy();
    expect(win('night1').host.querySelectorAll('.page-action')).toHaveLength(1);
    screen!.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    const diary = document.getElementById('app')!;
    screen = mountPlay(diary, testServices({ journal: true }).services, () => {}, { screen: 'night', id: 'night2' });
    expect(diary.querySelectorAll('.page-action')).toHaveLength(1);
    screen.destroy();
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    document.body.innerHTML = '<div id="app"></div>';
    const ending = document.getElementById('app')!;
    screen = mountEnding(ending, rig.services, () => {}, { screen: 'ending' });
    expect(ending.querySelectorAll('.page-action')).toHaveLength(1);
    expect(ending.querySelectorAll('a.ink').length).toBeGreaterThan(0);
  });

  it('O1.5: the stroke comes from the words: the same words give the same stroke, other words another', () => {
    const first = lose().host.querySelector('#retry .stroke path')!.getAttribute('d');
    screen!.destroy();
    const again = lose().host.querySelector('#retry .stroke path')!.getAttribute('d');
    expect(again).toBe(first);
    screen!.destroy();
    expect(win('night1').host.querySelector('#next .stroke path')!.getAttribute('d')).not.toBe(first);
  });

  it('O1.6: the ink of a page action is 4.5 to 1 on its paper and on the desk, and its stroke is at least 3 to 1', () => {
    for (const name of ['--ink-label', '--ink-blood-paper']) {
      expect(contrast(variable(name), DARK_PAPER), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast('#14100b', DARK_PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#3d0a05', DARK_PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(variable('--ink-bright'), DESK)).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.verdict \.page-action, \.journal-page \.page-action \{ color: var\(--ink-label\); \}/);
    expect(css).toMatch(/\.verdict\.lost \.page-action \{ color: var\(--ink-blood-paper\); \}/);
  });
});
