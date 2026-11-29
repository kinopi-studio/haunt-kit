import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

describe('the sound-pass spec and the steering file', () => {
  const steering = read('.kiro/steering/game-feel.md');

  it('S6.6 - game-feel.md has a Sound section that names the five principles and the rules', () => {
    expect(steering).toContain('## Sound (Midnight Ward)');
    for (const phrase of ['Quiet, shifting ambience', 'Layer cake', 'Uncanny, not jump scares', 'Tactile interface', 'Mix for clarity', 'Use the principles only', '-1 dBFS']) {
      expect(steering, phrase).toContain(phrase);
    }
  });

  it('S6.6 - the spec has the three files, and every task names requirements that exist', () => {
    const requirements = read('.kiro/specs/sound-pass/requirements.md');
    const tasks = read('.kiro/specs/sound-pass/tasks.md');
    expect(read('.kiro/specs/sound-pass/design.md').length).toBeGreaterThan(1000);
    const ids = new Set(requirements.match(/\*\*S\d+\.\d+\*\*/g)!.map((m) => m.replace(/\*/g, '')));
    expect(ids.size).toBeGreaterThan(30);
    for (const used of tasks.match(/\bS\d+\.\d+\b/g)!) expect(ids.has(used), used).toBe(true);
  });

  it('S6.6 - every requirement id of the spec starts the name of at least one test, and every such test name names a requirement', () => {
    const requirements = read('.kiro/specs/sound-pass/requirements.md');
    const tasks = read('.kiro/specs/sound-pass/tasks.md');
    const ids = [...requirements.matchAll(/\*\*(S\d+\.\d+)\*\*/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
    const dir = join(import.meta.dirname);
    const used = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.test.ts'))) {
      for (const m of readFileSync(join(dir, file), 'utf8').matchAll(/\b(?:it|test)(?:\.\w+)*\(\s*[`'"](S\d+\.\d+) - /g)) used.add(m[1]!);
    }
    expect(ids.filter((id) => !used.has(id)), 'requirements without a test').toEqual([]);
    expect([...used].filter((id) => !ids.includes(id)), 'tests that name no requirement').toEqual([]);
    // Every requirement is named by a task, and every task is ticked.
    expect(ids.filter((id) => !tasks.includes(id)), 'requirements without a task').toEqual([]);
    expect(tasks).not.toMatch(/^- \[ \]/m);
  });
});
