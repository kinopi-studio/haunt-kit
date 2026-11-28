import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const SPEC = '.kiro/specs/scare-cue';

/** Requirement ids written as **C1.1** in a requirements file. */
const requirementIds = (markdown: string): string[] => [...markdown.matchAll(/\*\*(C\d+\.\d+)\*\*/g)].map((m) => m[1]!);

/** Requirement ids that start a test name: it('C1.1: ...'), it(`C1.1: ...`), test("C1.1: ..."). */
const testIds = (source: string): string[] => [...source.matchAll(/\b(?:it|test)(?:\.\w+)*\(\s*[`'"](C\d+\.\d+):/g)].map((m) => m[1]!);

function testFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === 'dist') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return testFiles(full);
    return full.endsWith('.test.ts') ? [full] : [];
  });
}

const allTestFiles = ['packages', 'apps'].flatMap((top) => readdirSync(join(root, top)).flatMap((pkg) => testFiles(join(root, top, pkg, 'test'))));

describe('scare-cue spec coverage', () => {
  const required = requirementIds(readFileSync(join(root, SPEC, 'requirements.md'), 'utf8'));
  const found = new Map<string, string[]>();
  for (const file of allTestFiles) {
    for (const id of testIds(readFileSync(file, 'utf8'))) found.set(id, [...(found.get(id) ?? []), relative(root, file)]);
  }

  it('C1.5: every requirement id in the scare-cue requirements.md has at least one test whose name starts with it', () => {
    expect(required.length).toBeGreaterThan(50);
    const missing = required.filter((id) => !found.has(id));
    expect(missing, `requirements without a test: ${missing.join(', ')}`).toEqual([]);
  });

  it('C1.5: every C id used in a test name exists in requirements.md', () => {
    const unknown = [...found.keys()].filter((id) => !required.includes(id));
    expect(unknown, `test names with an unknown requirement id: ${unknown.join(', ')}`).toEqual([]);
  });

  it('C1.5: requirement ids are unique', () => {
    expect(new Set(required).size).toBe(required.length);
  });

  it('C1.5: every requirement id is referenced by a task in tasks.md, and no task refers to an unknown id', () => {
    const tasks = readFileSync(join(root, SPEC, 'tasks.md'), 'utf8');
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(required.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id)), 'tasks refer to unknown ids').toEqual([]);
  });
});
