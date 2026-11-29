// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_BEAT_MS, mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { runCheck } from '../src/check';
import { PRESETS } from '../src/level';
import { reportText } from '../src/report';
import { freshRules, insertRule } from '../src/rules';
import { COPIED, COPY_FALLBACK } from '../src/view/verdict';
import { fakeCtx } from './fixtures/fake-ctx';
import type { FakeCtx } from './fixtures/fake-ctx';
import { testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

let root: HTMLElement;
let app: ScareCueApp;
let rig: TestServices;
let canvas: FakeCtx;

function open(options: Parameters<typeof testServices>[0] = {}): void {
  app?.destroy();
  rig = testServices(options);
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  canvas = fakeCtx();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => canvas.ctx) as never);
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
const choose = (name: string, value: string) => {
  const select = q<HTMLSelectElement>(`.sc-composer [data-field="${name}"]`);
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};
const check = () => click('.sc-check');
/** Starts a check and lets the beat pass, so that the footage has begun. */
const run = () => {
  check();
  rig.advance(CHECK_BEAT_MS);
};
/** Lets the footage play to its end. */
const play = () => rig.advance(620 * 14);
const insertPreset = (id: string) => {
  click(`[data-preset="${id}"]`);
  click('.sc-insert');
};
const marks = (actor: string) => qa(`.hk-spec[data-actor="${actor}"] .hk-line`).map((l) => l.dataset.mark);
const verdict = () => q('.sc-verdict');
const states = () => qa('.sc-safety .sc-rule').map((r) => r.querySelector('.sc-state-text')!.textContent);
const position = () => q('.hk-position').textContent;

describe('check flow', () => {
  it('C3.1: the check button runs the check, is disabled while the monitor searches, and shows the result after the beat', () => {
    expect(q<HTMLButtonElement>('.sc-check').disabled).toBe(false);
    check();
    expect(q<HTMLButtonElement>('.sc-check').disabled).toBe(true);
    expect(q('.sc-check').getAttribute('aria-busy')).toBe('true');
    expect(q('.sc-status').textContent).toBe('Checking every walk a visitor could take through the house.');
    expect(verdict().textContent).toBe('');
    rig.advance(CHECK_BEAT_MS - 1);
    expect(verdict().textContent).toBe('');
    rig.advance(1);
    expect(verdict().textContent).not.toBe('');
    expect(q<HTMLButtonElement>('.sc-check').disabled).toBe(false);
    expect(q('.sc-check').getAttribute('aria-busy')).toBe('false');
  });

  it('C3.1: a second press during the beat does nothing', () => {
    check();
    click('.sc-check');
    rig.advance(CHECK_BEAT_MS);
    expect(q('.hk-position').textContent).toMatch(/^Bell \d of 2$/);
  });

  it('C3.2: with the default rules the footage of the shortest counterexample starts playing, bell by bell, on the kit\'s replay bar', () => {
    run();
    expect(q('.sc-monitor .hk-replay')).not.toBeNull();
    expect(position()).toBe('Bell 0 of 2');
    expect(q('.hk-play').textContent).toBe('Pause');
    rig.advance(620);
    expect(position()).toBe('Bell 1 of 2');
    rig.advance(620);
    expect(position()).toBe('Bell 2 of 2');
    expect(q('.hk-play').textContent).toBe('Replay');
  });

  it('C3.2: while the footage plays the lit line of each bell follows the cursor, and the tally counts the bells it ran', () => {
    run();
    expect(marks('jump-scare')).toEqual(['idle']);
    rig.advance(620);
    expect(marks('jump-scare')).toEqual(['lit']);
    // The visitor is not near the fog machine on bell 1, so its first line is false and the second one runs.
    expect(marks('fog machine')).toEqual(['false', 'lit']);
    expect(q('.hk-spec[data-actor="jump-scare"] .hk-tally').textContent).toBe('\u00D71');
    rig.advance(620);
    expect(q('.hk-spec[data-actor="jump-scare"] .hk-tally').textContent).toBe('\u00D72');
  });

  it('C3.3: an unsafe result marks both rules violated with their bells, in words and with a text mark', () => {
    run();
    expect(states()).toEqual(['violated at bell 5', 'violated at bell 2']);
    expect(qa('.sc-safety .sc-glyph').map((g) => g.textContent)).toEqual(['\u2717', '\u2717']);
    expect(qa('.sc-safety .sc-rule').every((r) => r.classList.contains('sc-state-violated'))).toBe(true);
  });

  it('C3.3: with one fix in the property that it fixes has no failure found, and the other is violated', () => {
    insertPreset('jump-scare-fix');
    run();
    expect(states()).toEqual(['violated at bell 5', 'no failure found']);
    expect(qa('.sc-safety .sc-rule').map((r) => r.className.includes('sc-state-open'))).toEqual([false, true]);
  });

  it('C3.4: the explanation names the bell, the prop, the line and its text, and the safety rule it broke', () => {
    run();
    expect(q('.sc-verdict').classList.contains('bad')).toBe(true);
    expect(q('.sc-head-line').textContent).toBe('S2 broke at bell 2.');
    const items = qa('.sc-why li').map((l) => l.textContent);
    expect(items[0]).toBe(
      'Bell 2: the jump-scare ran line 1 of its spec, \u201cWHEN a visitor is near, THE jump-scare SHALL trigger.\u201d That broke S2: THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.',
    );
    expect(items[1]).toBe('The shortest walk that does it takes 2 bells.');
    const stats = qa('.sc-verdict .sc-stat').map((s) => s.textContent);
    expect(stats[0]).toMatch(/^Shortest failing walk: 2 bells \u00B7 [\d,]+ states searched$/);
    expect(stats[1]).toBe('Also broken: S1 at bell 5.');
  });

  it('C3.5: at the last bell the line that caused the failure is struck out in the book, and before it is not', () => {
    run();
    rig.advance(620);
    expect(qa('.hk-mark-struck')).toHaveLength(0);
    rig.advance(620);
    const struck = qa('.hk-mark-struck');
    expect(struck).toHaveLength(1);
    expect(struck[0]!.dataset.actor).toBe('jump-scare');
    expect(struck[0]!.querySelector('.hk-txt')!.textContent).toBe('WHEN a visitor is near, THE jump-scare SHALL trigger.');
    expect(struck[0]!.querySelector('.hk-glyph')!.textContent).toBe('\u2717');
    click('.hk-back');
    expect(qa('.hk-mark-struck')).toHaveLength(0);
  });

  it('C3.5: the monitor draws the broken property in the failure colour at the last bell', () => {
    run();
    play();
    canvas.calls.length = 0;
    rig.paint(1000);
    expect(canvas.of('fillText').map((c) => c[1])).toContain('S2 VIOLATED \u00B7 SCARE AT ARM\'S LENGTH');
    expect(canvas.sets('strokeStyle')).toContain('#8c1c13');
    expect(q('.sc-status').textContent).toBe('Bell 2 of 12. The jump-scare triggered with the visitor one step away. S2 is broken: scare at arm\'s length.');
  });

  it('C3.6: with both fixes at line 1 the verdict is green with the paths checked and the percentage still scared, read from the result', () => {
    insertPreset('exit-light-fix');
    insertPreset('jump-scare-fix');
    run();
    const text = verdict().textContent!;
    expect(q('.sc-verdict').classList.contains('good')).toBe(true);
    expect(q('.sc-head-line').textContent).toBe('Safe to open');
    expect(text).toContain('4,008,562 paths checked');
    expect(text).toContain('92% of them still get a jump-scare');
    expect(states()).toEqual(['holds', 'holds']);
    expect(qa('.sc-safety .sc-glyph').map((g) => g.textContent)).toEqual(['\u2713', '\u2713']);
  });

  it('C3.6: the monitor shows a sample walk of 12 bells and ends on ALL PATHS CLEAR', () => {
    insertPreset('exit-light-fix');
    insertPreset('jump-scare-fix');
    run();
    expect(position()).toBe('Bell 0 of 12');
    play();
    expect(position()).toBe('Bell 12 of 12');
    canvas.calls.length = 0;
    rig.paint(5000);
    const texts = canvas.of('fillText').map((c) => c[1]);
    expect(texts).toContain('ALL PATHS CLEAR');
    expect(texts).toContain('SAMPLE WALK');
    expect(q('.sc-status').textContent).toContain('All paths clear. This was one of the walks that were checked.');
    expect(qa('.hk-mark-struck')).toHaveLength(0);
  });

  it('C3.8: every number in the verdict is the kit\'s result for the rules on the page', () => {
    insertPreset('exit-light-fix');
    insertPreset('jump-scare-fix');
    run();
    let rules = freshRules();
    for (const id of ['exit-light-fix', 'jump-scare-fix']) {
      const preset = PRESETS.find((p) => p.id === id)!;
      rules = insertRule(rules, preset.actor, 0, preset.rule)!;
    }
    const outcome = runCheck(rules);
    if (outcome.result.verdict !== 'safe') throw new Error('expected safe');
    const text = verdict().textContent!;
    expect(text).toContain(`${outcome.result.paths.toLocaleString('en-US')} paths checked`);
    expect(text).toContain(`${outcome.coveragePct}% of them`);
    expect(text).toContain(`${outcome.result.states.toLocaleString('en-US')} states searched`);
  });

  it('C3.9: the decoy alone leaves the result unsafe', () => {
    insertPreset('fog-machine-decoy');
    run();
    expect(q('.sc-verdict').classList.contains('bad')).toBe(true);
    expect(states()).toEqual(['violated at bell 5', 'violated at bell 2']);
  });

  it('C3.9: both fixes at line 2 are still unsafe, and the explanation says the rule is shadowed', () => {
    for (const [actor, preset] of [['exit light', 'exit-light-fix'], ['jump-scare', 'jump-scare-fix']] as const) {
      click(`[data-preset="${preset}"]`);
      choose('actor', actor);
      choose('at', '1');
      click('.sc-insert');
    }
    run();
    expect(q('.sc-verdict').classList.contains('bad')).toBe(true);
    expect(qa('.sc-why li').map((l) => l.textContent)).toContain('Line 2 of the jump-scare (your rule) never fired: line 1 was true first, so it shadowed it at bell 2.');
  });

  it('C3.7: inserting or removing a rule discards the result: the footage stops, the marks go idle, and the verdict and report go away', () => {
    run();
    rig.advance(620);
    expect(q('.sc-report').hidden).toBe(false);
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    expect(verdict().textContent).toBe('');
    expect(q('.sc-report').hidden).toBe(true);
    expect(states()).toEqual(['not checked', 'not checked']);
    expect(position()).toBe('Bell 0 of 0');
    expect(qa('.hk-line').every((l) => l.dataset.mark === 'idle')).toBe(true);
    expect(q('.hk-play').textContent).toBe('Play');
    rig.advance(620 * 5);
    expect(position()).toBe('Bell 0 of 0');
  });

  it('C3.7: removing a rule and Remove all rules discard the result as well', () => {
    insertPreset('jump-scare-fix');
    run();
    expect(verdict().textContent).not.toBe('');
    click('.hk-rm');
    expect(verdict().textContent).toBe('');
    insertPreset('jump-scare-fix');
    run();
    click('.sc-clear');
    expect(verdict().textContent).toBe('');
    expect(q('.sc-report').hidden).toBe(true);
  });

  it('C3.7: a change during the beat cancels the result that was on its way', () => {
    check();
    click('[data-preset="jump-scare-fix"]');
    click('.sc-insert');
    rig.advance(CHECK_BEAT_MS * 3);
    expect(verdict().textContent).toBe('');
    expect(q<HTMLButtonElement>('.sc-check').disabled).toBe(false);
  });

  it('C6.2: with no footage every line is idle and has no tally; during footage the marks are the kit\'s', () => {
    expect(qa('.hk-line').every((l) => l.dataset.mark === 'idle')).toBe(true);
    expect(qa('.hk-tally').every((t) => t.textContent === '')).toBe(true);
    run();
    rig.advance(620);
    expect(qa('.hk-line').some((l) => l.dataset.mark === 'lit')).toBe(true);
    click('.hk-start');
    expect(qa('.hk-line').every((l) => l.dataset.mark === 'idle')).toBe(true);
  });

  it('C5.7: the status line says the bell in words as the footage plays', () => {
    expect(q('.sc-status').textContent).toBe('Standby. Press Check all visitor paths to watch the walks.');
    run();
    expect(q('.sc-status').textContent).toBe('Bell 0 of 12. The visitor stands at the entrance.');
    rig.advance(620 * 2);
    expect(q('.sc-status').textContent).toContain('The jump-scare triggered with the visitor one step away.');
    expect(q('canvas').getAttribute('aria-label')).toContain('The jump-scare triggered');
  });

  it('C5.5: with reduced motion the footage does not play by itself: it stops on the last bell and the check has no beat', () => {
    open({ reduced: true });
    check();
    rig.advance(0);
    expect(position()).toBe('Bell 2 of 2');
    expect(q('.hk-play').textContent).toBe('Replay');
    expect(qa('.hk-mark-struck')).toHaveLength(1);
    rig.advance(620 * 5);
    expect(position()).toBe('Bell 2 of 2');
    click('.hk-back');
    expect(position()).toBe('Bell 1 of 2');
  });

  it('C4.1: the report appears with the result, and has the report text of the outcome', () => {
    expect(q('.sc-report').hidden).toBe(true);
    run();
    expect(q('.sc-report').hidden).toBe(false);
    expect(q('.sc-report pre').textContent).toBe(reportText(runCheck(freshRules())));
    expect(q('.sc-report pre').textContent).toContain('Result: UNSAFE');
  });

  it('C4.3: Copy writes exactly the report text to the clipboard and says Copied', async () => {
    run();
    click('.sc-copy');
    await vi.waitFor(() => expect(q('.sc-copy-note').textContent).toBe(COPIED));
    expect(rig.copied).toEqual([q('.sc-report pre').textContent]);
    expect(COPIED).toBe('Copied');
  });

  it('C4.3: when the clipboard is missing or refuses, the text is selected and the note says to press Ctrl+C', async () => {
    for (const clipboard of ['none', 'fail'] as const) {
      open({ clipboard });
      run();
      click('.sc-copy');
      await vi.waitFor(() => expect(q('.sc-copy-note').textContent).toBe(COPY_FALLBACK));
      expect(rig.copied).toEqual([]);
    }
    expect(COPY_FALLBACK).toBe('Press Ctrl+C to copy');
  });

  it('C3.2: the replay bar can scrub and step back through the footage, and the book and the monitor follow', () => {
    insertPreset('exit-light-fix');
    insertPreset('jump-scare-fix');
    run();
    play();
    click('.hk-start');
    expect(position()).toBe('Bell 0 of 12');
    click('.hk-step');
    click('.hk-step');
    expect(position()).toBe('Bell 2 of 12');
    expect(q('.sc-status').textContent).toContain('Bell 2 of 12.');
    const scrub = q<HTMLInputElement>('.hk-scrub');
    scrub.value = '7';
    scrub.dispatchEvent(new Event('input', { bubbles: true }));
    expect(position()).toBe('Bell 7 of 12');
  });
});
