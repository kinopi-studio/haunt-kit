import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const pkg = join(import.meta.dirname, '..');
const root = join(pkg, '../..');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const files = walk(join(pkg, 'src')).map((f) => [relative(pkg, f), readFileSync(f, 'utf8')] as const);

/** Source text without comments, so that a scan reads code and strings only. */
const bare = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const ALLOWED = [/^haunt-kit$/, /^midnight-ward\/src\/[a-z-]+$/, /^scare-cue\/src\/[a-z/-]+$/, /^spec-lint\/src\/[a-z-]+$/, /^node:(fs|path)$/, /^@modelcontextprotocol\/sdk\/(server\/(mcp|stdio)\.js)$/, /^zod$/];

describe('boundaries', () => {
  it('T1.4: the server imports the kit, the apps\' sources, the SDK and zod, and nothing from reference/', () => {
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const [file, text] of files) {
      for (const m of text.matchAll(/\bfrom\s+'([^']+)'/g)) {
        const spec = m[1]!;
        if (spec.startsWith('.')) continue;
        expect(ALLOWED.some((re) => re.test(spec)), `${file} imports ${spec}`).toBe(true);
      }
      expect(text, file).not.toMatch(/reference\/|prototype/);
    }
  });

  it('T1.4: the vocabulary, levels and wording come from the apps, and the engine, the solver and the explanation from the kit', () => {
    const apps = files.find(([f]) => f === 'src/apps.ts')![1];
    for (const spec of ['midnight-ward/src/levels', 'midnight-ward/src/vocab', 'midnight-ward/src/solve', 'scare-cue/src/level', 'scare-cue/src/vocab']) {
      if (spec.endsWith('vocab') && spec.startsWith('scare-cue')) continue; // reached through the level, which registers it
      expect(apps).toContain(`'${spec}'`);
    }
    expect(apps).toMatch(/from 'haunt-kit'/);
  });

  it('T1.4: no tool code ticks a world, evaluates a condition or searches paths itself', () => {
    for (const [file, text] of files) {
      expect(bare(text), file).not.toMatch(/\btick\(|\.test\(\{|registry\.condition\(|registry\.action\(|\.occurs\(|findCounterexample\(|findSolutions\(|stateKey\(|cloneWorld\(/);
    }
  });

  it('T1.2: nothing writes to stdout except the protocol: no console.log, console.info, console.debug or direct stdout writes', () => {
    for (const [file, text] of files) {
      expect(bare(text), file).not.toMatch(/console\.(log|info|debug)\(|process\.stdout/);
    }
    const main = files.find(([f]) => f === 'src/main.ts')![1];
    expect(main).toContain('console.error(');
    expect(main).toContain('StdioServerTransport');
  });

  it('T1.3: the server registers its three tools (the two of this spec and lint_spec of spec-lint) and no more', () => {
    const server = files.find(([f]) => f === 'src/server.ts')![1];
    expect([...server.matchAll(/registerTool\(\s*'([^']+)'/g)].map((m) => m[1])).toEqual(['solve_level', 'explain_failure', 'lint_spec']);
    expect(server).not.toMatch(/registerResource|registerPrompt|\.tool\(|\.resource\(|\.prompt\(/);
  });

  it('T1.1: the package builds with tsc and vite, and dist is not committed', () => {
    const scripts = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).scripts as Record<string, string>;
    expect(scripts.build).toBe('tsc --noEmit && vite build');
    expect(scripts.test).toBe('vitest run');
    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toMatch(/^dist\/$/m);
    expect(existsSync(join(pkg, 'vite.config.ts'))).toBe(true);
  });
});
