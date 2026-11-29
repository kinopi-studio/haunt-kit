import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

describe('the art-pass spec and the steering file', () => {
  const steering = read('.kiro/steering/game-feel.md');

  it('A9.8: game-feel.md names the five art principles', () => {
    for (const phrase of ['Light carries the mood', 'lighting and post layer', 'tactile interface', 'Restraint and cohesion', 'Small life everywhere']) {
      expect(steering, phrase).toContain(phrase);
    }
    expect(steering).toContain('Use the principles only');
  });

  it('A9.8: game-feel.md has the art rules: layers, light, materials, silhouettes, paper, motion, reduced motion', () => {
    for (const phrase of ['## Art rules', 'light map', 'post layer', 'one stroke weight', 'feTurbulence', 'prefers-reduced-motion', 'Wisp I', 'Math.random']) {
      expect(steering, phrase).toContain(phrase);
    }
  });

  it('A9.8: the spec has the three files, and every task names requirements that exist', () => {
    const requirements = read('.kiro/specs/art-pass/requirements.md');
    const tasks = read('.kiro/specs/art-pass/tasks.md');
    expect(read('.kiro/specs/art-pass/design.md').length).toBeGreaterThan(1000);
    const ids = new Set(requirements.match(/\*\*A\d+\.\d+\*\*/g)!.map((m) => m.replace(/\*/g, '')));
    expect(ids.size).toBeGreaterThan(40);
    for (const used of tasks.match(/A\d+\.\d+/g)!) expect(ids.has(used), used).toBe(true);
  });
});
