import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = join(import.meta.dirname, '..');
const root = join(app, '../..');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'dist' ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const sourceFiles = walk(join(app, 'src')).map((f) => relative(app, f));
const ts = sourceFiles.filter((f) => f.endsWith('.ts')).map((f) => [f, readFileSync(join(app, f), 'utf8')] as const);

/** Source text without comments, so that a scan reads code and strings only. */
const bare = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('build and boundaries', () => {
  it('C1.1: the build writes a static site to dist with a relative base, so every asset URL is relative', () => {
    const config = readFileSync(join(app, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/base: '\.\/'/);
    expect(config).toMatch(/outDir: 'dist'/);
    const scripts = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).scripts as Record<string, string>;
    expect(scripts.build).toBe('tsc --noEmit && vite build');
    const built = join(app, 'dist/index.html');
    if (existsSync(built)) {
      const out = readFileSync(built, 'utf8');
      for (const m of out.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const url = m[1]!;
        if (/^(?:https?:|data:)/.test(url)) continue;
        expect(url, url).toMatch(/^\.\/assets\//);
      }
      expect(out).toMatch(/<script type="module"[^>]* src="\.\/assets\/[^"]+\.js"/);
    }
  });

  it('C1.2: rule evaluation, recording, explanation, searching and the book come only from haunt-kit, and nothing is imported from reference/', () => {
    for (const [file, text] of ts) {
      for (const m of text.matchAll(/\bfrom\s+'([^']+)'/g)) {
        const spec = m[1]!;
        if (spec.startsWith('.')) {
          const target = relative(root, join(app, file, '..', spec));
          expect(target.startsWith('apps/scare-cue/'), `${file} imports ${spec}`).toBe(true);
          continue;
        }
        expect(['haunt-kit'], `${file} imports ${spec}`).toContain(spec);
      }
      expect(text, file).not.toMatch(/reference\/|prototype/);
    }
  });

  it('C1.2: the app has no engine of its own: it never ticks a world, evaluates a condition or loops over paths', () => {
    for (const [file, text] of ts) {
      if (file.endsWith('vocab.ts')) continue; // the vocabulary is the app's to write
      expect(bare(text), file).not.toMatch(/\btick\(|\.test\(\{|registry\.condition\(|registry\.action\(|\.check\(\s*\w|\.occurs\(|\.run\(\{/);
    }
    // The one search is the kit's, called from the level.
    const callers = ts.filter(([, t]) => /\bfindCounterexample\(/.test(bare(t))).map(([f]) => f);
    expect(callers).toEqual(['src/level.ts']);
  });

  it('C1.3: no audio or image files, no fetch or XMLHttpRequest, and no sound at all', () => {
    expect(sourceFiles.filter((f) => /\.(mp3|wav|ogg|m4a|png|jpe?g|gif|webp|svg|ico)$/i.test(f))).toEqual([]);
    expect(existsSync(join(app, 'public'))).toBe(false);
    for (const [file, text] of ts) {
      expect(bare(text), file).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|AudioContext|new Audio\(|importScripts/);
    }
  });

  it('C1.3: the css loads nothing from the network', () => {
    const css = readFileSync(join(app, 'src/styles.css'), 'utf8');
    // A drawing in a data URI (a screw) is not a request: nothing is fetched.
    expect(css).not.toMatch(/url\((?!["']?data:)|@import/);
  });

  it('C1.4: localStorage is read and written only in storage.ts', () => {
    for (const [file, text] of ts) {
      if (file.endsWith('storage.ts')) continue;
      expect(bare(text), file).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB/);
    }
    expect(bare(readFileSync(join(app, 'src/storage.ts'), 'utf8'))).toContain('globalThis.localStorage');
  });

  it('C9.1: the app\'s own source is the vocabulary, the level and files for the composer, wording, report, coach, storage, monitor and screens', () => {
    expect(sourceFiles.sort()).toEqual(
      [
        'src/app.ts', 'src/check.ts', 'src/coach.ts', 'src/composer.ts', 'src/dom.ts', 'src/level.ts', 'src/main.ts',
        'src/monitor/draw.ts', 'src/monitor/frame.ts', 'src/monitor/noise.ts', 'src/motion.ts', 'src/report.ts', 'src/rules.ts',
        'src/storage.ts', 'src/styles.css', 'src/view/book.ts', 'src/view/coach.ts', 'src/view/composer.ts', 'src/view/monitor.ts',
        'src/view/safety.ts', 'src/view/verdict.ts', 'src/vocab.ts', 'src/wording.ts',
      ].sort(),
    );
  });

  it('C9.1: the only files that name the vocabulary\'s conditions are the vocabulary and the level', () => {
    for (const [file, text] of ts) {
      if (file === 'src/vocab.ts' || file === 'src/level.ts') continue;
      expect(bare(text), file).not.toMatch(/visitor_near|visitor_adjacent|light_off/);
    }
  });
});
