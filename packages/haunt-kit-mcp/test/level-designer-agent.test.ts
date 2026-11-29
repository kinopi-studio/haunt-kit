import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const file = join(root, '.kiro/agents/level-designer.json');
interface Rule {
  capability: string;
  match: string[];
  exclude?: string[];
  effect: 'allow' | 'ask' | 'deny';
}
interface Agent {
  name: string;
  description: string;
  prompt: string;
  mcpServers: Record<string, { command: string; args: string[] }>;
  tools: string[];
  permissions: { rules: Rule[] };
  resources: string[];
  includeMcpJson: boolean;
  includePowers: boolean;
  welcomeMessage: string;
}
const agent = JSON.parse(readFileSync(file, 'utf8')) as Agent;
const rules = agent.permissions.rules;

/** A glob as the permission rules use it: `**` crosses folders, `*` does not (in a shell command it crosses everything). */
const globToRegex = (glob: string, shell: boolean): RegExp =>
  new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, shell ? '.*' : '[^/]*').replace(/\u0000/g, '.*')}$`);
/** One command (no compound) against the rules: a matching deny wins, then a matching allow, else the user is asked. */
function decideOne(capability: string, value: string): 'allow' | 'ask' | 'deny' {
  const hits = rules.filter((r) => {
    if (r.capability !== capability) return false;
    const shell = capability === 'shell';
    const matches = r.match.some((g) => globToRegex(g, shell).test(value));
    const excluded = (r.exclude ?? []).some((g) => globToRegex(g, shell).test(value));
    return matches && !excluded;
  });
  if (hits.some((r) => r.effect === 'deny')) return 'deny';
  if (hits.some((r) => r.effect === 'allow')) return 'allow';
  return 'ask';
}
/** The parts of a shell line: the docs split a compound command at `;`, `&&`, `||` and `|`, and judge each part alone. A redirect of stderr is not part of the command. */
const shellParts = (line: string): string[] =>
  line
    .split(/&&|\|\||;|\|/)
    .map((p) => p.replace(/\s+\d?>&\d\s*$/, '').trim())
    .filter((p) => p.length > 0);
/** The deny-overrides algorithm of the docs: the most restrictive part decides (deny, then ask, then allow). */
function decide(capability: string, value: string): 'allow' | 'ask' | 'deny' {
  const values = capability === 'shell' ? shellParts(value) : [value];
  const each = values.map((v) => decideOne(capability, v));
  return each.includes('deny') ? 'deny' : each.includes('ask') ? 'ask' : 'allow';
}

describe('the level-designer custom agent', () => {
  it('G10.1: the file is the agent of its own name, in the current (CLI V3) schema: only fields the configuration reference lists', () => {
    expect(agent.name).toBe('level-designer');
    expect(agent.description.length).toBeGreaterThan(40);
    const known = ['name', 'description', 'prompt', 'mcpServers', 'tools', 'permissions', 'resources', 'includeMcpJson', 'includePowers', 'welcomeMessage', 'model', 'hooks'];
    expect(Object.keys(agent).filter((k) => !known.includes(k))).toEqual([]);
    // The legacy CLI 2.x fields are not part of the V3 schema.
    for (const legacy of ['toolsSettings', 'allowedTools', 'toolAliases', 'keyboardShortcut']) expect(agent, legacy).not.toHaveProperty(legacy);
    for (const rule of rules) {
      expect(['fs_read', 'fs_write', 'shell', 'mcp']).toContain(rule.capability);
      expect(['allow', 'ask', 'deny']).toContain(rule.effect);
      expect(rule.match.length).toBeGreaterThan(0);
    }
    expect(readdirSync(join(root, '.kiro/agents')).filter((f) => f.endsWith('.json'))).toEqual(['level-designer.json']);
  });

  it('G10.2: the prompt holds the level rules and the target difficulty of Nights II and III', () => {
    for (const part of [
      'FIRST TRUE',
      'Manhattan',
      'the clock has struck n',
      'Fewer than 15%',
      'at least 2',
      'empty board must lose',
      'fewest pieces',
      'pnpm verify',
      'solve_level',
      'explain_failure',
      'apps/midnight-ward/src/levels.ts',
      'apps/midnight-ward/specs/',
      'never edit anything under packages/',
      'you never guess a number',
    ]) {
      expect(agent.prompt, part).toContain(part);
    }
    // Every legend letter of the map is explained, as `levels.ts` defines them.
    const legend = readFileSync(join(root, 'apps/midnight-ward/src/levels.ts'), 'utf8').match(/`#` wall[^\n]*/)![0];
    for (const letter of ['B', 'W', 'w', 's', 'n', 'c']) expect(legend).toContain(`\`${letter}\``);
    for (const letter of ['#', 'B', 'W', 'w', 's', 'n', 'c']) expect(agent.prompt).toContain(`\`${letter}\``);
  });

  it('G10.2: its tools are reading, writing, the shell and the two tools of the haunt-kit MCP server, and nothing else', () => {
    expect(agent.tools).toEqual(['read', 'write', 'shell', '@haunt-kit/solve_level', '@haunt-kit/explain_failure']);
    expect(agent.includeMcpJson).toBe(false);
    expect(agent.includePowers).toBe(false);
  });

  it('G10.2: it can write only the levels file, the level content and the level specs, and never anything under packages/', () => {
    for (const path of [
      'apps/midnight-ward/src/levels.ts',
      'apps/midnight-ward/src/levels-extra.ts',
      'apps/midnight-ward/src/content.ts',
      'apps/midnight-ward/specs/night-2.md',
    ]) {
      expect(decide('fs_write', path), path).toBe('allow');
    }
    for (const path of [
      'packages/haunt-kit/src/solver/solutions.ts',
      'packages/haunt-kit-mcp/src/server.ts',
      'packages/haunt-kit/test/solver.test.ts',
      'apps/midnight-ward/src/vocab.ts',
      'apps/midnight-ward/src/render/scene.ts',
      'apps/midnight-ward/test/oracle.test.ts',
      'apps/scare-cue/src/level.ts',
      '.kiro/hooks/verify-and-repair.json',
      '.kiro/agents/level-designer.json',
      'package.json',
    ]) {
      expect(decide('fs_write', path), path).toBe('deny');
    }
    // A rule on packages/ of its own, so that the ban does not depend on the catch-all.
    expect(rules.some((r) => r.capability === 'fs_write' && r.effect === 'deny' && r.match.includes('packages/**') && !r.exclude)).toBe(true);
  });

  it('G12.1: the shell allows exactly pnpm verify, the midnight-ward tests, git status and git diff, and denies every other command', () => {
    const allowed = ['pnpm verify', 'pnpm --filter midnight-ward test', 'git status', 'git diff'];
    const shell = rules.filter((r) => r.capability === 'shell');
    expect(shell.filter((r) => r.effect === 'allow').flatMap((r) => r.match)).toEqual(allowed);
    // The catch-all deny names the same four commands in its `exclude`, so no command is both allowed and denied.
    const deny = shell.filter((r) => r.effect === 'deny');
    expect(deny.map((r) => r.match)).toEqual([['*']]);
    expect(deny[0]!.exclude).toEqual(allowed);
    for (const command of allowed) expect(decide('shell', command), command).toBe('allow');
    for (const command of [
      'ls',
      'ls packages',
      'cat package.json',
      'rm -rf packages',
      'git push',
      'git log',
      'git diff --output=/tmp/x',
      'git status --short',
      'pnpm build',
      'pnpm test',
      'pnpm verify --extra',
      'pnpm --filter midnight-ward exec vitest run',
      'curl https://example.com',
      'node scripts/screenshots.mjs',
      'echo hi > apps/midnight-ward/src/vocab.ts',
    ]) {
      expect(decide('shell', command), command).toBe('deny');
    }
  });

  it('G12.1: a command line is as strict as its strictest part: a pipe, &&, || or ; with a command that is not on the list is denied', () => {
    expect(shellParts('pnpm verify && cat package.json')).toEqual(['pnpm verify', 'cat package.json']);
    for (const line of ['pnpm verify && cat package.json', 'pnpm verify | tail -3', 'pnpm verify; echo hi', 'pnpm verify || true', 'git status; rm -rf packages', 'git diff | head']) {
      expect(decide('shell', line), line).toBe('deny');
    }
    // Run in a clone with the real agent (docs/kiro-notes.md): these were blocked by their second part, not by the first.
    for (const line of ['pnpm verify && git status', 'git status; git diff']) expect(decide('shell', line), line).toBe('allow');
  });

  it('G12.2: the prompt says one command per call with no pipe, no && and no argument, and what a block message naming the catch-all deny means', () => {
    expect(agent.prompt).toContain('## How you run commands');
    for (const part of ['`pnpm verify`', '`pnpm --filter midnight-ward test`', '`git status`', '`git diff`', 'as its own call', 'no pipe, no `&&`, no `;`, no extra argument', 'deny shell matching "*"', 'It does not mean the shell is off']) {
      expect(agent.prompt, part).toContain(part);
    }
    // The prompt names the four commands that the rules allow, and no other command as one to run.
    expect(agent.prompt).not.toContain('exec vitest run');
  });

  it('G10.2: it may call solve_level and explain_failure of the haunt-kit server without asking, and the server is the one of this workspace (the live one of G12.3)', () => {
    expect(decide('mcp', 'haunt-kit/solve_level')).toBe('allow');
    expect(decide('mcp', 'haunt-kit/explain_failure')).toBe('allow');
    expect(decide('mcp', 'other/tool')).toBe('ask');
    const server = agent.mcpServers['haunt-kit']!;
    expect(server.command).toBe('node');
    expect(existsSync(join(root, server.args[0]!)), server.args[0]).toBe(true);
    const workspace = JSON.parse(readFileSync(join(root, '.kiro/settings/mcp.json'), 'utf8')) as { mcpServers: Record<string, { command: string; args: string[] }> };
    expect(server.args).toEqual(workspace.mcpServers['haunt-kit']!.args);
  });

  it('G10.2: its resources are the ghost-grammar steering and the levels file (and the content file it may edit), and they exist', () => {
    expect(agent.resources).toEqual(expect.arrayContaining(['file://.kiro/steering/ghost-grammar.md', 'file://apps/midnight-ward/src/levels.ts']));
    for (const resource of agent.resources) {
      expect(resource.startsWith('file://')).toBe(true);
      expect(existsSync(join(root, resource.slice('file://'.length))), resource).toBe(true);
    }
  });

  it('G12.5: docs/kiro-notes.md records both findings of the first run (and the third, of the second run): what failed, the cause, the fix and the proof, and says what was not shown', () => {
    const notes = readFileSync(join(root, 'docs/kiro-notes.md'), 'utf8');
    const section = notes.slice(notes.indexOf('## The real runs of the agent: three findings'), notes.indexOf('## The power: `haunt-kit`'));
    expect(section.length).toBeGreaterThan(2000);
    for (const heading of ['### 1. "Every shell call is blocked"', '### 2. "`solve_level` returns the old count after an edit"', '### 3. "The best way to win Night II is to never leave the bed"']) expect(section, heading).toContain(heading);
    for (const part of ['**What failed.**', '**Cause.**', '**Fix**', '**Proof.**', '**Not shown.**', 'deny shell matching "*"', 'split', '`exclude`', 'dist/server.js', 'scripts/mcp-live.mjs', '111 of 1,599', '119']) {
      expect(section, part).toContain(part);
    }
    // Both findings exist in the log the notes quote. The log is a local file (`*.log` is in .gitignore), so a clone does not have it;
    // the check runs where the file is and is skipped where it is not.
    const logFile = join(root, 'docs/kiro-notes-run1.log');
    if (existsSync(logFile)) {
      const log = readFileSync(logFile, 'utf8');
      expect(log).toContain('deny shell matching "*"');
      expect(log).toContain('111 of 1,599');
    }
    // The agent section does not describe the shell as it was.
    expect(notes).not.toContain('allow three exact commands');
    expect(readFileSync(join(root, 'README.md'), 'utf8')).toContain('scripts/mcp-live.mjs');
  });
});
