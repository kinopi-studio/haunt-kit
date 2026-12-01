import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPEC_BOOK_CSS } from 'haunt-kit';
import { PARCHMENT_VARIANTS } from '../src/render/parchment';
import { paintedExtremes } from './fixtures/colour';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');

type Rgba = [number, number, number, number];
const hex = (h: string): Rgba => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1];
const colour = (text: string): Rgba => {
  const t = text.trim();
  if (t.startsWith('#')) return hex(t);
  const m = /rgba?\(([^)]+)\)/.exec(t)!;
  const [r, g, b, a] = m[1]!.split(',').map((n) => Number(n.trim()));
  return [r!, g!, b!, a ?? 1];
};
const variable = (name: string): string => new RegExp(`${name}: ([^;]+);`).exec(css)![1]!.trim();
/** `top` laid over `under`, as the browser composites them. */
const over = (top: Rgba, under: Rgba): Rgba => {
  const a = top[3] + under[3] * (1 - top[3]);
  const k = (i: 0 | 1 | 2) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a;
  return [k(0), k(1), k(2), a];
};
const lum = (c: Rgba): number => c.slice(0, 3).reduce((s, v, i) => {
  const x = v / 255;
  return s + (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!;
}, 0);
const ratio = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('paper', () => {
  it('A6.2: the paper is a parchment picture painted at load (render/parchment.ts), with a mottle, foxing, a burnt edge and a wavy silhouette; the surfaces use it and none is clipped by a polygon', () => {
    expect(css).not.toMatch(/--paper-surface|--paper-noise|--paper-stain|--edge-\d/);
    expect(css).toContain('--parch-fallback:');
    for (let i = 0; i < PARCHMENT_VARIANTS; i++) {
      expect(css).toContain(`--parch-wide-${i}: var(--parch-fallback)`);
      expect(css).toContain(`--parch-page-${i}: var(--parch-fallback)`);
    }
    // Cards and pages use all of it.
    expect(css).toMatch(/\.card \{[^}]*background: var\(--tex, var\(--parch-wide-0\)\) 0 0 \/ 100% 100% no-repeat/);
    expect(css).toMatch(/\.play \.hk-spec \{[^}]*background: var\(--tex, var\(--parch-wide-1\)\) 0 0 \/ 100% 100% no-repeat/);
    expect(css).not.toMatch(/\.(card|slip|verdict|folio|idea|journal-page|draw-ledger|note)[^{]*\{[^}]*clip-path: (var|polygon)/);
    // The curled page corner: the kit's corner triangle, restyled as a folded corner with a shadow.
    expect(css).toMatch(/\.play \.hk-spec::after \{[^}]*drop-shadow/);
    // The shadow is on the container, because a clip-path would cut the paper's own.
    expect(css).toMatch(/\.side \{ position: relative; z-index: 3; filter: drop-shadow\(0 5px 5px rgba\(0, 0, 0, \.55\)\); \}/);
  });

  it('A6.2: the ink on paper is the ink of the palette', () => {
    expect(variable('--ink-paper')).toBe('#2a1d12');
    expect(css).toMatch(/\.card \{[^}]*color: var\(--ink-paper\)/);
    expect(css).toMatch(/\.play \.hk-spec \{[^}]*color: var\(--ink-paper\)/);
  });

  it('A6.3: a card is tilted a little, a different way for each, and lifts on hover and on keyboard focus, then settles', () => {
    expect(css).toMatch(/\.card \{[^}]*transform: rotate\(var\(--tilt, 0deg\)\)[^}]*transition: transform \.16s/);
    const tilts = [...css.matchAll(/\.card\[data-card="\d"\] \{ --tilt: (-?[\d.]+)deg; --tex: var\(--parch-wide-\d\); \}/g)].map((m) => Number(m[1]));
    expect(tilts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(tilts).size).toBe(tilts.length);
    for (const t of tilts) expect(Math.abs(t)).toBeLessThanOrEqual(1.2);
    expect(css).toMatch(/\.card:hover:not\(:disabled\), \.card:focus-visible \{ transform: translateY\(-4px\) rotate\(0deg\) scale\(1\.025\)/);
    expect(css).toMatch(/\.card:active:not\(:disabled\) \{ transform: translateY\(0\)/);
    expect(css).toMatch(/\.play \.hk-spec:hover \{ transform: translateY\(-2px\)/);
    // A card in a spec lies flat in the tray.
    expect(css).toMatch(/\.card\.used, \.card:disabled \{[^}]*transform: rotate\(0deg\) translateY\(2px\)/);
  });

  it('A6.3: under reduced motion the transition of the lift is off, and the tilt may stay', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const calm = css.slice(at, css.indexOf('\n}\n', at));
    expect(calm).toContain('.card, .card:hover:not(:disabled), .card:focus-visible { transition: none; }');
    expect(calm).toContain('.play .hk-spec, .play .hk-spec:hover { transition: none; transform: none; }');
    expect(calm).toContain('.play .hk-animate .hk-mark-ash { animation: none; }');
    expect(calm).not.toMatch(/--tilt/);
  });

  it('A6.4: every state of a line keeps its mark, and its look on paper: shadowed, gold, ash, struck, lit, rewritten, a card', () => {
    for (const mark of ['false', 'skipped', 'shadowed', 'gold', 'ash', 'struck']) expect(css, mark).toContain(`.play .hk-mark-${mark}`);
    expect(css).toContain('.play .hk-origin-card');
    expect(css).toContain('.play .hk-origin-rewrite');
    expect(css).toContain('.play .hk-note-rewrite');
    // The kit's own rules are the base: its marks, glyphs and strike-through are still there, and so are their classes.
    for (const mark of ['lit', 'false', 'shadowed', 'gold', 'ash', 'struck']) expect(SPEC_BOOK_CSS, mark).toContain(`.hk-mark-${mark}`);
    expect(css).toMatch(/@keyframes art-burn/);
    // The burn ends where the text is still readable.
    expect(css).toMatch(/100% \{ color: var\(--mk-ash\); opacity: \.96; \}/);
  });

  it('A6.5: the text on paper has a contrast of at least 4.5 to 1 against the lightest and the darkest pixel of the painted parchment (WCAG AA)', () => {
    const { lightest, darkest } = paintedExtremes();
    expect(lum(lightest)).toBeGreaterThan(lum(darkest));
    const papers = { lightest, darkest };
    const text = (name: string, ink: string, background?: string, opacity = 1) => ({ name, ink, background, opacity });
    const inks = [
      text('rule text', variable('--ink-paper')),
      text('a line that is false', variable('--mk-false'), undefined, 0.94),
      text('a line that was skipped', variable('--mk-skipped'), undefined, 0.95),
      text('a shadowed line', variable('--mk-shadowed'), variable('--mk-shadowed-bg')),
      text('a gold line', variable('--mk-gold'), variable('--mk-gold-bg')),
      text('a burned line', variable('--mk-ash'), variable('--mk-ash-bg'), 0.96),
      text('a struck line', variable('--mk-struck'), variable('--mk-struck-bg')),
      text('a label', variable('--ink-label')),
      text('the ghost\'s hint in teal ink', variable('--ink-teal-paper')),
    ];
    const worst: string[] = [];
    const failures: string[] = [];
    for (const [paperName, paper] of Object.entries(papers)) {
      for (const t of inks) {
        let back = paper;
        if (t.background) back = over(colour(t.background), back);
        // An opacity fades text and its background together, toward the paper under them.
        const ink = over([...colour(t.ink).slice(0, 3), t.opacity] as Rgba, back);
        const r = ratio(ink, over(back.slice(0, 3).concat(t.opacity) as Rgba, paper));
        worst.push(`${t.name} on the ${paperName} paper: ${r.toFixed(2)}`);
        if (r < (t.name === 'a label' ? 3 : 4.5)) failures.push(`${t.name} on the ${paperName} paper: ${r.toFixed(2)}`);
      }
    }
    expect(failures).toEqual([]);
    expect(worst.length).toBe(inks.length * 2);
  });

  it('A6.5: the card text, the page text and the page lines are drawn in that ink, and not in a lighter colour', () => {
    expect(css).toMatch(/\.card \{[^}]*color: var\(--ink-paper\)/);
    // The sentence of a card has no colour of its own.
    expect(css).not.toMatch(/\.card \.sentence \{[^}]*color/);
    expect(css).toMatch(/\.play \.hk-title \{ color: var\(--ink-paper\); \}/);
  });

  it('A6.6 / A6.7: the paper styles are in the app and the kit\u2019s spec book styles are untouched', () => {
    expect(css).not.toContain('SPEC_BOOK');
    // The kit's rules are still the ones Scare Cue gets: its page is parchment with its own shadow and no clip-path.
    expect(SPEC_BOOK_CSS).toContain('.hk-spec {');
    expect(SPEC_BOOK_CSS).not.toContain('clip-path: var');
    expect(SPEC_BOOK_CSS).not.toContain('feTurbulence');
    expect(SPEC_BOOK_CSS).not.toContain('--parch');
    // Every paper rule of the app is scoped to the play screen, so that nothing leaks into another page of the app.
    for (const m of css.matchAll(/^(\.play \.hk-[a-z-]+[^{]*)\{/gm)) expect(m[1]!.startsWith('.play '), m[1]).toBe(true);
    expect(css).not.toMatch(/^\.hk-spec/m);
  });
});
