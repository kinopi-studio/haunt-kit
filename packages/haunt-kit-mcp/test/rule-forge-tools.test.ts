import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isFailure, midnightWard } from '../src/apps';
import { explainFailureHandler, solveLevelHandler } from '../src/handlers';
import { EXPLAIN_DESCRIPTION, SOLVE_DESCRIPTION } from '../src/server';
import { INK_LEVELS } from 'midnight-ward/src/levels-ink';
import { emptyBoard, solveLevel } from 'midnight-ward/src/solve';

const root = join(import.meta.dirname, '../../..');
const text = (file: string): string => readFileSync(join(root, file), 'utf8');
const ids = INK_LEVELS.map((l) => l.id);

describe('rule-forge: the MCP tools and the agent know the levels with a blank card', () => {
  it('W5.6: solve_level answers for both ink levels with the numbers of the app\u2019s own solver', () => {
    expect(ids).toEqual(['night5-ink', 'night4-challenge-ink']);
    for (const level of INK_LEVELS) {
      const result = midnightWard.solve(level.id, { inserts: [] });
      if (isFailure(result)) throw new Error(result.error);
      const solved = solveLevel(level);
      expect([result.solutions, result.total], level.id).toEqual([solved.solutions, solved.total]);
      expect(result.summary).toContain(level.name);
      expect(result.summary).toContain(`An empty board ends ${emptyBoard(level)}`);
      expect(solveLevelHandler({ app: 'midnight-ward', level: level.id }).isError, level.id).toBeUndefined();
    }
  });

  it('W5.6: explain_failure answers for an ink level, with a written line inserted as a rule', () => {
    const empty = explainFailureHandler({ app: 'midnight-ward', level: 'night5-ink' });
    expect(empty.isError).toBeUndefined();
    expect(empty.content[0]!.text).toMatch(/line \d/i);
  });

  it('W5.6: the descriptions, the schema, the built server and the agent\u2019s prompt list the ink levels', () => {
    for (const id of ids) {
      expect(SOLVE_DESCRIPTION, id).toContain(id);
      expect(text('packages/haunt-kit-mcp/src/schemas.ts'), id).toContain(id);
      expect(text('powers/haunt-kit/server/haunt-kit-mcp.js'), id).toContain(id);
      expect(text('.kiro/agents/level-designer.json'), id).toContain(id);
    }
    expect(EXPLAIN_DESCRIPTION.length).toBeGreaterThan(40);
    const agent = JSON.parse(text('.kiro/agents/level-designer.json')) as { prompt: string };
    expect(agent.prompt).toContain('levels-ink.ts');
    expect(agent.prompt).toMatch(/an offered line survives in no setup/);
  });
});
