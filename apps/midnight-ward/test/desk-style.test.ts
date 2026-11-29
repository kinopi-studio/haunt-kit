import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');

describe('the desk and the diorama frame', () => {
  it('A6.1: the page is a dark desk: wood, its planks, one pool of lamp light and the dark of the corners (the planks replace the old streaky grain: A10.4)', () => {
    const body = css.slice(css.indexOf('\nbody {'), css.indexOf('}', css.indexOf('\nbody {')));
    expect(body).toContain('var(--desk-wood)');
    expect(body).toContain('var(--desk-planks)');
    expect(body).not.toContain('var(--desk-grain)');
    expect(body).toMatch(/radial-gradient\(ellipse[^)]*var\(--lamp\)/);
    expect(body).toMatch(/background-attachment: fixed/);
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
    // An inline drawing is `url("data:image/svg+xml,...")`, with its own url(#filter) references inside the quotes.
    const inline = [...css.matchAll(/url\("(data:[^"]*)"\)/g)].map((m) => m[1]!);
    expect(inline.length).toBeGreaterThan(0);
    for (const u of inline) expect(u.startsWith('data:image/svg+xml,'), u.slice(0, 40)).toBe(true);
    const others = [...css.replace(/url\("data:[^"]*"\)/g, '').matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]!);
    for (const u of others) expect(u.startsWith('#'), u).toBe(true);
    // The only address is the XML namespace inside the drawings.
    expect(css.replace(/url\("data:[^"]*"\)/g, '')).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/@import/);
  });

  const planks = (): string => {
    const m = /--desk-planks: (url\("data:image\/svg\+xml,[^"]+"\))/.exec(css)![1]!;
    return decodeURIComponent(m.slice('url("data:image/svg+xml,'.length, -2));
  };

  it('A10.4: the desk is wood: several wide planks, soft grain stretched along them, knots with rings, seams and staggered joints', () => {
    const svg = planks();
    // Planks: one set of rects for each, four of them, each at least 250 px wide in a 1200 px tile.
    const widths = [...svg.matchAll(/<rect x='(\d+)' y='0' width='(\d+)' height='1000' filter='url\(#g\d\)'/g)].map((m) => Number(m[2]));
    expect(widths.length).toBeGreaterThanOrEqual(3);
    expect(widths.reduce((a, b) => a + b, 0)).toBe(1200);
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(250);
    // Grain: noise stretched along the planks (low frequency along y, higher across x), a different seed on each plank.
    const grain = [...svg.matchAll(/baseFrequency='([\d.]+) ([\d.]+)'[^>]*seed='(\d+)'/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), seed: m[3] }));
    expect(grain.length).toBeGreaterThanOrEqual(2 * widths.length);
    for (const g of grain) expect(g.y).toBeLessThan(g.x / 4);
    expect(new Set(grain.map((g) => g.seed)).size).toBe(grain.length);
    // Colour varies from plank to plank.
    const colours = new Set([...svg.matchAll(/fill='(#[0-9a-f]{6})'\/>/g)].map((m) => m[1]));
    expect(colours.size).toBeGreaterThanOrEqual(6);
    // Knots: rings and a dark heart.
    expect((svg.match(/<ellipse[^>]*fill='none'[^>]*stroke=/g) ?? []).length).toBeGreaterThanOrEqual(20);
    expect(svg).toContain("fill='url(#k)'");
    // Joints at different heights on different planks.
    const joints = [...svg.matchAll(/<rect x='\d+' y='(\d+)' width='\d+' height='1.8'/g)].map((m) => Number(m[1]));
    expect(new Set(joints).size).toBeGreaterThanOrEqual(6);
    // It is not the old streaky noise: no single wide-frequency grain stretched across the page.
    expect(svg).not.toMatch(/baseFrequency='0\.004 0\.2/);
  });

  it('A10.4: the planks stay dark: the darkest gradient and every plank colour are below a luminance that keeps the board and the paper the focus', () => {
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).reduce((a, c, i) => a + (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0);
    const plankFills = [...planks().matchAll(/height='\d+' fill='(#[0-9a-f]{6})'\/>/g)].map((m) => m[1]!);
    expect(plankFills.length).toBeGreaterThanOrEqual(8);
    for (const c of plankFills) expect(lum(c), c).toBeLessThan(0.012);
    // The lamp pool is the only warm light, and the corners fall to dark.
    const body = css.slice(css.indexOf('\nbody {'), css.indexOf('}', css.indexOf('\nbody {')));
    expect(body).toMatch(/rgba\(0, 0, 0, \.[67]\d?\) 100%/);
  });

  it('A10.4: the planks are an inline drawing: no file and no address (A9.3), and the tile is sized so that it repeats', () => {
    expect(planks()).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(css).toMatch(/background-size: auto, auto, 1200px 1000px/);
    // Every grain filter is stitched, so that the tile joins without a seam.
    const filters = planks().match(/<feTurbulence[^>]*>/g)!;
    for (const f of filters) expect(f).toContain("stitchTiles='stitch'");
  });
});
