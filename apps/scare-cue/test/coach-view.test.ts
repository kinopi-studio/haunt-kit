// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_BEAT_MS, mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { safeStorage } from '../src/storage';
import type { StorageLike } from '../src/storage';
import { fakeCtx } from './fixtures/fake-ctx';
import { testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

let root: HTMLElement;
let app: ScareCueApp;
let rig: TestServices;

function open(options: Parameters<typeof testServices>[0] = {}): void {
  app?.destroy();
  rig = testServices(options);
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx().ctx) as never);
  app = mountApp(root, rig.services);
}

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '';
  open();
});
afterEach(() => {
  app.destroy();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const q = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const click = (selector: string) => q(selector).click();
const run = () => {
  click('.sc-check');
  rig.advance(CHECK_BEAT_MS);
};
const pulsing = () => qa('.sc-pulse, .sc-point').map((e) => e.dataset.preset ?? e.className.split(' ').find((c) => c.startsWith('sc-') && !['sc-btn', 'sc-pulse', 'sc-point'].includes(c)) ?? e.tagName);
const text = () => q('.sc-coach-text').textContent!;
const visible = () => !q('.sc-coach').hidden;

describe('coach view', () => {
  it('C7.3: the first time the app opens the coach is shown and points at the check button', () => {
    expect(visible()).toBe(true);
    expect(q('.sc-coach-tag').textContent).toBe('Tutorial');
    expect(text()).toContain('Press Check all visitor paths');
    expect(pulsing()).toEqual(['sc-check']);
    expect(document.body.classList.contains('sc-coached')).toBe(true);
  });

  it('C7.1: after the unsafe check the coach points at the jump-scare preset, then Insert, then the check again', () => {
    run();
    expect(text()).toContain('Take the preset \u201cFix for the jump-scare\u201d');
    expect(pulsing()).toEqual(['jump-scare-fix']);
    click('[data-preset="jump-scare-fix"]');
    expect(text()).toContain('Press Insert');
    expect(pulsing()).toEqual(['sc-insert']);
    click('.sc-insert');
    expect(text()).toContain('Check again');
    expect(pulsing()).toEqual(['sc-check']);
  });

  it('C7.1: the coach follows the whole fix to the safe verdict, and then points at Copy report', () => {
    run();
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    run();
    expect(pulsing()).toEqual(['exit-light-fix']);
    expect(text()).toContain('The exit light went dark while the fog was on.');
    click('[data-preset="exit-light-fix"]');
    click('.sc-insert');
    run();
    expect(q('.sc-coach-tag').textContent).toBe('Done');
    expect(text()).toContain('Safe to open');
    expect(pulsing()).toEqual(['sc-copy']);
  });

  it('C7.1: while the monitor searches the coach says it is checking and points at nothing', () => {
    click('.sc-check');
    expect(text()).toContain('Checking every walk');
    expect(pulsing()).toEqual([]);
  });

  it('C7.2: a rule that is shadowed makes the coach point at its remove control', () => {
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    click('[data-preset="exit-light-fix"]');
    const at = q<HTMLSelectElement>('.sc-composer [data-field="at"]');
    at.value = '1';
    at.dispatchEvent(new Event('change', { bubbles: true }));
    click('.sc-insert');
    run();
    expect(text()).toContain('Your rule is shadowed');
    const pointed = qa('.sc-pulse');
    expect(pointed).toHaveLength(1);
    expect(pointed[0]!.classList.contains('hk-rm')).toBe(true);
    expect(pointed[0]!.closest('.hk-spec')!.getAttribute('data-actor')).toBe('exit light');
    pointed[0]!.click();
    // The preset is still in the form at line 2, so the coach now says to set line 1 and insert.
    expect(text()).toContain('Set the line to 1');
    expect(pulsing()).toEqual(['sc-insert']);
  });

  it('C7.3: Got it hides the coach and stores that it is done, and a second visit does not show it', () => {
    click('.sc-coach-hide');
    expect(visible()).toBe(false);
    expect(document.body.classList.contains('sc-coached')).toBe(false);
    expect(pulsing()).toEqual([]);
    expect(rig.storage.data.get('sc.coach')).toBe('done');
    const storage = rig.storage;
    open({ storage });
    expect(visible()).toBe(false);
    expect(pulsing()).toEqual([]);
  });

  it('C7.3: reaching a safe result stores that the coach is done, and a second visit does not show it', () => {
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    click('[data-preset="exit-light-fix"]');
    click('.sc-insert');
    expect(rig.storage.data.get('sc.coach')).toBeUndefined();
    run();
    expect(rig.storage.data.get('sc.coach')).toBe('done');
    expect(visible()).toBe(true);
    const storage = rig.storage;
    open({ storage });
    expect(visible()).toBe(false);
  });

  it('C7.3: a localStorage that fails does not break the coach, which is shown and then hidden for the rest of the visit', () => {
    const broken: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    // main.ts wraps localStorage with safeStorage, and the app only sees the wrapper.
    open({ storage: safeStorage(() => broken) });
    expect(visible()).toBe(true);
    expect(() => click('.sc-coach-hide')).not.toThrow();
    expect(visible()).toBe(false);
  });

  it('C7.4: the pointed-at control gets the pulse class, and with reduced motion a still outline instead', () => {
    expect(qa('.sc-pulse')).toHaveLength(1);
    expect(qa('.sc-point')).toHaveLength(0);
    open({ reduced: true });
    expect(qa('.sc-pulse')).toHaveLength(0);
    expect(qa('.sc-point')).toHaveLength(1);
  });

  it('C7.4: only one control is marked at a time', () => {
    run();
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    expect(qa('.sc-pulse').length).toBeLessThanOrEqual(1);
  });
});
