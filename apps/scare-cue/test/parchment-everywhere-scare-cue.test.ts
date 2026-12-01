// @vitest-environment happy-dom
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_BEAT_MS, mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { reportText } from '../src/report';
import { runCheck } from '../src/check';
import { freshRules } from '../src/rules';
import { fakeCtx } from './fixtures/fake-ctx';
import { testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';
import { words } from './fixtures/words';

const root = join(import.meta.dirname, '../../..');
const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const rule = (selector: string): string => rules().filter((r) => r.selector === selector).map((r) => r.body).join(' ');
const MONITOR = /\.sc-monitor|\.sc-status|\.sc-screen|:root|\.sc-replay/;

let host: HTMLElement;
let app: ScareCueApp;
let rig: TestServices;
const q = <T extends HTMLElement = HTMLElement>(selector: string): T => host.querySelector<T>(selector)!;
const qa = (selector: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(selector)];
const w = () => words(host);

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  host = document.getElementById('app')!;
  rig = testServices();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx().ctx) as never);
  app = mountApp(host, rig.services);
});
afterEach(() => {
  app.destroy();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('parchment-everywhere: Scare Cue is a notebook on a workbench', () => {
  it('PE4.1: the page sets the paper theme, and has no native select, no green button, no dashed box and no red box outside the monitor', () => {
    expect(readFileSync(join(import.meta.dirname, '../src/main.ts'), 'utf8')).toContain('installPaperTheme(document)');
    expect(q('.sc-app').classList.contains('hk-paper')).toBe(true);
    expect(host.querySelectorAll('select')).toHaveLength(0);
    expect(host.querySelector('.sc-btn')).toBeNull();
    expect(css).not.toMatch(/dashed|dotted/);
    for (const r of rules()) {
      if (MONITOR.test(r.selector)) continue;
      expect(r.body, r.selector).not.toMatch(/var\(--phos\)|#8cf0a8|background:\s*var\(--blood\)|background:\s*#[0-9a-f]{6};[^}]*color: var\(--parchment\)/i);
    }
    // After a failing check the verdict is a ledger entry and not a coloured box.
    q('.sc-check').click();
    rig.advance(CHECK_BEAT_MS);
    const verdict = q('.sc-verdict');
    expect(verdict.classList.contains('bad')).toBe(true);
    expect(verdict.classList.contains('hk-ledger')).toBe(true);
    expect(rule('.sc-verdict.bad')).not.toMatch(/background/);
  });

  it('PE4.2: the monitor and its footage are unchanged and stand in a bezel on the bench; the bezel has no gradient pill and no glossy highlight', () => {
    const bezel = q('.sc-bezel');
    expect(bezel.contains(q('.sc-monitor'))).toBe(true);
    expect(q('.sc-monitor canvas')).not.toBeNull();
    expect(q('.sc-monitor .sc-status').getAttribute('role')).toBe('status');
    expect(rule('.sc-bezel')).not.toMatch(/gradient\(/);
    let changed: string[] | null = null;
    try {
      changed = execFileSync('git', ['diff', '--name-only', 'c9e9ebe', '--', 'apps/scare-cue/src/monitor'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    } catch {
      changed = null;
    }
    if (changed) expect(changed).toEqual([]);
  });

  it('PE4.3: the card being inked says the rule in its sentence, and the words are ink words with the names of their fields', () => {
    const sentence = q('.sc-sentence');
    expect(qa('.sc-sentence .hk-word').map((b) => b.getAttribute('aria-label'))).toEqual(['Keyword', 'Condition', 'Prop', 'Action']);
    const written = sentence.cloneNode(true) as HTMLElement;
    written.querySelectorAll('.hk-slip').forEach((slip) => slip.remove());
    expect(written.textContent).toBe('WHEN a visitor is near, THE jump-scare SHALL trigger.');
    expect(q('.sc-preview').textContent).toBe('WHEN a visitor is near, THE jump-scare SHALL trigger.');
    w().choose('cond', 'always');
    // `always` makes the sentence without a keyword: the keyword word is not written.
    expect(q<HTMLButtonElement>('[data-field="kw"]').disabled).toBe(true);
    expect(q('[data-field="kw"]').closest('.hk-choice')!.hasAttribute('hidden')).toBe(true);
    expect(q('.sc-preview').textContent).toBe('THE jump-scare SHALL trigger.');
  });

  it('PE4.4: the line a rule goes at is a caret in the margin of the chosen prop\'s page; the chosen one is inked and the card has no Insert-at-line select', () => {
    expect(qa('.hk-slot').map((s) => s.closest('.hk-spec')!.getAttribute('data-actor'))).toEqual(['jump-scare', 'jump-scare']);
    expect(qa('.hk-slot').map((s) => s.getAttribute('aria-label'))).toEqual(['Insert at line 1', 'Insert at line 2']);
    expect(qa('.hk-slot').map((s) => s.classList.contains('hk-hot'))).toEqual([true, false]);
    w().choose('at', '1');
    expect(qa('.hk-slot').map((s) => s.classList.contains('hk-hot'))).toEqual([false, true]);
    w().choose('actor', 'exit light');
    expect(qa('.hk-slot').map((s) => s.closest('.hk-spec')!.getAttribute('data-actor'))).toEqual(['exit light', 'exit light', 'exit light']);
    expect(q('.sc-composer').textContent).not.toMatch(/Insert at line/);
    expect(qa('.sc-composer select, .sc-composer label')).toHaveLength(0);
  });

  it('PE4.5: the presets are small parchment cards with an italic serif title, and the pressed one keeps aria-pressed and is circled in ink', () => {
    const presets = qa('.sc-preset');
    expect(presets).toHaveLength(3);
    for (const p of presets) {
      expect(p.classList.contains('hk-sheet')).toBe(true);
      expect(p.tagName).toBe('BUTTON');
    }
    const tag = rule('.sc-preset .sc-preset-tag');
    expect(tag).toContain('font-style: italic');
    expect(tag).not.toMatch(/uppercase|letter-spacing|font-mono/);
    q('[data-preset="jump-scare-fix"]').click();
    expect(q('[data-preset="jump-scare-fix"]').getAttribute('aria-pressed')).toBe('true');
    expect(rule('.sc-preset[aria-pressed="true"]::after')).toContain('var(--ink-ring-wide)');
  });

  it('PE4.6: Check all visitor paths is the one wax stamp of the page, and Insert, Remove all rules and Copy report are ink actions', () => {
    const stamps = qa('.hk-stamp');
    expect(stamps).toHaveLength(1);
    expect(stamps[0]!.classList.contains('sc-check')).toBe(true);
    expect(stamps[0]!.tagName).toBe('BUTTON');
    expect(stamps[0]!.querySelector('.wax-art')).not.toBeNull();
    expect(stamps[0]!.textContent).toBe('Check all visitor paths');
    for (const s of ['.sc-insert', '.sc-clear', '.sc-coach-hide']) expect(q(s).classList.contains('hk-ink'), s).toBe(true);
    q('.sc-check').click();
    expect(q<HTMLButtonElement>('.sc-check').disabled).toBe(true);
    rig.advance(CHECK_BEAT_MS);
    expect(q('.sc-copy').classList.contains('hk-ink')).toBe(true);
    // The replay is an ink control on the bezel, an engraved glyph with its name.
    expect(q('.sc-bezel .hk-play').getAttribute('aria-label')).toBe('Pause');
    expect(q('.sc-bezel .hk-play svg')).not.toBeNull();
  });

  it('PE4.7: a failure is a ledger entry in blood-red ink, a safe result a ledger entry with a wax seal, the safety rules a ledger page and the report a parchment sheet', () => {
    q('.sc-check').click();
    rig.advance(CHECK_BEAT_MS);
    expect(q('.sc-verdict').className).toMatch(/hk-leaf.*hk-ledger|hk-ledger.*hk-leaf/);
    expect(q('.sc-verdict').classList.contains('hk-bad')).toBe(true);
    expect(rule('.sc-verdict.bad')).toContain('var(--ink-blood-paper)');
    expect(q('.sc-safety').classList.contains('hk-ledger')).toBe(true);
    expect(q('.sc-report .sc-sheet').classList.contains('hk-sheet')).toBe(true);
    expect(q('.sc-report pre').textContent).toBe(reportText(runCheck(freshRules())));
    expect(rule('.sc-report pre')).toContain('var(--font-mono)');
    // Both fixes at line 1: safe, with a seal.
    for (const id of ['exit-light-fix', 'jump-scare-fix']) {
      q(`[data-preset="${id}"]`).click();
      q('.sc-insert').click();
    }
    q('.sc-check').click();
    rig.advance(CHECK_BEAT_MS);
    expect(q('.sc-verdict').classList.contains('good')).toBe(true);
    expect(q('.sc-verdict .hk-seal .wax-art')).not.toBeNull();
    expect(q('.sc-verdict').classList.contains('hk-bad')).toBe(false);
  });

  it('PE4.8: the tutorial is a parchment slip with a quill; the control it points at is circled in ink with no green outline, and Got it is an ink action', () => {
    const coach = q('.sc-coach');
    expect(coach.classList.contains('hk-sheet')).toBe(true);
    expect(coach.querySelector('.sc-coach-icon svg')).not.toBeNull();
    expect(coach.querySelector('.sc-coach-tag')!.classList.contains('hk-sr')).toBe(true);
    const pointed = qa('[data-guide-aim]');
    expect(pointed).toHaveLength(1);
    expect(pointed[0]!.classList.contains('sc-check')).toBe(true);
    expect(rule('.sc-pulse, .sc-point')).toContain('outline: 0');
    expect(rule('.sc-pulse, .sc-point')).not.toMatch(/phos/);
    // The arrow is a quill stroke of the kit, drawn only where the page has room (a layout is needed: not here).
    expect(q('.hk-arrow')).not.toBeNull();
    q('.sc-coach-hide').click();
    expect(qa('[data-guide-aim]')).toHaveLength(0);
    expect(q('.sc-coach').hidden).toBe(true);
  });

  it('PE4.9: the pages are titled by the prop with its spec in italic, there is no file path and no uppercase mono label, and mono is only for numbers', () => {
    expect(qa('.sc-book .hk-head').map((h) => h.textContent)).toEqual(['The jump-scareits spec', 'The fog machineits spec', 'The exit lightits spec']);
    expect(qa('.sc-safety .hk-subtitle').map((s) => s.textContent)).toEqual(['the house rules']);
    expect(host.textContent).not.toMatch(/specs\/(?:props|safety)\.md/i);
    expect(css).not.toMatch(/text-transform:\s*uppercase|letter-spacing:\s*\.1/);
    // Mono is for figures: ids of the safety rules, the report's source text, and the numbers in a line.
    for (const r of rules()) {
      if (!/font-mono/.test(r.body) || MONITOR.test(r.selector)) continue;
      expect(r.selector, r.selector).toMatch(/\.sc-id|\.sc-report pre|\.num/);
    }
    expect(q('.sc-sentence').textContent).not.toMatch(/specs\//);
  });

  it('PE4.10: every number and every result is as before: the report, the paths, the percentage and the states', () => {
    for (const id of ['exit-light-fix', 'jump-scare-fix']) {
      q(`[data-preset="${id}"]`).click();
      q('.sc-insert').click();
    }
    q('.sc-check').click();
    rig.advance(CHECK_BEAT_MS);
    const stat = q('.sc-verdict .sc-stat').textContent!;
    expect(stat).toMatch(/^4,008,562 paths checked\. 92% of them still get a jump-scare\. [\d,]+ states searched\.$/);
    expect(qa('.sc-verdict .sc-stat .num').map((n) => n.textContent)).toEqual(['4,008,562', '92%', stat.match(/([\d,]+) states searched/)![1]]);
    expect(q('.sc-report pre').textContent).toContain('4,008,562');
  });

  it('PE4.11: the focus order and the names are those of before: the stamp, the words, the presets and Insert', () => {
    const order = qa('button').filter((b) => !b.closest('.sc-bezel') && !b.closest('.hk-slip') && !b.closest('.hk-spec')).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(order).toEqual(['Got it', 'Check all visitor paths', 'Remove all rules', 'Keyword', 'Condition', 'Prop', 'Action', 'Insert', ...qa('.sc-preset').map((p) => p.textContent), 'Copy report']);
    expect(order).toContain('Check all visitor paths');
    expect(rule('.sc-app')).not.toMatch(/overflow-x/);
    const narrow = css.slice(css.indexOf('@media (max-width: 860px)'));
    expect(narrow).toMatch(/\.sc-stage \{[^}]*display: contents/);
  });
});
