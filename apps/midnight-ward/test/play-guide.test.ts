// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAY } from '../src/guide';
import { mountPlay } from '../src/screens/play';
import { arrowSide, placeArrow, routeArrow } from '../src/screens/spotlight';
import type { Screen } from '../src/app';
import { MemoryStorage, testServices } from './fixtures/services';
import type { StubScene, TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
let root: HTMLElement;
let rig: TestServices;
let screen: Screen | undefined;
let scene: StubScene;

/** Opens a level the way a new player finds it: nothing remembered, so the guide is on. */
function open(id: string, options: { storage?: MemoryStorage; guide?: boolean } = {}): void {
  screen?.destroy();
  rig = testServices({ storage: options.storage, guide: options.guide ?? true });
  root.replaceChildren();
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
  scene = rig.scenes.at(-1)!;
}

beforeEach(() => {
  vi.useFakeTimers();
  // happy-dom lays nothing out: every element is a 200 by 40 box at (50, 60), so that the guide has somewhere to aim.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ left: 50, top: 60, width: 200, height: 40, right: 250, bottom: 100, x: 50, y: 60, toJSON: () => ({}) }) as DOMRect,
  );
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  vi.restoreAllMocks();
  screen?.destroy();
  screen = undefined;
  vi.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
const layer = () => q('.guide');
const step = (): string => (layer().hidden ? '' : (layer().dataset.step ?? ''));
const text = (): string => q('.coach .text').textContent ?? '';
const tapTile = (x: number, y: number) => {
  scene.hitResult = { tile: { x, y }, item: null, actor: null };
  q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 10 }));
};
const marks = () => scene.calls.filter((c) => c[0] === 'setMarks').map((c) => c[1] as Record<string, unknown>);
const lastMark = (key: string) => marks().filter((m) => key in m).at(-1)![key];
const night = () => vi.advanceTimersByTime(60_000);

/** The player does what the spotlight says, one step at a time, and the list of steps is what was shown. */
function followToDawn(): string[] {
  const seen: string[] = [step()];
  q('.hk-spec[data-actor="wisp"]').click();
  seen.push(step());
  q<HTMLButtonElement>('#ring').click();
  seen.push(step());
  night();
  seen.push(step());
  q<HTMLButtonElement>('#retry').click();
  seen.push(step());
  q('[data-tool="salt"]').click();
  seen.push(step());
  tapTile(4, 3);
  seen.push(step());
  q<HTMLButtonElement>('#ring').click();
  night();
  seen.push(step());
  return seen;
}

describe('first-night: the guided Prologue', () => {
  it('F2.1: a new player is guided: seven steps in order, each with its sentence on the slip', () => {
    open('prologue');
    expect(text()).toBe('This is the wisp\u2019s spec. Every bell, it does this line.');
    const sentences: string[] = [text()];
    const seen = [step()];
    q('.hk-spec[data-actor="wisp"]').click();
    seen.push(step());
    sentences.push(text());
    q<HTMLButtonElement>('#ring').click();
    seen.push(step());
    sentences.push(text());
    night();
    seen.push(step());
    sentences.push(text());
    q<HTMLButtonElement>('#retry').click();
    seen.push(step());
    sentences.push(text());
    q('[data-tool="salt"]').click();
    seen.push(step());
    sentences.push(text());
    tapTile(4, 3);
    seen.push(step());
    sentences.push(text());
    q<HTMLButtonElement>('#ring').click();
    night();
    seen.push(step());
    sentences.push(text());
    expect(seen).toEqual(['spec', 'ring', 'watch', 'lost', 'salt', 'tile', 'again', 'dawn']);
    expect(sentences).toEqual([
      SAY.spec,
      SAY.ring,
      SAY.watch,
      SAY.lost,
      SAY.salt,
      SAY.tile,
      SAY.again,
      SAY.dawn,
    ]);
    expect(SAY.ring).toBe('Ring midnight with nothing placed, and watch.');
    expect(SAY.salt).toBe('Salt blocks a ghost. Tap the salt.');
    expect(SAY.tile).toBe('Now tap a chalked tile.');
    expect(SAY.again).toBe('Ring midnight again.');
  });

  it('F2.1: the Prologue is won by following the guide, and the screen says so', () => {
    open('prologue');
    followToDawn();
    expect(q('.verdict').classList.contains('won')).toBe(true);
    expect(q('.verdict .head').textContent).toContain('Dawn');
    expect(q('.seal-block')).not.toBeNull();
  });

  it('F2.1: each step lights the right thing and aims at it', () => {
    open('prologue');
    const aim = () => layer().querySelector<HTMLElement>('[data-guide-aim]')!;
    expect(layer().hidden).toBe(false);
    expect(aim().hidden).toBe(false);
    // spec: the page of the wisp can be reached by the keyboard
    expect(q('.hk-spec[data-actor="wisp"]').tabIndex).toBe(0);
    expect(q('.hk-spec[data-actor="girl"]').hasAttribute('tabindex')).toBe(false);
    q('.hk-spec[data-actor="wisp"]').click();
    expect(q('.hk-spec[data-actor="wisp"]').hasAttribute('tabindex')).toBe(false);
    q<HTMLButtonElement>('#ring').click();
    // watch: a note without a spotlight and no aim
    expect(layer().querySelector<HTMLElement>('.guide-dim')!.style.display).toBe('none');
    expect(aim().hidden).toBe(true);
    night();
    expect(step()).toBe('lost');
    // The loss points at the ledger and draws no veil: the pages under it recede instead (parchment PM6.2).
    expect(layer().querySelector<HTMLElement>('.guide-dim')!.style.display).toBe('none');
    q<HTMLButtonElement>('#retry').click();
    expect(lastMark('strong')).toBeNull();
    q('[data-tool="salt"]').click();
    expect(step()).toBe('tile');
    // tile: the strongest tile is the gap, and every free tile glows
    expect(lastMark('strong')).toEqual({ x: 4, y: 3 });
    expect((lastMark('glow') as unknown[]).length).toBeGreaterThan(10);
    // the aim of a tile is the tile's place on the page, from the scene
    expect(aim().style.left).toBe(`${100 + 4 * 40}px`);
    expect(aim().style.top).toBe(`${100 + 3 * 30}px`);
    tapTile(4, 3);
    expect(lastMark('strong')).toBeNull();
  });

  it('F2.3: the first ring loses on purpose, the loss note names the line, and the guide points at it', () => {
    open('prologue');
    q('.hk-spec[data-actor="wisp"]').click();
    q<HTMLButtonElement>('#ring').click();
    night();
    expect(step()).toBe('lost');
    expect(q('.verdict').classList.contains('lost')).toBe(true);
    expect(q('.verdict').textContent).toContain('line 1: \u201cTHE wisp SHALL move toward the girl.\u201d');
    expect(q('.coach').classList.contains('guided')).toBe(true);
  });

  it('F2.3: a second loss in the guide says where the salt goes', () => {
    open('prologue');
    q<HTMLButtonElement>('#ring').click();
    night();
    q<HTMLButtonElement>('#retry').click();
    q('[data-tool="salt"]').click();
    tapTile(6, 5);
    q<HTMLButtonElement>('#ring').click();
    night();
    expect(step()).toBe('lost-again');
    expect(text()).toBe('Not there. Follow the footprints, and put the salt where they pass through the gap.');
  });

  it('F2.5: a player who goes ahead is not held back: salt before the first ring, a ring with salt on the board', () => {
    open('prologue');
    q('[data-tool="salt"]').click();
    expect(step()).toBe('tile');
    tapTile(4, 3);
    expect(step()).toBe('again');
    expect(text()).toBe('Ring midnight and watch.');
    q<HTMLButtonElement>('#ring').click();
    night();
    expect(step()).toBe('dawn');
  });

  it('F2.2: nothing advances on a timer: waiting a minute on a step leaves it where it was', () => {
    open('prologue');
    vi.advanceTimersByTime(60_000);
    expect(step()).toBe('spec');
    q('.hk-spec[data-actor="wisp"]').click();
    vi.advanceTimersByTime(60_000);
    expect(step()).toBe('ring');
    q('.hk-spec[data-actor="wisp"]').click();
    expect(step()).toBe('ring');
  });

  it('F2.1: the page is read with the keyboard too: Enter on the focused page goes on', () => {
    open('prologue');
    q('.hk-spec[data-actor="wisp"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(step()).toBe('ring');
  });
});

describe('first-night: skip, remember, replay', () => {
  it('F2.6: `I know how to play` ends the guide at any step, and the Prologue\u2019s coach goes with it', () => {
    for (const walkTo of [0, 1, 2]) {
      const storage = new MemoryStorage();
      open('prologue', { storage });
      if (walkTo >= 1) q('.hk-spec[data-actor="wisp"]').click();
      if (walkTo >= 2) {
        q<HTMLButtonElement>('#ring').click();
        night();
      }
      const skip = q<HTMLButtonElement>('#guide-skip');
      expect(skip.textContent).toBe('I know how to play');
      skip.click();
      expect(layer().hidden).toBe(true);
      expect(q('.guide-skip', ) ).toBeNull();
      expect(JSON.parse(storage.getItem('mw.guide')!)).toContain('prologue');
      expect(JSON.parse(storage.getItem('mw.coach')!)).toContain('prologue');
      expect(q('.coach').hidden).toBe(true);
      expect(q('#coach-toggle').hidden).toBe(false);
    }
  });

  it('F2.6: the guide is remembered: a second visit, and a visit after a skip, do not show it', () => {
    const storage = new MemoryStorage();
    open('prologue', { storage });
    followToDawn();
    expect(JSON.parse(storage.getItem('mw.guide')!)).toEqual(['prologue']);
    open('prologue', { storage });
    expect(layer().hidden).toBe(true);
    expect(q('.coach').hidden).toBe(true);
    expect(q('.coach .guide-skip')).toBeNull();
  });

  it('F2.6: a player who has cleared the night, or finished its coach before the guide existed, is not guided', () => {
    const cleared = new MemoryStorage();
    cleared.setItem('mw.cleared', JSON.stringify(['prologue']));
    open('prologue', { storage: cleared });
    expect(layer().hidden).toBe(true);
    const coached = new MemoryStorage();
    coached.setItem('mw.coach', JSON.stringify(['prologue']));
    open('prologue', { storage: coached });
    expect(layer().hidden).toBe(true);
  });

  it('F2.6: `Show tutorial` starts the guide again from its first step, on an empty board, from any phase', () => {
    const storage = new MemoryStorage();
    open('prologue', { storage });
    followToDawn();
    q('#back-to-plan').click();
    expect(layer().hidden).toBe(true);
    q('#coach-toggle').click();
    expect(step()).toBe('spec');
    expect(JSON.parse(storage.getItem('mw.guide')!)).not.toContain('prologue');
    expect(q('.tool[data-tool="salt"]').getAttribute('aria-label')).toContain('1 left');
    // From the middle of a night too.
    q('.hk-spec[data-actor="wisp"]').click();
    q<HTMLButtonElement>('#ring').click();
    q('.dock .ink[aria-label="Skip"], #guide-skip').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    q('#coach-toggle').click();
    expect(step()).toBe('spec');
    expect(q('.dock').dataset.phase).toBe('plan');
  });

  it('F2.7: while the guide is on the old coach of the Prologue does not show its own notes', () => {
    open('prologue');
    for (const wanted of ['Pick up the salt', 'gap in the wall', 'Ring midnight. Twelve bells']) expect(text()).not.toContain(wanted);
    q('[data-tool="salt"]').click();
    expect(text()).not.toContain('gap in the wall');
    expect(q('.tool.pulse')).toBeNull();
    expect(q('.coach #coach-hide')).not.toBeNull();
    expect(css).toContain('.coach.guided .fold { display: none; }');
  });

  it('F2.7: a finished guide marks the coach of the Prologue done', () => {
    const storage = new MemoryStorage();
    open('prologue', { storage });
    followToDawn();
    expect(JSON.parse(storage.getItem('mw.coach')!)).toContain('prologue');
    expect(JSON.parse(storage.getItem('mw.cleared')!)).toContain('prologue');
  });
});

describe('first-night: the spotlight layer', () => {
  it('F3.1: the layer takes no pointer event, so every control stays usable, and it is out of the accessibility tree', () => {
    open('prologue');
    expect(/\n\.guide \{([^}]*)\}/.exec(css)![1]).toContain('pointer-events: none');
    expect(layer().getAttribute('aria-hidden')).toBe('true');
    // Everything can be pressed while a step waits: the ring, a tool, a card of the tray.
    q('[data-tool="salt"]').click();
    expect(step()).toBe('tile');
  });

  it('F3.1: the dim is slight and soft: at most 0.6 opaque, with a blurred hole', () => {
    const veil = /\.guide-veil \{ fill: rgba\(([^)]*)\)/.exec(css)![1]!.split(',').map(Number);
    expect(veil[3]).toBeLessThanOrEqual(0.6);
    open('prologue');
    expect(layer().querySelector('feGaussianBlur')).not.toBeNull();
    expect(layer().querySelectorAll('mask').length).toBe(1);
  });

  it('F3.2: the aim carries data-guide-aim, and the arrow comes from above, or from below when there is no room above', () => {
    open('prologue');
    expect(layer().querySelectorAll('[data-guide-aim]')).toHaveLength(1);
    expect(arrowSide({ y: 300 })).toBe('above');
    expect(arrowSide({ y: 40 })).toBe('below');
    const view = { width: 1280, height: 720 };
    const half = { w: 28, h: 28 };
    expect(routeArrow(1, { x: 200, y: 300 }, half, undefined, view, [])!.side).toBe('above');
    expect(routeArrow(1, { x: 200, y: 40 }, half, undefined, view, [])!.side).toBe('below');
    expect(routeArrow(1, { x: 200, y: 300 }, half, 'below', view, [])!.side).toBe('below');
    // The tip stops 5 px from the edge of the circle.
    expect(placeArrow(1, { x: 200, y: 300 }, half, 'above', 72).tip).toEqual({ x: 200, y: 300 - 28 - 5 });
  });

  it('F3.3: the layer follows the page: it is laid out again when the window is resized or scrolled', () => {
    open('prologue');
    const renders = () => layer().querySelectorAll('.guide-holes rect').length;
    const before = renders();
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(renders()).toBe(before);
    expect(layer().hidden).toBe(false);
  });

  it('F3.4: under reduced motion the arrow and the ring do not move', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toMatch(/\.guide-aim, \.guide-arrow svg \{ animation: none; \}/);
    // The ring is a pen circle drawn once (object-ui O5.1): it does not pulse, and under reduced motion it is drawn at once.
    expect(/\n\.guide-aim \{([^}]*)\}/.exec(css)![1]).not.toMatch(/animation|box-shadow/);
    expect(block).toMatch(/\.guide-aim \.pen \{ animation: none; stroke-dashoffset: 0; \}/);
  });

  it('F3.5: the sentence is on the tutorial slip, which is a live region, with `I know how to play` as an ink button', () => {
    open('prologue');
    const coach = q('.coach');
    expect(coach.getAttribute('aria-live')).toBe('polite');
    expect(coach.classList.contains('slip')).toBe(true);
    const skip = q('#guide-skip');
    expect(skip.className).toContain('ink');
    expect(skip.parentElement).toBe(coach);
    expect(/\n\.coach \.guide-skip \{([^}]*)\}/.exec(css)![1]).not.toMatch(/border|background:/);
  });

  it('F3.6: every new label is serif, with no uppercase and no monospace, and the aim and arrow have no words', () => {
    open('prologue');
    expect(layer().textContent).toBe('');
    const block = css.slice(css.indexOf('/* The guided first night'), css.indexOf('/* A whisper'));
    expect(block).not.toMatch(/mono|uppercase|letter-spacing/);
  });
});

describe('first-night: Night I\u2019s first visit', () => {
  const aimOf = () => layer().querySelector<HTMLElement>('[data-guide-aim]')!;
  const dimmed = () => layer().querySelector<HTMLElement>('.guide-dim')!.style.display !== 'none';

  it('F7.1: after the bell, the first card is spotlit with the sentence about cards; with a card in hand the book is', () => {
    open('night1');
    // The coach's own steps come first, with the arrow and without a dim.
    expect(step()).toBe('tool-bell');
    expect(dimmed()).toBe(false);
    expect(aimOf().hidden).toBe(false);
    q('[data-tool="bell"]').click();
    expect(step()).toBe('tile-bell');
    tapTile(4, 3);
    // The card step.
    expect(step()).toBe('cards');
    expect(text()).toBe('A card is a new line. Tap a card, then tap where it goes in a spec. Lines higher up win.');
    expect(dimmed()).toBe(true);
    expect(q('.card[data-card="0"]').classList.contains('pulse')).toBe(false);
    q('[data-card="0"]').click();
    expect(step()).toBe('cards-slots');
    expect(text()).toBe(SAY.cards);
    expect(dimmed()).toBe(true);
    // Every slot shows its caret while the book is lit.
    expect(root.querySelectorAll('.hk-slot')).toHaveLength(6);
    // The first card goes in: the guide is over and the coach goes on with its own notes.
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    expect(step()).toBe('card-1');
    expect(text()).toBe('One more card. Take it.');
    expect(dimmed()).toBe(false);
    expect(JSON.parse(rig.storage.getItem('mw.guide')!)).toEqual(['night1']);
  });

  it('F7.1: the card step is the first thing to say anything about cards, and it never comes before the bell', () => {
    open('night1');
    q('[data-card="0"]').click();
    // A card taken before the bell: the guide points at the slot the coach wants and says the sentence; nothing is locked.
    expect(['cards-slots', 'slot-0']).toContain(step());
    q('[data-card="0"]').click();
    expect(step()).toBe('tool-bell');
  });

  it('F7.1: `I know how to play` on the card step ends the guide and folds the coach', () => {
    const storage = new MemoryStorage();
    open('night1', { storage });
    q('[data-tool="bell"]').click();
    tapTile(4, 3);
    expect(step()).toBe('cards');
    q<HTMLButtonElement>('#guide-skip').click();
    expect(layer().hidden).toBe(true);
    expect(q('.coach').hidden).toBe(true);
    expect(JSON.parse(storage.getItem('mw.guide')!)).toContain('night1');
    expect(JSON.parse(storage.getItem('mw.coach')!)).toContain('night1');
  });

  it('F7.1: once the first card is in, a second visit has no card step, and Show tutorial brings it back', () => {
    const storage = new MemoryStorage();
    open('night1', { storage });
    q('[data-tool="bell"]').click();
    tapTile(4, 3);
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    open('night1', { storage });
    q('[data-tool="bell"]').click();
    tapTile(4, 3);
    expect(step()).toBe('card-0');
    expect(text()).toBe('A card is one EARS rule that you can write into a spec. Take a card.');
    expect(dimmed()).toBe(false);
    q('#coach-hide').click();
    q('#coach-toggle').click();
    q('[data-tool="bell"]').click();
    tapTile(4, 3);
    expect(step()).toBe('cards');
    expect(JSON.parse(storage.getItem('mw.guide')!)).not.toContain('night1');
  });

  it('F7.2: Night II, III and IV have no guide layer and keep their notes', () => {
    for (const id of ['night2', 'night3', 'night4']) {
      open(id);
      expect(layer().hidden).toBe(true);
      expect(root.querySelector('#guide-skip')).toBeNull();
    }
    open('night2');
    expect(q('.coach .text').textContent).toContain('The girl walks to the window');
    expect(q('[data-tool="bell"]').classList.contains('pulse')).toBe(true);
  });

  it('F7.2: the coach notes of Night I are the ones they were, with the arrow added', () => {
    open('night1');
    expect(text()).toContain('Both wisps always move toward the girl.');
    expect(q('[data-tool="bell"]').classList.contains('pulse')).toBe(true);
    q('[data-tool="bell"]').click();
    expect(text()).toContain('Put the bell right above the girl.');
  });
});
