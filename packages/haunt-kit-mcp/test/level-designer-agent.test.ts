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
/** The deny-overrides algorithm of the docs: a matching deny wins, then a matching allow, else the user is asked. */
function decide(capability: string, value: string): 'allow' | 'ask' | 'deny' {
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

  it('G10.2: it can run `pnpm verify` and the midnight-ward tests and no other command', () => {
    for (const command of ['pnpm verify', 'pnpm --filter midnight-ward test', 'pnpm --filter midnight-ward exec vitest run']) expect(decide('shell', command), command).toBe('allow');
    for (const command of ['ls packages', 'rm -rf packages', 'git push', 'pnpm build', 'pnpm verify; rm -rf packages', 'curl https://example.com', 'node scripts/screenshots.mjs']) {
      expect(decide('shell', command), command).toBe('deny');
    }
  });

  it('G10.2: it may call solve_level and explain_failure of the haunt-kit server without asking, and the server is the one of this workspace', () => {
    expect(decide('mcp', 'haunt-kit/solve_level')).toBe('allow');
    expect(decide('mcp', 'haunt-kit/explain_failure')).toBe('allow');
    expect(decide('mcp', 'other/tool')).toBe('ask');
    const server = agent.mcpServers['haunt-kit']!;
    expect(server.command).toBe('node');
    expect(existsSync(join(root, server.args[0]!)) || server.args[0] === 'packages/haunt-kit-mcp/dist/server.js').toBe(true);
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
});
