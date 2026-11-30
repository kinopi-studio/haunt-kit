// Assembles the GitHub Pages site: the Midnight Ward build at /midnight-ward/, the Scare Cue build at /scare-cue/,
// the Spec Lint build at /spec-lint/, and a small index page that links to all three. Run after `pnpm build`:  node scripts/assemble-site.mjs [outDir]
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The apps of the site: the folder in the site, and where its build is. */
export const APPS = [
  { path: 'midnight-ward', dist: 'apps/midnight-ward/dist' },
  { path: 'scare-cue', dist: 'apps/scare-cue/dist' },
  { path: 'spec-lint', dist: 'apps/spec-lint/dist' },
];

/** The page at the root of the site. System fonts, no script, relative links: it works under any sub-path. */
export const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0d0b0a" />
    <title>Haunt Kit</title>
    <style>
      html { background: #0d0b0a; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; color: #e8d9b5; font: 18px/1.4 "Iowan Old Style", Palatino, Georgia, serif; }
      main { max-width: 36rem; padding: 2rem 1.25rem; display: grid; gap: 1.25rem; }
      h1 { margin: 0; font-weight: 400; font-size: 2.6rem; }
      .tagline { margin: 0; font-style: italic; color: #f2a541; }
      ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.9rem; }
      a { display: block; padding: 0.9rem 1rem; color: #2a2118; background: #e8d9b5; text-decoration: none; border-radius: 2px; min-height: 44px; box-sizing: border-box; }
      a:hover, a:focus-visible { outline: 2px solid #f2a541; outline-offset: 2px; }
      strong { display: block; font-size: 1.25rem; font-weight: 400; }
      span { color: #5c3a14; font-size: 0.95rem; }
      p { margin: 0; }
      .foot { font-size: 0.85rem; color: #b7a782; }
    </style>
  </head>
  <body>
    <main>
      <h1>Haunt Kit</h1>
      <p class="tagline">A ghost that obeys its spec. Write it wrong, it catches her.</p>
      <ul>
        <li><a href="./midnight-ward/"><strong>Midnight Ward</strong><span>A horror puzzle that teaches you to spot shadowed and contradicting rules.</span></a></li>
        <li><a href="./scare-cue/"><strong>Scare Cue</strong><span>A safety checker for home haunters. It tries every visitor path and replays the first unsafe one as CCTV footage.</span></a></li>
        <li><a href="./spec-lint/"><strong>Spec Lint</strong><span>A linter for any Kiro requirements.md. It finds the criterion that can never take effect and the two that contradict.</span></a></li>
      </ul>
      <p class="foot">Three apps on one skeleton: the same rule engine, solver and spec book.</p>
    </main>
  </body>
</html>
`;

function listFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/**
 * Builds the site in `out` from the `dist` folders under `root`. An existing `out` is replaced.
 * Throws a message that names the folder when a build is missing. Returns the files of the site, relative to `out`.
 */
export function assembleSite({ root, out }) {
  for (const app of APPS) {
    if (!existsSync(join(root, app.dist, 'index.html'))) throw new Error(`missing build: ${app.dist} (run pnpm build)`);
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const app of APPS) cpSync(join(root, app.dist), join(out, app.path), { recursive: true });
  writeFileSync(join(out, '.nojekyll'), '');
  writeFileSync(join(out, 'index.html'), INDEX_HTML);
  return listFiles(out).map((f) => relative(out, f).split('\\').join('/')).sort();
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const out = resolve(process.argv[2] ?? join(root, '_site'));
  try {
    const files = assembleSite({ root, out });
    console.log(`site: ${files.length} files in ${relative(process.cwd(), out) || '.'}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
