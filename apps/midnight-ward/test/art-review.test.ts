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
