import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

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
  return dir;
}

describe('assemble the site', () => {
  it('D2.1: midnight-ward/ holds the files of its dist and scare-cue/ the files of its dist, and nothing else is added to them', () => {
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
    ]);
    for (const app of script.APPS) {
      const built = walk(join(repo, app.dist)).map((f) => relative(join(repo, app.dist), f));
      const copied = walk(join(out, app.path)).map((f) => relative(join(out, app.path), f));
      expect(copied.sort()).toEqual(built.sort());
      for (const file of built) expect(readFileSync(join(out, app.path, file), 'utf8')).toBe(readFileSync(join(repo, app.dist, file), 'utf8'));
    }
  });

  it('D2.1: the site is made of the dist folders of the two apps, under the names midnight-ward and scare-cue', () => {
    expect(script.APPS).toEqual([
      { path: 'midnight-ward', dist: 'apps/midnight-ward/dist' },
      { path: 'scare-cue', dist: 'apps/scare-cue/dist' },
    ]);
  });

  it('D2.2: the index page is English, names Haunt Kit, links to ./midnight-ward/ and ./scare-cue/ and loads no script and no file', () => {
    const html = script.INDEX_HTML;
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Haunt Kit</title>');
    expect(html).toContain('href="./midnight-ward/"');
    expect(html).toContain('href="./scare-cue/"');
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['./midnight-ward/', './scare-cue/']);
    expect(html).not.toMatch(/<script|<link|<img|src=|url\(|@import|https?:/);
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
