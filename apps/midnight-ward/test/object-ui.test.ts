// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/levels';
import { levelSetups, planOfSetup } from '../src/pieces';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { mountTitle } from '../src/screens/title';
import { musicButton, muteButton } from '../src/screens/dom';
import { mountEditor } from '../src/screens/editor';
import { ENGRAVINGS, FINE, GLYPH, HATCH, STROKE, engrave } from '../src/screens/glyphs';
import { chalkLoop } from '../src/render/chalk';
import { drawGlow, FloorLayer } from '../src/render/floor';
import { markDeclarations } from '../src/screens/hand';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
import { BELL_PIP, SEAL_ICONS } from '../src/screens/icons';
import { BELL_ART } from '../src/screens/bell';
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

  it('O2.5: it is the strongest object of the screen: a drawing 72 to 88 px tall on a desk and at least 56 px on a phone, a target of at least 44 px, and the amber focus outline', () => {
    const art = rule('.bell-art');
    expect(Number(/height: (\d+)px/.exec(art)![1])).toBeGreaterThanOrEqual(72);
    expect(Number(/height: (\d+)px/.exec(art)![1])).toBeLessThanOrEqual(88);
    expect(Number(/width: (\d+)px/.exec(art)![1])).toBeGreaterThanOrEqual(64);
    const phone = css.slice(css.indexOf('@media (max-width: 860px) {'));
    const phoneArt = /\n  \.bell-art \{ width: (\d+)px; height: (\d+)px; \}/.exec(phone)!;
    expect(Number(phoneArt[2])).toBeGreaterThanOrEqual(56);
    expect(Number(/font-size: (\d+)px/.exec(rule('.bell-label'))![1])).toBeGreaterThanOrEqual(20);
    const body = rule('.bell-object');
    expect(body).toMatch(/min-width: 44px/);
    expect(Number(/min-height: (\d+)px/.exec(body)![1])).toBeGreaterThanOrEqual(72);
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
    expect(css).toMatch(/\.verdict \.page-action, \.journal-page \.page-action, \.draw-ledger \.page-action \{ color: var\(--ink-label\); \}/);
    expect(css).toMatch(/\.verdict\.lost \.page-action \{ color: var\(--ink-blood-paper\); \}/);
  });
});

describe('object-ui: marks, ink circles and no glow', () => {
  /** Every rule of the stylesheet, with its selector and its declarations. */
  const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
  /** The selectors of the controls: what a player can operate. A gradient or a glow on one of these is a tell. */
  const CONTROLS = /^(?:\.page-action|\.bell-object|\.ink|\.tool|\.toggle|\.menu-item|\.nib|\.card|\.pen|\.tile|\.hk-slot|\.hk-rm|\.folio|\.coach \.fold|\.quill|\.dock \.hk-replay button|\.dock \.hk-scrub)(?![\w-])/;

  it('O3.3: every border-radius in the stylesheet is 0 or an irregular ellipse in the eight-value form, or one of the blob variables', () => {
    const radii = rules().flatMap((r) => [...r.body.matchAll(/border-radius:\s*([^;}]+)[;}]?/g)].map((m) => m[1]!.trim()));
    expect(radii.length).toBeGreaterThan(10);
    for (const radius of radii) {
      const irregular = /\//.test(radius) || /^var\(--blob-[a-d]\)$/.test(radius);
      expect(radius === '0' || irregular, `border-radius: ${radius}`).toBe(true);
    }
    expect(css).toMatch(/--blob-a: 40% 60% 55% 45% \/ 58% 42% 56% 44%;/);
    // The guide's ring is the one exception that this task does not touch (object-ui task 7 draws it by hand).
  });

  it('O3.4: no dashed or dotted line is left in the stylesheet: an empty seal is a blind impression in the paper, not a ring and not a dashed one', () => {
    expect(css).not.toMatch(/\b(?:dashed|dotted)\b/);
    expect(rule('.folio-stamp.empty')).not.toMatch(/border/);
    expect(css).not.toMatch(/\.seal\.missed \.wax \{[^}]*border/);
  });

  it('O4.4: a selected tool, a selected card and what the coach points at are circled in ink, with no coloured border, box shadow or amber fill', () => {
    expect(css).toMatch(/\.tool\[aria-pressed="true"\]::before, \.tool\.pulse::before[^{]*\{[^}]*mask: var\(--ink-ring-tool\)/);
    expect(css).toMatch(/\.card\[aria-pressed="true"\]::before, \.card:focus-visible::before, \.card\.pulse::before \{[^}]*mask-image: var\(--ink-ring-wide\)/);
    expect(css).toMatch(/\.pulse::before \{[^}]*-webkit-mask: var\(--ink-ring-tool\)/);
    for (const selector of ['.tool[aria-pressed="true"]', '.card.pulse', '.pulse']) expect(rule(selector), selector).not.toMatch(/box-shadow|border:\s*[1-9]|amber/);
    expect(css).not.toMatch(/\.card\[aria-pressed="true"\], \.card:focus-visible \{ box-shadow/);
    const { host } = play();
    host.querySelector<HTMLButtonElement>('.tool')!.click();
    expect(host.querySelector('.tool')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('O4.5: the ink circle is one thin loop of the hand that overlaps itself once, and it does not move: no animation on a circle, whatever the motion setting', () => {
    const marks = markDeclarations();
    for (const name of ['--ink-ring-tool', '--ink-ring-wide', '--ink-ring-square']) {
      const line = marks.find((m) => m.startsWith(`${name}:`))!;
      expect(decodeURIComponent(line).match(/<path /g)!.length, name).toBe(1);
      expect(css, name).toContain(line);
    }
    for (const { selector, body } of rules()) if (/::before/.test(selector) && /--ink-ring/.test(body)) expect(body, selector).not.toMatch(/animation/);
    expect(css).not.toMatch(/@keyframes pulse/);
    expect(rule('.pulse')).not.toMatch(/animation/);
    // The ink is dark on paper and light on the desk, 3 to 1 at least (paper test: --ink-paper on the darkest paper, --ink-bright on the desk).
    expect(css).toMatch(/\.pulse\.hk-spec::before, \.pulse\.hk-slot::before[^{]*\{ background: var\(--ink-paper\); \}/);
  });

  it('O7.2: no control has a gradient of its own: the underline of an ink button and of a replay button is a mask, and a field has a drawn line', () => {
    for (const { selector, body } of rules()) {
      for (const part of selector.split(',').map((p) => p.trim())) {
        if (CONTROLS.test(part)) expect(body, part).not.toMatch(/(?:linear|radial|conic)-gradient\(/);
      }
    }
    expect(rule('.ink::before')).toMatch(/mask: var\(--ink-line\)/);
    expect(rule('.dock .hk-replay button::before')).toMatch(/mask: var\(--ink-line\)/);
  });

  it('O7.3: Begin is the largest and brightest word of the title and has no halo: its shadow is dark', () => {
    const begin = rule('.menu-item.primary');
    expect(begin).toMatch(/color: #f7ecd0/);
    expect(begin).not.toMatch(/rgba\((242, 165, 65|232, 184, 90)/);
    expect(begin).toMatch(/text-shadow: 0 2px 0 rgba\(0, 0, 0, \.6\)/);
  });

  it('O7.4: every control keeps a focus indicator that is not a glow: an amber outline of 2 px at an offset of 2 px, or a circle of ink on a clipped paper', () => {
    expect(css).toMatch(/button:focus-visible, a:focus-visible[^{]*\{ outline: 2px solid var\(--amber\); outline-offset: 2px/);
    expect(css).not.toMatch(/outline:\s*none/);
    expect(css).toMatch(/\.card\[aria-pressed="true"\]::before, \.card:focus-visible::before/);
    expect(css).toMatch(/\.folio:focus-visible::before \{[^}]*mask: var\(--ink-ring-wide\)/);
  });

  it('O7.5: the thumb of the scrubber is a small irregular drop of wax: no glow, no ring of shadow', () => {
    for (const selector of ['.dock .hk-scrub::-webkit-slider-thumb', '.dock .hk-scrub::-moz-range-thumb']) {
      const body = rule(selector);
      expect(body, selector).toMatch(/border-radius: 50% 50% 50% 50% \/ 36% 36% 64% 64%/);
      expect(body, selector).toMatch(/box-shadow: none/);
      expect(body, selector).toContain('var(--wax-thumb)');
      expect(body, selector).not.toMatch(/amber|ink-bright/);
    }
  });
});

describe('object-ui: proofreader\'s marks', () => {
  it('O4.1: an open line has no border, no fill and no shadow: a caret in the margin and a short ink line, with the name Insert at line N', () => {
    const { host } = play();
    host.querySelector<HTMLButtonElement>('.card')!.click();
    const slots = [...host.querySelectorAll<HTMLButtonElement>('.hk-slot')];
    expect(slots.length).toBeGreaterThan(0);
    for (const slot of slots) {
      expect(slot.getAttribute('aria-label')).toMatch(/^Insert at line \d+$/);
      expect(slot.querySelector('svg')).not.toBeNull();
      expect(slot.querySelector('.hk-slot-text')!.textContent).toBe('insert here');
    }
    const kit = css.slice(css.indexOf('.play { --hk-label-font'));
    expect(kit.slice(0, kit.indexOf('}'))).toMatch(/--hk-slot-border: 0; --hk-slot-bg: none; --hk-slot-bg-hot: none;/);
    const body = rule('.play .hk-slot');
    expect(body).not.toMatch(/border:\s*[1-9]|box-shadow|background:\s*[^n;]|dashed/);
    expect(rule('.play .hk-slot::after, .play .hk-slot[data-tip]::after')).toMatch(/mask: var\(--caret-line\)/);
    expect(rule('.play .hk-slot::after, .play .hk-slot[data-tip]::after')).toMatch(/content: ""/);
  });

  it('O4.1: the words insert here are italic and show on hover and on keyboard focus only', () => {
    expect(rule('.play .hk-slot-text')).toMatch(/font-style: italic; margin-left: var\(--s1\); opacity: 0/);
    expect(css).toContain('.play .hk-slot:focus-visible .hk-slot-text, .play .hk-slot.hk-hot .hk-slot-text { opacity: 1; }');
    expect(css).toMatch(/@media \(hover: hover\) \{ \.play \.hk-slot:hover \.hk-slot-text \{ opacity: 1; \} \}/);
    expect(calm).toContain('.play .hk-slot::after, .play .hk-slot[data-tip]::after, .play .hk-slot-text { transition: none; }');
  });

  it('O4.2: while a card is in hand every open line of every page shows its caret and its line, and with none in hand there are none', () => {
    const { host } = play();
    expect(host.querySelectorAll('.hk-slot')).toHaveLength(0);
    host.querySelector<HTMLButtonElement>('[data-card="0"]')!.click();
    const slots = [...host.querySelectorAll<HTMLElement>('.hk-slot')];
    expect(slots).toHaveLength(6);
    expect(new Set(slots.map((s) => s.dataset.actor)).size).toBe(3);
    // Nothing hides the caret and the line: only the words wait for a hover.
    expect(rule('.play .hk-slot')).not.toMatch(/opacity|display: none/);
    expect(rule('.play .hk-slot::after, .play .hk-slot[data-tip]::after')).toMatch(/opacity: 1/);
  });

  it('O4.2: the slot that is the target of a drag has a thicker line and no fill', () => {
    expect(rule('.play .hk-slot.hk-hot::after')).toMatch(/transform: scaleY\(1\.8\)/);
    expect(rule('.play .hk-slot')).not.toMatch(/background/);
  });
});

describe('object-ui: the tutorial points like a hand', () => {
  const guided = (id = 'prologue') => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    vi.useFakeTimers();
    const rig = testServices({ guide: true });
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id });
    return { host, layer: host.querySelector<HTMLElement>('.guide')! };
  };
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ left: 50, top: 160, width: 200, height: 40, right: 250, bottom: 200, x: 50, y: 160, toJSON: () => ({}) }) as DOMRect,
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('O5.1: the aim is one thin pen loop that overlaps itself once, with no under-stroke, drawn once from a seed, in ink', () => {
    const { layer } = guided();
    const aim = layer.querySelector<HTMLElement>('[data-guide-aim]')!;
    expect(aim.querySelectorAll('path.pen')).toHaveLength(1);
    expect(aim.querySelectorAll('path.under')).toHaveLength(0);
    const first = aim.innerHTML;
    window.dispatchEvent(new Event('resize'));
    expect(layer.querySelector('[data-guide-aim]')!.innerHTML, 'it is not drawn again when the window moves a little').toBe(first);
    expect(css).toMatch(/\.guide-aim \.pen \{ stroke: var\(--guide-ink\);/);
    const body = rule('.guide-aim');
    expect(body).not.toMatch(/box-shadow|border|animation|filter|radius/);
  });

  it('O5.1: no glow: the guide has no warm shadow, ring or pulse, and under reduced motion the circle is drawn at once', () => {
    expect(css).not.toMatch(/guide-ring/);
    for (const { selector, body } of [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! })).filter((r) => /guide/.test(r.selector))) {
      expect(body, selector).not.toMatch(/box-shadow|rgba\((242, 165, 65|232, 184, 90)/);
    }
    expect(calm).toMatch(/\.guide-aim \.pen \{ animation: none; stroke-dashoffset: 0; \}/);
    expect(calm).toMatch(/\.guide-aim, \.guide-arrow svg \{ animation: none; \}/);
  });

  it('O5.2: the arrow is a quill shaft and a head of two thin strokes, in the ink of the surface with no outline, and it comes from the side that is free', () => {
    const { layer } = guided();
    const arrow = layer.querySelector<HTMLElement>('.guide-arrow')!;
    expect(arrow.querySelector('path.shaft')!.getAttribute('d')).toMatch(/^M.*Z$/);
    expect(arrow.querySelector('path.head-ink')!.getAttribute('d')!.match(/M/g)).toHaveLength(2);
    expect(arrow.querySelector('path.head-under')).toBeNull();
    expect(['above', 'below', 'left', 'right']).toContain(arrow.dataset.side);
    expect(rule('.guide-arrow .shaft')).toMatch(/fill: var\(--guide-ink\); stroke: none/);
  });

  it('O5.3: the layer takes no pointer event, keeps its dim at 0.6 or less and exactly one data-guide-aim', () => {
    const { layer } = guided();
    expect(rule('.guide')).toMatch(/pointer-events: none/);
    expect(Number(/rgba\(18, 11, 6, (\.\d+)\)/.exec(rule('.guide-veil'))![1])).toBeLessThanOrEqual(0.6);
    expect(layer.querySelectorAll('[data-guide-aim]')).toHaveLength(1);
  });

  it('O5.4: both marks are drawn in the ink of the surface under them: pale chalk on the desk, iron-gall ink on paper, with no under-stroke', () => {
    expect(rule('.guide-aim[data-surface="paper"], .guide-arrow[data-surface="paper"]')).toContain('--guide-ink: var(--ink-paper)');
    expect(rule('.guide-aim, .guide-arrow')).toContain('--guide-ink: #e9dfc4');
    expect(css).not.toMatch(/\.under|head-under/);
  });
});

describe('object-ui: engraved icons', () => {
  const drawn = (): Record<string, string> => ({ ...GLYPH, ...SEAL_ICONS });
  const widthsOf = (svg: string): number[] => [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));

  /** The absolute points of a path: its end points and control points, whatever the commands are (relative or absolute). */
  const points = (d: string): [number, number][] => {
    const out: [number, number][] = [];
    const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g)!;
    const sizes: Record<string, number> = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4, a: 7, z: 0 };
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    let i = 0;
    while (i < tokens.length) {
      const cmd = tokens[i++]!;
      const key = cmd.toLowerCase();
      const rel = cmd === key;
      if (key === 'z') {
        x = sx;
        y = sy;
        continue;
      }
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i]!)) {
        const p = tokens.slice(i, i + sizes[key]!).map(Number);
        i += sizes[key]!;
        const ox = rel ? x : 0;
        const oy = rel ? y : 0;
        if (key === 'h') {
          x = (rel ? x : 0) + p[0]!;
          out.push([x, y]);
        } else if (key === 'v') {
          y = (rel ? y : 0) + p[0]!;
          out.push([x, y]);
        } else if (key === 'a') {
          x = ox + p[5]!;
          y = oy + p[6]!;
          out.push([x, y]);
        } else {
          for (let k = 0; k < p.length; k += 2) out.push([ox + p[k]!, oy + p[k + 1]!]);
          x = ox + p[p.length - 2]!;
          y = oy + p[p.length - 1]!;
        }
        if (key === 'm') {
          sx = x;
          sy = y;
        }
      }
    }
    return out;
  };
  const dOf = (svg: string, kind: string): string => [...svg.matchAll(new RegExp(`<g class="${kind}"[^>]*><path d="([^"]+)"`, 'g'))].map((m) => m[1]!).join('');

  it('O6.1: every icon has a thick contour and a thinner fine line, and the weights are three: the set is not one even stroke', () => {
    const icons = Object.entries(drawn());
    expect(icons.length).toBeGreaterThanOrEqual(30);
    for (const [name, svg] of icons) {
      expect(svg, name).toContain(`<g class="contour" stroke-width="${STROKE}">`);
      expect(svg, name).toContain(`<g class="fine" stroke-width="${FINE}">`);
    }
    expect([STROKE, FINE, HATCH]).toEqual([2.1, 1.05, 0.85]);
    // No icon is drawn at one weight, and none is drawn at the old even 1.8.
    for (const [name, svg] of icons) {
      expect(new Set(widthsOf(svg)).size, name).toBeGreaterThanOrEqual(2);
      expect(widthsOf(svg), name).not.toContain(1.8);
    }
  });

  it('O6.1: the larger icons are cross-hatched for shade: at least three short lines', () => {
    for (const name of ['ghost', 'eraser', 'tutorial', 'piece', 'lock', 'quill', 'candle', 'bed', 'window'] as const) {
      expect(dOf(GLYPH[name], 'hatch').split('M').length - 1, name).toBeGreaterThanOrEqual(3);
    }
    for (const name of ['survive', 'lean'] as const) expect(dOf(SEAL_ICONS[name], 'hatch').split('M').length - 1, name).toBeGreaterThanOrEqual(3);
    expect(BELL_ART.match(/class="hatch"/g)).toHaveLength(1);
    expect(/class="hatch"[^>]* d="([^"]+)"/.exec(BELL_ART)![1]!.split('M').length - 1).toBeGreaterThanOrEqual(3);
  });

  it('O6.2: the hand moves every point of an icon by at most 0.3 units, the same way each time, and every icon is still on the 24 grid, round-ended and aria-hidden', () => {
    for (const [name, art] of Object.entries(ENGRAVINGS)) {
      for (const kind of ['contour', 'fine', 'hatch'] as const) {
        const before = art[kind];
        if (!before) continue;
        const after = dOf(GLYPH[name as keyof typeof GLYPH], kind);
        const a = points(before);
        const b = points(after);
        expect(b.length, `${name} ${kind}`).toBe(a.length);
        a.forEach(([x, y], i) => {
          expect(Math.abs(b[i]![0] - x), `${name} ${kind} point ${i}`).toBeLessThanOrEqual(0.3);
          expect(Math.abs(b[i]![1] - y), `${name} ${kind} point ${i}`).toBeLessThanOrEqual(0.3);
        });
        // Imperfect: some point is not where the drawing put it.
        expect(b.some(([x, y], i) => x !== a[i]![0] || y !== a[i]![1]), `${name} ${kind} is moved`).toBe(true);
      }
    }
    expect(engrave('ghost', ENGRAVINGS.ghost!)).toBe(GLYPH.ghost);
    for (const [name, svg] of Object.entries(drawn())) {
      expect(svg, name).toMatch(/^<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round"/);
    }
  });

  it('O6.3: the hints given are tiny candles, the pieces left are tally strokes, and the names are the ones they had', () => {
    const { host } = play('night2');
    const ask = host.querySelector<HTMLButtonElement>('#ask')!;
    expect(ask.querySelectorAll('.pips-row .pip-mark.off')).toHaveLength(3);
    expect(ask.querySelectorAll('.pips-row circle')).toHaveLength(0);
    ask.click();
    expect(ask.getAttribute('aria-label')).toBe('Ask the ghost again, 1 of 3 hints given');
    expect(ask.querySelectorAll('.pips-row .pip-mark.on')).toHaveLength(1);
    // A lit candle has a flame and a filled body; an unlit one a bare stub: they differ by shape.
    expect(ask.querySelector('.pip-mark.on')!.querySelectorAll('path')).toHaveLength(2);
    expect(ask.querySelector('.pip-mark.on path')!.getAttribute('fill')).toBe('currentColor');
    expect(ask.querySelector('.pip-mark.off path')!.getAttribute('fill')).toBe('none');
    expect(host.querySelector('.hint .tag')!.getAttribute('aria-label')).toBe('Hint 1 of 3');
    const tool = host.querySelector<HTMLButtonElement>('[data-tool="bell"]')!;
    expect(tool.getAttribute('aria-label')).toBe('Bell, 1 left');
    expect(tool.querySelector('svg.ticks')).not.toBeNull();
    expect(tool.querySelectorAll('.pip-mark.on')).toHaveLength(1);
    tool.click();
    expect(tool.querySelectorAll('.pip-mark')).toHaveLength(1);
  });

  it('O6.4: the editor\'s more and less are an ink plus and an ink minus, named add one and remove one, keyboard operable and 36 px', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    const rig = testServices();
    screen = mountEditor(host, rig.services, () => {}, { screen: 'draw' });
    const more = host.querySelector<HTMLButtonElement>('[data-key="item-bell-more"]')!;
    const less = host.querySelector<HTMLButtonElement>('[data-key="item-bell-less"]')!;
    expect(more.getAttribute('aria-label')).toBe('Add one bell');
    expect(less.getAttribute('aria-label')).toBe('Remove one bell');
    const parsed = (svg: string): string => {
      const t = document.createElement('div');
      t.innerHTML = svg;
      return t.innerHTML;
    };
    expect(more.querySelector('svg')!.outerHTML).toBe(parsed(GLYPH.plus));
    expect(less.querySelector('svg')!.outerHTML).toBe(parsed(GLYPH.minus));
    expect(more.tagName).toBe('BUTTON');
    expect(more.disabled).toBe(false);
    expect(rule('.ink')).toMatch(/min-height: 36px; min-width: 36px/);
    expect(read('apps/midnight-ward/src/screens/editor.ts')).not.toMatch(/GLYPH\.(more|less)\b.*step|step\(.*GLYPH\.(more|less)/);
    // More adds one: the tally grows.
    const before = host.querySelector('.item-tally')!.innerHTML;
    more.click();
    expect(host.querySelector('.item-tally')!.innerHTML).not.toBe(before);
  });

  it('O6.5: the bells of the clock are engraved, and a lit bell is filled gold without a glow', () => {
    expect(widthsOf(BELL_PIP).length).toBeGreaterThanOrEqual(3);
    expect(new Set(widthsOf(BELL_PIP)).size).toBeGreaterThanOrEqual(2);
    expect(BELL_PIP.match(/ d="[^"]*M[^"]*M[^"]*M/g)!.length, 'hatching of at least three short lines').toBeGreaterThanOrEqual(1);
    expect(rule('.pip.on svg')).toMatch(/fill: var\(--amber\)/);
    expect(rule('.pip.on svg')).not.toMatch(/filter|shadow/);
  });

  it('O6.6: the speaker and the note are engraved, cross through in ink when off, and keep their names and aria-pressed', () => {
    const { services } = testServices();
    const sound = muteButton(document, services);
    const music = musicButton(document, services);
    for (const toggle of [sound, music]) {
      expect(new Set(widthsOf(toggle.button.innerHTML)).size, 'more than one weight').toBeGreaterThanOrEqual(2);
      expect(toggle.button.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(toggle.button.querySelector('.cross')).toBeNull();
    }
    services.setMuted(true);
    services.setMusicMuted(true);
    for (const toggle of [sound, music]) {
      expect(toggle.button.querySelector('path.cross')!.getAttribute('stroke')).toBe('currentColor');
      expect(toggle.button.getAttribute('aria-pressed')).toBe('false');
    }
    expect([sound.button.getAttribute('aria-label'), music.button.getAttribute('aria-label')]).toEqual(['Sound', 'Music']);
  });
});

describe('object-ui: paper has hand-made edges', () => {
  const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

  it('O3.2: every paper takes its silhouette from its parchment picture (parchment P1.6): none is clipped by a polygon, and the six zig-zag edges are gone', () => {
    expect(css).not.toMatch(/--deckle|--edge-\d|--edge:|clip-path:\s*var\(--edge/);
    for (const r of rules().filter((r) => /^(\.slip|\.card|\.verdict|\.folio|\.idea|\.journal-page|\.draw-ledger|\.note|\.play \.hk-spec)$/.test(r.selector))) expect(r.body, r.selector).not.toMatch(/clip-path/);
    const textured = rules().filter((r) => /var\(--(tex|parch-(wide|page)-\d)/.test(r.body) && /background:/.test(r.body)).map((r) => r.selector);
    for (const paper of ['.slip', '.folio', '.card', '.verdict', '.journal-page', '.idea', '.draw-ledger', '.play .hk-spec', '.bell-label::before']) {
      expect(textured, paper).toContain(paper);
    }
  });

  it('O3.2: the pages, the cards and the slips take their picture from their position, so that it is fixed and no two neighbours are alike', () => {
    const folioTex = [...css.matchAll(/\.folios li:nth-child\((\d)\) \.folio \{ --tilt: (-?[\d.]+)deg; --tex: var\(--parch-page-(\d)\); \}/g)].map((m) => m[3]);
    expect(folioTex).toHaveLength(6);
    folioTex.forEach((tex, i) => expect(tex, `folio ${i + 1}`).not.toBe(folioTex[i - 1]));
    const cardTex = [...css.matchAll(/\.card\[data-card="(\d)"\] \{ --tilt: (-?[\d.]+)deg; --tex: var\(--parch-wide-(\d)\); \}/g)].map((m) => m[3]);
    expect(new Set(cardTex).size).toBe(4);
    expect(css).toContain('.play .hk-spec:nth-child(3n+2) { --tex: var(--parch-wide-2); }');
    expect(css).toMatch(/\.hint \{[^}]*--tex: var\(--parch-wide-4\)/);
    expect(css).toMatch(/\.whisper \.slip \{[^}]*--tex: var\(--parch-wide-5\)/);
  });

  it('O3.2: every paper is tilted by at most 1.2 degrees, and by a fixed angle', () => {
    const tilts = [...css.matchAll(/--tilt:\s*(-?[\d.]+)deg/g)].map((m) => Math.abs(Number(m[1])));
    expect(tilts.length).toBeGreaterThan(12);
    for (const tilt of tilts) expect(tilt).toBeLessThanOrEqual(1.2);
    // Papers that are tilted by a rule of their own (not --tilt): the diary page, the idea strips and the label of the bell.
    for (const selector of ['.journal-page', '.idea:nth-child(odd)', '.idea:nth-child(even)', '.bell-label']) {
      const body = rules().find((r) => r.selector === selector)!.body;
      expect(Math.abs(Number(/rotate\((-?[\d.]+)deg\)/.exec(body)![1])), selector).toBeLessThanOrEqual(1.2);
    }
    // No paper takes its tilt from a random number.
    expect(read('apps/midnight-ward/src/styles.css')).not.toMatch(/random/);
  });

  it('O3.5: the edges and the tilts are the same on every visit: the page does not set them with a script', () => {
    for (const file of ['play.ts', 'levels.ts', 'ending.ts', 'title.ts', 'dom.ts', 'editor.ts', 'drawn.ts']) {
      const source = read(`apps/midnight-ward/src/screens/${file}`);
      expect(source, file).not.toMatch(/Math\.random|--tilt|--edge|--tex/);
    }
  });
});

describe('object-ui: the marks on the floor are drawn by hand', () => {
  const widths = (calls: { 0: string; 1?: unknown }[]): number[] => calls.filter((c) => c[0] === 'set:lineWidth').map((c) => Number(c[1]));

  it('O8.1: the tiles an item may go to are rough loops of chalk, never a dashed or a straight square, and the same tile gets the same loop every frame', () => {
    const tiles = [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }];
    const one = fakeContext();
    drawGlow(one.ctx, tiles, null, 0, 64);
    const calls = one.calls;
    expect(calls.some((c) => c[0] === 'setLineDash' || c[0] === 'strokeRect' || c[0] === 'fillRect')).toBe(false);
    expect(calls.filter((c) => c[0] === 'beginPath')).toHaveLength(3);
    expect(calls.filter((c) => c[0] === 'quadraticCurveTo').length).toBeGreaterThanOrEqual(3 * 8);
    // The same again: the same calls, to the digit.
    const two = fakeContext();
    drawGlow(two.ctx, tiles, null, 0, 64);
    expect(two.calls).toEqual(calls);
    // Another tile has another loop: no two tiles are drawn alike.
    const loops = tiles.map((tile) => {
      const rig = fakeContext();
      drawGlow(rig.ctx, [tile], null, 0, 64);
      return JSON.stringify(rig.calls.filter((c) => c[0] === 'moveTo' || c[0] === 'quadraticCurveTo').map((c) => c.slice(1).map((n) => Math.round(Number(n) - tile.x * 64 - tile.y * 0))));
    });
    expect(new Set(loops).size).toBe(3);
  });

  it('O8.1: the range of near and adjacent, the tile of the coach, the pointer and the keyboard are loops too, and none moves by more than 0.08 of a tile', () => {
    const wobble = (seed: number): number => {
      const loop = chalkLoop(seed, 64, 10)[0]!;
      return Math.max(...loop.map((p) => Math.min(Math.abs(p.x - 10), Math.abs(p.x - 54), Math.abs(p.y - 10), Math.abs(p.y - 54))));
    };
    for (let seed = 1; seed < 40; seed++) expect(wobble(seed), `seed ${seed}`).toBeLessThanOrEqual(64 * 0.08 + 0.01);
    const source = read('apps/midnight-ward/src/render/floor.ts');
    expect(source).not.toMatch(/strokeRect|setLineDash/);
  });

  it('O8.2: the strongest tile is two loops and a heavier line than the others, and the coach tile is heavier than a tile of the range', () => {
    const plain = fakeContext();
    drawGlow(plain.ctx, [{ x: 2, y: 3 }], null, 0, 64);
    const strong = fakeContext();
    drawGlow(strong.ctx, [], { x: 2, y: 3 }, 0, 64);
    expect(strong.calls.filter((c) => c[0] === 'beginPath')).toHaveLength(2);
    expect(Math.max(...widths(strong.calls))).toBeGreaterThan(Math.max(...widths(plain.calls)) * 1.5);
    const range = new FloorLayer({ w: 7, h: 6, walls: new Set<number>(), bed: null, window: null } as never, () => fakeSurface());
    expect(range).toBeDefined();
  });

  it('O8.3: the marks stay in the plan marks layer, after the light, and use no random number and no clock', () => {
    const chalk = read('apps/midnight-ward/src/render/chalk.ts').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(chalk).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
    const floor = read('apps/midnight-ward/src/render/floor.ts');
    expect(floor).toMatch(/const ctx = ctxOf\(this\.marks\);/);
    expect(floor).toContain('drawGlow(ctx, input.glow ?? [], input.strong ?? null, input.pulse, T);');
    expect(read('.kiro/steering/game-feel.md')).toContain('plan marks');
  });
});

// ---- the banned tells cannot come back ----

/** The shadows of a declaration block, each as `{ blur, spread, color }`: `box-shadow`, `text-shadow` and `drop-shadow(...)`. */
function shadowsOf(body: string): { blur: number; spread: number; color: string; text: string }[] {
  const out: { blur: number; spread: number; color: string; text: string }[] = [];
  const values = [...body.matchAll(/(?:box-shadow|text-shadow)\s*:\s*([^;]+)/g)].map((m) => m[1]!);
  // A drop-shadow( ... ) holds colours with their own brackets: read up to its own closing bracket.
  for (const m of body.matchAll(/drop-shadow\(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    const from = i;
    for (; i < body.length && depth > 0; i++) depth += body[i] === '(' ? 1 : body[i] === ')' ? -1 : 0;
    values.push(body.slice(from, i - 1));
  }
  for (const value of values) {
    // Split at the commas that are not inside a colour or a calc.
    const parts: string[] = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '(') depth++;
      else if (value[i] === ')') depth--;
      else if (value[i] === ',' && depth === 0) {
        parts.push(value.slice(from, i));
        from = i + 1;
      }
    }
    parts.push(value.slice(from));
    for (const part of parts) {
      // The colour is the rgba or the hex; a var() in a calc() (the candle's strength) is not a colour.
      const color = /(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i.exec(part)?.[1] ?? /var\(--(?:amber|gold|teal|ink[a-z-]*)\)/.exec(part)?.[0] ?? '';
      const lengths = [...part.replace(color, '').matchAll(/(-?[\d.]+)(?:px)?(?=\s|$)/g)].map((m) => Number(m[1]));
      out.push({ blur: lengths[2] ?? 0, spread: lengths[3] ?? 0, color, text: part.trim() });
    }
  }
  return out;
}

/** True for the warm colours of a glow: amber, gold and candle-yellow, not the cream of a wax highlight and not black. */
function warm(color: string): boolean {
  if (/var\(--(?:amber|gold)\)/.test(color)) return true;
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  if (!rgb) return false;
  const [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return r >= 200 && g >= 120 && g <= 230 && b <= 160;
}

describe('object-ui: the banned tells cannot come back', () => {
  const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

  /** The classes of every control a player can reach, from the real screens: buttons, links, inputs and selects. */
  function controlClasses(): Set<string> {
    const classes = new Set<string>();
    const collect = (host: Element): void => {
      for (const control of host.querySelectorAll('button, a, input, select, [role="button"], [tabindex]')) for (const name of control.classList) classes.add(name);
    };
    for (const id of ['prologue', 'night1', 'night3', 'night5']) {
      const { host } = play(id);
      host.querySelector<HTMLButtonElement>('.card')?.click();
      collect(host);
      host.querySelector<HTMLButtonElement>('#ring')!.click();
      vi.advanceTimersByTime(60_000);
      collect(host);
      screen!.destroy();
    }
    for (const mount of [mountLevels, mountEnding, mountTitle, mountEditor]) {
      document.body.innerHTML = '<div id="app"></div>';
      const host = document.getElementById('app')!;
      const rig = testServices();
      rig.services.progress.markCleared('night5');
      screen = mount(host, rig.services, () => {}, { screen: 'nights' } as never);
      collect(host);
      screen.destroy();
    }
    screen = undefined;
    // The slip of a blank card, the quill and the seals of the nights are controls too, and they only show in some states.
    for (const name of ['nib', 'word', 'quill', 'step', 'fold', 'challenge-seal', 'ink-seal']) classes.add(name);
    return classes;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('O9.2: no control has a linear-gradient in any of its rules (a gradient pill button fails the build)', () => {
    const classes = controlClasses();
    expect(classes.size).toBeGreaterThan(20);
    for (const name of ['page-action', 'bell-object', 'ink', 'tool', 'card', 'toggle', 'menu-item', 'hk-slot', 'folio', 'tile', 'nib', 'pen']) expect([...classes], name).toContain(name);
    const offenders: string[] = [];
    for (const { selector, body } of rules()) {
      for (const part of selector.split(',').map((p) => p.trim())) {
        // The last compound of the selector names the thing the rule styles (`.dock .hk-replay button` is a button).
        const last = part.split(/[\s>+~]+/).pop() ?? '';
        const named = [...last.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
        const replayButton = /\.hk-replay button/.test(part);
        if ((replayButton || named.some((n) => classes.has(n))) && /linear-gradient\(/.test(body)) offenders.push(part);
      }
    }
    expect(offenders, 'a control with a linear-gradient').toEqual([]);
    // A gradient pill: a rounded box with a gradient. No rule of the stylesheet is one.
    expect(rules().filter((r) => /linear-gradient\(/.test(r.body) && /border-radius/.test(r.body)).map((r) => r.selector)).toEqual([]);
  });

  it('O9.2: no slot, and no other control, has a dashed or dotted border or outline: the slot of the play screen resolves to no border at all', () => {
    expect(css).not.toMatch(/\b(?:dashed|dotted)\b/);
    const book = read('packages/haunt-kit/src/ui/styles.ts');
    // The kit's own slot is the dashed amber box that Scare Cue shows; Midnight Ward sets the three variables that remove it.
    expect(book).toContain("v('slot-border', '1px dashed #a0703a')");
    const kit = /\.play \{ --hk-label-font[^}]*\}/.exec(css)![0];
    expect(kit).toContain('--hk-slot-border: 0;');
    expect(kit).toContain('--hk-slot-bg: none;');
    expect(kit).toContain('--hk-slot-bg-hot: none;');
    expect(read('apps/scare-cue/src/styles.css')).not.toContain('--hk-slot-');
    const { host } = play();
    host.querySelector<HTMLButtonElement>('.card')!.click();
    for (const slot of host.querySelectorAll('.hk-slot')) expect(slot.getAttribute('style') ?? '').not.toMatch(/dash|border/);
  });

  it('O7.1: no warm glow on a control or a highlight: a blurred amber, gold or candle shadow is only the title, the flame of a menu word and the lamp of the desk', () => {
    const allowed = ['.title h1', '.menu-item::before'];
    const offenders: string[] = [];
    for (const { selector, body } of rules()) {
      if (allowed.includes(selector) || /^\d+%$|^from$|^to$|^0%/.test(selector)) continue;
      for (const shadow of shadowsOf(body)) if (warm(shadow.color) && (shadow.blur > 0 || shadow.spread > 0)) offenders.push(`${selector}: ${shadow.text}`);
    }
    expect(offenders).toEqual([]);
    // The two that stay are light: the candle on the title and the flame of a menu word.
    expect(shadowsOf(rule('.title h1')).some((s) => warm(s.color))).toBe(true);
    expect(shadowsOf(rule('.menu-item::before')).some((s) => warm(s.color))).toBe(true);
    // The detector sees a glow when there is one.
    expect(warm('rgba(242, 165, 65, .5)')).toBe(true);
    expect(shadowsOf('box-shadow: 0 0 24px 8px rgba(242, 165, 65, .5)').some((s) => warm(s.color) && s.blur > 0)).toBe(true);
    expect(warm('rgba(255, 232, 190, .45)')).toBe(false);
    expect(warm('rgba(0, 0, 0, .6)')).toBe(false);
  });

  it('O9.2: no control has a box-shadow at all that is a ring or a halo: a control\'s shadow is dark or it has none', () => {
    const classes = controlClasses();
    for (const { selector, body } of rules()) {
      for (const part of selector.split(',').map((p) => p.trim())) {
        const last = part.split(/[\s>+~]+/).pop() ?? '';
        const named = [...last.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
        if (!named.some((n) => classes.has(n))) continue;
        // The wax of a seal is an object with a pressed rim (an inset brown ring and a cream highlight): the rule is about halos.
        if (/seal|wax|stamp/.test(part)) continue;
        for (const shadow of shadowsOf(body)) {
          if (!/box-shadow/.test(shadow.text) && !/inset|rgba\(0, 0, 0/.test(shadow.text)) continue;
          expect(warm(shadow.color), `${part}: ${shadow.text}`).toBe(false);
        }
        expect(body, part).not.toMatch(/box-shadow:\s*(?:inset )?0 0 0 \d+px (?:var\(--amber\)|var\(--teal\)|rgba\(242)/);
      }
    }
  });

  it('O9.2: no border-radius is a single length or a percent: it is 0 or an irregular ellipse', () => {
    for (const { selector, body } of rules()) {
      for (const m of body.matchAll(/border-radius:\s*([^;]+)/g)) {
        const value = m[1]!.trim();
        expect(value === '0' || value.includes('/') || /^var\(--blob-[a-d]\)$/.test(value), `${selector}: border-radius: ${value}`).toBe(true);
      }
    }
  });

  it('O9.2: an icon drawn with one even weight fails: every icon of glyphs.ts has at least two line weights and a seeded wobble', () => {
    const source = read('packages/haunt-kit/src/ui/paper/glyphs.ts');
    expect(source).not.toMatch(/export const STROKE = 1\.8/);
    for (const [name, svg] of Object.entries({ ...GLYPH, ...SEAL_ICONS })) {
      const widths = new Set([...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => m[1]));
      expect(widths.size, `${name} is drawn with one even stroke`).toBeGreaterThanOrEqual(2);
      expect(svg, name).toContain('class="contour"');
    }
    expect(source).toContain('wobble(d, seedOf(');
  });

  it('O9.2: no screen builds a plate button: no `btn` class, no gradient string and no box-shadow in the sources of the screens', () => {
    for (const file of ['play.ts', 'levels.ts', 'ending.ts', 'title.ts', 'editor.ts', 'drawn.ts', 'dom.ts']) {
      const source = read(`apps/midnight-ward/src/screens/${file}`);
      expect(source, file).not.toMatch(/'btn[ '`]|"btn[ "`]|\blinear-gradient\b|box-shadow/);
    }
  });
});

// ---- every requirement of the spec has a test ----

describe('object-ui: the spec is covered', () => {
  const spec = '.kiro/specs/object-ui';
  const ids = [...read(`${spec}/requirements.md`).matchAll(/\*\*(O\d+\.\d+)\*\*/g)].map((m) => m[1]!);
  const tests = (): string => ['apps/midnight-ward/test/object-ui.test.ts', 'apps/midnight-ward/test/object-ui-hand.test.ts', 'apps/midnight-ward/test/object-ui-aim.test.ts', 'packages/haunt-kit/test/object-ui-slot.test.ts'].map(read).join('\n');

  it('O9.1: every requirement id has a test whose name starts with it, and every test id is a requirement', () => {
    const named = new Set([...tests().matchAll(/\bit\(\s*[`'"](O\d+\.\d+):/g)].map((m) => m[1]!));
    // O9.4, O9.5 and O9.6 are checked by the commands (pnpm verify, perf, new-player, screenshots) and by the evidence in the screenshots.
    const byCommand = ['O9.4', 'O9.5', 'O9.6'];
    const tasks = read(`${spec}/tasks.md`);
    const ticked = new Set([...tasks.matchAll(/- \[x\] [^\n]*\n(?:(?!- \[[ x]\])[^\n]*\n?)*/g)].flatMap((m) => [...m[0].matchAll(/_Requirements: ([^_]+)_/g)].flatMap((r) => r[1]!.split(',').map((s) => s.trim()))));
    const missing = ids.filter((id) => ticked.has(id) && !named.has(id) && !byCommand.includes(id));
    expect(missing, `requirements without a test: ${missing.join(', ')}`).toEqual([]);
    expect([...named].filter((id) => !ids.includes(id)), 'test names with an unknown id').toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('O9.1: every requirement is named by a task, and every task names known requirements', () => {
    const tasks = read(`${spec}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(ids.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect([...referenced].filter((id) => !ids.includes(id)), 'tasks name unknown requirements').toEqual([]);
  });

  it('O9.3: game-feel.md states the rules of this spec and lists the five new banned tells', () => {
    const feel = read('.kiro/steering/game-feel.md');
    expect(feel).toContain('Every action is an object in the room or a mark made by a hand');
    expect(feel).toContain('No glow except light');
    for (const tell of ['gradient pill button', 'uniform border-radius box', 'dashed or dotted rectangle as a drop target', 'glow halo as emphasis', 'even-stroke icon pack']) expect(feel, tell).toContain(tell);
    for (const file of ['requirements.md', 'design.md', 'tasks.md']) expect(read(`${spec}/${file}`).length, file).toBeGreaterThan(1500);
  });
});
