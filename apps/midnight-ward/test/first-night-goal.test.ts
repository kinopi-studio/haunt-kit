// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GOAL, LEVEL_INFO, PLAY_LESSON, playLesson } from '../src/content';
import { LEVELS } from '../src/levels';
import { mountPlay } from '../src/screens/play';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
let root: HTMLElement;
let rig: TestServices;
let screen: Screen | undefined;

function open(id: string): void {
  rig = testServices();
  root.replaceChildren();
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
}
const q = <T extends Element = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;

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

describe('first-night: the goal line', () => {
  it('F1.1: every night shows the goal line before the twelve bells, in every phase', () => {
    for (const level of LEVELS) {
      open(level.id);
      const clock = q('.clock');
      expect(q('.clock .goal').textContent).toBe('Keep her safe until the twelfth bell.');
      expect(GOAL).toBe(q('.clock .goal').textContent);
      expect(clock.querySelectorAll('.pip')).toHaveLength(12);
      expect(clock.firstElementChild!.className).toBe('goal');
      // While the night replays and after it ends, the line is still there.
      q<HTMLButtonElement>('#ring').click();
      expect(q('.clock .goal').textContent).toBe(GOAL);
      vi.advanceTimersByTime(60_000);
      expect(q('.clock .goal').textContent).toBe(GOAL);
      screen?.destroy();
    }
    screen = undefined;
  });

  it('F1.2: the Prologue and Night I say the loop under the heading, the other nights keep their lesson', () => {
    for (const id of ['prologue', 'night1']) {
      open(id);
      expect(q('.lesson').textContent).toBe('If a ghost reaches her, she is gone. Plan, ring midnight, watch, fix it and ring again.');
      expect(q('.lesson').textContent).toBe(PLAY_LESSON[id]);
      screen?.destroy();
    }
    for (const id of ['night2', 'night3', 'night4']) {
      open(id);
      expect(q('.lesson').textContent).toBe(LEVEL_INFO[id]!.lesson);
      expect(playLesson(LEVELS.find((l) => l.id === id)!)).toBe(LEVEL_INFO[id]!.lesson);
      screen?.destroy();
    }
    screen = undefined;
  });

  it('F1.3: the goal is italic serif ink with no box, no monospace and no uppercase, and the row wraps', () => {
    const goal = /\n\.goal \{([^}]*)\}/.exec(css)![1]!;
    expect(goal).toContain('font-style: italic');
    expect(goal).not.toMatch(/mono|border|background|uppercase|letter-spacing/);
    expect(/\n\.clock \{([^}]*)\}/.exec(css)![1]).toContain('flex-wrap: wrap');
  });

  it('F1.4: the goal and the bells sit in the clock row that keeps the width of the board', () => {
    const clock = /\n\.clock \{([^}]*)\}/.exec(css)![1]!;
    expect(clock).toContain('width: min(var(--board-w, 100%), 100%)');
    open('prologue');
    expect(q('.clock').parentElement!.className).toBe('room');
  });
});
