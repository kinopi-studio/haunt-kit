import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { explainFailureHandler, solveLevelHandler } from './handlers';
import type { ToolResult } from './handlers';
import { explainShape, solveShape } from './schemas';

export const SERVER_NAME = 'haunt-kit';

export const SOLVE_DESCRIPTION =
  'Say how a Haunt Kit level stands, by running the solver. ' +
  'For midnight-ward (levels prologue, night1, night2, night3, night4) it returns how many of all possible setups (items and cards) survive the night, ' +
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

/** What runs when a tool is called. The built server uses the handlers it was built with; the live server (`live.ts`) loads them again from the source on every call. */
export interface ToolHandlers {
  solve(args: unknown): ToolResult | Promise<ToolResult>;
  explain(args: unknown): ToolResult | Promise<ToolResult>;
}

const builtIn: ToolHandlers = { solve: solveLevelHandler, explain: explainFailureHandler };

/** The server with its two tools. Nothing is connected yet. */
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
  return server;
}
