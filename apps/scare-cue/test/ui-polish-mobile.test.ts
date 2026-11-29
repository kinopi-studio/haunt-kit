// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp } from '../src/app';
import type { ScareCueApp } from '../src/app';
import { CoachView } from '../src/view/coach';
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
const body = (block: string, selector: string): string => {
  const at = block.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThan(-1);
  return block.slice(block.indexOf('{', at) + 1, block.indexOf('}', at));
};
const order = (block: string, selector: string): number => Number(/order:\s*(\d+)/.exec(body(block, selector))![1]);

let root: HTMLElement;
let app: ScareCueApp;
beforeEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  app?.destroy();
  vi.restoreAllMocks();
});

describe('Scare Cue on a phone', () => {
  const stacked = media('(max-width: 860px)');

  it('P5.4: the tutorial bar is not fixed to the screen anywhere, so it cannot lie over a control', () => {
    expect(css).not.toMatch(/\.sc-coach[^{]*\{[^}]*position:\s*(?:fixed|sticky)/);
    expect(css).not.toMatch(/sc-coached/);
    expect(css).not.toMatch(/padding-bottom:\s*190px/);
    expect(stacked).not.toContain('position: fixed');
  });

  it('P5.4: it takes its own place in the page, between the monitor and the Check button', () => {
    expect(order(stacked, '.sc-monitor')).toBeLessThan(order(stacked, '.sc-coach'));
    expect(order(stacked, '.sc-coach')).toBeLessThan(order(stacked, '.sc-controls'));
    const rest = ['.sc-controls', '.sc-verdict', '.sc-composer', '.sc-book', '.sc-safety', '.sc-report'].map((s) => order(stacked, s));
    expect(rest).toEqual([...rest].sort((a, b) => a - b));
    expect(body(stacked, '.sc-stage')).toContain('display: contents');
    expect(body(stacked, '.sc-left, .sc-right')).toContain('display: contents');
  });

  it('P5.4: in the page the bar is a sibling of the stage, and the monitor and the Check button are inside it', () => {
    app = mountApp(root, testServices().services);
    const page = root.querySelector('.sc-app')!;
    const coach = page.querySelector<HTMLElement>(':scope > .sc-coach')!;
    expect(coach.hidden).toBe(false);
    expect(page.querySelector(':scope > .sc-stage .sc-monitor')).not.toBeNull();
    expect(page.querySelector(':scope > .sc-stage .sc-check')).not.toBeNull();
    expect(coach.querySelector('.sc-check')).toBeNull();
  });

  it('P5.4: a step that points at something in the window does not scroll the page, even close to the bottom edge', () => {
    const host = document.createElement('section');
    document.body.append(host);
    const view = new CoachView(host, { onHide() {} });
    const target = document.createElement('button');
    document.body.append(target);
    const scroll = vi.fn();
    target.scrollIntoView = scroll;
    Object.defineProperty(host, 'offsetHeight', { configurable: true, value: 200 });
    const height = window.innerHeight;
    target.getBoundingClientRect = () => ({ top: height - 60, bottom: height - 10, left: 0, right: 100, width: 100, height: 50, x: 0, y: height - 60, toJSON() {} }) as DOMRect;
    view.show({ id: 'check', tag: 'Tutorial', text: 'Press it.', target: { kind: 'check' } }, target, false);
    expect(scroll).not.toHaveBeenCalled();
    // A target below the window edge is still scrolled to.
    target.getBoundingClientRect = () => ({ top: height + 40, bottom: height + 90, left: 0, right: 100, width: 100, height: 50, x: 0, y: height + 40, toJSON() {} }) as DOMRect;
    view.show({ id: 'insert', tag: 'Tutorial', text: 'Insert.', target: { kind: 'insert' } }, target, false);
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
