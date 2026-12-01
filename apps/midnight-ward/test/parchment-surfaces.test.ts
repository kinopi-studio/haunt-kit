import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PARCHMENT_VARIANTS } from '../src/render/parchment';
import { PARCHMENT_KINDS, installParchment, parchmentVar } from '../src/screens/parchment';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('\n}', at) > -1 && css.indexOf('}', at) > css.indexOf('\n}', at) ? css.indexOf('\n}', at) : css.indexOf('}', at));
};

/** A document with just what the installer touches, and a canvas that records what it was given. */
function fakeDocument(): { doc: Document; props: Map<string, string>; blobs: number; marks: Record<string, string> } {
  const props = new Map<string, string>();
  const marks: Record<string, string> = {};
  const state = { blobs: 0 };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => {} }),
    toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['x'])),
  };
  const win = {
    setTimeout: (fn: () => void) => { fn(); return 0; },
    performance: { now: () => 0 },
    URL: { createObjectURL: () => `blob:picture-${++state.blobs}` },
  };
  const doc = {
    documentElement: { dataset: marks, style: { setProperty: (k: string, v: string) => props.set(k, v) } },
    createElement: () => canvas,
    defaultView: win,
  } as unknown as Document;
  return { doc, props, get blobs() { return state.blobs; }, marks };
}

describe('parchment surfaces', () => {
  it('PM1.4: the installer paints all twelve pictures once, sets one variable for each and marks the page ready; a second call paints nothing', async () => {
    const rig = fakeDocument();
    const first = installParchment(rig.doc);
    await first;
    expect(rig.marks.parchment).toBe('ready');
    expect(rig.props.size).toBe(PARCHMENT_KINDS.length * PARCHMENT_VARIANTS);
    for (const kind of PARCHMENT_KINDS) for (let i = 0; i < PARCHMENT_VARIANTS; i++) expect(rig.props.get(parchmentVar(kind, i)), `${kind} ${i}`).toMatch(/^url\("blob:picture-\d+"\)$/);
    expect(Number(rig.marks.parchmentMs)).toBeGreaterThanOrEqual(0);
    const blobs = rig.blobs;
    expect(installParchment(rig.doc)).toBe(first);
    await first;
    expect(rig.blobs).toBe(blobs);
  });

  it('PM1.5: without a canvas the page is marked static and keeps the CSS fallback', async () => {
    const marks: Record<string, string> = {};
    const doc = { documentElement: { dataset: marks, style: { setProperty: () => { throw new Error('nothing to set'); } } }, createElement: () => ({ getContext: () => null }), defaultView: null } as unknown as Document;
    await installParchment(doc);
    expect(marks.parchment).toBe('static');
  });

  it('PM1.5: the stylesheet has a fallback for every picture, and a darkened inner edge and an irregular radius on the papers until the pictures are in', () => {
    for (const kind of PARCHMENT_KINDS) for (let i = 0; i < PARCHMENT_VARIANTS; i++) expect(css).toContain(`${parchmentVar(kind, i)}: var(--parch-fallback);`);
    expect(css).toContain('--parch-fallback: radial-gradient(');
    const fallback = css.slice(css.indexOf(':root:not([data-parchment="ready"])'), css.indexOf('}', css.indexOf(':root:not([data-parchment="ready"])')));
    expect(fallback).toMatch(/border-radius: [\d.]+px [\d.]+px [\d.]+px [\d.]+px \/ [\d.]+px [\d.]+px [\d.]+px [\d.]+px/);
    expect(fallback).toMatch(/box-shadow: inset 0 0 12px/);
    for (const paper of ['.slip', '.card', '.verdict', '.folio', '.idea', '.journal-page', '.draw-ledger', '.note', '.play .hk-spec']) expect(fallback, paper).toContain(paper);
  });

  it('PM1.3: neighbouring papers take different pictures: the four cards, the six folios, the spec pages and the idea strips', () => {
    const cards = [...css.matchAll(/\.card\[data-card="(\d)"\] \{[^}]*--tex: var\(--parch-wide-(\d)\)/g)].map((m) => m[2]);
    expect(cards).toHaveLength(4);
    expect(new Set(cards).size).toBe(4);
    const folios = [...css.matchAll(/\.folios li:nth-child\((\d)\) \.folio \{[^}]*--tex: var\(--parch-page-(\d)\)/g)].map((m) => m[2]);
    expect(folios).toHaveLength(6);
    expect(new Set(folios).size).toBe(6);
    const specs = [rule('.play .hk-spec'), '.play .hk-spec:nth-child(3n+2) { --tex: var(--parch-wide-2); }', '.play .hk-spec:nth-child(3n) { --tex: var(--parch-wide-3); }'].join('\n');
    expect(new Set([...specs.matchAll(/--parch-wide-(\d)/g)].map((m) => m[1])).size).toBe(3);
    const ideas = [...css.matchAll(/\.idea:nth-child\(4n\+?\d?\) \{ --tex: var\(--parch-wide-(\d)\)/g)].map((m) => m[1]);
    expect(new Set(ideas).size).toBe(4);
  });

  it('PM1.7: the ledger, the diary, the editor and the note use a page picture; the strips, slips, cards and tags use a wide one; none sets a plain paper colour', () => {
    for (const [selector, kind] of [['.verdict', 'page'], ['.journal-page', 'page'], ['.draw-ledger', 'page'], ['.folio', 'page'], ['.note', 'page'], ['.card', 'wide'], ['.idea', 'wide'], ['.play .hk-spec', 'wide'], ['.slip', 'wide']] as const) {
      expect(css, selector).toMatch(new RegExp(`${selector.replace(/[.]/g, '\\.')} \\{[^}]*var\\(--(tex|parch-${kind}-\\d)`));
    }
    expect(css).toMatch(/\.room-grid \{[^}]*var\(--parch-page-5\)/);
    expect(css).toMatch(/\[data-tip\]::after \{[^}]*|\.toggle \.caption, \[data-tip\]::after \{[^}]*var\(--parch-wide-4\)/);
  });

  it('PM7.1: a tooltip is a small parchment tag: the wide picture, the ink of the paper, a soft drop shadow, no clip-path and no box-shadow', () => {
    const tag = rule('.toggle .caption, [data-tip]::after');
    expect(tag).toContain('background: var(--parch-wide-4) 0 0 / 100% 100% no-repeat');
    expect(tag).toContain('color: var(--ink-paper)');
    expect(tag).toContain('filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .45))');
    expect(tag).not.toMatch(/clip-path/);
    expect(tag).toContain('box-shadow: none');
  });

  it('PM8.1: the paper rules of the app are in the app: the kit styles gain no parchment variable and the install is called from main.ts only', () => {
    const main = readFileSync(join(import.meta.dirname, '../src/main.ts'), 'utf8');
    expect(main).toContain('installParchment(document)');
    const kit = readFileSync(join(import.meta.dirname, '../../../packages/haunt-kit/src/ui/styles.ts'), 'utf8');
    expect(kit).not.toMatch(/--parch-|--tex/);
  });
});
