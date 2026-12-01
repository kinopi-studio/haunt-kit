// @vitest-environment happy-dom
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { MIN_TILE, layoutFor } from '../src/monitor/draw';
import { DESKTOP_QUERY } from '../src/view/monitor';
import { testServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The text of the rules inside `@media <query> { ... }`. */
function media(query: string): string {
  const start = css.indexOf(`@media ${query}`);
  expect(start, query).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  throw new Error('unclosed media block');
}
const rule = (block: string, selector: string): string => {
  const at = block.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThan(-1);
  return block.slice(block.indexOf('{', at) + 1, block.indexOf('}', at));
};
const desktop = media('(min-width: 861px)');

let root: HTMLElement;
let app: ScareCueApp;
beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => app?.destroy());
const mount = () => {
  app = mountApp(root, testServices().services);
};
const names = (parent: Element) => [...parent.children].map((c) => c.className.split(' ')[0] || c.tagName.toLowerCase());

describe('Scare Cue on a desktop window', () => {
  it('P5.1: from 861 px the page is as tall as the window, 600 px at the least, and it does not scroll', () => {
    const app = rule(desktop, '.sc-app');
    expect(app).toMatch(/height: 100dvh/);
    expect(app).toMatch(/min-height: 600px/);
    expect(app).toMatch(/overflow: hidden/);
    const stage = rule(desktop, '.sc-stage');
    expect(stage).toMatch(/flex: 1 1 0/);
    expect(stage).toMatch(/min-height: 0/);
    expect(DESKTOP_QUERY).toBe('(min-width: 861px)');
  });

  it('P5.1: the monitor takes the height that is left, and the Check button and the replay bar are not squeezed', () => {
    expect(rule(desktop, '.sc-left .sc-monitor')).toMatch(/flex: 1 1 0/);
    expect(rule(desktop, '.sc-screen')).toMatch(/flex: 1 1 0/);
    expect(rule(desktop, '.sc-screen')).toMatch(/min-height: 0/);
    expect(rule(desktop, '.sc-left > *')).toMatch(/flex: none/);
    expect(rule(desktop, '.sc-monitor-bar')).toMatch(/flex: none/);
  });

  it('P5.1: on a short window the lede gives way, so that the four parts fit at 1280x720', () => {
    expect(media('(min-width: 861px) and (max-height: 799px)')).toMatch(/\.sc-lede \{ display: none; \}/);
    expect(rule(desktop, '.sc-lede')).toMatch(/white-space: nowrap/);
  });

  it('P5.2: the picture is the largest one that fits both the width and the height, never under 8 px a tile', () => {
    fc.assert(
      fc.property(fc.integer({ min: 60, max: 2000 }), fc.integer({ min: 60, max: 1500 }), fc.constantFrom(1, 2), (width, height, dpr) => {
        const map = { w: 9, h: 7 };
        const l = layoutFor(width, map, dpr, height);
        expect(l.tile).toBeGreaterThanOrEqual(MIN_TILE);
        expect(l.height).toBe(l.head + l.tile * map.h);
        expect(l.width).toBe(l.tile * map.w);
        if (l.tile > MIN_TILE) {
          expect(l.height).toBeLessThanOrEqual(height);
          expect(l.width).toBeLessThanOrEqual(width);
          // One tile more would not fit either side.
          const bigger = layoutFor((l.tile + 1) * map.w, map, dpr);
          expect(bigger.width > width || bigger.height > height).toBe(true);
        }
      }),
    );
  });

  it('P5.2: without a height the layout is what it was', () => {
    for (const width of [335, 343, 480, 600, 900, 1100]) {
      const l = layoutFor(width, { w: 9, h: 7 }, 1);
      expect(l).toEqual(layoutFor(width, { w: 9, h: 7 }, 1, undefined));
      expect(l.tile).toBe(Math.floor(width / 9));
      expect(layoutFor(width, { w: 9, h: 7 }, 1, 0)).toEqual(l);
    }
  });

  it('P5.2: the monitor sizes the canvas to the screen box on desktop, and to its width alone when stacked', () => {
    let wide = true;
    window.matchMedia = ((query: string) => ({ matches: query === DESKTOP_QUERY && wide, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList) as typeof window.matchMedia;
    mount();
    const screen = root.querySelector<HTMLElement>('.sc-screen')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.sc-monitor canvas')!;
    const size = (w: number, h: number) => {
      Object.defineProperty(screen, 'clientWidth', { configurable: true, value: w });
      Object.defineProperty(screen, 'clientHeight', { configurable: true, value: h });
      window.dispatchEvent(new Event('resize'));
    };
    size(670, 300);
    const fit = layoutFor(670, { w: 9, h: 7 }, 1, 300);
    expect(canvas.style.width).toBe(`${fit.width}px`);
    expect(canvas.style.height).toBe(`${fit.height}px`);
    expect(fit.height).toBeLessThanOrEqual(300);
    wide = false;
    size(335, 150);
    const stacked = layoutFor(335, { w: 9, h: 7 }, 1);
    expect(canvas.style.width).toBe(`${stacked.width}px`);
    expect(canvas.style.height).toBe(`${stacked.height}px`);
    // The height of the box is ignored: the picture is as tall as its width makes it.
    expect(stacked.height).toBeGreaterThan(150);
  });

  it('P5.3: the left column holds the monitor and the controls, the right column the verdict, composer, pages, safety panel and report', () => {
    mount();
    const stage = root.querySelector('.sc-stage')!;
    expect(names(stage)).toEqual(['sc-left', 'sc-right']);
    const left = root.querySelector('.sc-left')!;
    expect([...left.children].map((c) => c.className)).toEqual(['sc-bezel', 'sc-controls']);
    expect(left.querySelector('.sc-check')).not.toBeNull();
    const right = root.querySelector('.sc-right')!;
    expect([...right.children].map((c) => c.className.split(' ')[0])).toEqual(['sc-verdict', 'sc-composer', 'sc-book', 'sc-safety', 'sc-report']);
    expect(right.children[3]!.querySelector('.sc-rules')).not.toBeNull();
    // The verdict, the report and the spec pages are not in the left column.
    expect(left.querySelector('.sc-verdict, .sc-report, .hk-spec')).toBeNull();
  });

  it('P5.3: only the right column scrolls, and the left one keeps its place', () => {
    const right = rule(desktop, '.sc-right');
    expect(right).toMatch(/overflow-y: auto/);
    expect(right).toMatch(/min-height: 0/);
    expect(rule(desktop, '.sc-left')).toMatch(/flex-direction: column/);
    expect(rule(desktop, '.sc-left')).not.toMatch(/overflow-y: auto/);
  });

  it('P5.3: after a check the verdict is at the top of the right column, ahead of the composer', () => {
    mount();
    root.querySelector<HTMLButtonElement>('.sc-check')!.click();
    const right = root.querySelector('.sc-right')!;
    expect(right.firstElementChild!.classList.contains('sc-verdict')).toBe(true);
    expect(right.children[1]!.classList.contains('sc-composer')).toBe(true);
  });

  it('P5.5: on desktop the three presets stand in one row and the composer is compact', () => {
    expect(rule(desktop, '.sc-presets')).toMatch(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    expect(rule(desktop, '.sc-composer')).toMatch(/padding: 12px 18px 12px/);
    mount();
    expect(root.querySelectorAll('.sc-presets .sc-preset')).toHaveLength(3);
    // Below 861 px the presets keep their single column.
    expect(css.replace(desktop, '')).not.toContain('repeat(3, minmax(0, 1fr))');
  });
});
