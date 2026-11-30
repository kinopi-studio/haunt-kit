// node apps/spec-lint/cli.mjs [--json] <requirements.md>... | -     Lints Kiro requirements files. See `--help`.
// The command loads its TypeScript sources through Vite (the loader `pnpm verify` uses), so it needs no build and is never out of date.
// stdout carries the report and nothing else: Vite is silent.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let code = 2;
try {
  const { main } = await server.ssrLoadModule('/apps/spec-lint/src/cli.ts');
  code = main(process.argv.slice(2), {
    readFile: (path) => readFileSync(path, 'utf8'),
    readStdin: () => readFileSync(0, 'utf8'),
    out: (text) => process.stdout.write(`${text}\n`),
    err: (text) => process.stderr.write(`${text}\n`),
  });
} catch (error) {
  console.error('spec-lint: could not run');
  console.error(error);
} finally {
  await server.close();
}
process.exitCode = code;
