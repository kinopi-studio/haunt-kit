import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { solveLevel } from '../src/solve';

const repo = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(repo, file), 'utf8');
const script = read('scripts/editor-check.mjs');
const screenshots = read('scripts/screenshots.mjs');
const fmt = (n: number): string => n.toLocaleString('en-US');

interface Report {
  viewport: string;
  counts: string[];
  targets: { id: string; ok: boolean }[];
  link: string;
}
interface NewPlayer {
  hasBrowser(): boolean;
}
interface Check {
  editorCheck(options?: { viewport?: { width: number; height: number } }): Promise<Report>;
}

describe('level-editor: the browser check and the screenshots', () => {
  it('E7.1: the check draws with the mouse, watches the count change, shares, reloads, opens the link in a fresh browser and opens a broken one', () => {
    for (const step of ['drawRoom', 'givePieces', 'settledCount', '#share', '.draw-link-field', 'page.reload', 'Drawn by a player', 'data-note="link"', 'newContext', 'did not change at every step', 'process.exit(1)']) {
      expect(script, step).toContain(step);
    }
    // It fails on a console error, and it knows nothing of the engine: it reads the page.
    expect(script).toContain('console errors');
    expect(script).not.toMatch(/from ['"]\.\.\/(apps|packages)/);
  });

  it('E7.1: with a browser, a small night is drawn, the count goes from nothing to the solver\'s number for Night I, and the shared link opens in play', async () => {
    const { hasBrowser } = (await import(/* @vite-ignore */ join(repo, 'scripts/new-player.mjs'))) as NewPlayer;
    if (!hasBrowser()) return;
    const { editorCheck } = (await import(/* @vite-ignore */ join(repo, 'scripts/editor-check.mjs'))) as Check;
    const report = await editorCheck({ viewport: { width: 1280, height: 720 } });
    // The room drawn is Night I's: its count is the one the solver gives for Night I, read in this run.
    const night1 = solveLevel(LEVELS[1]!);
    expect(report.counts.at(-1)).toBe(`${fmt(night1.solutions)} of ${fmt(night1.total)} setups survive`);
    expect(new Set(report.counts).size).toBe(report.counts.length);
    expect(report.targets.map((t) => t.id)).toEqual(['empty', 'some', 'rate', 'cards']);
    expect(report.link).toMatch(/#\/drawn\/v1\./);
  }, 240_000);

  it('E7.2: the screenshots script draws a night in the editor, shares it, opens the link, and checks their fit at the three sizes', () => {
    expect(screenshots).toContain('async function editorScreens');
    expect(screenshots).toContain("'midnight-ward-editor'");
    expect(screenshots).toContain("'midnight-ward-shared-play'");
    for (const check of ['tools in the dock', 'the dock is not at the foot of the window', 'the dock covers', "a tile is", 'broken link: note', 'shared night: folio', 'room size']) {
      expect(screenshots, check).toContain(check);
    }
    expect(screenshots).toContain("'nights: Draw a night'");
    expect(screenshots).toContain("'ending: Draw a night'");
  });

  it('E7.2: the editor at 1280x720 and 375x812 with a verdict, and a shared night in play, are saved', () => {
    for (const name of ['midnight-ward-editor-1280x720.png', 'midnight-ward-editor-375x812.png', 'midnight-ward-shared-play-1280x720.png']) {
      expect(existsSync(join(repo, 'docs/screenshots', name)), name).toBe(true);
    }
  });

  it('E6.3: at 375 px the page is one column with the room in a box that scrolls, and the tools are in the sticky dock; at 1280x720 and 1920x1080 the page itself does not scroll', () => {
    const css = read('apps/midnight-ward/src/styles.css');
    const block = css.slice(css.indexOf('/* The editor (level-editor)'));
    expect(block).toMatch(/\.draw \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
    expect(block).toMatch(/\.room-scroll \{[^}]*max-width: 100%; overflow: auto/);
    expect(block).toMatch(/@media \(min-width: 861px\) \{\s*\.draw \{[^}]*height: 100dvh[^}]*overflow: hidden/);
    // The dock is the sticky one of the game (position: sticky, bottom: 0) below the desktop layout, and the pens are in it.
    expect(css).toMatch(/\.dock \{ position: sticky; bottom: 0/);
    expect(block).toMatch(/@media \(min-width: 861px\)[\s\S]*\.draw-dock \{ grid-area: dock; position: static/);
    // A tile is at least 44 px for a touch (and the room is sized so that 7 of them fit 375 px).
    expect(block).toMatch(/@media \(pointer: coarse\) \{\s*\.tile \{ min-width: 44px; min-height: 44px; \}/);
    expect(block).toContain('--tile: clamp(40px, calc((100vw - 64px) / 7), 56px)');
    expect((375 - 64) / 7).toBeGreaterThanOrEqual(44);
  });
});
