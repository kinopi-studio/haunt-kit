// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDEAS } from '../src/content';
import { LEVELS } from '../src/levels';
import { hashFor, parseRoute } from '../src/route';
import type { Route } from '../src/route';
import { REPO_URL, SCARE_CUE_URL, SPEC_LINT_URL, mountEnding } from '../src/screens/ending';
import { mountPlay } from '../src/screens/play';
import { continueRoute, mountTitle } from '../src/screens/title';
import type { Screen } from '../src/app';
import { levelSetups, planOfSetup } from '../src/pieces';
import { SEAL_IDS } from '../src/seals';
import { testServices } from './fixtures/services';

let root: HTMLElement;
let screen: Screen | null = null;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = null;
  vi.useRealTimers();
});
const ids = LEVELS.map((l) => l.id);

describe('the ending', () => {
  it('G7.3: #/ending is a route, and it round-trips', () => {
    expect(parseRoute('#/ending', ids)).toEqual({ screen: 'ending' });
    expect(hashFor({ screen: 'ending' })).toBe('#/ending');
    expect(parseRoute(hashFor({ screen: 'ending' }), ids)).toEqual({ screen: 'ending' });
    expect(parseRoute('#/ending/x', ids)).toEqual({ screen: 'title' });
  });

  it('G7.3: it lists the six ideas in order, each with its night and the seals earned for it', () => {
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    rig.services.progress.earnSeals('prologue', ['survive', 'lean', 'clean']);
    rig.services.progress.earnSeals('night1', ['survive']);
    rig.services.progress.earnSeals('night3', ['survive', 'clean']);
    screen = mountEnding(root, rig.services, () => {}, { screen: 'ending' });
    const items = [...root.querySelectorAll<HTMLElement>('.idea')];
    expect(items.map((i) => i.querySelector('h3')!.textContent)).toEqual([
      'Condition and action',
      'Rule order and shadowing',
      'Boundaries',
      'Side effects',
      'Contradiction and change',
      'The whole spec',
    ]);
    expect(items.map((i) => i.dataset.level)).toEqual(IDEAS.map((i) => i.id));
    expect(items.map((i) => i.querySelector('.idea-night')!.textContent)).toEqual(['Prologue', 'Night I', 'Night II', 'Night III', 'Night IV', 'Night V']);
    const earned = items.map((i) => [...i.querySelectorAll('.seal.earned')].map((s) => (s as HTMLElement).dataset.seal));
    expect(earned).toEqual([['survive', 'lean', 'clean'], ['survive'], [], ['survive', 'clean'], [], []]);
    for (const item of items) expect([...item.querySelectorAll('.seal')].map((s) => (s as HTMLElement).dataset.seal)).toEqual([...SEAL_IDS]);
    expect(root.querySelector('h2')!.textContent).toBeTruthy();
  });

  it('G7.4: it links to Scare Cue with "Now check a real haunted house" and to the repository, and has a way back to the nights', () => {
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    screen = mountEnding(root, rig.services, () => {}, { screen: 'ending' });
    const scare = root.querySelector<HTMLAnchorElement>('a[data-link="scare-cue"]')!;
    expect(scare.textContent).toBe('Now check a real haunted house');
    expect(scare.getAttribute('href')).toBe(SCARE_CUE_URL);
    expect(SCARE_CUE_URL).toBe('../scare-cue/');
    const repo = root.querySelector<HTMLAnchorElement>('a[data-link="repository"]')!;
    expect(repo.getAttribute('href')).toBe(REPO_URL);
    expect(REPO_URL).toBe('https://github.com/kinopi-studio/haunt-kit');
    expect(root.querySelector<HTMLAnchorElement>('.screen-bar a')!.getAttribute('href')).toBe('#/nights');
    expect(root.querySelector('button.mute')).not.toBeNull();
  });

  it('L15.1: the ending links to ../spec-lint/ with an ink link of its own, outside the actions, and the actions stay one primary object and one ink link', () => {
    const rig = testServices();
    rig.services.progress.markCleared('night5');
    screen = mountEnding(root, rig.services, () => {}, { screen: 'ending' });
    const link = root.querySelector<HTMLAnchorElement>('a[data-link="spec-lint"]')!;
    expect(link.getAttribute('href')).toBe(SPEC_LINT_URL);
    expect(SPEC_LINT_URL).toBe('../spec-lint/');
    expect(link.className).toBe('ink');
    expect(link.textContent).toBe('Lint a spec of your own');
    expect(link.closest('.ending-actions')).toBeNull();
    expect([...root.querySelectorAll('.ending-actions a')].map((a) => a.className)).toEqual(['btn primary big', 'ink']);
  });

  it('G7.3: before Night V has been cleared the ending sends the player to the level select, and shows nothing', () => {
    const rig = testServices();
    const routes: Route[] = [];
    screen = mountEnding(root, rig.services, (r) => routes.push(r), { screen: 'ending' });
    expect(routes).toEqual([{ screen: 'nights' }]);
    expect(root.querySelector('.idea')).toBeNull();
  });

  it('G7.3: the dawn of Night IV offers Night V, and the dawn of Night V "Read the last page", which opens the ending', () => {
    vi.useFakeTimers();
    const rig = testServices();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'night5' });
    const level = LEVELS.find((l) => l.id === 'night5')!;
    const plan = planOfSetup(level, levelSetups(level).setups.find((s) => s.items.length === level.items.length)!);
    const scene = rig.scenes.at(-1)!;
    for (const piece of plan.items) {
      root.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
      scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
      root.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    for (const [actor, list] of Object.entries(plan.lists)) {
      list.forEach((entry, at) => {
        if (entry.t !== 'card') return;
        root.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
        root.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
      });
    }
    root.querySelector<HTMLElement>('#ring')!.click();
    vi.advanceTimersByTime(20000);
    const next = root.querySelector<HTMLButtonElement>('#next')!;
    expect(next.textContent).toBe('Read the last page');
    next.click();
    expect(window.location.hash).toBe('#/ending');
    expect(rig.services.progress.isCleared('night5')).toBe(true);
    window.location.hash = '';
  });
});

describe('Continue on the title', () => {
  it('G7.5: Continue is not shown before a night is cleared, and is shown after', () => {
    const fresh = testServices();
    screen = mountTitle(root, fresh.services, () => {}, { screen: 'title' });
    expect(root.querySelector<HTMLElement>('#continue')!.hidden).toBe(true);
    screen.destroy();
    root.replaceChildren();
    const played = testServices();
    played.services.progress.markCleared('prologue');
    screen = mountTitle(root, played.services, () => {}, { screen: 'title' });
    expect(root.querySelector<HTMLElement>('#continue')!.hidden).toBe(false);
    expect(root.querySelector('#continue')!.textContent).toBe('Continue');
    expect(root.querySelector('.title-actions .primary')!.textContent).toBe('Begin');
  });

  it('G7.5: Continue opens the first night that has not been cleared, or the level select when all are', () => {
    expect(continueRoute(ids, ['prologue'])).toEqual({ screen: 'night', id: 'night1' });
    expect(continueRoute(ids, ['prologue', 'night1', 'night3'])).toEqual({ screen: 'night', id: 'night2' });
    expect(continueRoute(ids, ['night5'])).toEqual({ screen: 'night', id: 'prologue' });
    expect(continueRoute(ids, ids)).toEqual({ screen: 'nights' });
    const rig = testServices();
    rig.services.progress.markCleared('prologue');
    rig.services.progress.markCleared('night1');
    const routes: Route[] = [];
    screen = mountTitle(root, rig.services, (r) => routes.push(r), { screen: 'title' });
    root.querySelector<HTMLElement>('#continue')!.click();
    expect(routes).toEqual([{ screen: 'night', id: 'night2' }]);
  });
});
