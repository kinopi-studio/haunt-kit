import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../../..');
const spec = (file: string): string => readFileSync(join(repo, '.kiro/specs/first-night', file), 'utf8');
const testFiles = [join(repo, 'apps/midnight-ward/test'), join(repo, 'packages/haunt-kit/test')].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(dir, f), 'utf8')),
);

/** The requirement ids of the spec, such as `F2.3`. */
const ids = [...spec('requirements.md').matchAll(/^- \*\*(F\d+\.\d+)\*\*/gm)].map((m) => m[1]!);
/** Checked by a look at a screenshot, or by the commands that end the last task, not by a test of their own. */
const LOOKED_AT = new Set(['F8.3', 'F8.4']);

describe('first-night: every requirement has a test and a task', () => {
  it('F8.2: the spec lists its requirements: 8 groups, F1.1 to F8.4', () => {
    expect(ids[0]).toBe('F1.1');
    expect(ids.at(-1)).toBe('F8.4');
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(37);
  });

  it('F8.2: every F id has a test whose name starts with it', () => {
    for (const id of ids) {
      if (LOOKED_AT.has(id)) continue;
      const named = testFiles.some((source) => new RegExp(`\\b(?:it|test)\\(\\s*['"\`]${id.replace('.', '\\.')}[:\\s]`).test(source));
      expect(named, `${id} has no test`).toBe(true);
    }
  });

  it('F8.2: every F id is named by a task', () => {
    const tasks = spec('tasks.md');
    for (const id of ids) expect(tasks, `${id} is in no task`).toMatch(new RegExp(`\\b${id.replace('.', '\\.')}(?!\\d)`));
  });
});
