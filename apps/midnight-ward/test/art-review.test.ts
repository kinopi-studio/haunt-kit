// @vitest-environment happy-dom
// The art director's review (requirements A10.1 to A10.6 of the art-pass spec).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Screen } from '../src/app';
import { FRAME_MARGIN, mountPlay } from '../src/screens/play';
import { testServices } from './fixtures/services';
import type { StubScene } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const script = readFileSync(join(import.meta.dirname, '../../../scripts/screenshots.mjs'), 'utf8');
const ruleOf = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};

let root: HTMLElement;
let screen: Screen | undefined;
let scene: StubScene;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  vi.useRealTimers();
});

describe('A10.1: the frame is as big as the room', () => {
  it('A10.1: the canvas sits in the frame, and the frame sits in the slot the layout sizes', () => {
    const rig = testServices();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night1' });
    scene = rig.scenes.at(-1)!;
    const canvas = root.querySelector('canvas#room')!;
    expect(canvas.parentElement!.className).toBe('canvas-box');
    expect(canvas.parentElement!.parentElement!.className).toBe('board-slot');
    expect(root.querySelector('.board-slot')!.nextElementSibling!.className).toBe('coach slip');
    expect(scene).toBeDefined();
  });

  it('A10.1: the frame shrinks to the canvas (fit-content), is centred in its slot, and carries no background of its own that a bar could show', () => {
    expect(ruleOf('.canvas-box')).toMatch(/width: fit-content/);
    expect(ruleOf('.board-slot')).toMatch(/place-items: center/);
    expect(ruleOf('.canvas-box')).toMatch(/max-width: 100%/);
    expect(FRAME_MARGIN).toBe(7);
    expect(ruleOf('.canvas-box')).toMatch(/margin: 7px 0/);
  });

  it('A10.1: the screenshot harness measures the frame against the canvas at every size, on every level', () => {
    expect(script).toContain('async function frameHugsCanvas');
    for (const where of ["'plan'", "'loss'", "'win'", 'id,']) expect(script, where).toContain(`frameHugsCanvas(page, ${where}`);
  });
});

// ---- A10.2 and A10.3: the labels ----

import fc from 'fast-check';
import { LEVELS, buildWorld } from '../src/levels';
import { dawnMotes, drawScorch, ghostFade, scorchAlpha } from '../src/render/ambient';
import { LABEL_GAP, labelBox, layoutLabels, overlaps } from '../src/render/labels';
import type { Box, LabelRequest } from '../src/render/labels';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeContext, fakeSurface, tagBoxes } from './fixtures/fake-canvas';
import type { Call } from './fixtures/fake-canvas';

function sceneOf(level: (typeof LEVELS)[number], reduced = false, move?: (world: ReturnType<typeof buildWorld>) => void) {
  const world = buildWorld(level);
  move?.(world);
  const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
  const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => reduced, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
  scene.resize(600);
  scene.setWorld(world, { animate: false });
  scene.setNumerals({ wisp: 'I', 'wisp-2': 'II' });
  scene.setChips(new Map(world.actors.map((a) => [a.id, 1])));
  scene.setGirlLabel('girl');
  const record = (at: number): Call[] => {
    canvas.calls.length = 0;
    scene.draw(at);
    return [...canvas.calls];
  };
  return { scene, world, record };
}
const texts = (calls: Call[]): string[] => calls.filter((c) => c[0] === 'fillText').map((c) => String(c[1]));
/** The text of each tag: a tag that carries a numeral and a line number is two fillText calls on one baseline, `I` then `L1`, and counts as one. */
const tagTexts = (calls: Call[]): string[] => {
  const runs = calls.filter((c) => c[0] === 'fillText');
  const out: string[] = [];
  for (let i = 0; i < runs.length; i++) {
    const next = runs[i + 1];
    if (next && next[3] === runs[i]![3] && String(next[1]).startsWith('L') && /^I+$/.test(String(runs[i]![1]))) {
      out.push(`${String(runs[i]![1])} ${String(next[1])}`);
      i++;
    } else out.push(String(runs[i]![1]));
  }
  return out;
};
/** The alpha a text was drawn with: the last `globalAlpha` set before it, or 1. */
function alphaOf(calls: Call[], text: string): number {
  const at = calls.findIndex((c) => c[0] === 'fillText' && c[1] === text);
  if (at < 0) return 0;
  const set = calls.slice(0, at).filter((c) => c[0] === 'set:globalAlpha').at(-1);
  // The save that opened the chip: the nearest `save` before the text that no `restore` has closed (the burnt edge saves and restores inside it).
  let restore = -1;
  for (let i = at - 1, depth = 0; i >= 0; i--) {
    if (calls[i]![0] === 'restore') depth++;
    else if (calls[i]![0] === 'save' && depth-- === 0) {
      restore = i;
      break;
    }
  }
  const inChip = calls.slice(restore, at).filter((c) => c[0] === 'set:globalAlpha').at(-1);
  return Number((inChip ?? (restore >= 0 ? undefined : set))?.[1] ?? 1);
}

describe('A10.2: a dissolved ghost takes its labels with it', () => {
  const night1 = LEVELS[1]!;

  it('A10.2: before the dawn sweep the ghosts have their numeral and line chip; halfway through they are fading; at the end there are none', () => {
    const { scene, record } = sceneOf(night1);
    scene.setPhase('dawn', 0);
    const start = record(0);
    expect(texts(start)).toEqual(expect.arrayContaining(['I', 'II']));
    expect(alphaOf(start, 'I')).toBe(1);
    const middle = record(1100);
    expect(texts(middle)).toContain('I');
    expect(alphaOf(middle, 'I')).toBeLessThan(0.9);
    expect(alphaOf(middle, 'I')).toBeGreaterThan(0);
    const end = record(5000);
    expect(texts(end).filter((t) => t === 'I' || t === 'II')).toEqual([]);
    // No line chip of a ghost is left: only the girl's own `girl` label and her chip are.
    expect(texts(end).filter((t) => /^L\d/.test(t))).toEqual(texts(end).filter((t) => /^L\d/.test(t)).slice(0, 1));
  });

  it('A10.2: the labels fade with the same curve as the ghost body', () => {
    const { scene, record } = sceneOf(night1);
    scene.setPhase('dawn', 0);
    for (const now of [300, 700, 1100]) {
      const k = Math.min(1, now / 1800);
      expect(alphaOf(record(now), 'II'), String(now)).toBeCloseTo(ghostFade(k), 2);
    }
  });

  it('A10.2: under reduced motion the first frame of the dawn has no ghost label or chip', () => {
    const { scene, record } = sceneOf(night1, true);
    scene.setPhase('dawn', 0);
    const calls = record(0);
    expect(texts(calls).filter((t) => t === 'I' || t === 'II')).toEqual([]);
    expect(texts(calls)).toContain('girl');
  });

  it('A10.2: the other phases keep every label (a ghost that is not dissolving is labelled)', () => {
    for (const phase of ['plan', 'night', 'caught'] as const) {
      const { scene, record } = sceneOf(night1);
      scene.setPhase(phase, 0);
      expect(texts(record(5000)), phase).toEqual(expect.arrayContaining(['I', 'II']));
    }
  });

  it('A10.2: a faint scorch stays where the ghost stood: it grows as the ghost goes and is dark but faint', () => {
    expect(scorchAlpha(0)).toBe(0);
    expect(scorchAlpha(0.3)).toBe(0);
    expect(scorchAlpha(1)).toBeGreaterThan(0.2);
    expect(scorchAlpha(1)).toBeLessThanOrEqual(0.4);
    let last = 0;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      expect(scorchAlpha(k)).toBeGreaterThanOrEqual(last);
      last = scorchAlpha(k);
    }
    // The ghost body is gone (ghostFade 0) when the scorch is nearly full.
    expect(ghostFade(0.8)).toBe(0);
    expect(scorchAlpha(0.8)).toBeGreaterThan(0.8 * scorchAlpha(1));
    const { ctx, calls } = fakeContext();
    const world = buildWorld(night1);
    const { scene } = sceneOf(night1);
    drawScorch(ctx, scene.camera, 3, 4, 4, scorchAlpha(1));
    expect(calls.some((c) => c[0] === 'ellipse')).toBe(true);
    const none = fakeContext();
    drawScorch(none.ctx, scene.camera, 3, 4, 4, 0);
    expect(none.calls).toEqual([]);
    expect(world.actors.length).toBeGreaterThan(1);
  });

  it('A10.2: the dawn frame draws the scorch (dark ash gradient) under the ghosts and none before dawn', () => {
    const { scene, record } = sceneOf(night1);
    const ash = (calls: Call[]) => calls.filter((c) => c[0] === 'addColorStop' && String(c[2]).startsWith('rgba(12, 9, 7')).length;
    scene.setPhase('night', 0);
    expect(ash(record(5000))).toBe(0);
    scene.setPhase('dawn', 5000);
    expect(ash(record(5000))).toBe(0);
    expect(ash(record(6800))).toBeGreaterThan(0);
    expect(dawnMotes(1, 1, 1, 0.5).length).toBeGreaterThan(0);
  });
});

describe('A10.3: labels never overlap each other or a face', () => {
  const request = fc.record({
    X: fc.integer({ min: 60, max: 740 }),
    Y: fc.integer({ min: 40, max: 560 }),
    w: fc.integer({ min: 18, max: 60 }),
    h: fc.integer({ min: 12, max: 22 }),
  });
  const faces = fc.array(fc.record({ x: fc.integer({ min: 0, max: 740 }), y: fc.integer({ min: 0, max: 540 }), w: fc.integer({ min: 20, max: 70 }), h: fc.integer({ min: 20, max: 60 }) }), { maxLength: 3 });

  it('A10.3: for any positions of up to eight labels and three faces, no two labels overlap and none covers a face', () => {
    fc.assert(
      fc.property(fc.array(request, { minLength: 1, maxLength: 8 }), faces, (list, boxes: Box[]) => {
        const requests: LabelRequest[] = list.map((r, i) => ({ key: `k${i}`, ...r }));
        // A label that starts on a face is moved; the starting boxes are what the function must fix.
        const placed = layoutLabels(requests, boxes, { w: 800, h: 600 });
        expect(placed.map((p) => p.key)).toEqual(requests.map((r) => r.key));
        const out = placed.map((p, i) => labelBox(p.X, p.Y, requests[i]!.w, requests[i]!.h));
        out.forEach((a, i) => {
          for (const f of boxes) expect(overlaps(a, f), `label ${i} covers a face`).toBe(false);
          out.slice(i + 1).forEach((b, j) => expect(overlaps(a, b, LABEL_GAP), `labels ${i} and ${i + 1 + j} overlap`).toBe(false));
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.y).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(800);
          expect(a.y + a.h).toBeLessThanOrEqual(600);
        });
      }),
      { numRuns: 300 },
    );
  });

  it('A10.3: a label that does not collide stays where it is, the layout is deterministic, and the order of the list decides who moves', () => {
    const a: LabelRequest = { key: 'a', X: 100, Y: 100, w: 30, h: 16 };
    const b: LabelRequest = { key: 'b', X: 100, Y: 100, w: 30, h: 16 };
    const far: LabelRequest = { key: 'c', X: 500, Y: 300, w: 30, h: 16 };
    const first = layoutLabels([a, b, far], [], { w: 800, h: 600 });
    expect(first).toEqual(layoutLabels([a, b, far], [], { w: 800, h: 600 }));
    expect(first[0]).toMatchObject({ X: 100, Y: 100, moved: false });
    expect(first[1]!.moved).toBe(true);
    expect(first[2]).toMatchObject({ X: 500, Y: 300, moved: false });
    // Fanned out above: a moved label goes up before it goes down.
    expect(first[1]!.Y).toBeLessThan(first[0]!.Y);
    const swapped = layoutLabels([b, a], [], { w: 800, h: 600 });
    expect(swapped[0]!.moved).toBe(false);
    expect(swapped[1]!.moved).toBe(true);
  });

  it('A10.3: on a capture both wisps stand on the girl and every chip and numeral on the canvas is clear of the others and of every face', () => {
    for (const level of LEVELS.filter((l) => l.id !== 'prologue')) {
      const { scene, world, record } = sceneOf(level, false, (w) => {
        const bed = w.markers.bed![0]!;
        for (const actor of w.actors) if (actor.kind !== 'girl') actor.pos = { x: bed.x, y: bed.y };
      });
      scene.setPhase('caught', 0);
      const calls = record(5000);
      // The chips: every filled wavy path is one chip, at its place.
      const shown = tagTexts(calls);
      const chips = tagBoxes(calls).slice(-shown.length);
      expect(chips.length, level.id).toBe(shown.length);
      // Only a level with two wisps has numerals to merge into the chips.
      if (world.actors.some((a) => a.id === 'wisp')) expect(shown.some((t) => t.startsWith('I L')), level.id).toBe(true);
      const faces = (scene as unknown as { faceBoxes(): Box[] }).faceBoxes();
      expect(faces.length).toBe(world.actors.length);
      chips.forEach((a, i) => {
        for (const f of faces) expect(overlaps(a, f), `${level.id}: chip ${shown[i]} covers a face`).toBe(false);
        chips.slice(i + 1).forEach((b, j) => expect(overlaps(a, b), `${level.id}: ${shown[i]} overlaps ${shown[i + 1 + j]}`).toBe(false));
      });
    }
  });

  it('A10.3: a capture still shows which ghost caught her: the lunging ghost keeps a numeral and a line chip', () => {
    const { scene, record } = sceneOf(LEVELS[1]!, false, (w) => {
      const bed = w.markers.bed![0]!;
      for (const actor of w.actors) if (actor.kind !== 'girl') actor.pos = { x: bed.x, y: bed.y };
    });
    scene.setPhase('caught', 0);
    const shown = tagTexts(record(5000));
    // Crowded on one tile, each ghost has one chip with its numeral and its line (no `·` between them).
    expect(shown).toEqual(expect.arrayContaining(['I L1', 'II L1']));
    expect(shown).not.toContain('I');
    expect(shown).not.toContain('II');
  });

  it('A10.3: a ghost on its own keeps the numeral under it and the line chip above it', () => {
    const { scene, record } = sceneOf(LEVELS[1]!);
    scene.setPhase('night', 0);
    const shown = texts(record(5000));
    expect(shown).toEqual(expect.arrayContaining(['I', 'II', 'L1']));
    expect(shown.some((t) => t.includes('·'))).toBe(false);
  });

  it('A10.3: the layout module is pure: no canvas, no clock, no random number', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/render/labels.ts'), 'utf8');
    expect(source).not.toMatch(/Math\.random|\bDate\b|document\.|getContext|performance\.now|requestAnimationFrame/);
  });
});

// ---- A10.5: the level select ----

import { mountLevels } from '../src/screens/levels';

describe('A10.5: the level select keeps each drawing in its own area and the group centred', () => {
  const rows = (rule: string): string => rule.slice(rule.indexOf('grid-template-rows'), rule.indexOf(';', rule.indexOf('grid-template-rows')));

  it('A10.5: the page is a grid whose drawing has a row of its own, between the lesson and the state, at least 88 px tall', () => {
    const folio = ruleOf('.folio');
    expect(folio).toMatch(/display: grid/);
    expect(rows(folio)).toBe('grid-template-rows: auto auto auto auto minmax(88px, 1fr) auto auto');
    // (G5.5: a seventh row holds the seals and the fewest pieces, under the state.)
    expect(ruleOf('.folio-foot')).toMatch(/grid-row: 7/);
    const mark = ruleOf('.folio-mark');
    expect(mark).toMatch(/grid-row: 5/);
    expect(mark).not.toMatch(/position: absolute/);
    expect(ruleOf('.folio-state')).toMatch(/grid-row: 6/);
    // The drawing is no bigger than its row's minimum, so the row never has to be crossed by text.
    expect(mark).toMatch(/width: 88px; height: 88px/);
  });

  it('A10.5: the text boxes of a page come in the rows above the drawing, in this order', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    const { services } = testServices();
    mountLevels(host, services, () => {}, { screen: 'nights' });
    for (const page of host.querySelectorAll('a.folio')) {
      const order = [...page.children].map((c) => c.className.split(' ')[0]).filter((c) => c !== 'folio-stamp');
      expect(order.slice(-7), page.getAttribute('href')!).toEqual(['folio-mark', 'folio-label', 'folio-numeral', 'folio-concept', 'folio-lesson', 'folio-state', 'folio-foot']);
    }
  });

  it('A10.5: the heading, a line under it and the pages are one group, centred in the space under the back and sound buttons', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const host = document.getElementById('app')!;
    const { services } = testServices();
    mountLevels(host, services, () => {}, { screen: 'nights' });
    const screenEl = host.querySelector('.nights-screen')!;
    expect([...screenEl.children].map((c) => c.className)).toEqual(['screen-bar', 'nights-stage', 'nights-more']);
    // (level-editor E5.1: the `Draw a night` link is a third child, in the foot of the page, and leaves the group of the stage as it was.)
    // The Sound and Music buttons are one group on the right (sound-pass S5.2).
    expect([...host.querySelector('.screen-bar')!.children].map((c) => c.tagName)).toEqual(['A', 'DIV']);
    expect([...host.querySelectorAll('.screen-bar .bar-tools > button')].map((b) => b.className)).toEqual(['toggle mute', 'toggle music']);
    const stage = host.querySelector('.nights-stage')!;
    expect([...stage.children].map((c) => c.tagName + '.' + c.className)).toEqual(['H2.', 'P.nights-sub', 'OL.folios']);
    expect(stage.querySelector('h2')!.textContent).toBe('Choose a night');
    expect(stage.querySelector('.nights-sub')!.textContent!.length).toBeGreaterThan(20);
    expect(ruleOf('.nights-stage')).toMatch(/align-self: center/);
    // The bottom padding is as tall as the bar (22 px of padding plus a 36 px button), so the group is centred in the window.
    expect(ruleOf('.nights-screen')).toMatch(/padding: 22px 20px 58px/);
    expect(ruleOf('.nights-screen')).toMatch(/grid-template-rows: auto 1fr/);
  });

  it('A10.5: the screenshot harness checks that no drawing meets its text and that the group is centred, at both desktop sizes', () => {
    expect(script).toContain('async function levelPagesClear');
    expect(script).toContain('the drawing on a page meets its text');
    expect(script).toContain('off the middle of the window');
    expect(script).toContain('await levelPagesClear(page, view)');
  });
});

// ---- A10.6: Night IV's light ----

import { NIGHT_1, NIGHT_4 } from '../src/levels';
import { makeCamera, project } from '../src/render/camera';
import { LightLayer, MOON_SPILL, lightList, shaftFar } from '../src/render/light';
import { windowColumn } from '../src/render/surface';

describe('A10.6: the lower half of Night IV reads as a room', () => {
  const night4 = mapInfo(buildWorld(NIGHT_4));
  const sources = (moon: { col: number; far: number; fade?: number } | null) => ({ girl: { x: 4, y: 1 }, ghosts: [{ x: 4, y: 4 }], candles: [], moon });

  it('A10.6: a room of eight rows or fewer keeps the shaft it had (4.8 tiles); a deeper one has a longer shaft that stays inside the floor', () => {
    for (const rows of [5, 6, 7, 8]) expect(shaftFar(rows), String(rows)).toBe(Math.min(rows - 1, 4.8));
    expect(shaftFar(9)).toBeGreaterThan(shaftFar(8));
    expect(shaftFar(9)).toBeLessThan(9 - 1);
    expect(night4.h).toBe(9);
    let last = 0;
    for (let rows = 5; rows <= 14; rows++) {
      expect(shaftFar(rows)).toBeGreaterThanOrEqual(last);
      expect(shaftFar(rows)).toBeLessThanOrEqual(rows - 1);
      last = shaftFar(rows);
    }
  });

  it('A10.6: the window gives a second, faint, cool light on the floor where the shaft ends, and none without a window', () => {
    const without = lightList(sources(null), 0);
    expect(without.some((l) => l.kind === 'moon')).toBe(false);
    const col = windowColumn(night4);
    const lights = lightList(sources({ col, far: shaftFar(night4.h) }), 0);
    const moon = lights.filter((l) => l.kind === 'moon');
    expect(moon).toHaveLength(1);
    expect(lights.length).toBe(without.length + 1);
    expect(moon[0]!.strength).toBe(MOON_SPILL);
    expect(MOON_SPILL).toBeLessThan(0.6);
    // It lies in the lower half of the floor, below the middle row of the room, beyond the shaft's end.
    expect(moon[0]!.y).toBeGreaterThan(night4.h / 2);
    expect(moon[0]!.y).toBeGreaterThan(shaftFar(night4.h));
    expect(moon[0]!.z).toBe(0);
    // It fades with the morning.
    expect(lightList(sources({ col, far: 6, fade: 0.3 }), 0).find((l) => l.kind === 'moon')!.strength).toBeCloseTo(MOON_SPILL * 0.3, 6);
  });

  it('A10.6: every light is a function of the world and the time: the moon does not flicker, the same inputs give the same lights', () => {
    const col = windowColumn(night4);
    const at = (t: number) => lightList(sources({ col, far: shaftFar(night4.h) }), t);
    expect(at(1234)).toEqual(at(1234));
    expect(at(0).find((l) => l.kind === 'moon')).toEqual(at(98765).find((l) => l.kind === 'moon'));
    const source = readFileSync(join(import.meta.dirname, '../src/render/light.ts'), 'utf8');
    expect(source).not.toMatch(/Math\.random|\bDate\b|performance\.now/);
  });

  it('A10.6: the candle pool is wider, the shaft is a little stronger, and the moon spill is drawn into the light map as a cool pool', () => {
    const girl = lightList(sources(null), 0).find((l) => l.kind === 'candle')!;
    expect(girl.radius).toBeGreaterThanOrEqual(4.2);
    const col = windowColumn(night4);
    const layer = new LightLayer(() => fakeSurface());
    const cam = makeCamera(night4, 800, 800);
    const main = fakeContext();
    layer.draw(main.ctx, cam, { darkness: 0.22, dawn: 0, lights: lightList(sources({ col, far: shaftFar(night4.h) }), 0), windowCol: col, width: 800, height: 800, floorRows: night4.h });
    const stops = (c: Call[]) => c.filter((x) => x[0] === 'addColorStop').map((x) => String(x[2]));
    const calls = ((layer.surface as unknown as { calls: Call[] }).calls);
    expect(stops(calls).some((s) => s.startsWith('rgba(120, 165, 215'))).toBe(true);
    // The shaft itself starts stronger than before (0.62 at the same strength factor: 0.75 + 0.25 * (1 - darkness)).
    const factor = 0.75 + 0.25 * (1 - 0.22);
    const start = stops(calls).filter((s) => s.startsWith('rgba(120, 165, 210,')).map((s) => Number(/, ([\d.]+)\)$/.exec(s)![1]));
    expect(start.length).toBeGreaterThan(0);
    expect(Math.max(...start)).toBeCloseTo(0.7 * factor, 6);
    expect(Math.max(...start)).toBeGreaterThan(0.62 * factor);
    // The spill lands in the lower half of the board on the screen.
    const moon = lightList(sources({ col, far: shaftFar(night4.h) }), 0).find((l) => l.kind === 'moon')!;
    expect(project(cam, moon.x, moon.y, 0).Y).toBeGreaterThan(800 / 2);
  });

  it('A10.6: the scene lights Night IV with the moon spill, the same on Night I, and sprites are still lit only by candles', () => {
    for (const level of [NIGHT_1, NIGHT_4]) {
      const world = buildWorld(level);
      const canvas = Object.assign(fakeSurface(), { style: { width: '', height: '' } });
      const scene = new Scene(canvas, mapInfo(world), () => fakeSurface(), { reduced: () => false, dpr: () => 1, viewportHeight: () => 900, rect: () => ({ left: 0, top: 0, width: 600, height: 500 }) });
      scene.resize(600);
      scene.setWorld(world, { animate: false });
      canvas.calls.length = 0;
      scene.draw(100);
      // The scene's list of lights holds the moon spill, and the candles that light the sprites are still there. `lightOn` reads
      // candles only, so the cool pool never lights a sprite.
      const lit = (scene as unknown as { lit: { kind: string }[] }).lit;
      expect(lit.some((l) => l.kind === 'moon'), level.id).toBe(true);
      expect(lit.filter((l) => l.kind === 'candle').length, level.id).toBeGreaterThanOrEqual(1);
    }
  });
});
