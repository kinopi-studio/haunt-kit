import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { explainFailureHandler, lintSpecHandler, solveLevelHandler } from './handlers';
import type { ToolResult } from './handlers';
import { explainShape, lintShape, solveShape } from './schemas';

export const SERVER_NAME = 'haunt-kit';

export const SOLVE_DESCRIPTION =
  'Say how a Haunt Kit level stands, by running the solver. ' +
  'For midnight-ward (levels prologue, night1, night2, night3, night4, night5, and the challenge of each night: prologue-challenge, night1-challenge, night2-challenge, night3-challenge, night4-challenge, night5-challenge, and the levels with a blank card night5-ink and night4-challenge-ink) it returns how many of all possible setups (items and cards) survive the night, ' +
  'the solve rate, and how the night ends with an empty board. ' +
  'For scare-cue (level garage) it checks every walk a visitor can take against the safety rules S1 and S2, and returns safe with the number of paths ' +
  'and the percentage that still get a scare, or unsafe with the failed rules, their bells and the shortest failing walk. ' +
  'For scare-cue, `inserts` adds rules to the props before the check. Call this first, and again after a repair.';

export const EXPLAIN_DESCRIPTION =
  'Replay the shortest failing trace of a Haunt Kit level and explain it in plain English with line numbers: ' +
  'which bell, which actor, which line of its spec ran, and which of your inserted rules never fired because a line above them was true first. ' +
  'With no `inserts` (and, for midnight-ward, no `items`) it explains how the level fails as written. ' +
  '`inserts` are EARS rules put into an actor\'s spec at a 1-based line, applied in order. ' +
  'It says "no failure" when nothing fails.';

export const LINT_DESCRIPTION =
  'Lint a Kiro requirements.md written in EARS and report what is wrong with its acceptance criteria, with source line numbers: ' +
  'criteria that can never take effect because an earlier one in the same requirement is true whenever they are and says the opposite (shadowed), ' +
  'criteria for one system whose triggers can hold together and whose responses negate each other (contradiction), ' +
  'empty, repeated or vague triggers, EARS keywords written wrongly (lower case shall, no system name), and a criterion with no id among siblings that have ids. ' +
  'Give `path` (a .md file) or `markdown` (the text), one of them. Each finding has a sentence that names the lines. ' +
  'It is deterministic and approximate by design: a trigger implies another only when it has the same phrase or more AND-conjuncts, and items that follow no EARS form are counted, not judged.';

/** What runs when a tool is called. The built server uses the handlers it was built with; the live server (`live.ts`) loads them again from the source on every call. */
export interface ToolHandlers {
  solve(args: unknown): ToolResult | Promise<ToolResult>;
  explain(args: unknown): ToolResult | Promise<ToolResult>;
  lint(args: unknown): ToolResult | Promise<ToolResult>;
}

const builtIn: ToolHandlers = { solve: solveLevelHandler, explain: explainFailureHandler, lint: lintSpecHandler };

/** The server with its three tools. Nothing is connected yet. */
export function createServer(handlers: ToolHandlers = builtIn): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: '0.0.0' });
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  server.registerTool(
    'solve_level',
    { title: 'Solve a level', description: SOLVE_DESCRIPTION, inputSchema: solveShape, annotations: readOnly },
    async (args) => handlers.solve(args),
  );
  server.registerTool(
    'explain_failure',
    { title: 'Explain a failure', description: EXPLAIN_DESCRIPTION, inputSchema: explainShape, annotations: readOnly },
    async (args) => handlers.explain(args),
  );
  server.registerTool(
    'lint_spec',
    { title: 'Lint a requirements file', description: LINT_DESCRIPTION, inputSchema: lintShape, annotations: readOnly },
    async (args) => handlers.lint(args),
  );
  return server;
}
