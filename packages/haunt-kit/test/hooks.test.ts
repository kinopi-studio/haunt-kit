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

  it('H1.1: the folder holds engine-tests, engine-tests-on-save and verify-and-repair, and the hook of the spec-lint spec', () => {
    expect(files.sort()).toEqual(['engine-tests-on-save.json', 'engine-tests.json', 'spec-lint-on-save.json', 'verify-and-repair.json']);
  });

  it('H1.1: every hook file is valid JSON with version v1 and a list of exactly one hook', () => {
    expect(files.length).toBe(4);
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

describe('the verify-and-repair hook', () => {
  const hook = hookOf('verify-and-repair.json');
  const prompt = hook.action.prompt ?? '';
  const matcher = new RegExp(hook.matcher!);

  it('H3.1: it runs after a file is saved, with the matcher of the project, and its action is an agent with a prompt', () => {
    expect(hook.trigger).toBe('PostFileSave');
    expect(hook.matcher).toBe('apps/.*/(levels|specs)/.*');
    expect(hook.action.type).toBe('agent');
    expect(prompt.length).toBeGreaterThan(500);
    expect(Object.keys(hook.action).sort()).toEqual(['prompt', 'type']);
  });

  it('H3.2: the matcher matches every character and prop spec of both apps', () => {
    const specs = rel(walk(join(root, 'apps'))).filter((f) => /^apps\/[^/]+\/specs\//.test(f));
    expect(specs).toEqual(expect.arrayContaining(['apps/midnight-ward/specs/night-1.md', 'apps/scare-cue/specs/props.md', 'apps/scare-cue/specs/safety.md']));
    expect(specs.length).toBeGreaterThanOrEqual(5);
    for (const file of specs) expect(matcher.test(file), file).toBe(true);
  });

  it('H3.2: the matcher does not match a file of packages/', () => {
    const files = rel(walk(join(root, 'packages')));
    expect(files.length).toBeGreaterThan(50);
    for (const file of files) expect(matcher.test(file), file).toBe(false);
  });

  it('H3.2: the layout files named in the prompt are files, not folders, so saving them does not trigger the hook again', () => {
    for (const file of ['apps/midnight-ward/src/levels.ts', 'apps/scare-cue/src/level.ts']) {
      expect(matcher.test(file), file).toBe(false);
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });

  it('H3.3: the prompt tells the agent to find the app and level of the file and call the haunt-kit MCP tool solve_level', () => {
    expect(prompt).toMatch(/Find the app and the level of the saved file/);
    expect(prompt).toContain('haunt-kit MCP tool `solve_level`');
    for (const level of ['prologue', 'night1', 'night2', 'night3', 'night4', 'garage']) expect(prompt).toContain(`\`${level}\``);
    expect(prompt.indexOf('solve_level')).toBeLessThan(prompt.indexOf('explain_failure'));
  });

  it('H3.4: the prompt says that when the solve rate or the safety result changed it calls explain_failure and repairs only walls, start positions and item counts, and names the files', () => {
    expect(prompt).toContain('If the solve rate or the safety result changed');
    expect(prompt).toContain('`explain_failure`');
    expect(prompt).toContain('Repair ONLY the level layout: walls, start positions and item counts.');
    expect(prompt).toContain('apps/midnight-ward/src/levels.ts');
    expect(prompt).toContain('apps/scare-cue/src/level.ts');
    expect(prompt).toMatch(/`rows` and `items`/);
    expect(prompt).toContain('`ROWS`');
  });

  it('H3.5: the prompt forbids changing targetSolveRate, rules, safety rules, cards and the spec files, and says to stop when no layout change helps', () => {
    expect(prompt).toMatch(/NEVER change `targetSolveRate`, a character's rules, a prop's rules, a safety rule, a card, or any file under specs\//);
    expect(prompt).toContain('If no change of layout restores the result, undo your layout change, stop, and tell the user which rule edit caused it');
  });

  it('H3.6: the prompt says to call solve_level again to confirm, and to report before and after', () => {
    expect(prompt).toMatch(/Call `solve_level` again to confirm the repair/);
    expect(prompt).toMatch(/Report the result before and after the repair/);
  });

  it('H3.7: the prompt says where the expected results are: the oracle file, and unsafe by default and safe with both fixes at line 1', () => {
    expect(prompt).toContain('apps/midnight-ward/test/fixtures/oracle.json');
    expect(prompt).toContain('the `shipped` table of apps/midnight-ward/test/oracle.test.ts');
    expect(readFileSync(join(root, 'apps/midnight-ward/test/oracle.test.ts'), 'utf8')).toContain('const shipped');
    expect(existsSync(join(root, 'apps/midnight-ward/test/fixtures/oracle.json'))).toBe(true);
    expect(prompt).toMatch(/default rules the verdict is unsafe, and with both fixes at line 1 it is safe/);
    expect(prompt).toContain('IF the fog is on, THEN THE exit light SHALL stay on.');
    expect(prompt).toContain('IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.');
  });

  it('H3.7: the Scare Cue fixes named in the prompt are the presets of the app', () => {
    const level = readFileSync(join(root, 'apps/scare-cue/src/level.ts'), 'utf8');
    for (const sentence of ['IF the fog is on, THEN THE exit light SHALL stay on.', 'IF a visitor is adjacent, THEN THE jump-scare SHALL stay still.']) {
      expect(prompt).toContain(sentence);
      expect(level).toContain(sentence);
    }
  });

  it('H3.8: the tool names in the prompt are the ones the server registers, and the server is registered as haunt-kit', () => {
    const server = readFileSync(join(root, 'packages/haunt-kit-mcp/src/server.ts'), 'utf8');
    const registered = [...server.matchAll(/registerTool\(\s*'([^']+)'/g)].map((m) => m[1]!);
    expect(registered).toEqual(['solve_level', 'explain_failure', 'lint_spec']); // lint_spec comes from the spec-lint spec; this prompt names the first two
    const named = [...prompt.matchAll(/`((?:solve_level|explain_failure)[^`]*)`/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThanOrEqual(3);
    for (const name of named) expect(registered).toContain(name);
    const config = JSON.parse(readFileSync(join(root, '.kiro/settings/mcp.json'), 'utf8'));
    expect(Object.keys(config.mcpServers)).toEqual(['haunt-kit']);
    expect(prompt).toContain('haunt-kit MCP tool');
  });

  it('H3.5: the repair stays inside the layout: the files the prompt names hold rows, items and ROWS', () => {
    expect(readFileSync(join(root, 'apps/midnight-ward/src/levels.ts'), 'utf8')).toMatch(/rows: \[/);
    expect(readFileSync(join(root, 'apps/midnight-ward/src/levels.ts'), 'utf8')).toMatch(/items: \[/);
    expect(readFileSync(join(root, 'apps/scare-cue/src/level.ts'), 'utf8')).toMatch(/export const ROWS/);
  });
});

describe('hooks spec coverage', () => {
  const SPEC = '.kiro/specs/hooks';
  const required = [...readFileSync(join(root, SPEC, 'requirements.md'), 'utf8').matchAll(/\*\*(H\d+\.\d+)\*\*/g)].map((m) => m[1]!);
  const here = readFileSync(import.meta.filename, 'utf8');
  const found = new Set([...here.matchAll(/\b(?:it|test)\(\s*'(H\d+\.\d+):/g)].map((m) => m[1]!));

  it('H1.3: every requirement id in the hooks requirements.md has at least one test whose name starts with it', () => {
    expect(required.length).toBeGreaterThanOrEqual(15);
    expect(required.filter((id) => !found.has(id)), 'requirements without a test').toEqual([]);
  });

  it('H1.3: every H id used in a test name exists in requirements.md, and every id is covered by a task', () => {
    expect([...found].filter((id) => !required.includes(id))).toEqual([]);
    expect(new Set(required).size).toBe(required.length);
    const tasks = readFileSync(join(root, SPEC, 'tasks.md'), 'utf8');
    const referenced = new Set([...tasks.matchAll(/_Requirements: ([^_]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())));
    expect(required.filter((id) => !referenced.has(id))).toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id))).toEqual([]);
  });
});
