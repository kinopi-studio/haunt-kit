// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { paperThemeCss } from 'haunt-kit';
import { beforeEach, describe, expect, it } from 'vitest';
import { SpecLintApp } from '../src/app';
import { analyse } from '../src/lint';
import { SAMPLE } from '../src/sample';
import { pageView } from '../src/view';

const src = join(import.meta.dirname, '../src');
let root: HTMLElement;
beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
const type = (app: SpecLintApp, text: string): void => {
  const area = root.querySelector<HTMLTextAreaElement>('textarea')!;
  area.value = text;
  area.dispatchEvent(new Event('input', { bubbles: true }));
  void app;
};

describe('the page', () => {
  it('L14.1: it opens with the sample in a labelled text area, the criteria as spec book pages by requirement and system, and the findings under their lines', () => {
    const app = new SpecLintApp(root);
    const area = root.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(area.value).toBe(SAMPLE);
    expect(root.querySelector(`label[for="${area.id}"]`)!.textContent).toBe('Your requirements.md');
    const pages = [...root.querySelectorAll('.sl-book .hk-spec')];
    expect(pages.map((p) => p.querySelector('.hk-title')!.textContent)).toEqual(['door', 'hall light', 'alarm', 'door', 'Not read']);
    expect(pages.map((p) => p.querySelector('.hk-badge')!.textContent).slice(0, 4)).toEqual(['Requirement 1: Letting people in', 'Requirement 2: Lights', 'Requirement 3: The alarm', 'Requirement 3: The alarm']);
    // the margin shows the line of the file, and the note sits in the line that it is about
    const line = root.querySelector<HTMLElement>('.hk-line[data-line="16"]')!;
    expect(line.querySelector('.hk-ln')!.textContent).toBe('16');
    expect(SAMPLE.split('\n')[15]).toContain('D1.2');
    expect(line.querySelector('.hk-find')!.textContent).toBe('Line 16 never takes effect: line 15 is true whenever line 16 is, and says the opposite.');
    expect(root.querySelectorAll('.hk-find').length).toBeGreaterThanOrEqual(8);
    expect(line.dataset.mark).toBe('shadowed');
    expect(root.querySelector<HTMLElement>('.hk-line[data-mark="struck"]')).not.toBeNull();
    app.destroy();
  });

  it('L14.2: typing lints again at once: the summary, the marks and the notes follow the text, and a clean file says so', () => {
    const app = new SpecLintApp(root);
    expect(root.querySelector('.sl-summary')!.textContent).toMatch(/^✗8 findings in 13 criteria/);
    type(app, '### R\n- **R1** WHEN a user logs in, THE app SHALL show the menu.\n- **R2** THE app SHALL be fast.\n');
    expect(root.querySelector('.sl-summary')!.textContent).toBe('✓No findings in 2 criteria.');
    expect(root.querySelector('.sl-summary')!.getAttribute('data-state')).toBe('good');
    expect(root.querySelectorAll('.hk-find')).toHaveLength(0);
    expect([...root.querySelectorAll('.hk-glyph')].map((g) => g.textContent)).toEqual(['✓', '✓']);
    type(app, '### R\n- WHEN a user logs in, THE app shall show the menu.\n');
    expect(root.querySelector('.sl-summary')!.textContent).toMatch(/^◐1 finding/);
    expect(root.querySelector('.hk-line')!.getAttribute('data-mark')).toBe('false');
    expect(root.querySelector('.hk-glyph')!.textContent).toBe('✗');
    type(app, '');
    expect(root.querySelector('.sl-summary')!.textContent).toBe('◐No criteria found: there is nothing to check.');
    expect(root.querySelectorAll('.hk-spec')).toHaveLength(0);
    root.querySelector<HTMLElement>('[data-action="sample"]')!.click();
    expect(root.querySelector('textarea')!.value).toBe(SAMPLE);
    root.querySelector<HTMLElement>('[data-action="clear"]')!.click();
    expect(app.text).toBe('');
  });

  it('L14.2: every state has a text mark: ✓ for no finding, ◐ for shadowed, ✗ for a contradiction and for a form fault, and the key says so', () => {
    const text = SAMPLE;
    const { reading, report } = analyse(text);
    const view = pageView(text, reading, report);
    const states = new Set([...view.book.marks!.values()]);
    expect([...states].sort()).toEqual(['false', 'gold', 'idle', 'shadowed', 'struck']);
    new SpecLintApp(root);
    const glyphs = new Set([...root.querySelectorAll('.hk-glyph')].map((g) => g.textContent));
    expect([...glyphs].sort()).toEqual(['', '✓', '✗', '◐'].sort());
    expect(root.querySelector('.sl-key')!.textContent).toMatch(/◐.*✗.*✓/);
  });

  it('L14.2: a file of 500 lines is read, linted and laid out for the book in under 100 ms', () => {
    const fixtures = join(import.meta.dirname, 'fixtures');
    const base = readdirSync(fixtures).filter((f) => f.endsWith('.md')).map((f) => readFileSync(join(fixtures, f), 'utf8')).join('\n');
    const text = Array.from({ length: Math.ceil(500 / base.split('\n').length) }, () => base).join('\n').split('\n').slice(0, 500).join('\n');
    expect(text.split('\n')).toHaveLength(500);
    const start = performance.now();
    const { reading, report } = analyse(text);
    const view = pageView(text, reading, report);
    const ms = performance.now() - start;
    expect(report.criteria).toBeGreaterThan(100);
    expect(view.book.actors.length).toBeGreaterThan(5);
    expect(ms).toBeLessThan(100);
  });

  it('L14.3: the page runs the same linter as the command line, and sends nothing and keeps nothing', () => {
    const files = readdirSync(src).filter((f) => f.endsWith('.ts'));
    for (const file of files) {
      const text = readFileSync(join(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(text, file).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|navigator\.clipboard/);
    }
    expect(readFileSync(join(src, 'app.ts'), 'utf8')).toContain("from './lint'");
    expect(readFileSync(join(src, 'cli.ts'), 'utf8')).toContain("from './lint'");
    new SpecLintApp(root);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('L14.4: no banned tell: no uppercase or letter-spaced label, no middle dot, no key: value label, a mono face only for numbers, ink links, targets and reduced motion', () => {
    const css = readFileSync(join(src, 'styles.css'), 'utf8');
    expect(css).not.toMatch(/text-transform:\s*uppercase|letter-spacing|--font-mono/);
    expect(css).not.toMatch(/url\(|@import/);
    // The ink actions are the kit's paper theme (parchment-everywhere PE5.4): 36 px, and 44 px for a touch.
    const theme = paperThemeCss();
    expect(theme).toMatch(/\.hk-paper \.hk-ink \{[^}]*min-height: 36px/);
    expect(theme).toMatch(/\(pointer: coarse\) \{ \.hk-paper \.hk-ink \{[^}]*min-height: 44px/);
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    expect(css).toMatch(/outline: 2px solid var\(--amber\)/);
    new SpecLintApp(root);
    const visible = root.textContent!;
    expect(visible).not.toContain('·');
    for (const label of root.querySelectorAll('label, .sl-tag, .sl-private, .sl-key, h1, button, nav a')) expect(label.textContent, label.className).not.toMatch(/^[A-Za-z ]+: /);
    expect([...root.querySelectorAll('button, nav a')].every((b) => b.classList.contains('hk-ink'))).toBe(true);
    expect(root.querySelector('nav')!.getAttribute('aria-label')).toBeTruthy();
    expect([...root.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toEqual(['../midnight-ward/', '../scare-cue/']);
    expect(root.querySelector('[aria-live]')).not.toBeNull();
    expect(root.querySelector('.sl-book')!.getAttribute('tabindex')).toBe('0');
  });
});
