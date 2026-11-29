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
    expect(root.querySelector('.room')!.lastElementChild!.className).toBe('board-slot');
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

import { LEVELS, buildWorld } from '../src/levels';
import { dawnMotes, drawScorch, ghostFade, scorchAlpha } from '../src/render/ambient';
import { Scene, mapInfo } from '../src/render/scene';
import { fakeContext, fakeSurface } from './fixtures/fake-canvas';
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
/** The alpha a text was drawn with: the last `globalAlpha` set before it, or 1. */
function alphaOf(calls: Call[], text: string): number {
  const at = calls.findIndex((c) => c[0] === 'fillText' && c[1] === text);
  if (at < 0) return 0;
  const set = calls.slice(0, at).filter((c) => c[0] === 'set:globalAlpha').at(-1);
  const restore = calls.slice(0, at).map((c) => c[0]).lastIndexOf('save');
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
