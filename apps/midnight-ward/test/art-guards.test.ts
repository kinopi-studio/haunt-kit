import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ICONS, ITEM_LABEL } from '../src/screens/icons';
import { silhouetteOf } from '../src/render/sprites';

const root = join(import.meta.dirname, '../../..');
const renderDir = join(import.meta.dirname, '../src/render');
const render = readdirSync(renderDir).filter((f) => f.endsWith('.ts'));
const source = (file: string): string => readFileSync(join(renderDir, file), 'utf8');

describe('the art pass keeps its limits', () => {
  it('A4.6: the two wisps differ in outline, the ghosts are teal and the girl is cream with an amber flame', () => {
    expect(silhouetteOf('I')).not.toBe(silhouetteOf('II'));
    const sprites = source('sprites.ts');
    // Ghost body gradients are teal (red channel low, green and blue high) and the flame is amber.
    expect(sprites).toMatch(/rgba\(\s*1\d\d,\s*2\d\d,\s*2\d\d/);
    expect(sprites).toMatch(/#f2a541|242,\s*165,\s*65/i);
  });

  it('A7.5: the tray has one icon and one name for each item, and says the number left in that name (pips show it, U13.4)', () => {
    for (const type of ['bell', 'salt', 'candle']) {
      expect(ICONS[type], type).toContain('<svg');
      expect(ITEM_LABEL[type], type).toBeTruthy();
    }
    expect(readFileSync(join(import.meta.dirname, '../src/screens/play.ts'), 'utf8')).toContain("`${name}, ${left} left`");
  });

  it('A9.1: pnpm verify prints the same lines and counts as before the pass (G2.7: plus Nights II and III, and the fewest pieces of each night)', () => {
    const out = execFileSync('node', ['scripts/verify.mjs'], { cwd: root, encoding: 'utf8' });
    const rows = out
      .split('\n')
      .filter((line) => /^(midnight-ward|scare-cue)\s/.test(line))
      .map((line) => line.replace(/\s+\d+ ms\s*$/, '').replace(/\s+/g, ' ').trim());
    expect(rows).toEqual([
      'midnight-ward Prologue solutions 4 of 29 empty board: violated',
      'midnight-ward Night I solutions 12 of 2,145 empty board: violated',
      'midnight-ward Night II solutions 10 of 1,599 empty board: violated',
      'midnight-ward Night III solutions 237 of 4,251 empty board: violated',
      'midnight-ward Night IV solutions 7 of 329 empty board: violated',
      'midnight-ward Night V solutions 9 of 9,196 empty board: violated',
      'midnight-ward Prologue fewest pieces 1 4 surviving setups, with every number of items',
      'midnight-ward Night I fewest pieces 3 12 surviving setups, with every number of items',
      'midnight-ward Night II fewest pieces 3 10 surviving setups, with every number of items',
      'midnight-ward Night III fewest pieces 2 237 surviving setups, with every number of items',
      'midnight-ward Night IV fewest pieces 2 7 surviving setups, with every number of items',
      'midnight-ward Night V fewest pieces 3 9 surviving setups, with every number of items',
      'midnight-ward Prologue challenge solutions 1 of 28 empty board: violated',
      'midnight-ward Prologue challenge fewest pieces 1 1 surviving setups, with every number of items',
      'midnight-ward Night I challenge solutions 30 of 36,518 empty board: violated',
      'midnight-ward Night I challenge fewest pieces 4 30 surviving setups, with every number of items',
      'midnight-ward Night II challenge solutions 4 of 36,518 empty board: violated',
      'midnight-ward Night II challenge fewest pieces 4 4 surviving setups, with every number of items',
      'midnight-ward Night III challenge solutions 3 of 5,109 empty board: violated',
      'midnight-ward Night III challenge fewest pieces 3 3 surviving setups, with every number of items',
      'midnight-ward Night IV challenge solutions 2 of 506 empty board: violated',
      'midnight-ward Night IV challenge fewest pieces 2 2 surviving setups, with every number of items',
      'midnight-ward Night V challenge solutions 2 of 9,196 empty board: violated',
      'midnight-ward Night V challenge fewest pieces 3 2 surviving setups, with every number of items',
      'midnight-ward Night V in ink solutions 27 of 34,936 empty board: violated',
      'midnight-ward Night V in ink fewest pieces 3 27 surviving setups, 2 of 4 written lines survive',
      'midnight-ward Night IV challenge in ink solutions 5 of 3,726 empty board: violated',
      'midnight-ward Night IV challenge in ink fewest pieces 2 5 surviving setups, 2 of 8 written lines survive',
      'scare-cue Default rules counterexample unsafe S2 at bell 2, S1 at bell 5',
      'scare-cue Both fixes at line 1 counterexample safe 4,008,562 paths, 92% still scared, 163 states',
    ]);
  }, 30000);

  it('A9.2: the render code imports only types from the kit and calls no rule evaluation or search', () => {
    for (const file of render) {
      // The two shims of the kit's paper layer (the seeded generator and the parchment painter) re-export values; they evaluate no rule.
      const shim = file === 'rng.ts' || file === 'parchment.ts';
      for (const line of source(file).split('\n').filter((l) => /from 'haunt-kit/.test(l))) expect(line, file).toMatch(shim ? /^export / : /^import type /);
      expect(source(file), file).not.toMatch(/\b(solve|evaluate|stepWorld|lintSpec|findCounterexample)\s*\(/);
    }
  });

  it('A9.5: the tests of the things this pass replaced are now tests of their replacements', () => {
    const tests = (name: string): string => readFileSync(join(import.meta.dirname, name), 'utf8');
    expect(tests('light.test.ts')).toContain('light map');
    expect(tests('bell-track.test.ts')).toContain('bell');
    expect(tests('title-scene.test.ts')).toContain('title');
    expect(tests('post.test.ts')).toMatch(/pulse/i);
  });

  it('A9.6: the root has build, test and verify scripts', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    for (const name of ['build', 'test', 'verify']) expect(pkg.scripts[name], name).toBeTruthy();
  });
});
