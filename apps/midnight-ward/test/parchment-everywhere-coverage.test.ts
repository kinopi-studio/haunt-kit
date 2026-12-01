import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { paperThemeCss } from 'haunt-kit';
import { colour, css, over, paintedExtremes, ratio, variable } from './fixtures/colour';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const SPEC = '.kiro/specs/parchment-everywhere';
const required = [...read(`${SPEC}/requirements.md`).matchAll(/^\d+\. (PE\d\.\d+):/gm)].map((m) => m[1]!);

/** The ids that tests of `parchment-everywhere*.test.ts` in the kit and in the three apps start their names with. */
const found = new Map<string, string[]>();
for (const dir of ['packages/haunt-kit/test', 'apps/midnight-ward/test', 'apps/scare-cue/test', 'apps/spec-lint/test']) {
  for (const file of readdirSync(join(root, dir)).filter((f) => /^parchment-everywhere.*\.test\.ts$/.test(f))) {
    for (const m of read(`${dir}/${file}`).matchAll(/\bit\('(PE\d\.\d+)[:\s]/g)) found.set(m[1]!, [...(found.get(m[1]!) ?? []), `${dir}/${file}`]);
  }
}

describe('parchment-everywhere: the spec is covered', () => {
  it('PE7.1: every requirement id has at least one test whose name starts with it, and every id used in a test name exists', () => {
    expect(required.length).toBeGreaterThanOrEqual(37);
    expect(new Set(required).size).toBe(required.length);
    expect(required.filter((id) => !found.has(id)), 'requirements without a test').toEqual([]);
    expect([...found.keys()].filter((id) => !required.includes(id)), 'test names with an unknown id').toEqual([]);
  });

  it('PE7.1: every task refers to known ids, every requirement is referenced by a task, and every task is ticked', () => {
    const tasks = read(`${SPEC}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect([...referenced].filter((id) => !required.includes(id)), 'tasks refer to unknown ids').toEqual([]);
    expect(required.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect(tasks.match(/^- \[ \]/gm) ?? [], 'tasks not ticked').toEqual([]);
  });

  it('PE7.2: the ink of every new surface has 4.5 to 1 against the darkest painted pixel of the vellum and of its wash, and every control keeps the amber focus ring', () => {
    const { darkest } = paintedExtremes();
    // The marginal notes of Spec Lint lie on the paper, on the moss wash of a shadowed line and on the amber wash of a line at fault.
    const noteInk = colour('#431608');
    const faultBg = colour(/--mk-fault-bg: ([^;]+);/.exec(paperThemeCss())![1]!);
    const shadowedBg = colour(variable('--mk-shadowed-bg'));
    for (const under of [darkest, over(faultBg, darkest), over(shadowedBg, darkest)]) expect(ratio(noteInk, under)).toBeGreaterThanOrEqual(4.5);
    // The blood-red ink of a failure on its own wash, the ink on the warm wash of the line that ran, the ink words and the tutorial.
    expect(ratio(colour(variable('--ink-blood-paper')), over(colour(variable('--mk-struck-bg')), darkest))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colour(variable('--mk-lit')), over(colour(variable('--mk-lit-bg')), darkest))).toBeGreaterThanOrEqual(4.5);
    for (const name of ['--ink-paper', '--ink-head', '--ink-label']) expect(ratio(colour(variable(name)), darkest), name).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colour('#1a2e10'), darkest), 'a rule that holds').toBeGreaterThanOrEqual(4.5);
    // The glyphs and rings: 3 to 1 on the desk and on the vellum.
    expect(ratio(colour('#e6c374'), colour('#15100c')), 'the ticks of the rule on the desk').toBeGreaterThanOrEqual(3);
    for (const file of ['apps/midnight-ward/src/styles.css', 'apps/scare-cue/src/styles.css', 'apps/spec-lint/src/styles.css']) expect(read(file), file).toMatch(/:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--amber\)/);
    expect(css).toContain('--amber: #f2a541');
  });

  it('PE7.3: the fit, verify, perf and new-player scripts exist, and the browser check measures all three apps at the three sizes', () => {
    for (const file of ['scripts/screenshots.mjs', 'scripts/verify.mjs', 'scripts/perf.mjs', 'scripts/new-player.mjs']) expect(existsSync(join(root, file)), file).toBe(true);
    const shots = read('scripts/screenshots.mjs');
    for (const size of ['1920x1080', '1280x720', '375x812']) expect(shots).toContain(`name: '${size}'`);
    for (const app of ["id: 'midnight-ward'", "id: 'scare-cue'", "id: 'spec-lint'"]) expect(shots, app).toContain(app);
    expect(shots).toMatch(/report\.prologue\.clicks > 8/);
  });

  it('PE7.4: the screenshots of all three apps are in docs/screenshots at the three sizes, the manifest lists them with no problem, and the look passes are written down', () => {
    const manifest = JSON.parse(read('docs/screenshots/manifest.json')) as { files: string[]; problems: number; viewports: string[] };
    expect(manifest.problems).toBe(0);
    expect(manifest.viewports).toEqual(['1920x1080', '1280x720', '375x812']);
    for (const name of ['midnight-ward-night1-replay', 'midnight-ward-editor', 'scare-cue-standby', 'scare-cue-failed-check', 'spec-lint-sample']) {
      expect(manifest.files.filter((f) => f.startsWith(name)).length, name).toBeGreaterThanOrEqual(2);
    }
    for (const file of manifest.files) expect(existsSync(join(root, 'docs/screenshots', file)), file).toBe(true);
    const design = read(`${SPEC}/design.md`);
    expect(design).toContain('**Pass 1**');
    expect(design).toContain('**Pass 2**');
    expect(design).toContain('does this look like parchment and ink in a real workshop, or a generated web UI?');
  });

  it('PE7.5: the design has a before and an after for every screen', () => {
    const table = read(`${SPEC}/design.md`).slice(read(`${SPEC}/design.md`).indexOf('## Before and after'));
    for (const screen of ['replay: the line that ran', 'replay bar', 'board tags', 'editor', 'Write a rule', 'presets', 'actions', 'results', 'tutorial', 'spec pages', 'paste area', 'findings', 'legend and summary']) expect(table, screen).toContain(screen);
    const rows = table.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Screen') && !l.startsWith('|---'));
    expect(rows.length).toBeGreaterThanOrEqual(15);
    for (const row of rows) expect(row.split('|').filter((c) => c.trim()).length, row).toBe(3);
  });
});
