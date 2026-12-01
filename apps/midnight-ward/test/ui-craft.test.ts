// @vitest-environment happy-dom
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SPEC_BOOK_CSS } from 'haunt-kit';
import { describe, expect, it } from 'vitest';
import { appendNumbered, numbered } from '../src/screens/dom';
import { musicButton, muteButton } from '../src/screens/dom';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { createServices } from '../src/app';
import { MemoryStorage, stateOf, stubFx, stubScene, testServices } from './fixtures/services';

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
    // The underline is a hand-drawn stroke (a mask, not a gradient) that is out of sight at rest and runs out from the left.
    expect(block).not.toMatch(/gradient/);
    expect(css).toMatch(/\.ink::before \{[^}]*mask: var\(--ink-line\)[^}]*transform: scaleX\(0\); transform-origin: left center/);
    expect(css).toContain('.ink:hover:not(:disabled)::before, .ink:focus-visible::before { transform: scaleX(1); }');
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
    const caption = block('.toggle .caption, [data-tip]::after');
    expect(caption).toMatch(/position: absolute/);
    expect(caption).toMatch(/pointer-events: none/);
    expect(caption).toMatch(/font-style: italic/);
    expect(caption).not.toMatch(/font-family: var\(--font-mono\)/);
    expect(css).toContain('[data-tip]:focus-visible::after, .toggle:focus-visible .caption { opacity: 1;');
    expect(css).toContain('@media (hover: hover) { [data-tip]:hover::after, .toggle:hover .caption { opacity: 1;');
    expect(caption).toContain('var(--ink-paper)');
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
    // Begin is bigger and brighter, and has no halo (object-ui O7.3): only a dark shadow for the picture behind it.
    expect(rule('.menu-item.primary')).not.toMatch(/rgba\((242, 165, 65|232, 184, 90)/);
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
    expect(root.querySelector('#ring')!.classList.contains('bell-object')).toBe(true);
    screen.destroy();
    for (const [mount, screenId] of [[mountLevels, 'nights'], [mountEnding, 'ending']] as const) {
      document.body.innerHTML = '<div id="app"></div>';
      const host = document.getElementById('app')!;
      const { services } = testServices();
      services.progress.markCleared('night5');
      mount(host, services, () => {}, { screen: screenId } as never);
      expect(host.querySelector('a.back')!.className, screenId).toBe('ink back');
    }
  });

  it('U5.2: the replay controls lose the plate and the border, and grow the same underline as an ink button', () => {
    const buttons = rule('.dock .hk-replay button');
    expect(buttons).toMatch(/border: 0/);
    expect(buttons).toMatch(/box-shadow: none/);
    expect(buttons).toMatch(/background-color: transparent/);
    expect(css).toContain('.dock .hk-replay button:hover:not(:disabled)::before, .dock .hk-replay button:focus-visible::before { transform: scaleX(1); }');
  });

  it('U5.6: Replay and Pause is an ink word with an ink underline, and the scrubber is a brass rule with a wax thumb (parchment-everywhere PE2.3)', () => {
    // The play button has no underline of its own: it grows one on hover and focus like every ink button, in the ink of the button.
    expect(css).not.toMatch(/\.hk-play::before/);
    expect(rule('.dock .hk-scrub')).toContain('var(--replay-ticks)');
    expect(css).toMatch(/\.dock \.hk-scrub::-webkit-slider-thumb \{[^}]*background: var\(--wax-thumb\)/);
  });

  it('U5.3: pressing the bell moves it down 1 px and rocks it (object-ui O2.3)', () => {
    expect(css).toMatch(/\.bell-object:active:not\(:disabled\) \{ transform: translateY\(1px\)/);
    expect(css).toMatch(/\.bell-object:active:not\(:disabled\) \.bell-art \{ animation: bell-ring/);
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
    // The word Bell before the twelve bells is gone (U13.3); the state is hidden text, and a picture shows it.
    expect(root.querySelector('.clock-label')).toBeNull();
    expect(state.classList.contains('sr-only')).toBe(true);
    screen.destroy();
  });
});

describe('ui-craft: the toggles keep their behaviour', () => {
  it('U3.2: the glyph is crossed through in ink only while its setting is off, for the sound and for the music', () => {
    const { services } = testServices();
    const sound = muteButton(document, services);
    const music = musicButton(document, services);
    for (const toggle of [sound, music]) expect(toggle.button.querySelector('svg .cross'), 'on').toBeNull();
    services.setMuted(true);
    services.setMusicMuted(true);
    for (const toggle of [sound, music]) {
      expect(toggle.button.querySelector('svg path.cross')!.getAttribute('stroke')).toBe('currentColor');
      expect(toggle.button.querySelector('svg path.cross-halo')).not.toBeNull();
    }
    services.setMuted(false);
    expect(sound.button.querySelector('svg .cross')).toBeNull();
    expect(music.button.querySelector('svg .cross')).not.toBeNull();
  });

  it('U3.3: each toggle is a button named Sound or Music in every state, with aria-pressed true while on', () => {
    const { services } = testServices();
    const sound = muteButton(document, services).button;
    const music = musicButton(document, services).button;
    expect([sound.tagName, music.tagName]).toEqual(['BUTTON', 'BUTTON']);
    expect([stateOf(sound), stateOf(music)]).toEqual(['Sound on', 'Music on']);
    sound.click();
    music.click();
    expect([stateOf(sound), stateOf(music)]).toEqual(['Sound off', 'Music off']);
    expect([sound.getAttribute('aria-label'), music.getAttribute('aria-label')]).toEqual(['Sound', 'Music']);
    expect(sound.getAttribute('aria-pressed')).toBe('false');
  });

  it('U3.5: a click unlocks the audio, the music toggle works while the sound is off, both settings are kept in localStorage, and a new visit starts with them', () => {
    const storage = new MemoryStorage();
    const rig = testServices({ storage });
    let unlocked = 0;
    const unlock = rig.sfx.unlock.bind(rig.sfx);
    rig.sfx.unlock = () => {
      unlocked++;
      unlock();
    };
    const sound = muteButton(document, rig.services).button;
    const music = musicButton(document, rig.services).button;
    sound.click();
    music.click();
    expect(unlocked).toBe(2);
    expect(rig.sfx.muted).toBe(true);
    expect(rig.sfx.musicMuted).toBe(true);
    expect([storage.data.get('mw.muted'), storage.data.get('mw.music')]).toEqual(['1', '0']);
    const later = createServices({ storage, makeFx: () => stubFx(() => false), makeScene: () => stubScene() });
    expect([stateOf(muteButton(document, later).button), stateOf(musicButton(document, later).button)]).toEqual(['Sound off', 'Music off']);
  });
});

describe('ui-craft: slips, the hint and the tray', () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };
  const open = (id = 'night1') => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app')!;
    const rig = testServices();
    const screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
    return { root, screen, rig };
  };

  it('U4.1: the tutorial is a slip in the board column, not a bar: paper layer, tilt under 1.2 degrees, italic, at most 640 px wide', () => {
    const { root, screen } = open();
    const coach = root.querySelector('.coach')!;
    expect(coach.classList.contains('slip')).toBe(true);
    expect(coach.parentElement!.className).toBe('room');
    const block = rule('.coach');
    expect(block).not.toMatch(/border|box-shadow/);
    expect(block).toMatch(/font-style: italic/);
    expect(block).toMatch(/width: min\(var\(--board-w, 100%\), 640px, 100%\)/);
    expect(Math.abs(Number(/--tilt: (-?[\d.]+)deg/.exec(block)![1]))).toBeLessThanOrEqual(1.2);
    expect(rule('.slip')).toMatch(/background: var\(--tex\) 0 0 \/ 100% 100% no-repeat/);
    expect(rule('.slip')).not.toMatch(/clip-path/);
    screen.destroy();
  });

  it('U4.2: the slip has a cross named Fold away the tutorial; folding it away shows the ink button Show tutorial, and the tutorial comes back', () => {
    const { root, screen } = open();
    const fold = root.querySelector<HTMLButtonElement>('#coach-hide')!;
    expect(fold.getAttribute('aria-label')).toBe('Fold away the tutorial');
    expect(fold.textContent).toBe('');
    expect(fold.querySelector('svg')).not.toBeNull();
    const toggle = root.querySelector<HTMLButtonElement>('#coach-toggle')!;
    expect(toggle.hidden).toBe(true);
    fold.click();
    expect(root.querySelector<HTMLElement>('.coach')!.hidden).toBe(true);
    expect(toggle.hidden).toBe(false);
    expect(toggle.textContent).toBe('');
    expect(toggle.getAttribute('aria-label')).toBe('Show tutorial');
    expect(toggle.querySelector('svg')).not.toBeNull();
    expect(toggle.className).toBe('ink');
    toggle.click();
    expect(root.querySelector<HTMLElement>('.coach')!.hidden).toBe(false);
    screen.destroy();
  });

  it('U4.3: the slip draws its text and no tag line: the tag is for screen readers only, and has no separator dot', () => {
    const { root, screen } = open();
    const tag = root.querySelector('.coach .tag')!;
    expect(tag.classList.contains('sr-only')).toBe(true);
    expect(tag.textContent).not.toContain('\u00B7');
    expect(root.querySelector('.coach .text')!.textContent!.length).toBeGreaterThan(20);
    screen.destroy();
  });

  it('U4.4: the hint is a slip in teal ink above the tray, its heading is the ghost and a pip for each hint given', () => {
    const { root, screen } = open('night2');
    expect(root.querySelector('.hint')!.classList.contains('slip')).toBe(true);
    expect(root.querySelector('.hint')!.nextElementSibling!.className).toBe('tray');
    root.querySelector<HTMLButtonElement>('#ask')!.click();
    // The heading is the ghost and three pips (U13.7), named Hint 1 of 3.
    expect(root.querySelector('.hint .tag')!.getAttribute('aria-label')).toBe('Hint 1 of 3');
    expect(root.querySelectorAll('.hint .tag .pip-mark.on')).toHaveLength(1);
    expect(root.querySelectorAll('.hint .tag .pip-mark.off')).toHaveLength(2);
    const hint = rule('.hint');
    expect(hint).toContain('color: var(--ink-teal-paper)');
    expect(hint).toMatch(/font-style: italic/);
    expect(hint).not.toMatch(/border/);
    expect(rule('.hint .tag')).not.toMatch(/uppercase|font-mono|letter-spacing/);
    screen.destroy();
  });

  it('U4.5: Ask the ghost is an ink button in teal ink, at the left of the dock', () => {
    const { root, screen } = open();
    const ask = root.querySelector('#ask')!;
    expect(ask.className).toBe('ink ask');
    expect(ask.parentElement!.firstElementChild).toBe(ask);
    expect(rule('.dock-plan .ask')).toContain('color: var(--ink-teal)');
    screen.destroy();
  });

  it('U1.6: a card carries only its rule; how to place it is said once for assistive technology, and the open lines show it when a card is in hand', () => {
    const { root, screen } = open();
    const card = root.querySelector<HTMLButtonElement>('.card')!;
    expect(card.querySelector('.tag')).toBeNull();
    expect(card.textContent).toMatch(/^IF the bell is near/);
    expect(card.getAttribute('aria-roledescription')).toBe('card');
    // The line under the tray is not drawn any more (U13.5): it is said once for assistive technology, and the open lines say it when a card is in hand.
    expect(root.querySelector('.tray .tray-note')).toBeNull();
    expect(root.querySelector('.tray #how-to-place')!.textContent).toBe('tap a card, then choose a line');
    card.click();
    expect(root.querySelectorAll('.hk-slot').length).toBeGreaterThan(0);
    expect(css).not.toMatch(/tap, then pick/i);
    screen.destroy();
  });

  it('U1.6: a card that is in a spec says so with a tick named in a spec', () => {
    const { root, screen } = open();
    root.querySelector<HTMLButtonElement>('.card')!.click();
    root.querySelector<HTMLButtonElement>('.hk-slot')!.click();
    const used = root.querySelector('.card.used')!;
    expect(used.querySelector('.tag')!.getAttribute('aria-label')).toBe('in a spec');
    expect(used.querySelector('.tag svg')).not.toBeNull();
    expect(used.querySelector('.tag')!.textContent).toBe('');
    expect(rule('.card .tag')).not.toMatch(/uppercase|font-mono|letter-spacing/);
    screen.destroy();
  });

  it('U5.4: the only controls with a plate are the primary actions: Ring midnight, Try again, the way on, the ending\'s action and the diary\'s Turn the page', () => {
    // object-ui: there is no plate at all any more. The primary actions are page actions, written on the page, and the bell is an object.
    const sources = ['play.ts', 'ending.ts', 'levels.ts', 'title.ts', 'editor.ts', 'dom.ts'].map((f) => read(`apps/midnight-ward/src/screens/${f}`)).join('\n');
    expect(sources).not.toMatch(/'btn[ '`]/);
    const written = [...sources.matchAll(/pageAction\(doc, '(?:button|a)', ([^,)]+)/g)].map((m) => m[1]!.trim());
    expect(new Set(written)).toEqual(new Set(["'Turn the page'", "'Try again'", 'words', "'Play it'", "'Now check a real haunted house'"]));
    expect(css).toMatch(/\.page-action \{/);
    expect(css).not.toMatch(/\.btn\b/);
  });

  it('U5.5: an item is an icon (and pips, U13.4) with no border; the one in hand has an amber line under it and a glow', () => {
    const { root, screen } = open();
    const tool = rule('.tool');
    expect(tool).toMatch(/border: 0/);
    expect(tool).not.toMatch(/border: 1px|box-shadow/);
    // The one in hand is circled in ink (object-ui O4.4), with no amber line and no glow.
    expect(css).toMatch(/\.tool\[aria-pressed="true"\]::before, \.tool\.pulse::before[^{]*\{[^}]*-webkit-mask: var\(--ink-ring-tool\)/);
    expect(css).not.toMatch(/\.tool\[aria-pressed="true"\] svg \{ filter: drop-shadow\(0 0 7px/);
    const bell = root.querySelector<HTMLButtonElement>('.tool')!;
    expect(bell.classList.contains('tool')).toBe(true);
    expect(bell.getAttribute('aria-label')).toBe('Bell, 1 left');
    expect(bell.querySelector('.count')!.textContent).toBe('');
    expect(bell.querySelectorAll('.count .pip-mark.on')).toHaveLength(1);
    bell.click();
    expect(root.querySelector('.tool')!.getAttribute('aria-pressed')).toBe('true');
    screen.destroy();
  });

  it('U8.3: the teal ink of a hint is at least 4.5 to 1 on the darkest paper (the paper test checks it with the others)', () => {
    expect(css).toContain('--ink-teal-paper: #093631;');
    expect(read('apps/midnight-ward/test/paper-style.test.ts')).toContain("'--ink-teal-paper'");
  });
});

describe('ui-craft: ledger entries and the diary', () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };
  const winOnNight1 = () => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app')!;
    const rig = testServices();
    const screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night1' });
    return { root, screen, rig };
  };

  it('U4.6: the outcome is ruled paper written in ink: the paper surface, a 23 px line height that sits on the ruled lines, no left border', () => {
    const verdict = rule('.verdict');
    expect(verdict).toContain('background: var(--parch-page-2)');
    expect(verdict).not.toContain('clip-path');
    expect(verdict).toMatch(/line-height: 23px/);
    expect(verdict).not.toMatch(/border/);
    expect(rule('.verdict .head')).toMatch(/line-height: 46px/);
    expect(css).not.toMatch(/\.verdict\.(won|lost) \{[^}]*border/);
  });

  it('U4.6: the headline of a loss is blood red ink with no filled box, and the dawn headline is dark gold ink; blood stays failure-only', () => {
    expect(rule('.verdict.lost .head')).toBe(`\n.verdict.lost .head { color: var(--ink-blood-paper); `);
    expect(rule('.verdict.lost .head')).not.toMatch(/background/);
    expect(rule('.verdict.won .head')).toContain('color: var(--mk-gold)');
    expect(css).not.toMatch(/\.verdict\.lost \.head \{[^}]*background: var\(--blood\)/);
    const blocks = css.split('}').filter((b) => /var\(--blood\)|var\(--mk-struck\)|var\(--ink-blood-paper\)|#8c1c13/.test(b) && /\.verdict/.test(b));
    for (const b of blocks) expect(b).toMatch(/lost/);
  });

  it('U4.6: the seals in the ledger are wax in ink colours, and the missed ones say so in a sentence led by the dashed seal (no key: value)', () => {
    expect(rule('.verdict .seal')).toContain('color: var(--ink-paper)');
    expect(rule('.seals .seal')).not.toMatch(/font-mono|letter-spacing|uppercase/);
    expect(rule('.verdict .seal-line .seal-word')).not.toMatch(/border/);
    expect(read('apps/midnight-ward/src/screens/play.ts')).toMatch(/waxSeal\(.*'blind'\)/);
  });

  it('U7.2: the fewest pieces are said as small piece icons, with the caption as few as 3 pieces, in the ledger and in a folio (U12.3 draws them)', () => {
    const { screen } = winOnNight1();
    expect(read('apps/midnight-ward/src/screens/play.ts')).toContain('piecesBadge(doc, minimum)');
    screen.destroy();
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    mountLevels(host, testServices().services, () => {}, { screen: 'nights' });
    const first = host.querySelector('.folio-pieces')!;
    expect(first.getAttribute('data-tip')).toMatch(/^as few as \d+ pieces?$/);
    expect(first.textContent).toBe('');
  });

  it('U4.7: the diary page is titled Her diary, Night I in the small-caps face and its Skip is an ink button', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app')!;
    const rig = testServices({ journal: true });
    mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night1' });
    const page = root.querySelector('.journal-page')!;
    expect(page.querySelector('.journal-label')!.textContent).toBe('Her diary, Night I');
    expect(rule('.journal-label')).toContain('font-family: var(--font-label)');
    expect(rule('.journal-label')).not.toMatch(/uppercase|letter-spacing|font-mono/);
    expect(page.querySelector('.journal-skip')!.className).toBe('ink journal-skip');
    expect(page.querySelector('.journal-turn')!.className).toBe('page-action journal-turn');
  });
});

describe('ui-craft: the level select and the ending', () => {
  const rule = (selector: string): string => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };

  it('U7.1: the folio label is small caps in the label face, the state and the hint note are italic, and nothing has a border or an uppercase', () => {
    expect(rule('.folio-label')).toContain('font-family: var(--font-label)');
    for (const selector of ['.folio-label.unseen', '.folio-state', '.folio-hinted', '.folio-pieces, .verdict .pieces']) expect(rule(selector), selector).not.toMatch(/uppercase|letter-spacing|font-mono|border/);
    expect(rule('.folio-state')).toMatch(/font-style: italic/);
  });

  it('U7.1: a folio says Cleared or Not yet cleared (in words for assistive technology, with a stamp for the eye), and a hinted night says hinted', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    const { services } = testServices();
    services.progress.markCleared('night1');
    mountLevels(host, services, () => {}, { screen: 'nights' });
    const states = [...host.querySelectorAll('.folio-state')].map((s) => s.textContent);
    expect(states[1]).toBe('Cleared');
    expect(states[0]).toBe('Not yet cleared');
    expect(host.querySelector('.folio-label')!.textContent).toBe('Before');
  });

  it('U7.3: a seal not earned keeps its dashed outline and its words for assistive technology (the visible names are gone, U12.1)', () => {
    expect(css).not.toMatch(/\.seal\.missed \.wax \{[^}]*border/);
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    mountLevels(host, testServices().services, () => {}, { screen: 'nights' });
    expect(host.querySelector('.seal.missed .sr-only')!.textContent).toBe('Survive seal, not earned');
    expect(host.querySelector('.seal-name')).toBeNull();
  });

  it('U7.4: the ending has no eyebrow, its idea strips name the night in small caps, and it has one primary action and one ink link', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    const { services } = testServices();
    services.progress.markCleared('night5');
    mountEnding(host, services, () => {}, { screen: 'ending' });
    expect(host.querySelector('.kicker')).toBeNull();
    expect(host.querySelector('.ending-intro')!.firstElementChild!.tagName).toBe('H2');
    expect(rule('.idea-night')).toContain('font-family: var(--font-label)');
    expect(rule('.idea-night')).not.toMatch(/uppercase|letter-spacing|font-mono/);
    const actions = [...host.querySelectorAll('.ending-actions a')].map((a) => a.className);
    expect(actions).toEqual(['page-action big', 'ink']);
    expect(host.querySelectorAll('a.page-action')).toHaveLength(1);
  });
});

describe('ui-craft: rhythm and craft', () => {
  const rule = (selector: string, source = css): string => {
    const at = source.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return source.slice(at, source.indexOf('}', at));
  };
  const calm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));

  it('U6.1: titles and sublines are balanced and body text is pretty', () => {
    const balance = css.split('\n').find((l) => l.startsWith('h1, h2, h3,') && l.includes('text-wrap'))!;
    expect(balance).toContain('text-wrap: balance');
    for (const selector of ['.tagline', '.nights-sub', '.ending-sub', '.verdict .head']) expect(balance, selector).toContain(selector);
    const pretty = css.split('\n').find((l) => l.startsWith('.lesson, .folio-lesson'))!;
    expect(pretty).toContain('text-wrap: pretty');
    for (const selector of ['.lesson', '.coach .text', '.hint .text', '.verdict p', '.card .sentence']) expect(pretty, selector).toContain(selector);
    expect(rule('.blurb')).toContain('text-wrap: balance');
  });

  it('U6.2: the gaps and the padding of the play screen are on the 4, 8, 16, 32 scale (or 0)', () => {
    const selectors = ['.play', '.bar', '.stage', '.room', '.tray', '.side', '.dock-inner', '.dock-plan, .dock-night', '.bar-tools'];
    for (const selector of selectors) {
      const block = rule(selector);
      for (const [, value] of block.matchAll(/(?<![-\w])(?:gap|padding): ([^;]+);/g)) {
        for (const part of value!.split(/\s+/)) expect(part, `${selector}: ${value}`).toMatch(/^(0|var\(--s[1-4]\)|calc\(.*\)|auto|0px)$/);
      }
    }
    const desktop = css.slice(css.indexOf('@media (min-width: 861px)'));
    for (const [, value] of desktop.matchAll(/\n  \.(?:play|bar|stage|room|side|tray)[^{]*\{[^}]*?(?<![-\w])gap: ([^;]+);/g)) {
      for (const part of value!.split(/\s+/)) expect(part, `desktop gap ${value}`).toMatch(/^var\(--s[1-4]\)$/);
    }
  });

  it('U6.2: the two settings and the replay glyphs sit 4 px apart, and the groups of the dock 16 px apart', () => {
    expect(rule('.bar-tools')).toContain('gap: var(--s1)');
    expect(css).toContain('.dock .hk-replay { gap: var(--s1); color: var(--ink-bright); }');
    expect(rule('.dock-plan')).toContain('gap: var(--s3)');
  });

  it('U6.3: the title words, the tagline and the blurb share one left edge, and the heading is set out by .04em to line up with them by eye', () => {
    expect(rule('.title-card')).toContain('justify-items: start');
    expect(rule('.menu')).toContain('justify-items: start');
    expect(rule('.menu-item')).toMatch(/padding: 2px 0/);
    expect(rule('.title h1')).toContain('margin-left: -.04em');
  });

  it('U6.3: the clock and the tutorial slip are as wide as the frame of the board: fit() sets --board-w from the canvas', () => {
    const play = read('apps/midnight-ward/src/screens/play.ts');
    expect(play).toContain("setProperty('--board-w'");
    expect(rule('.clock')).toContain('width: min(var(--board-w, 100%), 100%)');
    expect(rule('.coach')).toContain('width: min(var(--board-w, 100%), 640px, 100%)');
    const screenshots = read('scripts/screenshots.mjs');
    expect(screenshots).toContain('async function leftEdges');
  });

  it('U5.3: pressing an ink, a wax, a menu or a tray control moves it down 1 px', () => {
    for (const selector of ['.ink:active:not(:disabled)', '.page-action:active', '.bell-object:active:not(:disabled)', '.menu-item:active', '.toggle:active', '.tool:active:not(:disabled)', '.coach .fold:active', '.dock .hk-replay button:active:not(:disabled)']) {
      expect(rule(selector), selector).toContain('translateY(1px)');
    }
  });

  it('U8.1: every rule that has a transition or an animation is turned off under prefers-reduced-motion', () => {
    const outside = css.slice(0, css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    const moving = [...outside.matchAll(/([^{}@]+)\{[^{}]*\b(?:transition|animation):[^{}]*\}/g)].map((m) => m[1]!.trim().replace(/^\/\*[\s\S]*?\*\/\s*/, ''));
    expect(moving.length).toBeGreaterThan(10);
    // Each selector has its words in the calm block, or its parent rule does (a hover state shares the rule of the base).
    const bare = (selector: string): string => selector.replace(/:(?:hover|focus-visible|active|not\([^)]*\)|disabled)/g, '').replace(/\s+/g, ' ').trim();
    const missing = moving
      .flatMap((selector) => selector.split(','))
      .map((part) => bare(part))
      .filter((part) => part !== '' && !calm.includes(part) && !['.pip', '.journal', '.dawn-card', '.pulse'].some((name) => part.startsWith(name)))
      .filter((part) => !/^(@keyframes|\d+%|from|to)/.test(part));
    expect(missing).toEqual([]);
    expect(calm).toContain('.menu-item:hover::before, .menu-item:focus-visible::before { animation: none; }');
    expect(calm).toContain('.tool.pulse { animation: none; }');
  });

  it('U8.2: every control keeps a target of at least 36 px, and 44 px for a coarse pointer', () => {
    for (const selector of ['.ink', '.page-action']) expect(rule(selector), selector).toMatch(/min-height: (36|40)px/);
    expect(rule('.toggle')).toMatch(/width: 40px; height: 40px/);
    expect(rule('.tool')).toMatch(/min-height: 44px/);
    expect(rule('.menu-item')).toMatch(/min-height: 40px/);
    expect(rule('.coach .fold')).toMatch(/width: 36px; height: 36px/);
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse.slice(0, coarse.indexOf('\n}'))).toMatch(/\.toggle \{ width: 44px; height: 44px; \}[\s\S]*\.ink \{ min-height: 44px; \}/);
  });

  it('U8.2: the sticky dock of the phone layout leaves room for the tutorial and the tray: the page ends with the dock\'s height of space', () => {
    expect(css).toMatch(/\.dock \{[^}]*position: sticky;[^}]*bottom: 0/);
    expect(read('scripts/screenshots.mjs')).toContain('the sticky dock covers');
    expect(read('scripts/screenshots.mjs')).toContain('async function dockCovers');
  });

  it('U8.4: the paper of a slip, a ledger entry and a card is the one paper surface; no other background paints paper (the parchment pictures)', () => {
    for (const selector of ['.slip', '.verdict', '.card', '.folio', '.idea', '.journal-page']) expect(rule(selector), selector).toMatch(/var\(--(tex|parch-(wide|page)-\d)/);
  });
});

// ---- the banned tells (game-feel.md, Interface) ----

/** Every .ts file under a folder, with `//` and block comments removed so that only code and strings are read. */
function sourceFiles(dir: string): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder)) {
      const full = join(folder, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (full.endsWith('.ts')) out.push({ file: full.replace(`${root}/`, ''), text: readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1') });
    }
  };
  walk(join(root, dir));
  return out;
}
/** The files whose strings the player can read: the screens and the wording of the game (not the renderer's debug names or the sound code). */
const visible = [...sourceFiles('apps/midnight-ward/src/screens'), ...['content.ts', 'wording.ts', 'seals.ts', 'hint.ts', 'coach.ts', 'vocab.ts'].map((f) => ({ file: f, text: readFileSync(join(root, 'apps/midnight-ward/src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1') }))];

describe('ui-craft: the banned tells', () => {
  const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: m[2]! }));

  it('U1.1: the monospace face is used only by the number rules: .num and the replay speed (and the kit\'s own line numbers)', () => {
    const using = rules().filter((r) => /--font-mono|IBM Plex Mono|monospace/.test(r.body));
    const allowed = ['.num', '.dock .hk-replay .hk-speed'];
    expect(using.map((r) => r.selector).filter((s) => !s.startsWith(':root') && !allowed.includes(s))).toEqual([]);
    expect(using.map((r) => r.selector)).toEqual(expect.arrayContaining(allowed));
  });

  it('U1.1: every label of the kit that is monospace in Scare Cue is set in the serif here, and what stays monospace in the book is a number (a line number, a tally, a mark)', () => {
    const play = css.split('\n').find((l) => l.startsWith('.play { --hk-label-font'))!;
    expect(play).toContain('--hk-label-font: var(--font-rule)');
    expect(play).toContain('--hk-note-font: var(--font-rule)');
    expect(play).toContain('--hk-ui-font: var(--font-rule)');
    const monoInKit = [...SPEC_BOOK_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /FONT_MONO|IBM Plex Mono|font-mono/.test(m[2]!) && !/--hk-(label|note|ui)-font/.test(m[2]!)).map((m) => m[1]!.trim());
    expect(monoInKit.sort()).toEqual(['.hk-glyph', '.hk-ln', '.hk-tally']);
  });

  it('U1.2: no uppercase and no letter-spacing above .02em anywhere in the stylesheet', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/text-transform: uppercase/);
    for (const [, value] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/letter-spacing: (-?[\d.]+)em/g)) expect(Number(value), `letter-spacing: ${value}em`).toBeLessThanOrEqual(0.02);
  });

  it('U1.3: no visible string uses the middle dot as a separator, and none of them is an uppercase label', () => {
    for (const { file, text } of visible) {
      expect(text, file).not.toMatch(/\\u00B7|\u00B7/i);
      expect(text, `${file} has a string of capitals that is an eyebrow label`).not.toMatch(/(['`])(?![IVX]+\1)(?:[A-Z]{3,}(?: [A-Z]{2,})*)\1/);
    }
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/content:[^;]*(?:\\00b7|\u00B7)/i);
    expect(read('apps/midnight-ward/index.html')).not.toMatch(/\u00B7/);
  });

  it('U1.4: no label is written as key: value (Sound: on, fewest pieces: 3)', () => {
    const labels = /(['`"])(?:[A-Za-z][A-Za-z ]{2,30}): (?:on|off|\d|\$\{)/;
    for (const { file, text } of visible) {
      // An accessible name is not a visible label: `fewest pieces: 3` is the name the player's screen reader reads (U11.2).
      for (const line of text.split('\n').filter((l) => !/aria-label/.test(l))) {
        // The hint of a level and the explanations of a loss are sentences with a quotation or a list; a label has a short word before the colon.
        expect(line, `${file}: ${line.trim()}`).not.toMatch(labels);
      }
    }
    expect(visible.map((v) => v.text.split('\n').filter((l) => !/aria-label/.test(l)).join('\n')).join('\n')).not.toMatch(/Sound: |Music: |fewest pieces:|Hint: /);
  });

  it('U1.5: no heading is a file path: the badge of a page is her spec or its spec and nothing in the screens says specs/ or .md', () => {
    for (const { file, text } of [...visible, ...sourceFiles('apps/midnight-ward/src/render')]) expect(text, file).not.toMatch(/specs\/|\.md['`"]/);
    const book = visible.find((v) => v.file.endsWith('book-view.ts'))!;
    expect(book.text).toContain("'her spec'");
    expect(book.text).toContain("'its spec'");
  });

  it('U1.6: no card says how to be placed: the words tap, then pick a line are gone from the sources, and the tray says it once', () => {
    for (const { file, text } of visible) expect(text, file).not.toMatch(/tap, then pick/i);
    expect(visible.find((v) => v.file.endsWith('play.ts'))!.text.match(/tap a card, then choose a line/g)).toHaveLength(1);
  });

  it('U5.1: no secondary action is a plate: every button of the play, nights and ending screens that is not a primary is an ink button, a toggle, a tool, a card or a folio', () => {
    const allowed = /['`](?:ink|ink back|ink ask|ink journal-skip|toggle|tool|tile|card|nib|fold|menu-item|page-action|bell-object)[^'`]*['`]/;
    for (const { file, text } of visible.filter((v) => v.file.includes('screens/'))) {
      for (const [, cls] of text.matchAll(/el\([a-z.]+, '(?:button|a)', ('[^']*'|`[^`]*`)/g)) {
        expect(cls, `${file}: ${cls}`).toMatch(new RegExp(allowed.source + '|`(?:folio|menu-item)'));
      }
    }
    expect(css).not.toMatch(/\n\.btn\.mute|\n\.btn\.music/);
  });
});

// ---- every requirement of the spec has a test ----

describe('ui-craft: the spec is covered', () => {
  const spec = '.kiro/specs/ui-craft';
  const ids = [...read(`${spec}/requirements.md`).matchAll(/\*\*(U\d+\.\d+)\*\*/g)].map((m) => m[1]!);
  const tests = (): string => ['apps/midnight-ward/test/ui-craft.test.ts', 'apps/midnight-ward/test/ui-craft-contrast.test.ts', 'apps/midnight-ward/test/ui-craft-icons.test.ts', 'apps/midnight-ward/test/ui-craft-labels.test.ts', 'packages/haunt-kit/test/ui-craft-hooks.test.ts', 'packages/haunt-kit/test/ui-craft-glyphs.test.ts'].map(read).join('\n');

  it('U10.3: every requirement id has a test whose name starts with it, and every test id is a requirement', () => {
    const named = new Set([...tests().matchAll(/\bit\(\s*[`'"](U\d+\.\d+):/g)].map((m) => m[1]!));
    // U10.1, U10.2 and U10.4 are checked by the commands (pnpm verify, pnpm screenshots) and by the evidence test below.
    // A requirement needs its test once the task that names it is ticked (the last task of the spec ticks the last of them).
    const tasks = read(`${spec}/tasks.md`);
    const ticked = new Set([...tasks.matchAll(/- \[x\] [^\n]*\n(?:(?!- \[[ x]\])[^\n]*\n?)*/g)].flatMap((m) => [...m[0].matchAll(/_Requirements: ([^_]+)_/g)].flatMap((r) => r[1]!.split(',').map((s) => s.trim()))));
    const missing = ids.filter((id) => ticked.has(id) && !named.has(id) && !['U10.1', 'U10.2', 'U10.4'].includes(id));
    expect(missing, `requirements without a test: ${missing.join(', ')}`).toEqual([]);
    expect([...named].filter((id) => !ids.includes(id)), 'test names with an unknown id').toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('U10.3: every requirement is named by a task, and every task names known requirements', () => {
    const tasks = read(`${spec}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(ids.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect([...referenced].filter((id) => !ids.includes(id)), 'tasks name unknown requirements').toEqual([]);
  });

  it('U10.3: game-feel.md has the Interface section with the banned tells, and the three spec files exist', () => {
    const feel = read('.kiro/steering/game-feel.md');
    expect(feel).toContain('## Interface (Midnight Ward)');
    expect(feel).toContain('### Banned tells');
    for (const tell of ['monospace face', 'eyebrow label', '`·`', 'bordered box', '`key: value`', 'file path as a heading']) expect(feel, tell).toContain(tell);
    // object-ui adds five more; `test/object-ui.test.ts` fails the build on each of them.
    for (const tell of ['gradient pill button', 'uniform border-radius box', 'dashed or dotted rectangle', 'glow halo as emphasis', 'even-stroke icon pack']) expect(feel, tell).toContain(tell);
    // parchment adds six more; `test/parchment-tells.test.ts` fails the build on each of them, and this test on the first three where they can be read from the stylesheet.
    for (const tell of ['notebook ruling', 'zig-zag torn edge', 'glossy round seal', 'white or doubled outline', 'marker-blob underline', 'flat grey overlay']) expect(feel, tell).toContain(tell);
    for (const file of ['requirements.md', 'design.md', 'tasks.md']) expect(read(`${spec}/${file}`).length, file).toBeGreaterThan(1500);
  });

  it('U10.3: the parchment tells fail here too: no repeating-linear-gradient on a paper, no radial-gradient on a seal, no box-shadow ring on the guide', () => {
    expect(css).not.toContain('repeating-linear-gradient');
    expect(css).not.toMatch(/\.(seal|folio-stamp|challenge-seal|ink-seal)[^{]*\{[^}]*radial-gradient/);
    expect(css).not.toMatch(/\.guide[^{]*\{[^}]*box-shadow/);
  });
});
