// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appendNumbered, numbered } from '../src/screens/dom';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { testServices } from './fixtures/services';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const css = read('apps/midnight-ward/src/styles.css');

describe('ui-craft: shared pieces', () => {
  it('U1.7: the page loads IM Fell English SC, and the label font falls back to the reading font', () => {
    expect(read('apps/midnight-ward/index.html')).toContain('family=IM+Fell+English+SC');
    expect(css).toContain('--font-label: "IM Fell English SC", var(--font-rule);');
  });

  it('U1.1: numbered() puts each figure in a .num span and keeps the sentence as textContent', () => {
    const p = numbered(document, 'p', 'line', '10 of 1,599 possible setups survive');
    expect(p.textContent).toBe('10 of 1,599 possible setups survive');
    expect([...p.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['10', '1,599']);
    const q = document.createElement('p');
    appendNumbered(q, 'no figures here');
    expect(q.querySelector('.num')).toBeNull();
    expect(q.textContent).toBe('no figures here');
  });

  it('U6.2: the spacing scale is 4, 8, 16 and 32 px', () => {
    expect(css).toMatch(/--s1: 4px; --s2: 8px; --s3: 16px; --s4: 32px;/);
  });

  it('U5.2: an ink button has no border and no plate at rest, grows an underline on hover and focus, and keeps the amber ring', () => {
    const block = css.slice(css.indexOf('\n.ink {'), css.indexOf('}', css.indexOf('\n.ink {')));
    expect(block).toMatch(/border: 0/);
    expect(block).toMatch(/background-size: 0 1px/);
    expect(css).toMatch(/\.ink:hover:not\(:disabled\), \.ink:focus-visible \{ background-size: calc\(100% - 12px\) 1px/);
    expect(css).toMatch(/button:focus-visible, a:focus-visible[^{]*\{ outline: 2px solid var\(--amber\); outline-offset: 2px/);
  });

  it('U5.3: pressing an ink button darkens the ink and moves it 1 px down', () => {
    expect(css).toMatch(/\.ink:active:not\(:disabled\) \{ color: var\(--ink-quiet\); transform: translateY\(1px\)/);
  });
});

describe('ui-craft: settings are glyph toggles', () => {
  const block = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };

  it('U3.1: a toggle has no border and no background at rest, a glyph of 22 px in a target of 40 px (44 px for a coarse pointer)', () => {
    const toggle = block('.toggle');
    expect(toggle).toMatch(/background: none; border: 0/);
    expect(toggle).toMatch(/width: 40px; height: 40px/);
    expect(css).toMatch(/\.toggle \.icon, \.toggle \.icon svg \{[^}]*width: 22px; height: 22px/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{[^@]*\.toggle \{ width: 44px; height: 44px; \}/);
  });

  it('U3.4: the caption shows on hover and on keyboard focus, is out of the layout and does not take clicks', () => {
    const caption = block('.toggle .caption');
    expect(caption).toMatch(/position: absolute/);
    expect(caption).toMatch(/pointer-events: none/);
    expect(caption).toMatch(/font-style: italic/);
    expect(caption).not.toMatch(/font-family: var\(--font-mono\)/);
    expect(css).toContain('.toggle:hover .caption, .toggle:focus-visible .caption { opacity: 1;');
  });

  it('U3.1: on the title the two toggles are in the top right corner and not among the menu words', () => {
    expect(block('.corner')).toMatch(/position: absolute; top: var\(--s3\); right:/);
  });
});

describe('ui-craft: the title menu', () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };
  const mount = (cleared: string[] = []) => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app')!;
    const routes: unknown[] = [];
    const { services } = testServices();
    for (const id of cleared) services.progress.markCleared(id);
    const screen = mountTitle(root, services, (r) => routes.push(r), { screen: 'title' });
    return { root, routes, screen };
  };
  const items = (root: HTMLElement): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('.menu button.menu-item')].filter((b) => !b.hidden);

  it('U2.1: the menu is Begin and The nights on a first visit, with Continue between them once a night is cleared; each is a button', () => {
    const first = mount();
    expect(items(first.root).map((b) => b.textContent)).toEqual(['Begin', 'The nights']);
    first.screen.destroy();
    const later = mount(['prologue']);
    expect(items(later.root).map((b) => b.textContent)).toEqual(['Begin', 'Continue', 'The nights']);
    expect(later.root.querySelector('nav[aria-label="Menu"]')).not.toBeNull();
    later.screen.destroy();
  });

  it('U2.1: a menu word has no border, no background and no box shadow', () => {
    const word = rule('.menu-item');
    expect(word).toMatch(/background: none; border: 0/);
    expect(word).not.toMatch(/box-shadow/);
    expect(rule('.menu-item.primary')).not.toMatch(/border|background|box-shadow: [^t]/);
  });

  it('U2.2: Begin is the largest and brightest word, and the others are one step smaller and dimmer', () => {
    const size = (r: string): string => /font-size: clamp\((\d+)px/.exec(r)![1]!;
    expect(Number(size(rule('.menu-item.primary')))).toBeGreaterThan(Number(size(rule('.menu-item'))));
    expect(rule('.menu-item.primary')).toContain('color: #f7ecd0');
    expect(rule('.menu-item')).toContain('color: #d3c4a0');
    expect(rule('.menu-item.primary')).toMatch(/text-shadow:[^;]*rgba\(242, 165, 65/);
  });

  it('U2.3: a flame shows beside the word under the pointer or the focus, flickers, and stands still under reduced motion', () => {
    expect(css).toContain('.menu-item:hover::before, .menu-item:focus-visible::before { opacity: 1; animation: menu-flicker');
    expect(rule('.menu-item::before')).toMatch(/opacity: 0/);
    expect(rule('.menu-item::before')).toMatch(/data:image\/svg\+xml/);
    const calm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).toContain('.menu-item:hover::before, .menu-item:focus-visible::before { animation: none; }');
    expect(css).toContain('.menu-item:hover, .menu-item:focus-visible { color: var(--amber); }');
  });

  it('U2.4: Begin and The nights open the level select with a toll, Continue goes to the first night not cleared', () => {
    const a = mount();
    items(a.root)[0]!.click();
    items(a.root)[1]!.click();
    expect(a.routes).toEqual([{ screen: 'nights' }, { screen: 'nights' }]);
    a.screen.destroy();
    const b = mount(['prologue']);
    b.root.querySelector<HTMLButtonElement>('#continue')!.click();
    expect(b.routes).toEqual([{ screen: 'night', id: 'night1' }]);
    b.screen.destroy();
  });

  it('U2.4: the menu words come in reading order, so the keyboard reaches Begin first', () => {
    const { root, screen } = mount(['prologue']);
    const all = [...root.querySelectorAll('button')].map((b) => b.className.split(' ')[0]);
    expect(all.slice(0, 3)).toEqual(['menu-item', 'menu-item', 'menu-item']);
    expect(all.slice(3)).toEqual(['toggle', 'toggle']);
    screen.destroy();
  });

  it('U2.5: the title has no eyebrow label, and the credit is a small italic line at the lower left', () => {
    const { root, screen } = mount();
    expect(root.querySelector('.kicker')).toBeNull();
    expect(root.querySelector('.credit')!.textContent).toBe('A Haunt Kit game');
    expect(rule('.credit')).toMatch(/font-style: italic/);
    expect(rule('.credit')).toMatch(/bottom: var\(--s3\)/);
    expect(rule('.credit')).not.toMatch(/uppercase|letter-spacing|font-mono/);
    screen.destroy();
  });

  it('U2.6: the tagline and the blurb are balanced, so that no line holds one word', () => {
    expect(rule('.tagline')).toContain('text-wrap: balance');
    expect(rule('.blurb')).toContain('text-wrap: balance');
    expect(rule('.title h1')).toContain('text-wrap: balance');
  });
});

describe('ui-craft: ink buttons, the bar, the dock and the replay bar', () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };
  const play = (id = 'night1') => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app')!;
    const { services } = testServices();
    const screen = mountPlay(root, services, () => {}, { screen: 'night', id });
    return { root, screen };
  };

  it('U5.1: Clear board, Back to planning, Show tutorial, Ask the ghost and the back link are ink buttons, and the back links of the other screens too', () => {
    const { root, screen } = play();
    for (const selector of ['#clear', '#back-to-plan', '#coach-toggle', '#ask', 'a.back']) {
      expect(root.querySelector(selector)!.classList.contains('ink'), selector).toBe(true);
      expect(root.querySelector(selector)!.classList.contains('btn'), selector).toBe(false);
    }
    expect(root.querySelector('#ring')!.classList.contains('primary')).toBe(true);
    screen.destroy();
    for (const [mount, screenId] of [[mountLevels, 'nights'], [mountEnding, 'ending']] as const) {
      document.body.innerHTML = '<div id="app"></div>';
      const host = document.getElementById('app')!;
      const { services } = testServices();
      services.progress.markCleared('night4');
      mount(host, services, () => {}, { screen: screenId } as never);
      expect(host.querySelector('a.back')!.className, screenId).toBe('ink back');
    }
  });

  it('U5.2: the replay controls lose the plate and the border, and grow the same underline as an ink button', () => {
    const buttons = rule('.dock .hk-replay button');
    expect(buttons).toMatch(/border: 0/);
    expect(buttons).toMatch(/box-shadow: none/);
    expect(buttons).toMatch(/background-color: transparent/);
    expect(css).toContain('.dock .hk-replay button:hover:not(:disabled), .dock .hk-replay button:focus-visible { background-size: calc(100% - 12px) 1px');
  });

  it('U5.6: Replay and Pause is an ink word with an amber underline, and the scrubber is a 2 px line with an amber thumb', () => {
    expect(rule('.dock .hk-replay .hk-play')).toMatch(/background-image: linear-gradient\(var\(--amber\), var\(--amber\)\); background-size: calc\(100% - 12px\) 2px/);
    expect(css).toMatch(/\.dock \.hk-scrub::-webkit-slider-runnable-track \{ height: 2px/);
    expect(css).toMatch(/\.dock \.hk-scrub::-webkit-slider-thumb \{[^}]*background: var\(--amber\)/);
  });

  it('U5.3: pressing a wax or brass button moves it down 1 px', () => {
    expect(css).toMatch(/\.btn:active:not\(:disabled\) \{ transform: translateY\(1px\)/);
    expect(css).toMatch(/\.btn\.ring-seal:active:not\(:disabled\) \.seal-wax \{ transform: scale\(\.94\)/);
  });

  it('U1.5: a spec page is titled by the name of its character, with her spec or its spec beside it', () => {
    const { root, screen } = play('night1');
    const heads = [...root.querySelectorAll('.hk-head')].map((h) => [h.querySelector('.hk-title')!.textContent, h.querySelector('.hk-badge')!.textContent]);
    expect(heads).toEqual([['The girl', 'her spec'], ['Wisp I', 'its spec'], ['Wisp II', 'its spec']]);
    expect(rule('.play .hk-badge')).toMatch(/margin-left: 0/);
    screen.destroy();
  });

  it('U9.3: the play screen sets the kit variables, so the page badge, the slots, the notes and the replay bar are serif and not uppercase', () => {
    const play = css.split('\n').find((l) => l.startsWith('.play { --hk-label-font'))!;
    expect(play).toBeDefined();
    for (const name of ['label-font', 'label-case', 'label-track', 'label-size', 'label-style', 'note-font', 'ui-font']) expect(play, name).toContain(`--hk-${name}:`);
    expect(play).toContain('--hk-label-case: none');
    expect(play).toContain('--hk-label-style: italic');
    expect(read('apps/scare-cue/src/styles.css')).not.toContain('--hk-label-');
  });

  it('U6.4: the one-sentence lesson is one italic line with no left border', () => {
    const lesson = rule('.lesson');
    expect(lesson).toMatch(/font-style: italic/);
    expect(lesson).not.toMatch(/border/);
  });

  it('U1.1: the heading concept and the clock are serif italic, and the clock state keeps its sentence with the figures in mono', () => {
    expect(rule('.bar .concept')).toMatch(/font-style: italic/);
    expect(rule('.bar .concept')).not.toMatch(/uppercase|font-mono|letter-spacing/);
    expect(rule('.clock')).not.toMatch(/font-mono|uppercase/);
    const { root, screen } = play();
    root.querySelector<HTMLButtonElement>('#ring')!.click();
    const state = root.querySelector('.clock-state')!;
    expect(state.textContent).toMatch(/^Bell \d+ of 12$/);
    expect(state.querySelectorAll('.num').length).toBe(2);
    expect(root.querySelector('.clock-label')!.textContent).toBe('Bell');
    screen.destroy();
  });
});
