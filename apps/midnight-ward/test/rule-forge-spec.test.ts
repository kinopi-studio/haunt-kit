import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(repo, file), 'utf8');
const spec = (file: string): string => read(`.kiro/specs/rule-forge/${file}`);

const testFiles = [join(repo, 'apps/midnight-ward/test'), join(repo, 'packages/haunt-kit/test'), join(repo, 'packages/haunt-kit-mcp/test')].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(dir, f), 'utf8')),
);

/** The requirement ids of the spec, such as `W2.3`. */
const ids = [...spec('requirements.md').matchAll(/^- \*\*(W\d+\.\d+)\*\*/gm)].map((m) => m[1]!);

describe('rule-forge: every requirement has a test and a task', () => {
  it('W7.4: the spec lists its requirements: 7 groups, W1.1 to W7.4, each id once', () => {
    expect(ids[0]).toBe('W1.1');
    expect(ids.at(-1)).toBe('W7.4');
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids.map((id) => id.split('.')[0])).size).toBe(7);
  });

  it('W7.4: every W id has a test whose name starts with it', () => {
    for (const id of ids) {
      const named = testFiles.some((source) => new RegExp(`\\b(?:it|test)\\(\\s*[\`'"]${id.replace('.', '\\.')}[:\\s]`).test(source));
      expect(named, `${id} has no test`).toBe(true);
    }
  });

  it('W7.4: every task is ticked, and every W id is named by a task', () => {
    const tasks = spec('tasks.md');
    expect(tasks).not.toMatch(/^- \[ \]/m);
    for (const id of ids) expect(tasks, `${id} is in no task`).toMatch(new RegExp(`\\b${id.replace('.', '\\.')}(?!\\d)`));
  });

  it('W7.4: the five commands of the final check exist, and the screenshots script takes the blank card being written and the dawn after it', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    for (const name of ['build', 'test', 'verify', 'perf']) expect(scripts[name], name).toBeTruthy();
    expect(existsSync(join(repo, 'scripts/new-player.mjs'))).toBe(true);
    const script = read('scripts/screenshots.mjs');
    for (const part of ["'midnight-ward-ink-writing'", "'midnight-ward-ink-dawn'", 'async function inkSetup', 'an ink seal']) expect(script, part).toContain(part);
  });

  it('W7.1: the screenshots of a blank card being written (1280x720, 375x812) and of the dawn after it exist, are in the manifest, and the script checks their fit', () => {
    const manifest = JSON.parse(read('docs/screenshots/manifest.json')) as { files: string[]; problems: number };
    for (const name of ['midnight-ward-ink-writing-1280x720.png', 'midnight-ward-ink-writing-375x812.png', 'midnight-ward-ink-dawn-1280x720.png', 'midnight-ward-ink-dawn-375x812.png']) {
      expect(existsSync(join(repo, 'docs/screenshots', name)), name).toBe(true);
      expect(manifest.files, name).toContain(name);
    }
    expect(manifest.problems).toBe(0);
    const script = read('scripts/screenshots.mjs');
    for (const part of ["'blank card: the slip'", "'blank card: the quill'", 'noPageScroll(page, \'ink dawn\'', "an ink seal meets the text of its page"]) expect(script, part).toContain(part);
    // The three sizes of the fit checks: the sections run in every viewport of the script.
    expect(script).toMatch(/const VIEWPORTS = \[\s*\{ name: '1920x1080'[\s\S]*'1280x720'[\s\S]*'375x812'/);
  });

  it('W7.3: the tasks say what could be improved, and the README says the offers are small for a reason', () => {
    expect(spec('tasks.md')).toMatch(/\*\*Still to improve\.\*\*/);
    expect(spec('tasks.md')).toContain('A blank card is met late');
    expect(read('README.md')).toMatch(/Write a line yourself \(rule-forge\)/);
  });

  it('W7.2: the README names the blank card, both ink levels, the kit\u2019s offer and the editor\u2019s blank cards, with the numbers of verify', () => {
    const readme = read('README.md');
    for (const part of ['blank card', 'Night V in ink', 'Night IV challenge in ink', 'BlankSpec', 'levels-ink.ts', 'blank cards']) expect(readme, part).toContain(part);
    expect(readme).toContain('27 of 34,936');
    expect(readme).toContain('5 of 3,726');
  });
});
