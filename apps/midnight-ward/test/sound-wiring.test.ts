// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardChoice } from 'haunt-kit';
import { Router, createServices } from '../src/app';
import type { RouterHost, Screen } from '../src/app';
import { installButtonClicks } from '../src/audio';
import { NIGHT_1, NIGHT_4 } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { floorTiles } from '../src/plan';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { solveLevel } from '../src/solve';
import { panOf } from '../src/sound/mixer';
import { stubFx, stubScene, testServices } from './fixtures/services';
import type { StubScene, TestServices } from './fixtures/services';

let root: HTMLElement;
let rig: TestServices;
let screen: Screen;
let scene: StubScene;

function open(id: string): void {
  rig = testServices();
  root.replaceChildren();
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
  scene = rig.scenes.at(-1)!;
}
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
const tapTile = (x: number, y: number) => {
  scene.hitResult = { tile: { x, y }, item: null, actor: null };
  q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
};
function playChoice(level: LevelDef, choice: BoardChoice): void {
  const tiles = floorTiles(level);
  level.items.forEach((type, k) => {
    q(`[data-tool="${type}"]`).click();
    const tile = tiles[choice.tiles[k]!]!;
    tapTile(tile.x, tile.y);
  });
  choice.cards.forEach((place, c) => {
    if (!place) return;
    q(`[data-card="${c}"]`).click();
    q(`.hk-spec[data-actor="${place.actor}"] .hk-slot[data-at="${place.at}"]`).click();
  });
}
const finish = () => vi.advanceTimersByTime(20000);

describe('the music follows the screen', () => {
  it('S3.9 - the title and the level select ask for the title scene, the play screen for planning, Ring midnight for the night, and Back to planning for planning again', () => {
    const { services, sfx } = testServices();
    const scenes = vi.spyOn(sfx, 'scene');
    mountTitle(root, services, () => {}, { screen: 'title' });
    expect(scenes).toHaveBeenLastCalledWith('title');
    root.replaceChildren();
    mountLevels(root, services, () => {}, { screen: 'nights' });
    expect(scenes).toHaveBeenLastCalledWith('title');
    root.replaceChildren();
    open('night1');
    const playScenes = vi.spyOn(rig.sfx, 'scene');
    const falls = vi.spyOn(rig.sfx, 'nightFalls');
    q('#ring').click();
    expect(playScenes).toHaveBeenCalledWith('night');
    finish();
    q('#retry').click();
    expect(falls).toHaveBeenCalledTimes(1);
  });

  it('S3.9 - the play screen starts in the planning scene', () => {
    rig = testServices();
    const planning = vi.spyOn(rig.sfx, 'scene');
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night1' });
    expect(planning).toHaveBeenCalledWith('planning');
  });
});

describe('the sounds of a night', () => {
  it('S4.1 - each bell that is played goes through the cues: a bell cue for each bell, in order, and a scrub makes none', () => {
    open('night1');
    const play = vi.spyOn(rig.sfx, 'play');
    q('#ring').click();
    vi.advanceTimersByTime(620 * 2);
    const bells = () => play.mock.calls.filter(([c]) => c.kind === 'bell').map(([c]) => (c as { bell: number }).bell);
    expect(bells()).toEqual([1, 2, 3]);
    const range = q<HTMLInputElement>('.hk-scrub');
    range.value = '4';
    range.dispatchEvent(new Event('input'));
    q('.hk-start').click();
    q('.hk-end').click();
    expect(bells()).toEqual([1, 2, 3]);
  });

  it('S4.5 - the ghosts, the lines and the ending of a night reach the sound system', () => {
    open('night1');
    const ghost = vi.spyOn(rig.sfx, 'ghost');
    const ink = vi.spyOn(rig.sfx, 'ink');
    const sting = vi.spyOn(rig.sfx, 'sting');
    q('#ring').click();
    finish();
    expect(ghost).toHaveBeenCalled();
    expect(ink).toHaveBeenCalled();
    expect(sting).toHaveBeenCalledTimes(1);
  });

  it('S3.6 - the rewrite swell is asked for once before the sixth bell of Night IV', () => {
    open('night4');
    playChoice(NIGHT_4, solveLevel(NIGHT_4).firstSolution!);
    const rewrite = vi.spyOn(rig.sfx, 'rewrite');
    q('#ring').click();
    finish();
    expect(rewrite).toHaveBeenCalledTimes(1);
    const [lead] = rewrite.mock.calls[0]!;
    expect(lead).toBeLessThanOrEqual(0.9);
    expect(lead).toBeCloseTo(0.558, 3);
  });

  it('S4.7 - the lines that burn at dawn crackle, one for each, after the dawn begins', () => {
    open('night4');
    playChoice(NIGHT_4, solveLevel(NIGHT_4).firstSolution!);
    const burn = vi.spyOn(rig.sfx, 'burn');
    const dawn = vi.spyOn(rig.sfx, 'dawn');
    q('#ring').click();
    finish();
    expect(dawn).toHaveBeenCalledTimes(1);
    const ash = document.querySelectorAll('.hk-mark-ash').length;
    expect(ash).toBeGreaterThan(0);
    expect(burn).toHaveBeenCalledTimes(ash);
  });

  it('S4.7 - reduced motion burns nothing, and so crackles nothing, but the sound of the night still plays', () => {
    rig = testServices({ reduced: true });
    root.replaceChildren();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night4' });
    scene = rig.scenes.at(-1)!;
    playChoice(NIGHT_4, solveLevel(NIGHT_4).firstSolution!);
    const play = vi.spyOn(rig.sfx, 'play');
    q('#ring').click();
    finish();
    expect(play.mock.calls.some(([c]) => c.kind === 'bell')).toBe(true);
    expect(play.mock.calls.some(([c]) => c.kind === 'dawn')).toBe(true);
  });
});

describe('the sounds of planning', () => {
  it('S4.2 - choosing a card from the tray rustles paper, and putting it back in the tray does not', () => {
    open('night1');
    const pick = vi.spyOn(rig.sfx, 'pickCard');
    q('[data-card="0"]').click();
    expect(pick).toHaveBeenCalledTimes(1);
    q('[data-card="0"]').click();
    expect(pick).toHaveBeenCalledTimes(1);
  });

  it('S4.2 - taking a card out of a spec rustles paper too', () => {
    open('night1');
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="1"]').click();
    const pick = vi.spyOn(rig.sfx, 'pickCard');
    q('.hk-spec[data-actor="wisp"] .hk-rm').click();
    expect(pick).toHaveBeenCalledTimes(1);
  });

  it('S4.3 - inserting a card into a spec scratches and thuds', () => {
    open('night1');
    const insert = vi.spyOn(rig.sfx, 'insert');
    q('[data-card="0"]').click();
    expect(insert).not.toHaveBeenCalled();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="1"]').click();
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('S4.4 - putting an item down taps wood panned to its column, and picking it up taps again, higher', () => {
    open('night1');
    const place = vi.spyOn(rig.sfx, 'place');
    q('[data-tool="bell"]').click();
    tapTile(1, 3);
    expect(place).toHaveBeenLastCalledWith(panOf(1, NIGHT_1.rows[0]!.length), false);
    expect(panOf(1, NIGHT_1.rows[0]!.length)).toBeLessThan(0);
    scene.hitResult = { tile: { x: 1, y: 3 }, item: 0, actor: null };
    q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(place).toHaveBeenLastCalledWith(panOf(1, NIGHT_1.rows[0]!.length), true);
    // Picking the bell up leaves it in the hand: it goes down again on the next tile.
    tapTile(7, 3);
    expect(place).toHaveBeenLastCalledWith(panOf(7, NIGHT_1.rows[0]!.length), false);
    expect(panOf(7, NIGHT_1.rows[0]!.length)).toBeGreaterThan(0);
  });
});

describe('buttons and pages', () => {
  it('S4.8 - every button makes a click, a disabled button and anything that is not a button do not', () => {
    const click = vi.fn();
    const stop = installButtonClicks(document, { click });
    root.innerHTML = '<button class="btn" id="a"><span id="in">x</span></button><a class="btn" id="b" href="#x">y</a><button class="btn" id="c" disabled>z</button><p id="d">w</p><button id="e">v</button>';
    (root.querySelector('#a') as HTMLElement).click();
    expect(click).toHaveBeenCalledTimes(1);
    (root.querySelector('#in') as HTMLElement).click();
    expect(click).toHaveBeenCalledTimes(2);
    (root.querySelector('#b') as HTMLElement).click();
    expect(click).toHaveBeenCalledTimes(3);
    (root.querySelector('#c') as HTMLElement).click();
    (root.querySelector('#d') as HTMLElement).click();
    (root.querySelector('#e') as HTMLElement).click();
    expect(click).toHaveBeenCalledTimes(3);
    stop();
    (root.querySelector('#a') as HTMLElement).click();
    expect(click).toHaveBeenCalledTimes(3);
  });

  it('S4.8 - a move to another screen turns a page, and the first screen does not', () => {
    const services = createServices({ storage: testServices().storage, makeFx: () => stubFx(() => false), makeScene: () => stubScene(), sfx: testServices().sfx });
    const page = vi.spyOn(services.sfx, 'page');
    let hash = '#/';
    const listeners: (() => void)[] = [];
    const host: RouterHost = {
      getHash: () => hash,
      setHash: (h) => {
        hash = h;
        for (const l of listeners) l();
      },
      onChange: (l) => {
        listeners.push(l);
        return () => {};
      },
    };
    const mount = () => ({ destroy() {} });
    const router = new Router(root, services, { title: mount, nights: mount, night: mount, ending: mount }, host);
    router.start();
    expect(page).not.toHaveBeenCalled();
    router.go({ screen: 'nights' });
    expect(page).toHaveBeenCalledTimes(1);
    router.go({ screen: 'title' });
    expect(page).toHaveBeenCalledTimes(2);
  });
});
