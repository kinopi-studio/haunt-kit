// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { SpecLintApp } from '../src/app';
import { SAMPLE } from '../src/sample';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const rule = (selector: string): string => rules().filter((r) => r.selector === selector).map((r) => r.body).join(' ');

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
const q = <T extends HTMLElement = HTMLElement>(s: string): T => root.querySelector<T>(s)!;

describe('parchment-everywhere: Spec Lint is a clerk\'s desk', () => {
  it('PE5.1: the page sets the paper theme; the paste area is a sheet of vellum in the serif with a focus ring, and the text area has no box of its own', () => {
    expect(readFileSync(join(import.meta.dirname, '../src/main.ts'), 'utf8')).toContain('installPaperTheme(document)');
    new SpecLintApp(root);
    expect(q('.sl-app').classList.contains('hk-paper')).toBe(true);
    expect(q('.sl-sheet').classList.contains('hk-leaf')).toBe(true);
    expect(q('.sl-sheet textarea')).not.toBeNull();
    const source = rule('.sl-source');
    expect(source).toContain('var(--font-rule)');
    expect(source).toMatch(/background: transparent/);
    expect(source).toMatch(/border: 0/);
    expect(source).not.toMatch(/monospace|font-mono/);
    expect(css).toMatch(/textarea:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--amber\)/);
  });

  it('PE5.2: a finding is a marginal note in red-brown ink with a quill mark, in its own column on a wide page and under the line, indented, on a narrow one; the sentences are unchanged', () => {
    new SpecLintApp(root, SAMPLE);
    const note = q('.hk-line[data-line="16"] .hk-find');
    expect(note.textContent).toBe('Line 16 never takes effect: line 15 is true whenever line 16 is, and says the opposite.');
    const find = rule('.sl-book .hk-find');
    expect(find).toMatch(/color: #431608/);
    expect(find).toContain('font-style: italic');
    expect(rule('.sl-book .hk-find::before')).toContain('var(--ink-line)');
    expect(css).toMatch(/@media \(min-width: 900px\)[\s\S]*\.sl-book \.hk-find \{[^}]*grid-column: 5; grid-row: 1/);
    expect(css).toMatch(/@media \(max-width: 899px\)[\s\S]*\.sl-book \.hk-find \{[^}]*margin-left: 46px/);
    // The line keeps its mark, its text glyph and its accessible name.
    const line = q('.hk-line[data-line="16"]');
    expect(line.dataset.mark).toBe('shadowed');
    expect(line.querySelector('.hk-glyph')!.textContent).toBe('\u25D0');
    expect(line.querySelector('.hk-sr')!.textContent).toBe('true, but a line above ran first');
  });

  it('PE5.3: the legend and the summary use the engraved icons, and the text marks stay in the words', () => {
    new SpecLintApp(root, SAMPLE);
    const items = [...root.querySelectorAll('.sl-key-item')];
    expect(items).toHaveLength(3);
    for (const item of items) expect(item.querySelector('.sl-key-mark svg .contour')).not.toBeNull();
    expect(q('.sl-key').textContent).toMatch(/◐.*✗.*✓/);
    expect(q('.sl-glyph svg .contour')).not.toBeNull();
    expect(q('.sl-summary').textContent).toMatch(/^✗8 findings in 13 criteria/);
    // The book's own glyphs are the same drawings: a mask of the same engravings, from the kit's theme.
    expect(rule('.sl-book .hk-glyph::before')).toContain('var(--glyph-tick)');
    expect(css).toContain('var(--glyph-close)');
    expect(css).toContain('var(--glyph-half)');
  });

  it('PE5.4: the summary is a ledger line and Load the sample and Clear are ink actions', () => {
    new SpecLintApp(root);
    const ledger = q('.sl-ledger');
    expect(ledger.classList.contains('hk-ledger')).toBe(true);
    expect(ledger.querySelector('.sl-summary')!.getAttribute('aria-live')).toBe('polite');
    expect(ledger.querySelector('h1, h2, h3')).toBeNull();
    for (const action of ['sample', 'clear']) expect(q(`[data-action="${action}"]`).classList.contains('hk-ink')).toBe(true);
    expect(q('[data-action="sample"]').textContent).toBe('Load the sample');
    expect(q('[data-action="clear"]').textContent).toBe('Clear');
  });

  it('PE5.5: no uppercase mono label, no native select, no gradient pill, no dashed box and no flat box outside the paper', () => {
    new SpecLintApp(root);
    expect(root.querySelectorAll('select')).toHaveLength(0);
    expect(css).not.toMatch(/uppercase|letter-spacing|font-mono|dashed|dotted|gradient\(/);
    for (const r of rules()) expect(r.body, r.selector).not.toMatch(/border-radius:\s*\d+px;|border:\s*1px solid/);
  });
});
