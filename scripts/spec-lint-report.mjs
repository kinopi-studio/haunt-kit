// node scripts/spec-lint-report.mjs [--check]
// Lints every .kiro/specs/*/requirements.md with apps/spec-lint and rewrites the generated part of docs/spec-lint-report.md (between the two
// `generated` markers). The judgement under it is written by hand and is left alone. With --check it changes nothing and exits 1 when the file is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const file = `${root}docs/spec-lint-report.md`;

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
let code = 0;
try {
  const { lintSpecs, generatedBlock, START, END } = await server.ssrLoadModule('/scripts/spec-lint-specs.ts');
  const block = generatedBlock(lintSpecs(root));
  const current = readFileSync(file, 'utf8');
  const from = current.indexOf(START);
  const to = current.indexOf(END);
  if (from === -1 || to === -1) throw new Error(`${file} has no ${START} ... ${END} part`);
  const next = current.slice(0, from) + block + current.slice(to + END.length);
  if (process.argv.includes('--check')) {
    if (next !== current) {
      console.error('docs/spec-lint-report.md is out of date: run node scripts/spec-lint-report.mjs');
      code = 1;
    }
  } else {
    writeFileSync(file, next);
    console.log('spec-lint-report: wrote docs/spec-lint-report.md');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  code = 2;
} finally {
  await server.close();
}
process.exitCode = code;
