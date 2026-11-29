import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');

describe('the desk and the diorama frame', () => {
  it('A6.1: the page is a dark desk: wood, its grain, plank seams and one pool of lamp light', () => {
    const body = css.slice(css.indexOf('\nbody {'), css.indexOf('}', css.indexOf('\nbody {')));
    expect(body).toContain('var(--desk-wood)');
    expect(body).toContain('var(--desk-grain)');
    expect(body).toMatch(/radial-gradient\(ellipse[^)]*var\(--lamp\)/);
    expect(body).toContain('repeating-linear-gradient');
    expect(body).toMatch(/background-attachment: fixed/);
    // The grain is an inline drawing (feTurbulence), stretched along the planks.
    const grain = /--desk-grain: (url\("data:image\/svg\+xml,[^"]+"\))/.exec(css)![1]!;
    const svg = decodeURIComponent(grain.slice('url("data:image/svg+xml,'.length, -2));
    expect(svg).toContain('feTurbulence');
    expect(svg).toMatch(/baseFrequency='0\.004 0\.2\d'/);
  });

  it('A6.1: the desk is dark: the wood and the lamp are dark enough that the text of the game keeps its contrast', () => {
    const wood = /--desk-wood: (#[0-9a-f]{6})/.exec(css)![1]!;
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).reduce((a, c, i) => a + (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0);
    expect(lum(wood)).toBeLessThan(0.02);
    // The brightest the lamp can make the desk: its colour at its strength, over the planks' lightest gradient stop.
    expect(css).toMatch(/--lamp: rgba\(242, 165, 65, \.1\d\)/);
  });

  it('A6.1: the board sits in a framed diorama box: a frame in layers, a lit top edge, an inner shadow and a brass rivet in each corner', () => {
    const box = css.slice(css.indexOf('\n.canvas-box {'), css.indexOf('\n.canvas-box::after'));
    expect(box).toMatch(/box-shadow: 0 0 0 2px #090604, 0 0 0 8px #2b1d12, 0 0 0 9px #5a4028/);
    expect(box).toContain('inset 0 0 70px');
    expect(box).toContain('inset 0 1px 0 rgba(255, 226, 170');
    const corners = css.slice(css.indexOf('\n.canvas-box::after'), css.indexOf('\n', css.indexOf('inset 0 0 0 1px rgba(255, 220, 160, .08)')));
    expect(corners.match(/radial-gradient\(circle at/g)).toHaveLength(4);
    expect(corners).toContain('pointer-events: none');
  });

  it('A6.1 / A9.3: the styles load no image file and nothing from a network: every url() is an inline drawing', () => {
    const urls = [...css.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!.replace(/^["']|["']$/g, ''));
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) expect(u.startsWith('data:image/svg+xml,') || u.startsWith('#'), u).toBe(true);
    // The only address is the XML namespace inside the drawings.
    expect(css.replace(/url\("data:[^"]*"\)/g, '')).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/@import/);
  });
});
