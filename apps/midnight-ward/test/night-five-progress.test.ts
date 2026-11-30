// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Router } from '../src/app';
import type { RouterHost, Screen } from '../src/app';
import { levelInfo } from '../src/content';
import { LEVELS } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { CHALLENGES, challengeOf } from '../src/levels-challenges';
import { levelSetups, planOfSetup } from '../src/pieces';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { continueRoute, mountTitle } from '../src/screens/title';
import { Progress, safeStorage } from '../src/storage';
import { MemoryStorage, testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

let host: HTMLElement;
let screen: Screen | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  host = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = null;
  vi.useRealTimers();
});

/** Puts the first surviving setup with every item on the board of the open screen, rings midnight and lets the night run to its end. */
function play(rig: TestServices, level: LevelDef): void {
  const setup = levelSetups(level).setups.find((s) => s.items.length === level.items.length)!;
  const plan = planOfSetup(level, setup);
  const scene = rig.scenes.at(-1)!;
  for (const piece of plan.items) {
    host.querySelector<HTMLElement>(`[data-tool="${piece.type}"]`)!.click();
    scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  for (const [actor, list] of Object.entries(plan.lists)) {
    list.forEach((entry, at) => {
      if (entry.t !== 'card') return;
      host.querySelector<HTMLElement>(`[data-card="${entry.c}"]`)!.click();
      host.querySelector<HTMLElement>(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`)!.click();
    });
  }
  host.querySelector<HTMLElement>('#ring')!.click();
  vi.advanceTimersByTime(20000);
}

/** Services in which the night of a challenge has been survived. */
function open(nightId: string, options: Parameters<typeof testServices>[0] = {}): TestServices {
  const rig = testServices(options);
  rig.services.progress.markCleared(nightId);
  return rig;
}

describe('playing a challenge', () => {
  it('N3.5: a challenge is played on the screen of a night, with its ring, hint, seals and replay, and has no diary page, coach or guide', () => {
    const challenge = challengeOf('prologue')!;
    const rig = open('prologue', { journal: true, guide: true });
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: challenge.id });
    expect(host.querySelector('#ring')).not.toBeNull();
    expect(host.querySelector('#ask')).not.toBeNull();
    expect(host.querySelector('.journal')).toBeNull();
    expect(host.querySelector<HTMLElement>('.coach')!.hidden).toBe(true);
    expect(host.querySelector('#guide-skip')).toBeNull();
    play(rig, challenge);
    expect(host.querySelector('.verdict.won')).not.toBeNull();
    expect([...host.querySelectorAll('.verdict .seal')].map((s) => (s as HTMLElement).dataset.seal)).toEqual(['survive', 'lean', 'clean']);
    expect(host.querySelector('.hk-replay')).not.toBeNull();
  });

  it('N3.6: the heading names the night and the challenge title, the line under it says the constraint, and the dawn offers Back to the nights', () => {
    for (const challenge of CHALLENGES.filter((c) => ['prologue-challenge', 'night3-challenge'].includes(c.id))) {
      const rig = open(challenge.challenge!.of);
      screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: challenge.id });
      const info = levelInfo(challenge);
      expect(host.querySelector('.heading .numeral')!.textContent).toBe(challenge.challenge!.of === 'prologue' ? 'Prologue' : 'Night III');
      expect(host.querySelector('.heading .concept')!.textContent).toBe(challenge.challenge!.title);
      expect(host.querySelector('.heading .challenge-mark')!.getAttribute('aria-label')).toBe('Challenge');
      expect(host.querySelector('.lesson')!.textContent).toBe(info.lesson);
      play(rig, challenge);
      const next = host.querySelector<HTMLButtonElement>('#next')!;
      expect(next.textContent).toBe('Back to the nights');
      next.click();
      expect(window.location.hash).toBe('#/nights');
      window.location.hash = '';
      screen.destroy();
      host.replaceChildren();
    }
  });
});

describe('the challenge is locked until its night is survived', () => {
  const routerFor = (rig: TestServices, hash: string) => {
    let current = hash;
    const listeners = new Set<() => void>();
    const fake: RouterHost = {
      getHash: () => current,
      setHash: (h) => {
        current = h;
        listeners.forEach((l) => l());
      },
      onChange: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
    const router = new Router(host, rig.services, { title: mountTitle, nights: mountLevels, night: mountPlay, ending: mountEnding }, fake);
    router.start();
    return { router, hash: () => current };
  };

  it('N4.1: a locked challenge opened by its address shows the level select, and an open one shows the night', () => {
    const locked = routerFor(testServices(), '#/night/night1-challenge');
    expect(locked.hash()).toBe('#/nights');
    expect(host.querySelector('.folios')).not.toBeNull();
    expect(host.querySelector('#ring')).toBeNull();
    locked.router.destroy();
    host.replaceChildren();
    const rig = open('night1');
    const unlocked = routerFor(rig, '#/night/night1-challenge');
    expect(unlocked.hash()).toBe('#/night/night1-challenge');
    expect(host.querySelector('#ring')).not.toBeNull();
    unlocked.router.destroy();
  });

  it('N4.1: the nights are never locked, and a challenge id is a route only for a level that exists', () => {
    const rig = testServices();
    const bad = routerFor(rig, '#/night/night9-challenge');
    expect(host.querySelector('.menu, .title-actions, #continue')).not.toBeNull();
    bad.router.destroy();
  });
});

describe('what a challenge keeps', () => {
  it('N4.5: a challenge beaten stays beaten across a reload, and a missing or failing localStorage does not break the game', () => {
    const storage = new MemoryStorage();
    new Progress(storage).markChallengeBeaten('night2-challenge');
    expect(new Progress(storage).challengeBeaten('night2-challenge')).toBe(true);
    expect(new Progress(storage).challengeBeaten('night1-challenge')).toBe(false);
    expect(storage.data.get('mw.challenges')).toBe('["night2-challenge"]');
    const refusing = safeStorage(() => ({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    }));
    const progress = new Progress(refusing);
    expect(() => progress.markChallengeBeaten('night1-challenge')).not.toThrow();
    expect(progress.challengeBeaten('night1-challenge')).toBe(true);
    expect(new Progress(safeStorage(() => null)).challengeBeaten('night1-challenge')).toBe(false);
    const garbage = new MemoryStorage();
    garbage.setItem('mw.challenges', '{"not":"a list"}');
    expect(new Progress(garbage).challengeBeaten('night1-challenge')).toBe(false);
  });

  it('N4.6: the seals a challenge earns are kept under its own id and leave the seals of its night as they were', () => {
    const challenge = challengeOf('night3')!;
    const rig = open('night3');
    rig.services.progress.earnSeals('night3', ['survive']);
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: challenge.id });
    play(rig, challenge);
    expect(rig.services.progress.sealsFor(challenge.id).length).toBeGreaterThan(0);
    expect(rig.services.progress.sealsFor('night3')).toEqual(['survive']);
  });

  it('N4.7: a challenge won is not a night cleared: Continue, the ending and the next night read the nights only', () => {
    const challenge = challengeOf('night5')!;
    const rig = open('night5');
    const before = rig.services.progress.cleared();
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: challenge.id });
    play(rig, challenge);
    expect(rig.services.progress.challengeBeaten(challenge.id)).toBe(true);
    expect(rig.services.progress.cleared()).toEqual(before);
    expect(rig.services.progress.isCleared(challenge.id)).toBe(false);
    screen.destroy();
    host.replaceChildren();
    // The ending still needs the nights, and a challenge of an earlier night does not stand in for one.
    const fresh = testServices();
    for (const c of CHALLENGES) fresh.services.progress.markChallengeBeaten(c.id);
    const routes: { screen: string }[] = [];
    screen = mountEnding(host, fresh.services, (r) => routes.push(r), { screen: 'ending' });
    expect(routes).toEqual([{ screen: 'nights' }]);
    expect(continueRoute(LEVELS.map((l) => l.id), fresh.services.progress.cleared())).toEqual({ screen: 'night', id: 'prologue' });
    expect(fresh.services.progress.cleared()).toEqual([]);
  });
});
