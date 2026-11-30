// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trail } from '../src/intent';
import { mountPlay } from '../src/screens/play';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';
import type { StubScene, TestServices } from './fixtures/services';

let root: HTMLElement;
let rig: TestServices;
let screen: Screen | undefined;
let scene: StubScene;

function open(id: string): void {
  screen?.destroy();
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
  screen = undefined;
  vi.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
const marks = (): Record<string, unknown> => scene.calls.filter((c) => c[0] === 'setMarks').map((c) => c[1] as Record<string, unknown>).filter((m) => 'trails' in m).at(-1)!;
const trails = (): Trail[] => marks().trails as Trail[];
const tapTile = (x: number, y: number) => {
  scene.hitResult = { tile: { x, y }, item: null, actor: null };
  q('canvas').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 10 }));
};

describe('first-night: footprints on the play screen', () => {
  it('F4.1: planning shows the next three moves of each ghost on every night, and the whole path on the Prologue', () => {
    open('night1');
    expect(trails().map((t) => [t.actor, t.prints.length])).toEqual([['wisp', 3], ['wisp-2', 3]]);
    open('prologue');
    expect(trails()).toHaveLength(1);
    expect(trails()[0]!.prints.length).toBeGreaterThan(3);
  });

  it('F4.2: placing the salt changes the trail at once, and taking it back restores it', () => {
    open('prologue');
    const bare = trails()[0]!.prints.length;
    q('[data-tool="salt"]').click();
    tapTile(4, 3);
    expect(trails()[0]!.blocked).toBe(true);
    expect(trails()[0]!.prints.at(-1)).toMatchObject({ x: 5, y: 1 });
    q('#clear').click();
    expect(trails()[0]!.prints).toHaveLength(bare);
  });

  it('F4.2: inserting a card changes the trail, and removing it changes it back', () => {
    open('night1');
    const before = JSON.stringify(trails());
    q('[data-tool="bell"]').click();
    tapTile(2, 2);
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    expect(JSON.stringify(trails())).not.toBe(before);
    q('.hk-spec[data-actor="wisp"] .hk-rm').click();
    q('#clear').click();
    expect(JSON.stringify(trails())).toBe(before);
  });

  it('F4.5: no footprints are given to the scene during the night', () => {
    open('prologue');
    q<HTMLButtonElement>('#ring').click();
    expect(trails()).toEqual([]);
  });
});
