// node scripts/gen-edges.mjs [--write]: prints the six paper edges (--edge-0 to --edge-5) that `screens/hand.ts` makes from its fixed
// seeds. With --write it puts them into apps/midnight-ward/src/styles.css between the markers `edges:begin` and `edges:end`.
// A test (object-ui-hand.test.ts) makes the same polygons again and fails when the stylesheet differs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const sheet = `${root}apps/midnight-ward/src/styles.css`;

const server = await createServer({ root, configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { edgeDeclarations } = await server.ssrLoadModule('/apps/midnight-ward/src/screens/hand.ts');
  const lines = edgeDeclarations().map((line) => `  ${line}`);
  if (process.argv.includes('--write')) {
    const css = readFileSync(sheet, 'utf8');
    const from = css.indexOf('/* edges:begin */');
    const to = css.indexOf('/* edges:end */');
    if (from < 0 || to < 0) throw new Error('styles.css has no edges:begin / edges:end markers');
    writeFileSync(sheet, `${css.slice(0, from)}/* edges:begin */\n${lines.join('\n')}\n  ${css.slice(to)}`);
    console.log(`gen-edges: wrote ${lines.length} edges`);
  } else console.log(lines.join('\n'));
} finally {
  await server.close();
}
