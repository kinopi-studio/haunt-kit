import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const HOOKS = join(root, '.kiro/hooks');

interface Hook {
  name: string;
  description: string;
  trigger: string;
  matcher?: string;
  action: { type: string; command?: string; prompt?: string };
  enabled: boolean;
}
interface HookFile {
  version: string;
  hooks: Hook[];
}

const load = (file: string): HookFile => JSON.parse(readFileSync(join(HOOKS, file), 'utf8')) as HookFile;
const hookOf = (file: string): Hook => load(file).hooks[0]!;

const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((entry) => {
        if (entry === 'node_modules' || entry === 'dist') return [];
        const full = join(dir, entry);
        return statSync(full).isDirectory() ? walk(full) : [full];
      })
    : [];
const rel = (files: string[]): string[] => files.map((f) => relative(root, f).split('\\').join('/'));

const TRIGGERS = ['PostTaskExecution', 'PostFileSave'];
const ACTIONS = ['command', 'agent'];

describe('hook files', () => {
  const files = readdirSync(HOOKS).filter((f) => f.endsWith('.json'));

  it('H1.1: every hook file is valid JSON with version v1 and a list of exactly one hook', () => {
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const file of files) {
      const parsed = load(file);
      expect(parsed.version, file).toBe('v1');
      expect(Array.isArray(parsed.hooks), file).toBe(true);
      expect(parsed.hooks, file).toHaveLength(1);
      expect(Object.keys(parsed).sort(), file).toEqual(['hooks', 'version']);
    }
  });

  it('H1.2: every hook has a name equal to its file name, a one-sentence description, a known trigger, an action and enabled true', () => {
    for (const file of files) {
      const hook = hookOf(file);
      expect(hook.name, file).toBe(file.replace(/\.json$/, ''));
      expect(hook.description.trim().length, file).toBeGreaterThan(20);
      expect(hook.description.match(/[.!?](\s|$)/g), file).toHaveLength(1);
      expect(TRIGGERS, file).toContain(hook.trigger);
      expect(ACTIONS, file).toContain(hook.action.type);
      expect(hook.enabled, file).toBe(true);
      if (hook.action.type === 'command') expect(hook.action.command, file).toBeTruthy();
      if (hook.action.type === 'agent') expect(hook.action.prompt, file).toBeTruthy();
    }
  });

  it('H1.2: a PostFileSave hook has a matcher that is a valid regular expression, and a PostTaskExecution hook has none', () => {
    for (const file of files) {
      const hook = hookOf(file);
      if (hook.trigger === 'PostFileSave') {
        expect(typeof hook.matcher, file).toBe('string');
        expect(() => new RegExp(hook.matcher!), file).not.toThrow();
      } else {
        expect(hook.matcher, file).toBeUndefined();
      }
    }
  });
});

describe('the test hooks', () => {
  it('H2.1: engine-tests runs pnpm test after a task', () => {
    const hook = hookOf('engine-tests.json');
    expect(hook.trigger).toBe('PostTaskExecution');
    expect(hook.action).toEqual({ type: 'command', command: 'pnpm test' });
  });

  it('H2.2: engine-tests-on-save runs the kit\'s tests when a source file of the kit is saved', () => {
    const hook = hookOf('engine-tests-on-save.json');
    expect(hook.trigger).toBe('PostFileSave');
    expect(hook.matcher).toBe('packages/haunt-kit/src/.*\\.ts$');
    expect(hook.action).toEqual({ type: 'command', command: 'pnpm --filter haunt-kit test' });
  });

  it('H2.3: the matcher matches every TypeScript file under packages/haunt-kit/src', () => {
    const re = new RegExp(hookOf('engine-tests-on-save.json').matcher!);
    const sources = rel(walk(join(root, 'packages/haunt-kit/src'))).filter((f) => f.endsWith('.ts'));
    expect(sources.length).toBeGreaterThan(30);
    for (const file of sources) expect(re.test(file), file).toBe(true);
  });

  it('H2.3: the matcher does not match a test file, an app, a Markdown file or another package', () => {
    const re = new RegExp(hookOf('engine-tests-on-save.json').matcher!);
    const others = rel(walk(join(root, 'packages/haunt-kit/test')))
      .concat(rel(walk(join(root, 'apps/midnight-ward/src'))), rel(walk(join(root, 'apps/scare-cue/src'))), rel(walk(join(root, 'packages/haunt-kit-mcp/src'))))
      .concat(['packages/haunt-kit/README.md', 'packages/haunt-kit/package.json', 'packages/haunt-kit/src/ui/notes.md', 'packages/haunt-kit/src/index.ts.bak']);
    expect(others.length).toBeGreaterThan(40);
    for (const file of others) expect(re.test(file), file).toBe(false);
  });

  it('H2.4: pnpm test is a script of the root package, and haunt-kit is a workspace package with a test script', () => {
    const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(rootPackage.scripts.test).toBeTruthy();
    const kit = JSON.parse(readFileSync(join(root, 'packages/haunt-kit/package.json'), 'utf8'));
    expect(kit.name).toBe('haunt-kit');
    expect(kit.scripts.test).toBeTruthy();
    expect(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')).toContain('packages/*');
  });
});
