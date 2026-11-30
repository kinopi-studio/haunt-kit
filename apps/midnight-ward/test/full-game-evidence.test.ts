import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const script = readFileSync(join(root, 'scripts/screenshots.mjs'), 'utf8');
const dir = join(root, 'docs/screenshots');

/** The scenes the full-game spec adds, and the sizes they are shot at on a desktop window. */
const NEW_SCENES = ['midnight-ward-night2-plan', 'midnight-ward-night3-plan', 'midnight-ward-night2-dawn', 'midnight-ward-night2-hint', 'midnight-ward-journal-night3', 'midnight-ward-ending', 'midnight-ward-nights-progress', 'midnight-ward-title-continue'];

describe('the fit checks and screenshots of the full game', () => {
  it('G11.2: the screenshot script checks Nights II and III with the tutorial visible, and the new screens, at both desktop sizes', () => {
    expect(script).toContain("for (const id of ['prologue', 'night2', 'night3', 'night4', 'night5'])");
    expect(script).toContain("!['night4', 'night5'].includes(id)");
    for (const part of [
      'async function fullGame',
      'dawn with seals: ${label}',
      "'.verdict .seal', 3",
      // Night II can no longer miss a seal (task 14.1), so the reasons for a missed one are checked on a Night III dawn.
      'dawn with missed seals: ${label}',
      "'.verdict .seal-missed', 2",
      'await night3WastefulSetup(page)',
      "'.hint:not([hidden])'",
      "'.journal-page'",
      "'.journal-turn'",
      "a[data-link=\"scare-cue\"]",
      "'.idea', view, 6",
      "'a.folio', view, 6",
      "'.folio .seal', view, 18",
      "'#continue'",
      'await fullGame(browser, base, view)',
    ]) {
      expect(script, part).toContain(part);
    }
    // Every shot is made in a fresh browser context, and the only thing set beforehand is what a player's browser holds.
    expect(script).toContain('browser.newContext');
    expect(script).not.toMatch(/storageState/);
  });

  it('G11.3: the new scenes are shot at 1920x1080 and 1280x720, each with the size of its window, and the phone gets the diary page and the ending', () => {
    for (const scene of NEW_SCENES) {
      for (const [name, width, height] of [['1920x1080', 1920, 1080], ['1280x720', 1280, 720]] as const) {
        const file = join(dir, `${scene}-${name}.png`);
        expect(existsSync(file), file).toBe(true);
        const bytes = readFileSync(file);
        expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], file).toEqual([width, height]);
      }
    }
    for (const file of ['midnight-ward-journal-night3-375x812.png', 'midnight-ward-ending-375x812.png', 'midnight-ward-ending-full-375x812.png']) expect(existsSync(join(dir, file)), file).toBe(true);
  });

  it('G11.3: the manifest lists every file of the folder and was made on a clean tree with no problem, and the README shows the new screens', () => {
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { dirty: boolean; problems: number; files: string[] };
    expect(manifest.dirty).toBe(false);
    expect(manifest.problems).toBe(0);
    expect(manifest.files).toEqual(readdirSync(dir).filter((f) => f.endsWith('.png')).sort());
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    for (const scene of ['midnight-ward-night2-dawn', 'midnight-ward-night2-hint', 'midnight-ward-night3-plan', 'midnight-ward-journal-night3', 'midnight-ward-nights-progress', 'midnight-ward-ending']) {
      expect(readme, scene).toContain(`docs/screenshots/${scene}-1920x1080.png`);
    }
  });
});
