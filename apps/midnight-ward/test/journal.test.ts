// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JOURNAL } from '../src/content';
import { LEVELS } from '../src/levels';
import { mountLevels } from '../src/screens/levels';
import { mountPlay } from '../src/screens/play';
import { mountTitle } from '../src/screens/title';
import { Progress, safeStorage } from '../src/storage';
import type { Screen } from '../src/app';
import type { Route } from '../src/route';
import { MemoryStorage, testServices } from './fixtures/services';

let root: HTMLElement;
let screen: Screen | null = null;
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = null;
});
const q = <T extends Element = HTMLElement>(s: string): T | null => root.querySelector<T>(s);
const open = (id: string, storage = new MemoryStorage()) => {
  root.replaceChildren();
  const rig = testServices({ storage, journal: true });
  screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id });
  return { rig, storage };
};
const press = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

describe('the girl\u2019s diary', () => {
  it('G7.1: Nights I to V each have a page of two or three lines, and the Prologue has none', () => {
    expect(Object.keys(JOURNAL).sort()).toEqual(['night1', 'night2', 'night3', 'night4', 'night5']);
    for (const [id, lines] of Object.entries(JOURNAL)) {
      expect(lines.length, id).toBeGreaterThanOrEqual(2);
      expect(lines.length, id).toBeLessThanOrEqual(3);
      for (const line of lines) expect(line.length, id).toBeGreaterThan(20);
    }
    expect(JOURNAL.prologue).toBeUndefined();
  });

  it('G7.1: the page is shown before a night, as a dialog with its lines, and names the night', () => {
    for (const id of ['night1', 'night2', 'night3', 'night4', 'night5']) {
      open(id);
      const dialog = q('.journal')!;
      expect(dialog.getAttribute('role'), id).toBe('dialog');
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect([...dialog.querySelectorAll('.journal-line')].map((l) => l.textContent)).toEqual([...JOURNAL[id]!]);
      expect(dialog.querySelector('.journal-label')!.textContent).toMatch(/^Her diary, Night (I|II|III|IV|V)$/);
      screen!.destroy();
    }
  });

  it('G7.1 / G8.1: the Prologue has no page, so its board is there at once', () => {
    open('prologue');
    expect(q('.journal')).toBeNull();
    expect(q('canvas#room')).not.toBeNull();
  });

  it('G7.2: a click turns the page, the night remembers it, and the page does not come back on the next visit', () => {
    const { storage } = open('night2');
    expect(new Progress(storage).journalSeen('night2')).toBe(false);
    q('.journal')!.click();
    expect(q('.journal')).toBeNull();
    expect(new Progress(storage).journalSeen('night2')).toBe(true);
    expect(new Progress(storage).journalSeen('night3')).toBe(false);
    screen!.destroy();
    open('night2', storage);
    expect(q('.journal')).toBeNull();
    screen!.destroy();
    open('night3', storage);
    expect(q('.journal')).not.toBeNull();
  });

  it('G7.2: Enter, Space and Escape turn the page too, and so do the two buttons', () => {
    for (const key of ['Enter', ' ', 'Escape']) {
      open('night1');
      press(key);
      expect(q('.journal'), key).toBeNull();
      screen!.destroy();
    }
    for (const selector of ['.journal-turn', '.journal-skip']) {
      open('night1');
      q(selector)!.click();
      expect(q('.journal'), selector).toBeNull();
      screen!.destroy();
    }
  });

  it('G7.2: other keys leave the page, and after it is gone the keys reach the board again', () => {
    open('night1');
    press('a');
    expect(q('.journal')).not.toBeNull();
    press('Escape');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    document.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  it('G7.2: a storage that fails does not break the page: it closes, and the game goes on', () => {
    const backing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    const storage = safeStorage(() => backing) as unknown as MemoryStorage;
    open('night4', storage);
    expect(() => q('.journal')!.click()).not.toThrow();
    expect(q('.journal')).toBeNull();
    expect(q('canvas#room')).not.toBeNull();
  });

  it('G8.1: from the title, two clicks reach the first playable board: Begin, then the Prologue, with no page in the way', () => {
    const rig = testServices({ journal: true });
    const routes: Route[] = [];
    const t = mountTitle(root, rig.services, (r) => routes.push(r), { screen: 'title' });
    root.querySelector<HTMLElement>('.title-actions .primary')!.click();
    expect(routes).toEqual([{ screen: 'nights' }]);
    t.destroy();
    root.replaceChildren();
    const s = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
    const prologue = root.querySelector<HTMLAnchorElement>('a.folio[data-level="prologue"]')!;
    expect(prologue.getAttribute('href')).toBe('#/night/prologue');
    s.destroy();
    root.replaceChildren();
    screen = mountPlay(root, rig.services, () => {}, { screen: 'night', id: 'prologue' });
    expect(q('.journal')).toBeNull();
    expect(q<HTMLButtonElement>('[data-tool="salt"]')!.disabled).toBe(false);
  });

  it('G8.2: every night is a link on the level select, none is locked, and each opens from its own hash', () => {
    const rig = testServices();
    const s = mountLevels(root, rig.services, () => {}, { screen: 'nights' });
    const links = [...root.querySelectorAll<HTMLAnchorElement>('a.folio')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(LEVELS.map((l) => `#/night/${l.id}`));
    for (const a of links) expect(a.getAttribute('aria-disabled')).toBeNull();
    s.destroy();
    vi.restoreAllMocks();
  });
});
