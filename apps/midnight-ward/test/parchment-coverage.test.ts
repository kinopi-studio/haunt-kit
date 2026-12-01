import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const SPEC = '.kiro/specs/parchment';
const required = [...read(`${SPEC}/requirements.md`).matchAll(/^\d+\. (PM\d\.\d):/gm)].map((m) => m[1]!);

/** The ids that tests of `parchment*.test.ts` start their names with. */
const found = new Map<string, string[]>();
for (const file of readdirSync(join(root, 'apps/midnight-ward/test')).filter((f) => /^parchment.*\.test\.ts$/.test(f))) {
  for (const m of read(`apps/midnight-ward/test/${file}`).matchAll(/\bit\('(PM\d\.\d)[:\s]/g)) found.set(m[1]!, [...(found.get(m[1]!) ?? []), file]);
}

describe('parchment: the spec is covered', () => {
  it('PM9.1: every requirement id has at least one test whose name starts with it, and every id used in a test name exists', () => {
    expect(required.length).toBeGreaterThanOrEqual(33);
    expect(new Set(required).size).toBe(required.length);
    expect(required.filter((id) => !found.has(id)), 'requirements without a test').toEqual([]);
    expect([...found.keys()].filter((id) => !required.includes(id)), 'test names with an unknown id').toEqual([]);
  });

  it('PM9.1: every task refers to known ids, every requirement is referenced by a task, and every task is ticked', () => {
    const tasks = read(`${SPEC}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect([...referenced].filter((id) => !required.includes(id)), 'tasks refer to unknown ids').toEqual([]);
    expect(required.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect(tasks.match(/^- \[ \]/gm) ?? [], 'tasks not ticked').toEqual([]);
  });

  it('PM9.2: the fit checks, the verify, the perf and the new-player scripts exist, and the browser check measures the three sizes', () => {
    for (const file of ['scripts/screenshots.mjs', 'scripts/verify.mjs', 'scripts/perf.mjs', 'scripts/new-player.mjs']) expect(existsSync(join(root, file)), file).toBe(true);
    const shots = read('scripts/screenshots.mjs');
    for (const size of ['1920x1080', '1280x720', '375x812']) expect(shots).toContain(`name: '${size}'`);
    expect(shots).toContain('the Prologue took ${report.prologue.clicks} clicks');
    expect(shots).toMatch(/report\.prologue\.clicks > 8/);
    for (const check of ['noPageScroll', 'leftEdges', 'dockCovers', 'bellInsideWindow', 'guideStaysOffTheWords', 'challengeSealsClear', 'sealsClear']) expect(shots, check).toContain(check);
    // The shots and the perf run wait for the parchment, so that they show it and not the fallback.
    for (const file of ['scripts/screenshots.mjs', 'scripts/new-player.mjs', 'scripts/perf.mjs']) expect(read(file), file).toContain("document.documentElement.dataset.parchment");
  });

  it('PM9.3: the look passes are written down in the design with what looked generated and what fixed it, and every surface has a before and an after', () => {
    const design = read(`${SPEC}/design.md`);
    expect(design).toContain('**Pass 1**');
    expect(design).toContain('**Pass 2**');
    expect(design).toContain('does this look like real parchment and ink, or a generated UI?');
    const table = design.slice(design.indexOf('## Before and after'));
    for (const surface of ['Ledger', 'Spec pages', 'Cards', 'Tutorial and hint slips', 'Diary', 'Level-select pages', 'Editor', 'Tooltips', 'Ending', 'Pen circle', 'Arrow']) expect(table, surface).toContain(`| ${surface}`);
    expect(table.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Surface') && !l.startsWith('|---')).length).toBeGreaterThanOrEqual(11);
  });

  it('PM9.3: the screenshots of Midnight Ward and of the first night are in docs/screenshots at the three sizes, and the manifest lists them with no problem', () => {
    const manifest = JSON.parse(read('docs/screenshots/manifest.json')) as { files: string[]; problems: number; viewports: string[] };
    expect(manifest.problems).toBe(0);
    expect(manifest.viewports).toEqual(['1920x1080', '1280x720', '375x812']);
    for (const step of ['dawn', 'lost', 'spec', 'ring', 'salt', 'tile', 'again']) for (const size of ['1280x720', '375x812']) expect(manifest.files, `${step} ${size}`).toContain(`first-night-prologue-${step}-${size}.png`);
    for (const name of ['midnight-ward-nights', 'midnight-ward-editor', 'midnight-ward-ending', 'midnight-ward-night1-loss', 'midnight-ward-night1-win', 'first-night-night1-diary']) {
      expect(manifest.files.some((f) => f.startsWith(name)), name).toBe(true);
    }
    for (const file of manifest.files) expect(existsSync(join(root, 'docs/screenshots', file)), file).toBe(true);
  });
});
