import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const SPEC = '.kiro/specs/ui-polish';
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

const SIZES = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '375x812', width: 375, height: 812 },
] as const;
const SCENES = ['midnight-ward-night1-plan', 'midnight-ward-night1-replay', 'midnight-ward-night1-loss', 'scare-cue-standby', 'scare-cue-failed-check'] as const;

describe('the screenshot script', () => {
  const script = read('scripts/screenshots.mjs');

  it('P6.1: pnpm screenshots runs the script, which uses the Playwright dev dependency of the workspace', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.scripts.screenshots).toBe('node scripts/screenshots.mjs');
    expect(pkg.devDependencies.playwright).toBeDefined();
    expect(script).toContain("from 'playwright'");
  });

  it('P6.1: it serves both built apps with vite preview and drives them at the three sizes', () => {
    expect(script).toContain("from 'vite'");
    expect(script).toContain('preview(');
    for (const { width, height } of SIZES) expect(script).toContain(`width: ${width}, height: ${height}`);
    expect(script).toContain('apps/midnight-ward');
    expect(script).toContain('apps/scare-cue');
    expect(script).toContain("'docs/screenshots'");
    expect(script).toMatch(/hasTouch: !view\.desktop/);
  });

  it('P6.1: it checks what must fit, and exits with an error when something is cut off or the page scrolls', () => {
    for (const part of ['canvas#room', '.tray', '.hk-spec', '#clear', '#ring', '.hk-replay', '.verdict', '#retry', '.sc-monitor', '.sc-check', '.sc-composer', '.sc-verdict']) {
      expect(script, part).toContain(part);
    }
    expect(script).toContain('mustBeVisible');
    expect(script).toContain('noPageScroll');
    expect(script).toContain('coverCheck');
    expect(script).toContain('process.exit(1)');
    // Every scene of the evidence is taken.
    for (const scene of SCENES) expect(script, scene).toContain(scene);
  });

  it('P6.1: it uses a fresh browser context for every case, so that the tutorials are visible and nothing is remembered', () => {
    expect(script).toContain('browser.newContext');
    expect(script).not.toMatch(/storageState/);
    // (G7.2: the only thing it sets is that the diary pages are read, so that a page does not lie over the board of every case.)
    // (G11.3: and, for a shot of a later night, the progress a player's browser would hold: `storage`, never a saved state of the browser.)
    // (first-night F8.3: and that the guided first night is finished, so that only its own screenshots show it.)
    for (const call of script.match(/addInitScript\([^\n]*/g) ?? []) expect(call).toMatch(/mw\.journal|mw\.guide|entries/);
  });
});

describe('the committed screenshots', () => {
  const dir = join(root, 'docs/screenshots');

  /** The size in pixels of a PNG, read from its header. */
  function pngSize(file: string): { width: number; height: number } {
    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 8).toString('hex'), file).toBe('89504e470d0a1a0a');
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }

  it('P6.2: there is a screenshot of every scene at every size, and each one has the size of its window', () => {
    for (const scene of SCENES) {
      for (const size of SIZES) {
        const file = join(dir, `${scene}-${size.name}.png`);
        expect(existsSync(file), relative(root, file)).toBe(true);
        const { width, height } = pngSize(file);
        expect(width, relative(root, file)).toBe(size.width);
        // A phone page may be shot as a full page elsewhere; these are the window.
        expect(height, relative(root, file)).toBe(size.height);
      }
    }
  });

  it('P6.2: the full-page shots of the phone layout are as wide as the phone and taller than the window', () => {
    const fulls = readdirSync(dir).filter((f) => /-full-375x812\.png$/.test(f));
    expect(fulls.length).toBeGreaterThanOrEqual(3);
    for (const f of fulls) {
      const { width, height } = pngSize(join(dir, f));
      expect(width, f).toBe(375);
      expect(height, f).toBeGreaterThan(812);
    }
  });

  it('P6.2: the manifest names the commit the script ran on, was made on a clean tree, and lists the files and no problem', () => {
    const manifest = JSON.parse(read('docs/screenshots/manifest.json')) as { commit: string; dirty: boolean; problems: number; files: string[]; viewports: string[] };
    expect(manifest.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(manifest.dirty).toBe(false);
    expect(manifest.problems).toBe(0);
    expect(manifest.viewports).toEqual(SIZES.map((s) => s.name));
    const onDisk = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    expect(manifest.files).toEqual(onDisk);
  });

  it('P6.2: the README shows the screenshots', () => {
    const readme = read('README.md');
    for (const scene of ['midnight-ward-night1-plan', 'midnight-ward-night1-loss', 'scare-cue-failed-check']) {
      expect(readme, scene).toContain(`docs/screenshots/${scene}-1920x1080.png`);
    }
    expect(readme).toContain('pnpm screenshots');
    // Relative links: they work on GitHub and in the repository page.
    expect(readme).not.toMatch(/\]\(\//);
  });
});

// ---- coverage: every requirement id of the spec has a test and a task ----

const requirementIds = (markdown: string): string[] => [...markdown.matchAll(/\*\*(P\d+\.\d+)\*\*/g)].map((m) => m[1]!);
const testIds = (source: string): string[] => [...source.matchAll(/\b(?:it|test)(?:\.\w+)*\(\s*[`'"](P\d+\.\d+)(?:\s*\/\s*(P\d+\.\d+))?:/g)].flatMap((m) => [m[1]!, ...(m[2] ? [m[2]] : [])]);

function testFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === 'dist') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return testFiles(full);
    return full.endsWith('.test.ts') ? [full] : [];
  });
}

describe('ui-polish spec coverage', () => {
  const required = requirementIds(read(`${SPEC}/requirements.md`));
  const found = new Map<string, string[]>();
  for (const top of ['packages', 'apps']) {
    for (const pkg of readdirSync(join(root, top))) {
      for (const file of testFiles(join(root, top, pkg, 'test'))) {
        for (const id of testIds(readFileSync(file, 'utf8'))) found.set(id, [...(found.get(id) ?? []), relative(root, file)]);
      }
    }
  }

  it('P6.3: every requirement id in the ui-polish requirements.md has at least one test whose name starts with it', () => {
    expect(required.length).toBeGreaterThan(25);
    const missing = required.filter((id) => !found.has(id));
    expect(missing, `requirements without a test: ${missing.join(', ')}`).toEqual([]);
  });

  it('P6.3: every P id used in a test name exists in requirements.md, and the ids are unique', () => {
    const unknown = [...found.keys()].filter((id) => !required.includes(id));
    expect(unknown, `test names with an unknown requirement id: ${unknown.join(', ')}`).toEqual([]);
    expect(new Set(required).size).toBe(required.length);
  });

  it('P6.3: every requirement id is referenced by a task in tasks.md, every task refers to known ids, and every task is ticked', () => {
    const tasks = read(`${SPEC}/tasks.md`);
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(required.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id)), 'tasks refer to unknown ids').toEqual([]);
    expect(tasks.match(/^- \[ \]/gm) ?? [], 'tasks not ticked').toEqual([]);
  });
});
