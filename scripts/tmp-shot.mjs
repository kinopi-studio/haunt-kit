import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url));
function cached() {
  const base = join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(base)) return null;
  for (const dir of readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse())
    for (const arch of ['chrome-headless-shell-mac-arm64', 'chrome-headless-shell-mac-x64']) { const f = join(base, dir, arch, 'chrome-headless-shell'); if (existsSync(f)) return f; }
  return null;
}
const [,, hash, out, w = '1280', h = '720', script = ''] = process.argv;
const server = await preview({ root: join(root, 'apps/midnight-ward'), configFile: false, logLevel: 'silent', base: './', preview: { port: 4190, strictPort: true, host: '127.0.0.1' } });
let browser;
try {
  try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ executablePath: cached() }); }
  const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DSF ?? 1) })).newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await page.goto('http://127.0.0.1:4190/' + hash, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  if (script) await eval(`(async()=>{${script}})()`.replace('(async()=>{', '(async()=>{')) ;
  await page.waitForTimeout(500);
  await page.screenshot({ path: out, clip: process.env.CLIP ? Object.fromEntries(process.env.CLIP.split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], +v])) : undefined });
} finally { await browser?.close(); await server.close(); }
