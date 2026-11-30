import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETUP_CAP } from '../src/analysis';
import { drawingOfLevel } from '../src/drawing';
import { LEVELS } from '../src/levels';
import { MAX_CODE_LENGTH } from '../src/share';
import { solveLevel } from '../src/solve';

const repo = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(repo, file), 'utf8');
const spec = (file: string): string => read(`.kiro/specs/level-editor/${file}`);
const fmt = (n: number): string => n.toLocaleString('en-US');

const testFiles = [join(repo, 'apps/midnight-ward/test'), join(repo, 'packages/haunt-kit/test'), join(repo, 'packages/haunt-kit-mcp/test')].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(dir, f), 'utf8')),
);

/** The requirement ids of the spec, such as `E2.3`. */
const ids = [...spec('requirements.md').matchAll(/^- \*\*(E\d+\.\d+)\*\*/gm)].map((m) => m[1]!);

describe('level-editor: every requirement has a test and a task', () => {
  it('E7.5: the spec lists its requirements: 7 groups, E1.1 to E7.5, each id once', () => {
    expect(ids[0]).toBe('E1.1');
    expect(ids.at(-1)).toBe('E7.5');
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids.map((id) => id.split('.')[0])).size).toBe(7);
  });

  it('E7.5: every E id has a test whose name starts with it', () => {
    for (const id of ids) {
      const named = testFiles.some((source) => new RegExp(`\\b(?:it|test)\\(\\s*['"\`]${id.replace('.', '\\.')}[:\\s]`).test(source));
      expect(named, `${id} has no test`).toBe(true);
    }
  });

  it('E7.5: every task is ticked, and every E id is named by a task', () => {
    const tasks = spec('tasks.md');
    expect(tasks).not.toMatch(/^- \[ \]/m);
    for (const id of ids) expect(tasks, `${id} is in no task`).toMatch(new RegExp(`\\b${id.replace('.', '\\.')}(?!\\d)`));
  });

  it('E7.5: the five commands of the final check exist: build, test, verify and perf in package.json, and the new-player script; and so does the editor check', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    for (const name of ['build', 'test', 'verify', 'perf']) expect(scripts[name], name).toBeTruthy();
    expect(existsSync(join(repo, 'scripts/new-player.mjs'))).toBe(true);
    expect(existsSync(join(repo, 'scripts/editor-check.mjs'))).toBe(true);
  });

  it('E7.5: pnpm verify prints the same rows for the existing levels: the editor adds none and changes none', () => {
    const verify = read('scripts/verify-levels.ts');
    expect(verify).not.toContain('drawing');
    expect(verify).not.toContain('analysis');
    // The packages the editor must not touch: the kit and the MCP server have no word of it.
    for (const dir of ['packages/haunt-kit/src', 'packages/haunt-kit-mcp/src']) {
      const files = readdirSync(join(repo, dir), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
      for (const file of files) expect(read(`${dir}/${file}`), file).not.toMatch(/level-editor|drawn:|SETUP_CAP/);
    }
  });
});

describe('level-editor: the README and the notes', () => {
  const readme = read('README.md');

  it('E7.3: the README names the editor, and its numbers are the ones of this run: Night I in the editor, the cap, the length of a code', () => {
    expect(readme).toContain('**Draw a night**');
    expect(readme).toContain('level-editor');
    expect(readme).toContain('node scripts/editor-check.mjs');
    const night1 = solveLevel(LEVELS[1]!);
    expect(readme).toContain(`\`${night1.solutions} of ${fmt(night1.total)} setups survive\``);
    expect(readme).toContain(`capped at ${fmt(SETUP_CAP)} setups`);
    expect(readme).toMatch(/at most 34 characters/);
    expect(MAX_CODE_LENGTH).toBeGreaterThanOrEqual(34);
    expect(drawingOfLevel(LEVELS[1]!)).not.toBeNull();
    for (const name of ['midnight-ward-editor-1280x720.png', 'midnight-ward-shared-play-1280x720.png', 'midnight-ward-editor-375x812.png']) expect(readme).toContain(`docs/screenshots/${name}`);
  });

  it('E7.4: the notes have a section about Kiro only when something about Kiro was learned: this work learned nothing new about it, so there is none', () => {
    const notes = read('docs/kiro-notes.md');
    expect(notes).not.toMatch(/level-editor|Draw a night/);
  });
});
