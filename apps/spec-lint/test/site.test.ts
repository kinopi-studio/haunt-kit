import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = join(import.meta.dirname, '..');
const root = join(app, '../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'dist' ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const sources = walk(join(app, 'src')).filter((f) => f.endsWith('.ts')).map((f) => [relative(app, f), readFileSync(f, 'utf8')] as const);
const bare = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('boundaries', () => {
  it('L8.2: rule logic comes only through haunt-kit, the app imports nothing from reference/ nor from another package by path', () => {
    for (const [file, text] of sources) {
      for (const m of text.matchAll(/\bfrom\s+'([^']+)'/g)) {
        const spec = m[1]!;
        if (spec.startsWith('.')) {
          expect(relative(root, join(app, file, '..', spec)).startsWith('apps/spec-lint/'), `${file} imports ${spec}`).toBe(true);
        } else expect(spec, `${file} imports ${spec}`).toBe('haunt-kit');
      }
      expect(text, file).not.toMatch(/reference\/|prototype/);
    }
  });

  it('L8.2: outside vocab.ts the app never ticks a world, evaluates a condition, searches or lints by itself: the one call to the search is in lint.ts', () => {
    for (const [file, text] of sources) {
      if (file.endsWith('vocab.ts')) continue;
      expect(bare(text), file).not.toMatch(/\btick\(|\.test\(\{|registry\.condition\(|registry\.action\(|\.occurs\(|\.run\(\{|createWorld\(|recordRun\(|findCounterexample\(|findSolutions\(/);
    }
    expect(sources.filter(([, t]) => /\blintRules\(/.test(bare(t))).map(([f]) => f)).toEqual(['src/lint.ts']);
  });
});

describe('links, site and verify', () => {
  it('L15.1: the ending page of Midnight Ward links to ../spec-lint/ with an ink link, and the footer of Scare Cue links to it too', () => {
    const ending = read('apps/midnight-ward/src/screens/ending.ts');
    expect(ending).toContain("SPEC_LINT_URL = '../spec-lint/'");
    expect(ending).toMatch(/el\(doc, 'a', 'ink', 'Lint a spec of your own'\)/);
    expect(ending).toContain("lint.dataset.link = 'spec-lint'");
    expect(ending).toMatch(/more\.append\(lint\)/);
    const cue = read('apps/scare-cue/src/app.ts');
    expect(cue).toMatch(/el\(this\.doc, 'footer', 'sc-foot'/);
    expect(cue).toContain("lint.href = '../spec-lint/'");
    expect(cue.indexOf("'footer'")).toBeGreaterThan(cue.indexOf("'sc-top'"));
  });

  it('L15.2: the site holds the spec-lint build at /spec-lint/ and the index page links to it, and the workflow changed in its header comment only', async () => {
    const script = (await import(join(root, 'scripts/assemble-site.mjs'))) as { APPS: { path: string; dist: string }[]; INDEX_HTML: string };
    expect(script.APPS.map((a) => a.path)).toEqual(['midnight-ward', 'scare-cue', 'spec-lint']);
    expect(script.INDEX_HTML).toContain('href="./spec-lint/"');
    const workflow = read('.github/workflows/pages.yml');
    expect(workflow).toContain('/spec-lint/');
    // The workflow assembles through the script, so a third app needs no step: no line of code of the workflow names it.
    const code = workflow.split('\n').filter((l) => !l.trim().startsWith('#'));
    expect(code.filter((l) => /spec-lint/.test(l))).toEqual([]);
    expect(code.some((l) => l.includes('node scripts/assemble-site.mjs _site'))).toBe(true);
  });

  it('L15.3: pnpm verify gains one row for spec-lint with the findings and the criteria read, and the other rows are unchanged', () => {
    const out = execFileSync(process.execPath, [join(root, 'scripts/verify.mjs')], { cwd: root, encoding: 'utf8' });
    const rows = out.split('\n').filter((l) => /^(midnight-ward|scare-cue|spec-lint)\s/.test(l)).map((r) => r.split(/\s{2,}/).slice(0, 5));
    expect(rows).toHaveLength(31);
    expect(rows.slice(0, 30)).toEqual([
      ['midnight-ward', 'Prologue', 'solutions', '4 of 29', 'empty board: violated'],
      ['midnight-ward', 'Night I', 'solutions', '12 of 2,145', 'empty board: violated'],
      ['midnight-ward', 'Night II', 'solutions', '10 of 1,599', 'empty board: violated'],
      ['midnight-ward', 'Night III', 'solutions', '237 of 4,251', 'empty board: violated'],
      ['midnight-ward', 'Night IV', 'solutions', '7 of 329', 'empty board: violated'],
      ['midnight-ward', 'Night V', 'solutions', '9 of 9,196', 'empty board: violated'],
      ['midnight-ward', 'Prologue', 'fewest pieces', '1', '4 surviving setups, with every number of items'],
      ['midnight-ward', 'Night I', 'fewest pieces', '3', '12 surviving setups, with every number of items'],
      ['midnight-ward', 'Night II', 'fewest pieces', '3', '10 surviving setups, with every number of items'],
      ['midnight-ward', 'Night III', 'fewest pieces', '2', '237 surviving setups, with every number of items'],
      ['midnight-ward', 'Night IV', 'fewest pieces', '2', '7 surviving setups, with every number of items'],
      ['midnight-ward', 'Night V', 'fewest pieces', '3', '9 surviving setups, with every number of items'],
      ['midnight-ward', 'Prologue challenge', 'solutions', '1 of 28', 'empty board: violated'],
      ['midnight-ward', 'Prologue challenge', 'fewest pieces', '1', '1 surviving setups, with every number of items'],
      ['midnight-ward', 'Night I challenge', 'solutions', '30 of 36,518', 'empty board: violated'],
      ['midnight-ward', 'Night I challenge', 'fewest pieces', '4', '30 surviving setups, with every number of items'],
      ['midnight-ward', 'Night II challenge', 'solutions', '4 of 36,518', 'empty board: violated'],
      ['midnight-ward', 'Night II challenge', 'fewest pieces', '4', '4 surviving setups, with every number of items'],
      ['midnight-ward', 'Night III challenge', 'solutions', '3 of 5,109', 'empty board: violated'],
      ['midnight-ward', 'Night III challenge', 'fewest pieces', '3', '3 surviving setups, with every number of items'],
      ['midnight-ward', 'Night IV challenge', 'solutions', '2 of 506', 'empty board: violated'],
      ['midnight-ward', 'Night IV challenge', 'fewest pieces', '2', '2 surviving setups, with every number of items'],
      ['midnight-ward', 'Night V challenge', 'solutions', '2 of 9,196', 'empty board: violated'],
      ['midnight-ward', 'Night V challenge', 'fewest pieces', '3', '2 surviving setups, with every number of items'],
      ['midnight-ward', 'Night V in ink', 'solutions', '27 of 34,936', 'empty board: violated'],
      ['midnight-ward', 'Night V in ink', 'fewest pieces', '3', '27 surviving setups, 2 of 4 written lines survive'],
      ['midnight-ward', 'Night IV challenge in ink', 'solutions', '5 of 3,726', 'empty board: violated'],
      ['midnight-ward', 'Night IV challenge in ink', 'fewest pieces', '2', '5 surviving setups, 2 of 8 written lines survive'],
      ['scare-cue', 'Default rules', 'counterexample', 'unsafe', 'S2 at bell 2, S1 at bell 5'],
      ['scare-cue', 'Both fixes at line 1', 'counterexample', 'safe', '4,008,562 paths, 92% still scared, 163 states'],
    ]);
    const lint = rows[30]!;
    expect(lint.slice(0, 4)).toEqual(['spec-lint', '.kiro/specs', 'findings', '1']);
    expect(lint[4]).toMatch(/^628 criteria read in 20 specs, 286 items not read$/);
    expect(out).toMatch(/verify: ok, 31 checks in \d+\.\d\d s/);
  }, 30_000);

  it('L15.4: the README lists the third app in what the project contains, and says what the linter approximates', () => {
    const readme = read('README.md');
    expect(readme).toContain('## The three apps');
    expect(readme).toContain('apps/spec-lint/           the linter for requirements.md');
    expect(readme).toContain('https://kinopi-studio.github.io/haunt-kit/spec-lint/');
    expect(readme).toMatch(/What it approximates, and says so: one trigger implies another only when/);
    expect(readme).toContain('docs/spec-lint-report.md');
    expect(readme).toMatch(/spec-lint\s+\.kiro\/specs\s+findings/);
  });
});

describe('spec coverage', () => {
  const SPEC = '.kiro/specs/spec-lint';
  const required = [...read(`${SPEC}/requirements.md`).matchAll(/\*\*(L\d+\.\d+)\*\*/g)].map((m) => m[1]!);
  const testFiles = (dir: string): string[] => (existsSync(dir) ? walk(dir).filter((f) => f.endsWith('.test.ts')) : []);
  const all = ['packages', 'apps'].flatMap((top) => readdirSync(join(root, top)).flatMap((pkg) => testFiles(join(root, top, pkg, 'test'))));
  const found = new Set(all.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\b(?:it|test)(?:\.\w+)*\(\s*[`'"](L\d+\.\d+):/g)].map((m) => m[1]!)));

  it('L15.5: every requirement id of the spec-lint requirements.md has at least one test whose name starts with it', () => {
    expect(required.length).toBeGreaterThan(55);
    expect(new Set(required).size).toBe(required.length);
    expect(required.filter((id) => !found.has(id)), 'requirements without a test').toEqual([]);
  });

  it('L15.5: every L id used in a test name exists, and every requirement id is referenced by a task and no task names an unknown one', () => {
    expect([...found].filter((id) => !required.includes(id))).toEqual([]);
    const tasks = read(`${SPEC}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(required.filter((id) => !referenced.has(id))).toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id))).toEqual([]);
    expect(statSync(join(root, SPEC, 'design.md')).size).toBeGreaterThan(1000);
  });
});
