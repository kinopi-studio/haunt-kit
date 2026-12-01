// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { glowTiles, strongTile } from '../src/glow';
import type { Trail } from '../src/intent';
import { LEVELS, PROLOGUE } from '../src/levels';
import { floorTiles, freshPlan, placeItem } from '../src/plan';
import { WHISPER_MS, reachOf } from '../src/screens/play';
import { NIGHT_1, NIGHT_3, buildWorld } from '../src/levels';
import { toInserts, toPlacement, insertCard } from '../src/plan';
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

const marksOf = (): { glow: { x: number; y: number }[]; strong: unknown } => marks() as never;
const live = () => q('#live').textContent;
const whisper = () => q('.whisper');
const pointer = (target: Element, type: string, x: number, y: number, pointerType = 'mouse') =>
  target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }), { pointerId: 1, pointerType }));

describe('first-night: affordances', () => {
  it('F5.1: with an item selected every free floor tile glows, and with nothing or a card selected none does', () => {
    for (const level of LEVELS) {
      const plan = freshPlan(level);
      expect(glowTiles(level, plan, null)).toEqual([]);
      expect(glowTiles(level, plan, { kind: 'card', card: 0 })).toEqual([]);
      const type = level.items[0]!;
      expect(glowTiles(level, plan, { kind: 'item', type })).toEqual(floorTiles(level).map((t) => ({ x: t.x, y: t.y })));
    }
    open('prologue');
    expect(marksOf().glow).toEqual([]);
    q('[data-tool="salt"]').click();
    expect(marksOf().glow).toHaveLength(floorTiles(PROLOGUE).length);
    tapTile(4, 3);
    expect(marksOf().glow).toEqual([]);
  });

  it('F5.1: a tile that holds an item does not glow', () => {
    const plan = placeItem(LEVELS[1]!, freshPlan(LEVELS[1]!), 'bell', 4, 3)!;
    expect(glowTiles(LEVELS[1]!, { ...plan }, { kind: 'item', type: 'bell' }).some((t) => t.x === 4 && t.y === 3)).toBe(false);
  });

  it('F2.4: only the Prologue has a strongest tile, and it is the gap in the wall', () => {
    expect(strongTile(PROLOGUE, freshPlan(PROLOGUE), 'salt')).toEqual({ x: 4, y: 3 });
    expect(strongTile(LEVELS[1]!, freshPlan(LEVELS[1]!), 'bell')).toBeNull();
    expect(strongTile(PROLOGUE, placeItem(PROLOGUE, freshPlan(PROLOGUE), 'salt', 4, 3)!, 'salt')).toBeNull();
  });

  it('F5.1: the pointer carries the selected item over the board, for a mouse and not for a touch, and lets go on leaving', () => {
    open('prologue');
    const carry = q('.carry');
    expect(carry.hidden).toBe(true);
    q('[data-tool="salt"]').click();
    pointer(q('canvas'), 'pointermove', 120, 80, 'touch');
    expect(carry.hidden).toBe(true);
    pointer(q('canvas'), 'pointermove', 120, 80);
    expect(carry.hidden).toBe(false);
    expect(carry.querySelector('svg')).not.toBeNull();
    expect([carry.style.left, carry.style.top]).toEqual(['120px', '80px']);
    pointer(q('canvas'), 'pointerleave', 0, 0);
    expect(carry.hidden).toBe(true);
    pointer(q('canvas'), 'pointermove', 5, 5);
    expect(carry.hidden).toBe(false);
    q('[data-tool="salt"]').click();
    expect(carry.hidden).toBe(true);
  });

  it('F5.2: with a card selected every slot of every page shows a caret and `insert here`, and with none selected there are no slots', () => {
    open('night1');
    expect(root.querySelectorAll('.hk-slot')).toHaveLength(0);
    q('[data-card="0"]').click();
    const slots = [...root.querySelectorAll<HTMLElement>('.hk-slot')];
    expect(slots).toHaveLength(6);
    for (const slot of slots) {
      expect(slot.textContent).toBe('insert here');
      expect(slot.querySelector('svg')).not.toBeNull();
      expect(slot.getAttribute('aria-label')).toMatch(/^Insert at line \d+$/);
    }
    expect(new Set(slots.map((s) => s.dataset.actor))).toEqual(new Set(['girl', 'wisp', 'wisp-2']));
  });

  it('F5.3: a tap that does nothing gives a whisper, in the live region, and the whisper goes away by itself', () => {
    open('prologue');
    expect(whisper().hidden).toBe(true);
    // Nothing selected, a floor tile: the tray.
    tapTile(2, 3);
    expect(whisper().hidden).toBe(false);
    expect(whisper().textContent).toBe('Pick something from the tray first.');
    expect(live()).toBe('Pick something from the tray first.');
    vi.advanceTimersByTime(WHISPER_MS + 10);
    expect(whisper().hidden).toBe(true);
    // The salt in hand, a wall.
    q('[data-tool="salt"]').click();
    tapTile(0, 0);
    expect(whisper().textContent).toBe('Salt goes on bare floor. Tap a chalked tile.');
    // The salt in hand, a spec page.
    q('.hk-spec[data-actor="wisp"] .hk-txt').click();
    expect(whisper().textContent).toBe('That page takes cards. Tap a tile on the board.');
    // The salt placed, and the tile taken: the item is back in hand after a pick up, and a second tile is a floor tile.
    tapTile(4, 3);
    tapTile(2, 3);
    expect(whisper().textContent).toBe('Everything is placed. Ring midnight when you are ready.');
  });

  it('F5.3: a card in hand and a tap on the board, or on a page but not on a caret, each get a whisper', () => {
    open('night1');
    q('[data-card="0"]').click();
    tapTile(3, 3);
    expect(whisper().textContent).toBe('A card goes into a spec. Tap a line in a spec page.');
    q('.hk-spec[data-actor="wisp"] .hk-txt').click();
    expect(whisper().textContent).toBe('Tap a caret to put the card there.');
    // A caret itself is not a mistake: it writes the card and gives no whisper.
    vi.advanceTimersByTime(WHISPER_MS + 10);
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    expect(whisper().hidden).toBe(true);
  });

  it('F5.3: the whisper is not in the way: it takes no pointer, and it is out of the accessibility tree', () => {
    open('prologue');
    expect(whisper().getAttribute('aria-hidden')).toBe('true');
    const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
    expect(/\n\.whisper \{([^}]*)\}/.exec(css)![1]).toContain('pointer-events: none');
    expect(/\n\.carry \{([^}]*)\}/.exec(css)![1]).toContain('pointer-events: none');
  });
});

describe('first-night: what a word reaches', () => {
  const ranges = (): { x: number; y: number; r: number; tone: string }[] =>
    scene.calls.filter((c) => c[0] === 'setMarks').map((c) => c[1] as Record<string, unknown>).filter((m) => 'ranges' in m).at(-1)!.ranges as never;

  it('F5.4: `near` in a bell line draws the 2-step diamond round the bell, and leaving takes it away', () => {
    open('night1');
    q('[data-tool="bell"]').click();
    tapTile(4, 3);
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    const word = q('.hk-spec[data-actor="wisp"] .hk-term');
    expect(word.textContent).toBe('near');
    expect(word.tabIndex).toBe(0);
    word.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(ranges()).toEqual([{ x: 4, y: 3, r: 2, tone: 'bell' }]);
    word.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(ranges()).toEqual([]);
    word.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(ranges()).toHaveLength(1);
    word.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(ranges()).toEqual([]);
  });

  it('F5.4: a candle line draws round each lit candle, the girl line draws 3 steps round the girl, and a bell not yet placed draws nothing', () => {
    open('night1');
    q('[data-card="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-slot[data-at="0"]').click();
    q('.hk-spec[data-actor="wisp"] .hk-term').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(ranges()).toEqual([]);

    const world = buildWorld(NIGHT_3, [{ type: 'candle', pos: { x: 7, y: 2 }, state: { lit: true } }]);
    const wisp = world.actors.find((a) => a.id === 'wisp')!;
    expect(wisp.lines.map((l) => l.rule.cond)).toContain('candle_near');
    const line = wisp.lines.find((l) => l.rule.cond === 'candle_near')!;
    expect(reachOf(world, line.id, 'wisp')).toEqual([{ x: 7, y: 2, r: 2, tone: 'candle' }]);
    const girlWorld = buildWorld(NIGHT_1);
    const withCard = buildWorld(NIGHT_1, [], [{ actor: 'wisp', at: 0, rule: { kw: 'IF', cond: 'girl_near', act: 'stay' } }]);
    const added = withCard.actors.find((a) => a.id === 'wisp')!.lines[0]!;
    expect(reachOf(withCard, added.id, 'wisp')).toEqual([{ x: 4, y: 4, r: 3, tone: 'ghost' }]);
    expect(reachOf(girlWorld, -1, 'wisp')).toEqual([]);
    // The plan of the screen and the reach agree on where the items are.
    const plan = insertCard(NIGHT_1, { items: [{ type: 'bell', x: 2, y: 2 }], lists: { girl: [{ t: 'base', i: 0 }], wisp: [{ t: 'base', i: 0 }], 'wisp-2': [{ t: 'base', i: 0 }] } }, 0, 'wisp', 0)!;
    const placed = buildWorld(NIGHT_1, toPlacement(NIGHT_1, plan), toInserts(NIGHT_1, plan));
    expect(reachOf(placed, placed.actors.find((a) => a.id === 'wisp')!.lines[0]!.id, 'wisp')).toEqual([{ x: 2, y: 2, r: 2, tone: 'bell' }]);
  });
});
