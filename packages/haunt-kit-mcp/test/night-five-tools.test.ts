import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isFailure, midnightWard } from '../src/apps';
import { explainFailureHandler, solveLevelHandler } from '../src/handlers';
import { EXPLAIN_DESCRIPTION, SOLVE_DESCRIPTION } from '../src/server';
import { NIGHT_5 } from 'midnight-ward/src/levels';
import { CHALLENGES } from 'midnight-ward/src/levels-challenges';
import { emptyBoard, solveLevel } from 'midnight-ward/src/solve';

const root = join(import.meta.dirname, '../../..');
const text = (file: string): string => readFileSync(join(root, file), 'utf8');
const ids = ['night5', ...CHALLENGES.map((c) => c.id)];

describe('the MCP tools know Night V and the challenges', () => {
  it('N2.8: solve_level answers for night5 and every challenge with the numbers of the app\u2019s own solver', () => {
    for (const id of ids) {
      const level = id === 'night5' ? NIGHT_5 : CHALLENGES.find((c) => c.id === id)!;
      const result = midnightWard.solve(id, { inserts: [] });
      if (isFailure(result)) throw new Error(result.error);
      const solved = solveLevel(level);
      expect([result.solutions, result.total], id).toEqual([solved.solutions, solved.total]);
      expect(result.summary, id).toContain(level.name);
      expect(result.summary).toContain(`An empty board ends ${emptyBoard(level)}`);
      const viaHandler = solveLevelHandler({ app: 'midnight-ward', level: id });
      expect(viaHandler.isError, id).toBeUndefined();
    }
  });

  it('N2.8: explain_failure answers for night5 and a challenge, and names a line of a spec', () => {
    for (const id of ['night5', 'night3-challenge']) {
      const result = explainFailureHandler({ app: 'midnight-ward', level: id });
      expect(result.isError, id).toBeUndefined();
      expect(result.content[0]!.text, id).toMatch(/line \d/i);
    }
  });

  it('N2.8: the descriptions list night5 and the challenge of each night', () => {
    for (const description of [SOLVE_DESCRIPTION]) for (const id of ids) expect(description, id).toContain(id);
    expect(text('packages/haunt-kit-mcp/src/schemas.ts')).toContain('night5-challenge');
    expect(EXPLAIN_DESCRIPTION.length).toBeGreaterThan(40);
    expect(text('powers/haunt-kit/server/haunt-kit-mcp.js')).toContain('night5-challenge');
  });
});

interface Rule {
  capability: string;
  match: string[];
  exclude?: string[];
  effect: 'allow' | 'ask' | 'deny';
}
const agent = JSON.parse(text('.kiro/agents/level-designer.json')) as { prompt: string; resources: string[]; permissions: { rules: Rule[] } };
const glob = (g: string): RegExp => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
/** The deny-overrides rule of the docs for a file write: a matching deny wins, then a matching allow. */
function write(path: string): 'allow' | 'deny' | 'ask' {
  const hits = agent.permissions.rules.filter((r) => r.capability === 'fs_write' && r.match.some((g) => glob(g).test(path)) && !(r.exclude ?? []).some((g) => glob(g).test(path)));
  return hits.some((r) => r.effect === 'deny') ? 'deny' : hits.some((r) => r.effect === 'allow') ? 'allow' : 'ask';
}

describe('the level-designer agent knows the new levels', () => {
  it('N5.3: its prompt names night5 and the challenge of each night, the challenge targets and the Night V target', () => {
    for (const id of ids) expect(agent.prompt, id).toContain(id);
    expect(agent.prompt).toContain('levels-challenges.ts');
    expect(agent.prompt).toMatch(/HARDER than its night/);
    expect(agent.prompt).toMatch(/Night V is stricter: under 10%, and its fewest pieces are 3 or 4/);
    expect(agent.resources).toContain('file://apps/midnight-ward/src/levels-challenges.ts');
  });

  it('N5.3: it may still write only the levels files, the content and the specs: the challenges and Night V\u2019s spec yes, the vocabulary and packages no', () => {
    expect(write('apps/midnight-ward/src/levels-challenges.ts')).toBe('allow');
    expect(write('apps/midnight-ward/specs/night-5.md')).toBe('allow');
    expect(write('apps/midnight-ward/src/content.ts')).toBe('allow');
    for (const path of ['apps/midnight-ward/src/vocab.ts', 'apps/midnight-ward/src/solve.ts', 'packages/haunt-kit/src/solver/board.ts', 'scripts/verify-levels.ts', 'apps/midnight-ward/test/night-five-levels.test.ts']) expect(write(path), path).toBe('deny');
  });
});
