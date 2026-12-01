// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelInfo, nightTitle } from '../src/content';
import { NIGHT_4, NIGHT_5 } from '../src/levels';
import type { LevelDef } from '../src/levels';
import { INK_LEVELS, inkOf } from '../src/levels-ink';
import { levelSetups, planOfSetup } from '../src/pieces';
import { Router } from '../src/app';
import type { RouterHost, Screen } from '../src/app';
import { mountLevels } from '../src/screens/levels';
import { inkName } from '../src/screens/dom';
import { mountPlay } from '../src/screens/play';
import { GLYPH, STROKE } from '../src/screens/glyphs';
import { Progress, safeStorage } from '../src/storage';
import { MemoryStorage, testServices } from './fixtures/services';
import type { TestServices } from './fixtures/services';

const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
const [NIGHT_5_INK, NIGHT_4_CHALLENGE_INK] = INK_LEVELS as [LevelDef, LevelDef];
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
};

let host: HTMLElement;
let screen: Screen | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="app"></div>';
  host = document.getElementById('app')!;
});
afterEach(() => {
  screen?.destroy();
  screen = null;
  vi.useRealTimers();
});

const tap = (e: Element | null): void => void must(e).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

/** Writes the card the way a player does: the quill, then the words of the rule, then `Escape`. */
function write(card: number, rule: { cond: string; n?: number; act: string }): void {
  tap(host.querySelector(`[data-quill="${card}"]`));
  const choose = (part: string, key: string): void => tap(host.querySelector(`.ink-slip .nib[data-part="${part}"][data-key="${key}"]`));
  choose('cond', rule.cond);
  if (rule.n !== undefined) choose('n', String(rule.n));
  choose('act', rule.act);
  host.querySelector('.ink-slip')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

/** Puts the first surviving setup on the board of the open screen, words written on its blank card, and rings midnight. */
function play(rig: TestServices, level: LevelDef): void {
  const setup = must(levelSetups(level).setups.find((s) => s.items.length === level.items.length));
  const plan = planOfSetup(level, setup);
  const scene = must(rig.scenes.at(-1));
  for (const piece of plan.items) {
    tap(host.querySelector(`[data-tool="${piece.type}"]`));
    scene.hitResult = { tile: { x: piece.x, y: piece.y }, item: null, actor: null };
    host.querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  for (const c of setup.cards.filter((x) => x.rule)) write(c.card, c.rule!);
  for (const [actor, list] of Object.entries(plan.lists)) {
    list.forEach((entry, at) => {
      if (entry.t !== 'card') return;
      tap(host.querySelector(`[data-card="${entry.c}"]`));
      tap(host.querySelector(`.hk-spec[data-actor="${actor}"] .hk-slot[data-at="${at}"]`));
    });
  }
  tap(host.querySelector('#ring'));
  vi.advanceTimersByTime(20000);
}

function ready(options: { cleared?: string[]; beaten?: string[] } = {}): TestServices {
  const storage = new MemoryStorage();
  storage.setItem('mw.guide', JSON.stringify(['prologue', 'night1', 'ink']));
  const rig = testServices({ storage, guide: true });
  for (const id of options.cleared ?? []) rig.services.progress.markCleared(id);
  for (const id of options.beaten ?? []) rig.services.progress.markChallengeBeaten(id);
  return rig;
}

describe('rule-forge: where the ink levels are', () => {
  it('W5.1: an ink level is locked until its base is survived: a night cleared, or a challenge beaten', () => {
    const shown: string[] = [];
    const go = (route: { screen: string }): void => void shown.push(route.screen);
    // Night V not cleared: the address shows the level select.
    let rig = ready({ cleared: ['night4'] });
    screen = mountPlay(host, rig.services, go, { screen: 'night', id: 'night5-ink' });
    expect(shown).toEqual(['nights']);
    expect(host.querySelector('#ring')).toBeNull();
    // Night V cleared: it opens.
    rig = ready({ cleared: ['night5'] });
    screen = mountPlay(host, rig.services, go, { screen: 'night', id: 'night5-ink' });
    expect(host.querySelector('#ring')).not.toBeNull();
    // The night of a challenge is not enough for the ink level written from that challenge: the challenge must be beaten.
    host.replaceChildren();
    shown.length = 0;
    rig = ready({ cleared: ['night4'] });
    screen = mountPlay(host, rig.services, go, { screen: 'night', id: 'night4-challenge-ink' });
    expect(shown).toEqual(['nights']);
    host.replaceChildren();
    rig = ready({ cleared: ['night4'], beaten: ['night4-challenge'] });
    screen = mountPlay(host, rig.services, go, { screen: 'night', id: 'night4-challenge-ink' });
    expect(host.querySelector('#ring')).not.toBeNull();
  });

  it('W5.1: the router knows the ink levels by their address', () => {
    const rig = ready();
    let hash = '#/night/night5-ink';
    const hostApi: RouterHost = { getHash: () => hash, setHash: (h) => void (hash = h), onChange: () => () => {} };
    const router = new Router(host, rig.services, { title: () => ({ destroy() {} }), nights: () => ({ destroy() {} }), night: () => ({ destroy() {} }), ending: () => ({ destroy() {} }) }, hostApi);
    expect(router.route).toEqual({ screen: 'night', id: 'night5-ink' });
    hash = '#/night/night9-ink';
    expect(router.route).toEqual({ screen: 'title' });
  });

  const pages = (setup: (rig: TestServices) => void): HTMLElement[] => {
    const rig = ready();
    setup(rig);
    screen = mountLevels(host, rig.services, () => {}, { screen: 'nights' });
    return [...host.querySelectorAll<HTMLElement>('.folios > li')];
  };

  it('W5.2: the pages of Night IV and Night V have a small ink seal, a picture with no word, in three shapes: dashed, outlined and filled', () => {
    const states = (cleared: string[], beaten: string[]): string[] =>
      pages((rig) => {
        for (const id of cleared) rig.services.progress.markCleared(id);
        for (const id of beaten) rig.services.progress.markChallengeBeaten(id);
      }).map((p) => p.querySelector('.ink-seal')?.className.replace('ink-seal ', '') ?? 'none');
    expect(states([], [])).toEqual(['none', 'none', 'none', 'none', 'locked', 'locked']);
    screen?.destroy();
    host.replaceChildren();
    expect(states(['night4', 'night5'], ['night4-challenge'])).toEqual(['none', 'none', 'none', 'none', 'open', 'open']);
    screen?.destroy();
    host.replaceChildren();
    expect(states(['night4', 'night5'], ['night4-challenge', 'night5-ink'])).toEqual(['none', 'none', 'none', 'none', 'open', 'earned']);
    for (const seal of host.querySelectorAll<HTMLElement>('.ink-seal')) {
      expect(seal.textContent, 'a picture and no word').toBe('');
      expect(seal.querySelector('svg')).not.toBeNull();
      expect(seal.closest('a.folio')).toBeNull();
    }
    const rule = (selector: string): string => must(new RegExp(`^${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`, 'm').exec(css))[1]!;
    expect(rule('.folios .ink-seal.locked')).toMatch(/border: 1\.2px solid currentColor; opacity: \.55/);
    expect(rule('.folios .ink-seal.open')).toMatch(/border: 2px solid/);
    expect(rule('.folios .ink-seal.earned')).toContain('radial-gradient');
    expect(rule('.folios .ink-seal')).toMatch(/width: 36px; height: 36px/);
    expect(rule('.folios .ink-seal')).not.toMatch(/8c1c13|blood/);
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse.slice(0, coarse.indexOf('\n}\n'))).toContain('.folios .ink-seal { width: 44px; height: 44px;');
    expect(css).toMatch(/\.ink-seal:focus-visible[^{]*\{ outline: 2px solid var\(--amber\)/);
    expect(GLYPH.quill).toContain(`stroke-width="${STROKE}"`);
    expect(GLYPH.quill).toContain('currentColor');
  });

  it('W5.2: each ink seal has an accessible name and a caption that say its state', () => {
    const all = pages((rig) => {
      rig.services.progress.markCleared('night4');
    });
    expect(all.map((p) => p.querySelector('.ink-seal')?.getAttribute('aria-label') ?? null)).toEqual([
      null, null, null, null, 'Ink, locked until the Night IV challenge is beaten', 'Ink, locked until Night V is survived',
    ]);
    for (const seal of host.querySelectorAll<HTMLElement>('.ink-seal')) {
      expect(seal.dataset.tip).toBe(seal.getAttribute('aria-label'));
      expect(seal.dataset.tipPos).toBe('end');
    }
    expect(inkName('open', 'Night V is survived')).toBe('Ink, not yet beaten');
    expect(inkName('earned', 'Night V is survived')).toBe('Ink seal, earned');
  });

  it('W5.3: an open or beaten ink seal is a link to its level, and a locked one is no link and takes the focus', () => {
    const all = pages((rig) => {
      rig.services.progress.markCleared('night5');
      rig.services.progress.markChallengeBeaten('night4-challenge');
      rig.services.progress.markChallengeBeaten('night5-ink');
    });
    const [four, five] = all.slice(4).map((p) => must(p.querySelector<HTMLElement>('.ink-seal')));
    expect([four!.tagName, four!.getAttribute('href')]).toEqual(['A', '#/night/night4-challenge-ink']);
    expect([five!.tagName, five!.getAttribute('href')]).toEqual(['A', '#/night/night5-ink']);
    host.replaceChildren();
    const locked = pages(() => {});
    const seal = must(locked[5]!.querySelector<HTMLElement>('.ink-seal'));
    expect(seal.tagName).toBe('SPAN');
    expect(seal.hasAttribute('href')).toBe(false);
    expect(seal.getAttribute('role')).toBe('img');
    expect(seal.tabIndex).toBe(0);
    // The challenge seals of the six pages are what they were.
    expect(locked.map((p) => p.querySelectorAll('.challenge-seal').length)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('W5.4: beating an ink level is kept with the challenges, its seals under its own id, and it does not count as its night cleared', () => {
    const storage = new MemoryStorage();
    storage.setItem('mw.guide', JSON.stringify(['prologue', 'night1', 'ink']));
    const rig = testServices({ storage, guide: true });
    rig.services.progress.markCleared('night5');
    rig.services.progress.earnSeals('night5', ['survive']);
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: 'night5-ink' });
    play(rig, NIGHT_5_INK);
    expect(host.querySelector('.verdict.won')).not.toBeNull();
    const progress = new Progress(storage);
    expect(progress.challengeBeaten('night5-ink')).toBe(true);
    expect(JSON.parse(storage.getItem('mw.challenges')!)).toContain('night5-ink');
    expect(progress.sealsFor('night5-ink')).toContain('survive');
    expect(progress.sealsFor('night5')).toEqual(['survive']);
    expect(progress.isCleared('night5-ink')).toBe(false);
    // A beaten level stays beaten, and a failing localStorage breaks nothing.
    const refusing = new Progress(safeStorage(() => ({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } })));
    expect(() => refusing.markChallengeBeaten('night5-ink')).not.toThrow();
    expect(refusing.challengeBeaten('night5-ink')).toBe(true);
    expect(new Progress(safeStorage(() => null)).challengeBeaten('night5-ink')).toBe(false);
  });

  it('W5.5: an ink level is played on the screen of a night, with the heading of its night, a quill, its title, and its dawn offers Back to the nights', () => {
    const rig = ready({ cleared: ['night5'] });
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: 'night5-ink' });
    expect(host.querySelector('.heading .numeral')!.textContent).toBe('Night V');
    expect(host.querySelector('.heading .concept')!.textContent).toBe('The second card is blank');
    const mark = host.querySelector<HTMLElement>('.heading .challenge-mark')!;
    expect(mark.getAttribute('aria-label')).toBe('Ink');
    // The quill is engraved: a contour, a fine line and hatching.
    expect(mark.querySelectorAll('g.contour path, g.fine path, g.hatch path')).toHaveLength(3);
    expect(mark.querySelector('g.contour')!.getAttribute('stroke-width')).toBe(String(STROKE));
    expect(host.querySelector('.lesson')!.textContent).toBe(NIGHT_5_INK.challenge!.rule);
    expect(host.querySelector('.journal')).toBeNull();
    expect(host.querySelector<HTMLElement>('.coach')!.hidden).toBe(true);
    expect(levelInfo(NIGHT_4_CHALLENGE_INK).numeral).toBe('IV');
    expect(nightTitle(NIGHT_4_CHALLENGE_INK)).toBe('Night IV');
    expect(host.querySelector('#ask')).not.toBeNull();
    play(rig, NIGHT_5_INK);
    expect(host.querySelector('.verdict.won')).not.toBeNull();
    expect(host.querySelector('#next')!.textContent).toBe('Back to the nights');
    expect([...host.querySelectorAll('.verdict .seal')].map((s) => (s as HTMLElement).dataset.seal)).toEqual(['survive', 'lean', 'clean']);
    expect(host.querySelector('.hk-replay')).not.toBeNull();
    // The written line is in the replay's book, in the player's ink.
    expect(host.querySelectorAll('.hk-line.hk-written').length).toBe(1);
  });

  it('W5.5: the other ink level is won too, with a written line of its own and a number', () => {
    const rig = ready({ cleared: ['night4'], beaten: ['night4-challenge'] });
    screen = mountPlay(host, rig.services, () => {}, { screen: 'night', id: 'night4-challenge-ink' });
    play(rig, NIGHT_4_CHALLENGE_INK);
    expect(host.querySelector('.verdict.won')).not.toBeNull();
    expect(inkOf('night4-challenge')).toBe(NIGHT_4_CHALLENGE_INK);
    expect(inkOf('night5')).toBe(NIGHT_5_INK);
    expect(inkOf('night1')).toBeUndefined();
    void [NIGHT_4, NIGHT_5];
  });
});
