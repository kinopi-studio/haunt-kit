// node scripts/mcp-live.mjs: the haunt-kit MCP server (solve_level, explain_failure) over stdio, answering from the SOURCE.
// Every tool call loads packages/haunt-kit-mcp/src again through Vite (the loader `pnpm verify` and the tests use, so the
// ?raw spec files and the extensionless imports read the same way), so an edit to a level, a spec or a rule shows in the
// next answer with no build and no restart. The built `packages/haunt-kit-mcp/dist/server.js` (and the power's copy of it)
// start faster and need no Vite, but they answer from what they were built with.
// stdout carries the protocol and nothing else: Vite is silent, messages go to stderr.
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
const ssr = vite.environments.ssr;

/** Forgets every module that was loaded, so the next import reads the files again. */
async function load() {
  ssr.moduleGraph.invalidateAll();
  ssr.runner.clearCache();
  return vite.ssrLoadModule('/packages/haunt-kit-mcp/src/handlers.ts');
}

try {
  const { startLive } = await vite.ssrLoadModule('/packages/haunt-kit-mcp/src/live.ts');
  await startLive(load);
} catch (error) {
  console.error('mcp-live: could not start');
  console.error(error);
  await vite.close();
  process.exit(1);
}
process.stdin.on('close', async () => {
  await vite.close();
  process.exit(0);
});
