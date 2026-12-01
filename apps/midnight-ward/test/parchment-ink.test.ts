import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { drypoint, marginLine, markDeclarations, seedOf } from '../src/screens/hand';
import { colour, css, lum, paintedExtremes, ratio, variable } from './fixtures/colour';

const rules = (): { selector: string; body: string }[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const rule = (selector: string): string => rules().find((r) => r.selector === selector)?.body ?? '';

describe('parchment: ink, ruling and the margin line', () => {
  it('PM3.1: the ink on paper is a brown-black: red above blue by at least 8 levels, luminance under 0.03, not black and not grey', () => {
    for (const name of ['--ink-paper', '--ink-head', '--ink-label']) {
      const [r, g, b] = colour(variable(name));
      expect(r - b, name).toBeGreaterThanOrEqual(8);
      expect(r, name).toBeGreaterThan(g);
      expect(lum([r, g, b, 1]), name).toBeLessThan(0.05);
      expect(lum([r, g, b, 1]), name).toBeGreaterThan(0.004);
    }
    expect(lum(colour(variable('--ink-paper')))).toBeLessThan(0.03);
    expect(css).not.toMatch(/\.(verdict|card|folio|idea|journal-page|slip|note|draw-ledger)[^{]*\{[^}]*color: (#000|#000000|black)\b(?!;[^}]*:active)/);
  });

  it('PM3.1: headings are heavier than the text: a stronger ink and a text stroke of at most 0.3 px', () => {
    const head = rules().find((r) => r.selector.includes('.verdict .head') && r.body.includes('--ink-head'))!;
    expect(head).toBeDefined();
    expect(head.body).toMatch(/-webkit-text-stroke: ([\d.]+)px/);
    expect(Number(/-webkit-text-stroke: ([\d.]+)px/.exec(head.body)![1])).toBeLessThanOrEqual(0.3);
    expect(lum(colour(variable('--ink-head')))).toBeLessThan(lum(colour(variable('--ink-paper'))));
  });

  it('PM3.2: the blood-red ink is for a loss only: the loss headline, Try again and the struck line', () => {
    const users = rules().filter((r) => /--ink-blood-paper|--mk-struck/.test(r.body) && !r.selector.endsWith(':root')).map((r) => r.selector);
    for (const selector of users) expect(selector, selector).toMatch(/lost|struck|hk-note-rewrite/);
    expect(css).toMatch(/\.verdict\.lost \.head \{ color: var\(--ink-blood-paper\); \}/);
    expect(css).toMatch(/\.verdict\.lost \.page-action \{ color: var\(--ink-blood-paper\); \}/);
  });

  it('PM3.3: every ink of a paper has 4.5 to 1 (3 to 1 for a label) against the darkest painted pixel, and the heading inks have more', () => {
    const { darkest } = paintedExtremes();
    const inks = ['--ink-paper', '--ink-head', '--ink-label', '--ink-teal-paper', '--ink-blood-paper', '--mk-false', '--mk-skipped', '--mk-shadowed', '--mk-gold', '--mk-ash'];
    for (const name of inks) expect(ratio(colour(variable(name)), darkest), name).toBeGreaterThanOrEqual(name === '--ink-label' ? 3 : 4.5);
    expect(ratio(colour(variable('--ink-head')), darkest)).toBeGreaterThan(ratio(colour(variable('--ink-paper')), darkest));
  });

  it('PM2.1: no paper uses a repeating-linear-gradient, and there is none in the stylesheet at all', () => {
    expect(css).not.toContain('repeating-linear-gradient');
    expect(css).not.toMatch(/#(?:8fa3b8|9fb4c8|a9b8c8)|rgba\(\s*(?:120|130|140),\s*(?:150|160|170),\s*(?:180|190|200)/);
  });

  it('PM2.2: the drypoint ruling is four wavering lines 23 px apart in the paper\u2019s own dark tone, never above 0.25 opaque, from a seed, and only the ledger uses it', () => {
    const tile = drypoint(seedOf('drypoint'));
    expect(tile.lines).toHaveLength(4);
    expect(drypoint(seedOf('drypoint'))).toEqual(tile);
    for (const o of tile.opacity) {
      expect(o).toBeGreaterThan(0.05);
      expect(o).toBeLessThanOrEqual(0.25);
    }
    // The lines are 23 px apart and waver by less than a pixel, and a line is not straight.
    const ys = tile.lines.map((d) => [...d.matchAll(/L\d+ ([\d.]+)/g)].map((m) => Number(m[1])));
    ys.forEach((line, k) => {
      expect(Math.min(...line)).toBeGreaterThan(22.2 + 23 * k - 0.5);
      expect(Math.max(...line)).toBeLessThan(22.2 + 23 * k + 0.5);
      expect(new Set(line).size).toBeGreaterThan(3);
    });
    const [r, g, b] = colour('#6e4c24');
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    const users = rules().filter((r2) => /var\(--drypoint(-one)?\)/.test(r2.body)).map((r2) => r2.selector.replace(/^[\s\S]*\*\/\s*/, ''));
    expect(users.length).toBeGreaterThan(0);
    for (const selector of users) for (const part of selector.split(',')) expect(part.trim(), selector).toMatch(/^\.(verdict|draw-ledger)\b/);
  });

  it('PM2.3: the ledger has exactly one thin red-brown margin line, a hand-wobbled tile, and nothing else has one', () => {
    const declared = markDeclarations().filter((d) => d.startsWith('--margin-line'));
    expect(declared).toHaveLength(1);
    expect(css).toContain(declared[0]!);
    expect(marginLine(seedOf('margin line'))).toMatch(/^M1\.5 0(L[\d.]+ \d+)+L1\.5 256$/);
    const uri = decodeURIComponent(/--margin-line: url\("data:image\/svg\+xml,([^"]+)"\)/.exec(css)![1]!);
    const stroke = /stroke="(#[0-9a-f]{6})"/.exec(uri)![1]!;
    const [r, g, b] = colour(stroke);
    expect(r).toBeGreaterThan(g * 1.8);
    expect(g).toBeGreaterThanOrEqual(b);
    expect(Number(/stroke-width="([\d.]+)"/.exec(uri)![1])).toBeLessThanOrEqual(1.2);
    const users = rules().filter((r2) => r2.body.includes('var(--margin-line)')).map((r2) => r2.selector);
    expect(users.map((u) => u.replace(/^[\s\S]*\*\/\s*/, ''))).toEqual(['.verdict::before, .draw-ledger::before']);
    expect(rule('.verdict::before, .draw-ledger::before')).toMatch(/3px 256px repeat-y/);
  });

  it('PM2.2: the ledger texts sit on the ruling: the line height is 23 px and the tile joins itself every 92 px', () => {
    expect(css).toMatch(/\.verdict \{[^}]*line-height: 23px/);
    expect(css).toMatch(/\.draw-ledger \{[^}]*line-height: 23px/);
    // The lines are drawn under each block of text, anchored to its foot, so that they follow the text wherever the layout puts it and never run through it.
    const lines = rules().find((r2) => r2.selector.endsWith('.verdict p, .draw-ledger p, .draw-ledger .target'))!;
    expect(lines.body).toContain('background: var(--drypoint) 0 100% / 256px 92px repeat');
    expect(rules().find((r2) => r2.selector === '.verdict .head, .draw-ledger .draw-count')!.body).toContain('var(--drypoint-one) 0 100% / 256px 23px repeat-x');
    expect(css).not.toContain('--rule-y');
    const source = readFileSync(join(import.meta.dirname, '../../../packages/haunt-kit/src/ui/paper/quill.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(source).not.toMatch(/Math\.random|Date\.now/);
  });
});
