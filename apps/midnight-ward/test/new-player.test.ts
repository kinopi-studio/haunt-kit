import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guideStep } from '../src/guide';
import type { GuideInput } from '../src/guide';
import { LEVELS, PROLOGUE } from '../src/levels';
import { runNight } from '../src/night';
import { freshPlan, placeItem } from '../src/plan';

const repo = join(import.meta.dirname, '../../..');
const script = readFileSync(join(repo, 'scripts/new-player.mjs'), 'utf8');

interface Report {
  viewport: string;
  prologue: { clicks: number; steps: { step: string; text: string; click: unknown }[] };
  night1: { clicks: number; steps: { step: string }[] };
}
interface Module {
  newPlayer(options?: { viewport?: { width: number; height: number } }): Promise<Report>;
  hasBrowser(): boolean;
  MAX_PROLOGUE_CLICKS: number;
}

/**
 * A stranger on the Prologue, without a browser: it asks the guide what to tap, taps it on the engine's own board, and counts the
 * clicks from the title (Begin and the first page of the nights are two). It knows only the aim of each step.
 */
function stranger(): { steps: string[]; clicks: number } {
  let clicks = 2;
  const steps: string[] = [];
  let input: GuideInput = { phase: 'plan', plan: freshPlan(PROLOGUE), selection: null, read: false, losses: 0 };
  for (let i = 0; i < 20; i++) {
    const step = guideStep(PROLOGUE, input);
    if (!step) throw new Error('the guide has no step');
    steps.push(step.id);
    if (step.id === 'dawn') return { steps, clicks };
    const aim = step.aim;
    if (!aim) throw new Error(`step ${step.id} has no aim`);
    clicks++;
    switch (aim.kind) {
      case 'page':
        input = { ...input, read: true };
        break;
      case 'ring': {
        const run = runNight(PROLOGUE, input.plan);
        // The night is watched without a click, then it is won or lost.
        steps.push(guideStep(PROLOGUE, { ...input, phase: 'night', read: true })!.id);
        input = { ...input, read: true, phase: run.outcome, losses: input.losses + (run.outcome === 'lost' ? 1 : 0) };
        break;
      }
      case 'retry':
        input = { ...input, phase: 'plan' };
        break;
      case 'tool':
        input = { ...input, selection: { kind: 'item', type: aim.type } };
        break;
      case 'tile':
        input = { ...input, plan: placeItem(PROLOGUE, input.plan, 'salt', aim.x, aim.y)!, selection: null };
        break;
      default:
        throw new Error(`a stranger cannot tap ${aim.kind}`);
    }
  }
  throw new Error('no dawn after 20 steps');
}

describe('first-night: a stranger plays', () => {
  it('F8.1: following only the aim of each step, a stranger wins the Prologue in at most 8 clicks from the title', () => {
    const { steps, clicks } = stranger();
    expect(steps).toEqual(['spec', 'ring', 'watch', 'lost', 'salt', 'tile', 'again', 'watch', 'dawn']);
    expect(clicks).toBeLessThanOrEqual(8);
    // Begin, the first page of the nights, the wisp's page, ring, try again, the salt, a tile, ring again.
    expect(clicks).toBe(8);
  });

  it('N2.7: with six nights and their challenges in the game, the stranger still wins the Prologue in 8 clicks: the way in is Begin and the first page, and the first page is the Prologue', () => {
    expect(LEVELS[0]).toBe(PROLOGUE);
    const { clicks } = stranger();
    expect(clicks).toBe(8);
    expect(script).toContain('MAX_PROLOGUE_CLICKS = 8');
  });

  it('F8.1: the script knows nothing of the game but where the guide points: no tool, card, slot or button of the play screen is named in it', () => {
    expect(script).toContain('[data-guide-aim]');
    for (const knowledge of ['data-tool', 'data-card', 'hk-slot', '#ring', '#retry', '#next', 'salt', 'bell']) expect(script, knowledge).not.toContain(knowledge);
    expect(script).toContain('MAX_PROLOGUE_CLICKS = 8');
    expect(script).toContain('localStorage.length');
  });

  it('F8.1: the script prints the steps and the click count, and fails with a message and a non-zero exit', () => {
    expect(script).toContain('new-player: ok, the Prologue was won in');
    expect(script).toContain('process.exit(1)');
    expect(script).toContain('stuck on step');
  });

  it('F8.2: with a browser, the script plays the built app: the Prologue is won in at most 8 clicks, then Night I follows its first-visit steps', async () => {
    const mod = (await import(/* @vite-ignore */ join(repo, 'scripts/new-player.mjs'))) as Module;
    if (!mod.hasBrowser()) return;
    const report = await mod.newPlayer({ viewport: { width: 1280, height: 720 } });
    expect(report.prologue.clicks).toBeLessThanOrEqual(mod.MAX_PROLOGUE_CLICKS);
    expect(report.prologue.steps.map((s) => s.step)).toEqual(['spec', 'ring', 'lost', 'salt', 'tile', 'again', 'dawn']);
    expect(report.night1.steps.map((s) => s.step)).toEqual(['tool-bell', 'tile-bell', 'cards', 'cards-slots', 'card-1', 'slot-1', 'ring', 'won']);
    expect(report.prologue.steps.find((s) => s.step === 'spec')!.text).toBe('This is the wisp\u2019s spec. Every bell, it does this line.');
  }, 240_000);
});
