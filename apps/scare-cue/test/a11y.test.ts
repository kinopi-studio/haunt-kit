// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { paperThemeCss } from 'haunt-kit';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { fakeCtx } from './fixtures/fake-ctx';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Top-level rules of the stylesheet: selector and body. Media blocks are returned with their query. */
function rules(text: string): { query: string | null; selector: string; body: string }[] {
  const out: { query: string | null; selector: string; body: string }[] = [];
  const walk = (chunk: string, query: string | null): void => {
    let i = 0;
    while (i < chunk.length) {
      const open = chunk.indexOf('{', i);
      if (open === -1) break;
      const head = chunk.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < chunk.length && depth > 0) {
        if (chunk[j] === '{') depth++;
        if (chunk[j] === '}') depth--;
        j++;
      }
      const body = chunk.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head);
      else if (!head.startsWith('@keyframes')) out.push({ query, selector: head, body });
      i = j;
    }
  };
  walk(text, null);
  return out;
}
const all = rules(css);
const rule = (selector: string, query: string | null = null) => all.find((r) => r.selector === selector && r.query === query);
const px = (body: string, prop: string): number | null => {
  const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*(\\d+)px`).exec(body);
  return m ? Number(m[1]) : null;
};

describe('small screens, touch and motion', () => {
  it('C8.1: below 861 px the page is one column and the sections are ordered monitor, check, verdict, composer, book, safety, report', () => {
    const narrow = '@media (max-width: 860px)';
    expect(rule('.sc-stage', narrow)!.body).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(rule('.sc-left, .sc-right', narrow)!.body).toContain('display: contents');
    const order = (selector: string) => Number(/order:\s*(\d+)/.exec(rule(selector, narrow)!.body)![1]);
    // The tutorial bar stands between the monitor and the Check button (ui-polish P5.4).
    expect(['.sc-bezel', '.sc-coach', '.sc-controls', '.sc-verdict', '.sc-composer', '.sc-book', '.sc-safety', '.sc-report'].map(order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('C8.1: nothing can push the page sideways: grid children may shrink, the canvas is capped, and the body clips overflow', () => {
    expect(rule('.sc-left > *, .sc-right > *')!.body).toContain('min-width: 0');
    expect(rule('.sc-monitor canvas')!.body).toContain('max-width: 100%');
    expect(rule('body')!.body).toContain('overflow-x: hidden');
    expect(rule('.sc-report pre')!.body).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule('.sc-stage')!.body).toMatch(/minmax\(0,\s*3fr\)/);
  });

  it('C8.2: buttons, selects and presets are at least 36 px high', () => {
    expect(px(rule('.sc-preset')!.body, 'min-height')).toBeGreaterThanOrEqual(36);
    // The ink actions, the ink words and the words of a slip are the kit's paper theme (parchment-everywhere PE4.3, PE4.6).
    const theme = paperThemeCss();
    for (const selector of ['.hk-paper .hk-ink', '.hk-paper .hk-word', '.hk-paper .hk-option', '.hk-paper .hk-stamp']) {
      const at = theme.indexOf(`\n${selector} {`);
      expect(at, selector).toBeGreaterThan(-1);
      expect(px(theme.slice(at, theme.indexOf('}', at)), 'min-height'), selector).toBeGreaterThanOrEqual(36);
    }
  });

  it('C8.2: every control has a visible focus outline, and nothing depends on hover', () => {
    expect(rule('a:focus-visible, button:focus-visible, textarea:focus-visible, [tabindex]:focus-visible')!.body).toMatch(/outline:\s*2px solid/);
    for (const r of all) {
      if (r.selector.includes(':hover')) expect(r.selector, 'hover only decorates a button that also works without it').toMatch(/:hover:not\(:disabled\)/);
    }
    expect(css).not.toMatch(/:hover\s*\{[^}]*display:\s*none/);
  });

  it('C8.3: the reduced-motion block turns off every animation and transition', () => {
    const block = all.find((r) => r.query === '@media (prefers-reduced-motion: reduce)');
    expect(block).toBeDefined();
    expect(block!.body).toMatch(/animation:\s*none/);
    expect(block!.body).toMatch(/transition:\s*none/);
    expect(block!.selector).toContain('*');
  });

  it('C8.4: the palette is the one of game-feel.md and its CCTV layer', () => {
    // The ink, parchment, amber, teal and blood of the palette come from the kit's paper theme; the phosphor is the monitor's own.
    const root = paperThemeCss();
    for (const [name, value] of [['ink', '#0d0b0a'], ['parchment', '#e8d9b5'], ['amber', '#f2a541'], ['teal', '#7fd1c7'], ['blood', '#8c1c13']]) {
      expect(root, name).toContain(`--${name}: ${value}`);
    }
    expect(rule(':root')!.body).toContain('--phos: #8cf0a8');
  });

  it('C8.4: blood red is used only for failure: a violated rule, and the red verdict', () => {
    const uses = all.filter((r) => /var\(--blood\)|var\(--ink-blood-paper\)|#8c1c13|140,\s*28,\s*19/i.test(r.body));
    expect(uses.length).toBeGreaterThan(0);
    for (const r of uses) {
      if (r.selector === ':root') continue;
      expect(r.selector, r.selector).toMatch(/violated|\.bad\b/);
    }
  });

  it('C8.4: the source of the monitor uses blood red only for the REC dot and the failure layer', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/monitor/draw.ts'), 'utf8');
    const failure = source.indexOf('// The failure layer.');
    const before = source.slice(0, failure);
    const uses = [...before.matchAll(/BLOOD/g)].length;
    // The constant, and the REC dot.
    expect(uses).toBe(2);
    expect(before).toMatch(/ctx\.fillStyle = BLOOD;\s*ctx\.beginPath\(\);\s*ctx\.arc\(dotX/);
  });
});

describe('accessible names and live regions', () => {
  let root: HTMLElement;
  let app: ScareCueApp;

  beforeEach(() => {
    vi.useFakeTimers();
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx().ctx) as never);
    app = mountApp(root, testServices().services);
  });
  afterEach(() => {
    app.destroy();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('C8.2: every button, select, input and the canvas has an accessible name', () => {
    const named = (e: Element) => (e.getAttribute('aria-label') ?? '').trim() !== '' || (e.textContent ?? '').trim() !== '';
    const controls = [...root.querySelectorAll('button, select, input, canvas')];
    expect(controls.length).toBeGreaterThan(20);
    for (const control of controls) expect(named(control), `${control.tagName}.${control.className}`).toBe(true);
  });

  it('C8.2: the buttons are real buttons and the selects are real selects, so touch and keyboard work without scripts', () => {
    for (const b of root.querySelectorAll('button')) expect(['button', 'submit']).toContain((b as HTMLButtonElement).type);
    // The choices are ink words that open a listbox, not native selects (parchment-everywhere PE4.3).
    expect(root.querySelectorAll('select')).toHaveLength(0);
    expect([...root.querySelectorAll('.sc-composer .hk-word')].map((b) => b.getAttribute('aria-haspopup'))).toEqual(['listbox', 'listbox', 'listbox', 'listbox']);
  });

  it('C8.5: the verdict, the status line and the coach are live regions', () => {
    expect(root.querySelector('.sc-verdict')!.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('.sc-verdict')!.getAttribute('role')).toBe('status');
    expect(root.querySelector('.sc-status')!.getAttribute('role')).toBe('status');
    expect(root.querySelector('.sc-coach')!.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('.hk-position')!.getAttribute('role')).toBe('status');
    expect(root.querySelector('.sc-copy-note')!.getAttribute('role')).toBe('status');
  });

  it('C8.5: the page has one h1 and its regions are named', () => {
    expect(root.querySelectorAll('h1')).toHaveLength(1);
    for (const selector of ['.sc-monitor', '.sc-composer', '.sc-book', '.sc-safety']) expect(root.querySelector(selector)!.getAttribute('aria-label'), selector).toBeTruthy();
  });
});
