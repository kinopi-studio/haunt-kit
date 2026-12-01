// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { CHALLENGES } from '../src/levels-challenges';
import { parseRoute } from '../src/route';
import { mountEnding } from '../src/screens/ending';
import { mountLevels } from '../src/screens/levels';
import type { Screen } from '../src/app';
import { testServices } from './fixtures/services';

let root: HTMLElement;
let screen: Screen;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => screen?.destroy());

const ids = [...LEVELS, ...CHALLENGES].map((l) => l.id);

describe('level-editor: the way in', () => {
  it('E5.1: the level select has the ink link `Draw a night` after the pages of the nights, and it opens the editor', () => {
    const { services } = testServices();
    screen = mountLevels(root, services, () => {}, { screen: 'nights' });
    const link = root.querySelector<HTMLAnchorElement>('a[data-link="draw"]')!;
    expect(link.textContent).toBe('Draw a night');
    expect(link.className).toBe('ink');
    expect(link.getAttribute('href')).toBe('#/draw');
    expect(parseRoute(link.getAttribute('href')!, ids)).toEqual({ screen: 'draw' });
    // After the pages, in reading order.
    const folios = root.querySelector('.folios')!;
    expect(folios.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // It is not a page and not a plate.
    expect(link.closest('.folios')).toBeNull();
    expect(link.closest('.btn')).toBeNull();
  });

  it('E5.2: the ending has the same link', () => {
    const { services } = testServices();
    services.progress.markCleared('night5');
    screen = mountEnding(root, services, () => {}, { screen: 'ending' });
    const link = root.querySelector<HTMLAnchorElement>('a[data-link="draw"]')!;
    expect(link.textContent).toBe('Draw a night');
    expect(link.className).toBe('ink');
    expect(link.getAttribute('href')).toBe('#/draw');
    // The ending still has one primary object: the way on to Scare Cue.
    expect(root.querySelectorAll('.page-action')).toHaveLength(1);
    expect(root.textContent).not.toContain('\u00b7');
  });

  it('E5.3: the six pages of the level select are still six, none locked, and the link adds no page; the screens are checked at the three sizes by the screenshots script', () => {
    const { services } = testServices();
    screen = mountLevels(root, services, () => {}, { screen: 'nights' });
    expect(root.querySelectorAll('.folios > li')).toHaveLength(6);
    expect(root.querySelectorAll('a.folio')).toHaveLength(6);
    expect(root.querySelectorAll('.folio.locked')).toHaveLength(0);
    expect(root.querySelectorAll('.folios a[data-link="draw"]')).toHaveLength(0);
    expect(root.textContent).not.toMatch(/[A-Za-z]+: [A-Za-z0-9]/);
  });
});
