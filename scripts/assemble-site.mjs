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
      * { box-sizing: border-box; }
      html { background: #0d0b0a; }
      body {
        margin: 0; min-height: 100vh; display: grid; place-items: center; color: #e8d9b5;
        background: radial-gradient(65rem 36rem at 50% 18%, rgba(242, 165, 65, 0.14), rgba(21, 16, 12, 0.96) 65%, #0d0b0a 100%);
        font: 18px/1.45 "Iowan Old Style", Palatino, Georgia, serif;
      }
      main { width: min(68rem, 100%); padding: 2.5rem 1.5rem 3rem; display: grid; gap: 1.5rem; }
      header { display: grid; gap: 0.45rem; max-width: 44rem; }
      .kicker { font-style: italic; font-size: 0.98rem; color: #cbb994; }
      h1 { margin: 0; font-weight: 400; font-size: clamp(2.6rem, 6vw, 4rem); line-height: 1.02; color: #f5e8c8; text-shadow: 0 2px 16px rgba(242, 165, 65, 0.22); }
      .tagline { margin: 0; font-style: italic; font-size: clamp(1.15rem, 2.2vw, 1.45rem); color: #f2a541; }
      .rule-sample {
        margin: 0.25rem 0 0; padding: 0.65rem 0.95rem; max-width: 34rem; color: #2a1d12; background: #dfd0aa;
        border-left: 3px solid #8c5319; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45); font-size: 0.98rem; line-height: 1.45;
      }
      .rule-sample span { display: block; }
      .rule-sample .dim { color: #5c4428; font-style: italic; font-size: 0.9rem; margin-top: 0.2rem; }
      ul { list-style: none; margin: 0.35rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(17.5rem, 1fr)); gap: 1.15rem; }
      li:nth-child(1) a { transform: rotate(-0.45deg); }
      li:nth-child(2) a { transform: rotate(0.35deg); }
      li:nth-child(3) a { transform: rotate(-0.3deg); }
      a {
        display: grid; grid-template-rows: auto auto 1fr auto; gap: 0.55rem; height: 100%; padding: 1.25rem 1.3rem 1.15rem;
        color: #2a1d12; background: linear-gradient(168deg, #efe2c1 0%, #e4d3ab 62%, #d8c394 100%);
        text-decoration: none; min-height: 44px; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(92, 58, 20, 0.28);
        transition: transform 0.16s ease-out, box-shadow 0.16s ease-out;
      }
      a:hover, a:focus-visible { transform: translateY(-4px) rotate(0deg); box-shadow: 0 14px 28px rgba(0, 0, 0, 0.68), 0 0 0 2px #f2a541; outline: none; }
      .mark { display: flex; align-items: center; justify-content: space-between; color: #6e3f12; }
      .mark svg { width: 30px; height: 30px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
      .role { font-style: italic; font-size: 0.9rem; color: #6b4c28; }
      strong { display: block; font-size: 1.45rem; font-weight: 400; color: #1f140b; line-height: 1.15; }
      .desc { color: #473016; font-size: 0.98rem; line-height: 1.4; }
      .cta { margin-top: 0.35rem; font-style: italic; font-size: 0.95rem; color: #6e3f12; text-decoration: underline; text-underline-offset: 3px; }
      p { margin: 0; }
      .foot { font-size: 0.92rem; color: #b7a782; font-style: italic; }
      @media (prefers-reduced-motion: reduce) { li a, a:hover, a:focus-visible { transform: none; transition: none; } }
    </style>
  </head>
  <body>
    <main>
      <header>
        <p class="kicker">Haunt Kit - Kiroween Skeleton Crew</p>
        <h1>Haunt Kit</h1>
        <p class="tagline">A ghost that obeys its spec. Write it wrong, it catches her.</p>
        <p class="rule-sample">
          <span>WHEN the bell is near, THE wisp SHALL stay still.</span>
          <span>THE wisp SHALL move toward the girl.</span>
          <span class="dim">First true rule wins. Put the card on the wrong line, and it never fires.</span>
        </p>
      </header>
      <ul>
        <li>
          <a href="./midnight-ward/">
            <span class="mark">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-3.5 0-6 2.7-6 6.2V20l2-1.6 2 1.6 2-1.6 2 1.6 2-1.6 2 1.6V9.2C18 5.7 15.5 3 12 3z"/><circle cx="9.8" cy="10" r="1"/><circle cx="14.2" cy="10" r="1"/></svg>
              <span class="role">The horror puzzle game</span>
            </span>
            <strong>Midnight Ward</strong>
            <span class="desc">Survive six nights in a candlelit ward by placing items, inserting rule cards, writing blank EARS cards in ink, and drawing nights of your own.</span>
            <span class="cta">Enter the ward</span>
          </a>
        </li>
        <li>
          <a href="./scare-cue/">
            <span class="mark">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7.5 10.5l2.8 2.8 6.2-5.6"/></svg>
              <span class="role">The safety verifier</span>
            </span>
            <strong>Scare Cue</strong>
            <span class="desc">Check over four million visitor paths through a home haunt in milliseconds and replay the shortest unsafe walk on a green-phosphor CCTV monitor.</span>
            <span class="cta">Open the workbench</span>
          </a>
        </li>
        <li>
          <a href="./spec-lint/">
            <span class="mark">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 15h7"/></svg>
              <span class="role">The Kiro spec linter</span>
            </span>
            <strong>Spec Lint</strong>
            <span class="desc">Paste any Kiro requirements.md to spot shadowed acceptance criteria that can never take effect and pairs of rules that contradict each other.</span>
            <span class="cta">Lint a spec</span>
          </a>
        </li>
      </ul>
      <p class="foot">Three distinct applications built on one lean skeleton: the same EARS grammar, rule engine, exhaustive solver, and spec book UI.</p>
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
