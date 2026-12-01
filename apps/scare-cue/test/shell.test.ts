// @vitest-environment happy-dom
import { loadSpec, printRule, printSafety } from 'haunt-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import propsSpec from '../specs/props.md?raw';
import safetySpec from '../specs/safety.md?raw';
import { mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { registry } from '../src/level';
import { REACH_NOTE } from '../src/view/book';
import { SAFETY_GLYPH, SAFETY_NOTE, safetyLabel, safetyRows } from '../src/view/safety';
import { createRegistry } from '../src/vocab';
import { testServices } from './fixtures/services';

let root: HTMLElement;
let app: ScareCueApp;

beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  app = mountApp(root, testServices().services);
});
afterEach(() => app.destroy());

const qa = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const q = (selector: string) => root.querySelector<HTMLElement>(selector)!;

describe('page shell', () => {
  it('C6.1: the three props are shown with the kit\'s spec book, each titled by the prop\'s name with its spec in italic', () => {
    const pages = qa('.sc-book .hk-spec');
    expect(pages.map((p) => p.dataset.actor)).toEqual(['jump-scare', 'fog machine', 'exit light']);
    expect(pages.map((p) => p.querySelector('.hk-title')!.textContent)).toEqual(['The jump-scare', 'The fog machine', 'The exit light']);
    expect(pages.map((p) => p.querySelector('.hk-subtitle')!.textContent)).toEqual(['its spec', 'its spec', 'its spec']);
    expect(qa('.sc-book').map((b) => b.textContent).join('')).not.toMatch(/specs\/props\.md/);
    expect(pages.map((p) => p.querySelectorAll('.hk-line').length)).toEqual([1, 2, 2]);
    expect(q('.sc-book').classList.contains('hk-book')).toBe(true);
  });

  it('C6.1: every prop has a note about how far near and adjacent reach, with the numbers of the vocabulary', () => {
    const notes = qa('.sc-book .hk-note').map((n) => n.textContent);
    expect(notes).toEqual([REACH_NOTE, REACH_NOTE, REACH_NOTE]);
    expect(REACH_NOTE).toBe('near means within 2 steps of the prop. adjacent means within 1 step.');
  });

  it('C6.1: the lines are numbered from 1 in each prop', () => {
    const numbers = qa('.sc-book .hk-spec').map((p) => [...p.querySelectorAll('.hk-ln')].map((n) => n.textContent));
    expect(numbers).toEqual([['1'], ['1', '2'], ['1', '2']]);
  });

  it('C6.4: the sentences in the book are the ones the kit prints from props.md', () => {
    const loaded = loadSpec(propsSpec, createRegistry());
    const expected = Object.entries(loaded.spec.actors).map(([actor, rules]) => rules.map((r) => printRule(actor, r, registry)));
    const shown = qa('.sc-book .hk-spec').map((p) => [...p.querySelectorAll('.hk-txt')].map((t) => t.textContent));
    expect(shown).toEqual(expected);
    expect(shown.flat()).toEqual([
      'WHEN a visitor is near, THE jump-scare SHALL trigger.',
      'WHEN a visitor is near, THE fog machine SHALL spray fog.',
      'THE fog machine SHALL stop the fog.',
      'WHEN the fog is on, THE exit light SHALL turn off.',
      'THE exit light SHALL stay on.',
    ]);
  });

  it('C6.4: the sentences in the safety panel are the ones the kit prints from safety.md', () => {
    const loaded = loadSpec(safetySpec, createRegistry());
    const expected = loaded.spec.safety.map((r) => printSafety(r, registry));
    expect(qa('.sc-safety .sc-text').map((t) => t.textContent)).toEqual(expected);
    expect(expected).toEqual([
      'THE fog machine SHALL NOT be on WHILE the exit light is off.',
      'THE jump-scare SHALL NOT trigger WHILE a visitor is adjacent.',
    ]);
  });

  it('C6.3: the safety panel shows S1 and S2 with the sentences registered for them and the note about the visitor', () => {
    expect(qa('.sc-safety .sc-id').map((n) => n.textContent)).toEqual(['S1', 'S2']);
    expect(q('.sc-safety .sc-note').textContent).toBe(SAFETY_NOTE);
    expect(SAFETY_NOTE).toContain('The visitor may walk anywhere, or stand still, at every bell. Every walk is tried');
    expect(q('.sc-safety').getAttribute('aria-label')).toBe('Safety rules');
  });

  it('C6.3: before a check both rules say "not checked", with a text mark and no colour-only state', () => {
    for (const row of qa('.sc-safety .sc-rule')) {
      expect(row.classList.contains('sc-state-unchecked')).toBe(true);
      expect(row.querySelector('.sc-state-text')!.textContent).toBe('not checked');
      expect(row.querySelector('.sc-glyph')!.textContent).toBe('\u00B7');
    }
  });

  it('C6.3: each state of a rule has a glyph and words: violated \u2717, holds \u2713, no failure found \u00B7, not checked \u00B7', () => {
    expect(SAFETY_GLYPH).toEqual({ violated: '\u2717', holds: '\u2713', open: '\u00B7', unchecked: '\u00B7' });
    expect(safetyLabel({ state: 'violated', bell: 5 })).toBe('violated at bell 5');
    expect(safetyLabel({ state: 'holds', bell: null })).toBe('holds');
    expect(safetyLabel({ state: 'open', bell: null })).toBe('no failure found');
    expect(safetyLabel({ state: 'unchecked', bell: null })).toBe('not checked');
    const rows = safetyRows([
      { id: 'S1', text: 't1', short: 's', state: 'violated', bell: 5 },
      { id: 'S2', text: 't2', short: 's', state: 'open', bell: null },
    ]);
    expect(rows.map((r) => [r.id, r.state, r.bell])).toEqual([['S1', 'violated', 5], ['S2', 'open', null]]);
  });

  it('C1.1: the page has a relative link to the sister app and no absolute path', () => {
    expect(q('.sc-top a').getAttribute('href')).toBe('../midnight-ward/');
    for (const a of qa('a[href]')) expect(a.getAttribute('href')!.startsWith('/')).toBe(false);
  });

  it('C1.3: all the text of the page is English', () => {
    // Latin text and symbols only: no Greek, Cyrillic, Arabic, Hebrew, Indic, CJK or Hangul letters.
    expect(root.textContent).not.toMatch(/[\u0370-\u1FFF\u2E80-\uFFFF]/);
  });

  it('C1.3: the document loads one external stylesheet, the Google Fonts one, and nothing else from the network', () => {
    const html = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');
    const urls = [...html.matchAll(/(?:href|src)="(https?:[^"]+)"/g)].map((m) => m[1]!);
    expect(urls.filter((u) => !u.startsWith('https://fonts.googleapis.com') && !u.startsWith('https://fonts.gstatic.com'))).toEqual([]);
    expect(html).toContain('<html lang="en">');
    expect(html).toMatch(/src="\/src\/main\.ts"/);
  });

  it('C1.1: the vite config builds to dist with a relative base', () => {
    const config = readFileSync(join(import.meta.dirname, '../vite.config.ts'), 'utf8');
    expect(config).toMatch(/base: '\.\/'/);
    expect(config).toMatch(/outDir: 'dist'/);
  });
});
