import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';

const root = join(import.meta.dirname, '../../..');

interface Script {
  assembleSite(options: { root: string; out: string }): string[];
  INDEX_HTML: string;
  APPS: { path: string; dist: string }[];
}
// The script is plain JavaScript that Node runs in the workflow, so it is loaded by URL and not through the type checker.
const script = (await import(pathToFileURL(join(root, 'scripts/assemble-site.mjs')).href)) as Script;

const temp: string[] = [];
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'haunt-kit-deploy-'));
  temp.push(dir);
  return dir;
};
afterAll(() => temp.forEach((d) => rmSync(d, { recursive: true, force: true })));

const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((entry) => {
        const full = join(dir, entry);
        return statSync(full).isDirectory() ? walk(full) : [full];
      })
    : [];

function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** A repository with two fake builds. */
function fakeRepo(): string {
  const dir = tempDir();
  write(join(dir, 'apps/midnight-ward/dist/index.html'), '<html>ward</html>');
  write(join(dir, 'apps/midnight-ward/dist/assets/ward.js'), 'console.log("ward")');
  write(join(dir, 'apps/scare-cue/dist/index.html'), '<html>cue</html>');
  write(join(dir, 'apps/scare-cue/dist/assets/cue.js'), 'console.log("cue")');
  write(join(dir, 'apps/scare-cue/dist/assets/cue.css'), 'body{}');
  write(join(dir, 'apps/spec-lint/dist/index.html'), '<html>lint</html>');
  write(join(dir, 'apps/spec-lint/dist/assets/lint.js'), 'console.log("lint")');
  return dir;
}

describe('assemble the site', () => {
  it('D2.1: midnight-ward/, scare-cue/ and spec-lint/ each hold the files of their dist, and nothing else is added to them', () => {
    const repo = fakeRepo();
    const out = join(tempDir(), 'site');
    const files = script.assembleSite({ root: repo, out });
    expect(files).toEqual([
      '.nojekyll',
      'index.html',
      'midnight-ward/assets/ward.js',
      'midnight-ward/index.html',
      'scare-cue/assets/cue.css',
      'scare-cue/assets/cue.js',
      'scare-cue/index.html',
      'spec-lint/assets/lint.js',
      'spec-lint/index.html',
    ]);
    for (const app of script.APPS) {
      const built = walk(join(repo, app.dist)).map((f) => relative(join(repo, app.dist), f));
      const copied = walk(join(out, app.path)).map((f) => relative(join(out, app.path), f));
      expect(copied.sort()).toEqual(built.sort());
      for (const file of built) expect(readFileSync(join(out, app.path, file), 'utf8')).toBe(readFileSync(join(repo, app.dist, file), 'utf8'));
    }
  });

  it('D2.1: the site is made of the dist folders of the apps, under the names midnight-ward, scare-cue and spec-lint (the third from the spec-lint spec)', () => {
    expect(script.APPS).toEqual([
      { path: 'midnight-ward', dist: 'apps/midnight-ward/dist' },
      { path: 'scare-cue', dist: 'apps/scare-cue/dist' },
      { path: 'spec-lint', dist: 'apps/spec-lint/dist' },
    ]);
  });

  it('D2.2: the index page is English, names Haunt Kit, links to ./midnight-ward/, ./scare-cue/ and ./spec-lint/ and loads no script and no file but the fonts of the apps', () => {
    const html = script.INDEX_HTML;
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Haunt Kit</title>');
    expect(html).toContain('href="./midnight-ward/"');
    expect(html).toContain('href="./scare-cue/"');
    // The links of the page are the three apps; the only other hrefs are the font links of the apps.
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.filter((h) => !/^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/.test(h))).toEqual(['./midnight-ward/', './scare-cue/', './spec-lint/']);
    expect(html).not.toMatch(/<script|<img|<iframe|src=|@import/);
    // Pictures are drawn in data URIs and inline SVG: every url() is a data URI or a fragment inside one.
    for (const m of html.matchAll(/url\(([^)]*)\)/g)) expect(m[1], m[0].slice(0, 60)).toMatch(/^"data:|^%23|^#/);
    // Every web address is a Google Fonts address, or the SVG namespace inside a data URI (which loads nothing).
    for (const m of html.matchAll(/https?:\/\/[^\s"'<>)]+/g)) expect(m[0]).toMatch(/^https:\/\/fonts\.(googleapis|gstatic)\.com|^http:\/\/www\.w3\.org\/2000\/svg/);
    expect(html).not.toMatch(/[\u0370-\u1FFF\u2E80-\uFFFF]/);
  });

  it('D2.2: the index page is the root of the site and is the same text as the script\'s', () => {
    const out = join(tempDir(), 'site');
    script.assembleSite({ root: fakeRepo(), out });
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe(script.INDEX_HTML);
  });

  it('D2.3: a missing build stops the script with a message that names the folder', () => {
    const repo = fakeRepo();
    rmSync(join(repo, 'apps/scare-cue/dist'), { recursive: true });
    const out = join(tempDir(), 'site');
    expect(() => script.assembleSite({ root: repo, out })).toThrow('missing build: apps/scare-cue/dist (run pnpm build)');
    expect(existsSync(out)).toBe(false);
    rmSync(join(repo, 'apps/midnight-ward/dist'), { recursive: true });
    expect(() => script.assembleSite({ root: repo, out })).toThrow('missing build: apps/midnight-ward/dist');
  });

  it('D2.3: a second run replaces the first site instead of mixing builds', () => {
    const repo = fakeRepo();
    const out = join(tempDir(), 'site');
    script.assembleSite({ root: repo, out });
    write(join(out, 'stale.txt'), 'old');
    rmSync(join(repo, 'apps/scare-cue/dist/assets/cue.css'));
    write(join(repo, 'apps/scare-cue/dist/assets/new.js'), 'new');
    const files = script.assembleSite({ root: repo, out });
    expect(files).not.toContain('stale.txt');
    expect(files).not.toContain('scare-cue/assets/cue.css');
    expect(files).toContain('scare-cue/assets/new.js');
  });

  it('D2.4: the site has a .nojekyll file, so that Pages serves the assets folders as they are', () => {
    const out = join(tempDir(), 'site');
    expect(script.assembleSite({ root: fakeRepo(), out })).toContain('.nojekyll');
    expect(existsSync(join(out, '.nojekyll'))).toBe(true);
  });

  it('D2.3: the script runs from the command line, writes the site to the folder it is given, and exits 1 with a message when a build is missing', async () => {
    const { spawnSync } = await import('node:child_process');
    const repo = fakeRepo();
    // A copy of the script in a fake repository, so that its default root is that repository.
    write(join(repo, 'scripts/assemble-site.mjs'), readFileSync(join(root, 'scripts/assemble-site.mjs'), 'utf8'));
    const ok = spawnSync(process.execPath, [join(repo, 'scripts/assemble-site.mjs'), join(repo, 'out')], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(existsSync(join(repo, 'out/index.html'))).toBe(true);
    rmSync(join(repo, 'apps/scare-cue/dist'), { recursive: true });
    const bad = spawnSync(process.execPath, [join(repo, 'scripts/assemble-site.mjs'), join(repo, 'out2')], { encoding: 'utf8' });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('missing build: apps/scare-cue/dist');
  });

  it('D2.4: the folder _site is not committed', () => {
    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toMatch(/^_site\/$/m);
  });
});

const workflow = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8');
const lines = workflow.split('\n');
const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { packageManager: string; engines: { node: string } };

/** The text of one top-level job: from `  name:` to the next job or the end. */
function job(name: string): string {
  const start = lines.findIndex((l) => l === `  ${name}:`);
  expect(start, `job ${name}`).toBeGreaterThan(-1);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l));
  return rest.slice(0, end === -1 ? undefined : end).join('\n');
}

describe('the workflow', () => {
  it('D1.1: it runs on a push to main, and may also be started by hand', () => {
    expect(workflow).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/m);
    expect(workflow).not.toMatch(/pull_request/);
  });

  it('D1.2: it asks for contents read, pages write and id-token write and nothing else', () => {
    const block = workflow.match(/^permissions:\n((?: {2}.+\n)+)/m)![1]!;
    expect(block.trim().split('\n').map((l) => l.trim())).toEqual(['contents: read', 'pages: write', 'id-token: write']);
  });

  it('D1.2: one concurrency group for Pages that does not cancel a deployment in progress', () => {
    expect(workflow).toMatch(/^concurrency:\n {2}group: pages\n {2}cancel-in-progress: false\n/m);
  });

  it('D1.3: the build job checks out, installs pnpm and Node, then runs install, test, verify and build in that order', () => {
    const steps = job('build');
    const order = [
      'actions/checkout@',
      'pnpm/action-setup@',
      'actions/setup-node@',
      'run: pnpm install --frozen-lockfile',
      'run: pnpm test',
      'run: pnpm verify',
      'run: pnpm build',
      'run: node scripts/assemble-site.mjs _site',
      'actions/configure-pages@',
      'actions/upload-pages-artifact@',
    ].map((needle) => steps.indexOf(needle));
    for (const [i, at] of order.entries()) expect(at, `step ${i}`).toBeGreaterThan(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('D1.3: no step swallows a failure', () => {
    expect(workflow).not.toMatch(/continue-on-error|\|\| true|if: always\(\)/);
  });

  it('D1.4: the site is uploaded from _site, and the deploy job needs the build job, uses the github-pages environment with its page URL, and deploys with actions/deploy-pages', () => {
    expect(job('build')).toMatch(/uses: actions\/upload-pages-artifact@\S+\n\s+with:\n\s+path: _site/);
    const deploy = job('deploy');
    expect(deploy).toContain('needs: build');
    expect(deploy).toMatch(/environment:\n\s+name: github-pages\n\s+url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
    expect(deploy).toMatch(/id: deployment\n\s+uses: actions\/deploy-pages@/);
  });

  it('D1.5: pnpm is installed at the version of the packageManager field, and Node is at least the version of engines.node', () => {
    expect(rootPackage.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
    const setupPnpm = job('build').split('\n      - ').find((step) => step.includes('uses: pnpm/action-setup@'))!;
    expect(setupPnpm).not.toMatch(/version:/);
    const node = Number(job('build').match(/node-version: (\d+)/)![1]);
    const needed = Number(rootPackage.engines.node.match(/(\d+)/)![1]);
    expect(node).toBeGreaterThanOrEqual(needed);
    expect(job('build')).toMatch(/cache: pnpm/);
  });

  it('D1.3: the commands the workflow runs are scripts the workspace has, and the lockfile is committed', () => {
    const scripts = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
    for (const name of ['test', 'verify', 'build']) expect(scripts[name], name).toBeTruthy();
    expect(existsSync(join(root, 'pnpm-lock.yaml'))).toBe(true);
    expect(existsSync(join(root, 'scripts/assemble-site.mjs'))).toBe(true);
  });
});

const BASE = 'https://kinopi-studio.github.io/haunt-kit/';

describe('sub-paths', () => {
  let site: string;

  beforeAll(async () => {
    // Build both apps the way `pnpm build` does, into temporary folders, and assemble the site from them.
    const repo = tempDir();
    for (const app of script.APPS) {
      await build({ root: join(root, app.dist, '..'), logLevel: 'silent', build: { outDir: join(repo, app.dist), emptyOutDir: true } });
    }
    site = join(tempDir(), 'site');
    script.assembleSite({ root: repo, out: site });
  }, 120_000);

  /** Every `src` and `href` of a page. */
  const urls = (html: string): string[] => [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);

  /** The file of the site that a URL names, or `null` when it leaves the site. */
  function fileOf(url: string, page: string): string | null {
    const resolved = new URL(url, page);
    if (resolved.origin !== new URL(BASE).origin) return null;
    expect(resolved.pathname.startsWith('/haunt-kit/'), `${url} leaves /haunt-kit/`).toBe(true);
    let path = join(site, resolved.pathname.slice('/haunt-kit/'.length));
    if (resolved.pathname.endsWith('/')) path = join(path, 'index.html');
    return path;
  }

  it('D3.1: every src and href of the built index.html of each app is relative, a data URL, or a Google Fonts URL', () => {
    for (const app of script.APPS) {
      const html = readFileSync(join(site, app.path, 'index.html'), 'utf8');
      const found = urls(html);
      expect(found.length, app.path).toBeGreaterThan(2);
      for (const url of found) {
        if (/^data:/.test(url)) continue;
        if (/^https:/.test(url)) {
          expect(url, url).toMatch(/^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/);
          continue;
        }
        expect(url, `${app.path}: ${url}`).toMatch(/^\.\/assets\//);
      }
      expect(found.some((u) => /^\.\/assets\/.+\.js$/.test(u)), app.path).toBe(true);
      expect(found.some((u) => /^\.\/assets\/.+\.css$/.test(u)), app.path).toBe(true);
    }
  });

  it('D3.2: resolved against https://kinopi-studio.github.io/haunt-kit/<app>/, every URL of every page names a file of the site', () => {
    const pages = [{ page: BASE, file: join(site, 'index.html') }, ...script.APPS.map((a) => ({ page: `${BASE}${a.path}/`, file: join(site, a.path, 'index.html') }))];
    for (const { page, file } of pages) {
      for (const url of urls(readFileSync(file, 'utf8'))) {
        const target = fileOf(url, page);
        if (target) expect(existsSync(target), `${page} -> ${url} -> ${target}`).toBe(true);
      }
    }
  });

  it('D3.2: the script and style files of each app sit inside that app\'s folder, so that the two apps cannot overwrite each other', () => {
    for (const app of script.APPS) {
      const files = walk(join(site, app.path)).map((f) => relative(join(site, app.path), f));
      expect(files.filter((f) => f.endsWith('.js')).length).toBeGreaterThan(0);
      expect(files.every((f) => f === 'index.html' || f.startsWith('assets/'))).toBe(true);
    }
  });

  it('D3.3: no source file of the apps loads a script, style, image or request from a path that starts with a slash, and navigation uses the URL hash', () => {
    for (const app of ['midnight-ward', 'scare-cue']) {
      const dir = join(root, 'apps', app);
      const sources = walk(join(dir, 'src')).filter((f) => /\.(ts|css)$/.test(f));
      expect(sources.length).toBeGreaterThan(5);
      for (const file of sources) {
        const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        expect(text, file).not.toMatch(/\b(?:fetch|import|XMLHttpRequest)\(\s*['"`]\//);
        expect(text, file).not.toMatch(/(?:src|href|action)\s*=\s*['"`]\/[^/]/);
        expect(text, file).not.toMatch(/url\(\s*['"]?\/[^/]/);
        expect(text, file).not.toMatch(/history\.(?:pushState|replaceState)|location\.pathname/);
      }
      const html = readFileSync(join(dir, 'index.html'), 'utf8');
      // The only path with a leading slash is the dev entry point, which the build rewrites.
      expect([...html.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map((m) => m[1])).toEqual(['/src/main.ts']);
    }
    expect(readFileSync(join(root, 'apps/midnight-ward/src/main.ts'), 'utf8')).toContain('location.hash');
  });

  it('D3.4: the README names both live URLs', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    expect(readme).toContain('https://kinopi-studio.github.io/haunt-kit/midnight-ward/');
    expect(readme).toContain('https://kinopi-studio.github.io/haunt-kit/scare-cue/');
  });
});

describe('deploy spec coverage', () => {
  const SPEC = '.kiro/specs/deploy';
  const required = [...readFileSync(join(root, SPEC, 'requirements.md'), 'utf8').matchAll(/\*\*(D\d+\.\d+)\*\*/g)].map((m) => m[1]!);
  const here = readFileSync(import.meta.filename, 'utf8');
  const found = new Set([...here.matchAll(/\b(?:it|test)\(\s*'(D\d+\.\d+):/g)].map((m) => m[1]!));

  it('D3.5: every requirement id in the deploy requirements.md has at least one test whose name starts with it', () => {
    expect(required.length).toBeGreaterThanOrEqual(14);
    expect(required.filter((id) => !found.has(id)), 'requirements without a test').toEqual([]);
  });

  it('D3.5: every D id used in a test name exists in requirements.md, and every id is covered by a task', () => {
    expect([...found].filter((id) => !required.includes(id))).toEqual([]);
    expect(new Set(required).size).toBe(required.length);
    const tasks = readFileSync(join(root, SPEC, 'tasks.md'), 'utf8');
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(required.filter((id) => !referenced.has(id))).toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id))).toEqual([]);
  });
});
