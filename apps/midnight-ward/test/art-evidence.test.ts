import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

describe('the frame rate and the screenshots of the art pass', () => {
  const perf = read('scripts/perf.mjs');
  const shots = read('scripts/screenshots.mjs');

  it('A9.4: pnpm perf measures requestAnimationFrame over 3 seconds of the Night I replay at 1920x1080 and fails under 50 fps', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts.perf).toBe('node scripts/perf.mjs');
    expect(perf).toContain("from 'playwright'");
    expect(perf).toContain('preview(');
    expect(perf).toContain('width: 1920, height: 1080');
    expect(perf).toContain("argValue('--seconds', 3)");
    expect(perf).toContain("argValue('--min', 50)");
    expect(perf).toContain('requestAnimationFrame');
    expect(perf).toContain('process.exit(1)');
    // It plays the winning setup so that the replay lasts twelve bells, and starts counting once the replay runs.
    expect(perf).toContain('#ring');
    expect(perf).toMatch(/Bell \[1-3\] of 12/);
    // Its options show the room a frame has: the 60 Hz limit lifted, and a slowed CPU.
    expect(perf).toContain('--disable-frame-rate-limit');
    expect(perf).toContain('Emulation.setCPUThrottlingRate');
  });

  it('A9.7: the screenshot script takes the title, the level select, Night I (planning, replay at bell 4, loss, win at dawn) and Night IV planning', () => {
    for (const scene of ['midnight-ward-${name}', 'midnight-ward-night1-plan', 'midnight-ward-night1-replay', 'midnight-ward-night1-loss', 'midnight-ward-night1-win', 'midnight-ward-${id}-plan']) {
      expect(shots, scene).toContain(scene);
    }
    expect(shots).toContain("['night4']".replace("['night4']", "['prologue', 'night4']"));
    expect(shots).toContain('/Bell 4 of 12/');
    expect(shots).toContain("waitForSelector('#next'");
    // The win at dawn is shot after the morning has swept in (1.8 s).
    expect(shots).toMatch(/waitForTimeout\(2300\)/);
    // Desktop sizes for the title, the level select and the win; the phone for Night I planning.
    expect(shots).toContain('if (view.desktop) {');
    expect(shots).toMatch(/\['title', '#\/', \d+\], \['nights', '#\/nights', \d+\]/);
  });

  it('A9.7: it checks that the title, the level select and the win fit the window and do not scroll the page', () => {
    for (const part of ['win: ${label}', "'#next'", "'a.folio'", "'button.primary'", "noPageScroll(page, name, view)", "noPageScroll(page, 'win', view)"]) expect(shots, part).toContain(part);
  });
});
