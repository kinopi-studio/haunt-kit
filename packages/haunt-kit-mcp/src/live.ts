import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { ToolResult } from './handlers';
import { createServer } from './server';
import type { ToolHandlers } from './server';

/** What `scripts/mcp-live.mjs` hands over: the handlers as they are in the source files right now. */
export type LoadHandlers = () => Promise<{
  solveLevelHandler(args: unknown): ToolResult;
  explainFailureHandler(args: unknown): ToolResult;
  lintSpecHandler(args: unknown): ToolResult;
}>;

/**
 * The same server as `main.ts`, with one difference: every tool call loads the handlers (and with them the kit, the
 * levels and the specs) again, so a level edited a second ago is the level that is solved. For design work, where the
 * built `dist/server.js` would answer from the levels it was built with.
 */
export async function startLive(load: LoadHandlers): Promise<void> {
  const handlers: ToolHandlers = {
    solve: async (args) => (await load()).solveLevelHandler(args),
    explain: async (args) => (await load()).explainFailureHandler(args),
    lint: async (args) => (await load()).lintSpecHandler(args),
  };
  await createServer(handlers).connect(new StdioServerTransport());
  console.error('haunt-kit MCP server (live source) ready on stdio');
}
