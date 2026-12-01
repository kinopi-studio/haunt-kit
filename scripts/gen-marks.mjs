// node scripts/gen-marks.mjs [--write]: prints the hand-made marks of the stylesheet that `screens/hand.ts` makes from its fixed seeds: the six
// paper edges (--edge-0 to --edge-5) and the drawn marks (the ink line, the ink circles, the caret line, the wall hatching). With --write it puts
// them into apps/midnight-ward/src/styles.css between the markers `edges:begin` / `edges:end` and `marks:begin` / `marks:end`.
// A test (object-ui-hand.test.ts) makes the same declarations again and fails when the stylesheet differs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const sheet = `${root}apps/midnight-ward/src/styles.css`;

const server = await createServer({ root, configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { edgeDeclarations, markDeclarations } = await server.ssrLoadModule('/apps/midnight-ward/src/screens/hand.ts');
  const blocks = { edges: edgeDeclarations().map((line) => `  ${line}`), marks: markDeclarations().map((line) => `  ${line}`) };
  if (process.argv.includes('--write')) {
    let css = readFileSync(sheet, 'utf8');
    for (const [name, lines] of Object.entries(blocks)) {
      const from = css.indexOf(`/* ${name}:begin */`);
      const to = css.indexOf(`/* ${name}:end */`);
      if (from < 0 || to < 0) throw new Error(`styles.css has no ${name}:begin / ${name}:end markers`);
      css = `${css.slice(0, from)}/* ${name}:begin */\n${lines.join('\n')}\n  ${css.slice(to)}`;
    }
    writeFileSync(sheet, css);
    console.log(`gen-marks: wrote ${blocks.edges.length} edges and ${blocks.marks.length} marks`);
  } else console.log(Object.values(blocks).flat().join('\n'));
} finally {
  await server.close();
}
