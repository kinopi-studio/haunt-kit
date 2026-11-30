import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NIGHT_2, NIGHT_3 } from 'midnight-ward/src/levels';
import { solveLevel } from 'midnight-ward/src/solve';
import { createRegistry } from 'midnight-ward/src/vocab';
// @ts-expect-error the build script is plain JavaScript
import { skillText, steeringBody } from '../../../scripts/build-power.mjs';

const root = join(import.meta.dirname, '../../..');
const power = join(root, 'powers/haunt-kit');
const read = (file: string): string => readFileSync(join(power, file), 'utf8');
const json = <T>(file: string): T => JSON.parse(read(file)) as T;

interface Manifest {
  $schema: string;
  name: string;
  version: string;
  description: string;
  author: { name: string; url?: string; email?: string };
  keywords: string[];
  homepage?: string;
  repository?: string;
  license?: string;
}
interface McpConfig {
  $schema: string;
  mcpServers: Record<string, { type: string; command: string; args: string[]; cwd?: string; env?: Record<string, string> }>;
}

/** What the Agent Plugins schemas (https://agent-plugins.org/schemas/1.0.0/) ask of these two files, checked by hand: no network in a test. */
const NAME = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const MANIFEST_KEYS = ['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions'];

describe('the haunt-kit power', () => {
  it('G10.3: plugin.json is a valid Agent Plugins manifest: the schema, a kebab-case name, a version, a description, an author and keywords, and no other key', () => {
    const manifest = json<Manifest>('plugin.json');
    expect(manifest.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
    expect(manifest.name).toMatch(NAME);
    expect(manifest.name.length).toBeLessThanOrEqual(64);
    expect(manifest.name).toBe('haunt-kit');
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.description.length).toBeGreaterThan(40);
    expect(manifest.author.name.length).toBeGreaterThan(0);
    expect(Object.keys(manifest.author).filter((k) => !['name', 'email', 'url'].includes(k))).toEqual([]);
    expect(Object.keys(manifest).filter((k) => !MANIFEST_KEYS.includes(k))).toEqual([]);
    expect(manifest.keywords.every((k) => typeof k === 'string')).toBe(true);
    expect(manifest.license).toBe('MIT');
    expect(readFileSync(join(root, 'LICENSE'), 'utf8')).toMatch(/^MIT License/);
  });

  it('G10.4: the keywords include EARS, ghost, haunted house and spec order', () => {
    const { keywords } = json<Manifest>('plugin.json');
    for (const word of ['EARS', 'ghost', 'haunted house', 'spec order']) expect(keywords, word).toContain(word);
  });

  it('G10.3: mcp.json is valid: the schema, one stdio server with a command, arguments and a plugin-relative working directory', () => {
    const config = json<McpConfig>('mcp.json');
    expect(config.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/mcp.schema.json');
    expect(Object.keys(config).sort()).toEqual(['$schema', 'mcpServers']);
    const servers = Object.entries(config.mcpServers);
    expect(servers.map(([name]) => name)).toEqual(['haunt-kit']);
    for (const [, server] of servers) {
      expect(server.type).toBe('stdio');
      expect(server.command.length).toBeGreaterThan(0);
      expect(server.args.every((a) => typeof a === 'string')).toBe(true);
      expect(Object.keys(server).filter((k) => !['type', 'command', 'args', 'env', 'cwd'].includes(k))).toEqual([]);
      if (server.cwd) expect(server.cwd).toMatch(/^(?:\.\/|\$\{PLUGIN_ROOT\}(?:\/|$)|\$\{PLUGIN_DATA\}(?:\/|$))/);
      expect(Object.keys(server.env ?? {})).not.toEqual(expect.arrayContaining(['PLUGIN_ROOT']));
    }
  });

  it('G10.5: the server that mcp.json names is a file in the power, one file with no install step, and nothing else of the repository is needed', () => {
    const server = json<McpConfig>('mcp.json').mcpServers['haunt-kit']!;
    expect(server.args).toEqual(['${PLUGIN_ROOT}/server/haunt-kit-mcp.js']);
    const file = join(power, server.args[0]!.replace('${PLUGIN_ROOT}/', ''));
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeGreaterThan(100_000);
    const imports = [...readFileSync(file, 'utf8').matchAll(/^import [^'"]*from ["']([^"']+)["']/gm)].map((m) => m[1]!).filter((s) => !s.startsWith('node:'));
    expect(imports).toEqual([]);
  });

  it('G10.3: each skill is a folder with a SKILL.md whose front matter names it and describes when to use it', () => {
    const skills = readdirSync(join(power, 'skills')).sort();
    expect(skills).toEqual(['check-a-spec', 'ghost-grammar']);
    for (const skill of skills) {
      const text = read(`skills/${skill}/SKILL.md`);
      const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(text);
      expect(front, skill).not.toBeNull();
      expect(front![1], skill).toBe(skill);
      expect(front![2]!.length).toBeGreaterThan(60);
    }
    // The workflow skill names the tools the power brings and the grammar skill it builds on.
    const flow = read('skills/check-a-spec/SKILL.md');
    for (const word of ['solve_level', 'explain_failure', 'ghost-grammar', 'never fired']) expect(flow).toContain(word);
  });

  it('G10.3: the grammar skill is the steering file of the project (generated by scripts/build-power.mjs), so that the two cannot drift', () => {
    const steering = readFileSync(join(root, '.kiro/steering/ghost-grammar.md'), 'utf8');
    expect(read('skills/ghost-grammar/SKILL.md')).toBe(skillText(steering));
    expect(read('skills/ghost-grammar/SKILL.md')).toContain(steeringBody(steering));
  });

  it('G10.5: every condition and action the grammar skill lists for Midnight Ward is a word the app registers', () => {
    const body = read('skills/ghost-grammar/SKILL.md');
    const section = body.split('## Midnight Ward vocabulary')[1]!.split('## Scare Cue vocabulary')[0]!;
    const conditions = /- Conditions: (.*)\./.exec(section)![1]!.split(', ');
    const actions = /- Actions: (.*)\./.exec(section)![1]!.split(', ');
    const registry = createRegistry();
    const patterns = (kind: 'conditions' | 'actions'): string[] => registry[kind]().map((d: { pattern: string }) => d.pattern);
    const known = patterns('conditions');
    for (const phrase of conditions) {
      if (phrase === 'always') continue;
      const wanted = phrase.replace(/ n$/, ' {n}');
      expect(known, phrase).toContain(wanted);
    }
    const expand = (phrase: string): string[] => {
      const m = /^(.*)toward\/away from(.*)$/.exec(phrase);
      return m ? [`${m[1]}toward${m[2]}`, `${m[1]}away from${m[2]}`] : [phrase];
    };
    const registered = patterns('actions');
    for (const phrase of actions.flatMap(expand)) expect(registered, phrase).toContain(phrase);
  });

  it('G10.5: the server answers over stdio: it lists solve_level and explain_failure, and its count for Night II and Night III is the solver\u2019s', async () => {
    const server = json<McpConfig>('mcp.json').mcpServers['haunt-kit']!;
    const file = join(power, server.args[0]!.replace('${PLUGIN_ROOT}/', ''));
    const child = spawn(server.command, [file], { cwd: '/tmp', stdio: ['pipe', 'pipe', 'inherit'] });
    const lines: string[] = [];
    let buffer = '';
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      let at: number;
      while ((at = buffer.indexOf('\n')) >= 0) {
        lines.push(buffer.slice(0, at));
        buffer = buffer.slice(at + 1);
      }
    });
    const send = (message: object): void => void child.stdin.write(`${JSON.stringify(message)}\n`);
    const reply = async (id: number): Promise<{ result: { tools?: { name: string }[]; content?: { text: string }[]; serverInfo?: { name: string } } }> => {
      for (let i = 0; i < 200; i++) {
        const found = lines.map((l) => JSON.parse(l) as { id?: number }).find((m) => m.id === id);
        if (found) return found as never;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error(`no reply to ${id}`);
    };
    try {
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
      expect((await reply(1)).result.serverInfo!.name).toBe('haunt-kit');
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      expect((await reply(2)).result.tools!.map((t) => t.name).sort()).toEqual(['explain_failure', 'lint_spec', 'solve_level']);
      let id = 2;
      for (const level of [NIGHT_2, NIGHT_3]) {
        send({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'solve_level', arguments: { app: 'midnight-ward', level: level.id } } });
        const payload = JSON.parse((await reply(id)).result.content![0]!.text) as { solutions: number; total: number };
        const solved = solveLevel(level);
        expect([payload.solutions, payload.total], level.id).toEqual([solved.solutions, solved.total]);
      }
      send({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'explain_failure', arguments: { app: 'midnight-ward', level: 'night1', inserts: [{ actor: 'wisp', line: 2, rule: 'IF the bell is near, THEN THE wisp SHALL stay still.' }] } } });
      expect((await reply(id)).result.content![0]!.text).toMatch(/never fired|line 1/i);
    } finally {
      child.kill();
    }
  }, 30000);

  it('G10.4: the README of the power gives the install steps for the IDE and the CLI, names the tools and the keywords, and says what it can check', () => {
    const readme = read('README.md');
    for (const part of ['Import power from a folder', 'kiro-cli powers install powers/haunt-kit', 'solve_level', 'explain_failure', 'EARS', 'haunted house', 'spec order', 'node scripts/build-power.mjs', 'does not read your own project']) {
      expect(readme, part).toContain(part);
    }
  });

  it('G10.3: the project has a script that refreshes the generated parts, and README names it', () => {
    expect(existsSync(join(root, 'scripts/build-power.mjs'))).toBe(true);
  });
});
