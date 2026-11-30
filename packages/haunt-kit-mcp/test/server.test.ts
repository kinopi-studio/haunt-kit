import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { createServer } from '../src/server';

const pkg = join(import.meta.dirname, '..');
const root = join(pkg, '../..');

async function connect(): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = createServer();
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, close: () => client.close() };
}

const textOf = (result: unknown): string => ((result as { content: { text: string }[] }).content[0]!).text;

describe('server in memory', () => {
  it('T1.3: the server lists solve_level and explain_failure, each with a description and an input schema, and lint_spec of spec-lint as a third', async () => {
    const { client, close } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['explain_failure', 'lint_spec', 'solve_level']);
    for (const tool of tools.filter((t) => t.name !== 'lint_spec')) {
      expect(tool.description!.length).toBeGreaterThan(80);
      expect(tool.inputSchema.type).toBe('object');
      expect(Object.keys(tool.inputSchema.properties!)).toEqual(expect.arrayContaining(['app', 'level', 'inserts']));
      expect(tool.inputSchema.required).toEqual(['app', 'level']);
    }
    const explain = tools.find((t) => t.name === 'explain_failure')!;
    expect(Object.keys(explain.inputSchema.properties!)).toContain('items');
    await close();
  });

  it('T5.2: a client calls solve_level and explain_failure through the protocol and gets the handlers\' answers', async () => {
    const { client, close } = await connect();
    const solved = await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'night1' } });
    expect(solved.isError).toBeFalsy();
    expect(JSON.parse(textOf(solved))).toMatchObject({ solutions: 12, total: 2145 });
    const explained = await client.callTool({ name: 'explain_failure', arguments: { app: 'scare-cue', level: 'garage' } });
    expect(JSON.parse(textOf(explained))).toMatchObject({ outcome: 'failed', property: 'S2', bell: 2 });
    await close();
  });

  it('T5.2: an error of a handler comes back as an isError result and the server keeps going', async () => {
    const { client, close } = await connect();
    const bad = await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'night9' } });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toBe('Unknown level "night9" for midnight-ward. Valid levels: prologue, night1, night2, night3, night4, night5, prologue-challenge, night1-challenge, night2-challenge, night3-challenge, night4-challenge, night5-challenge, night5-ink, night4-challenge-ink.');
    const good = await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'prologue' } });
    expect(good.isError).toBeFalsy();
    await close();
  });
});

describe('the built server', () => {
  let out: string;
  beforeAll(async () => {
    out = mkdtempSync(join(tmpdir(), 'haunt-kit-mcp-'));
    await build({ root: pkg, logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
  }, 60_000);
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('T1.1: the build writes one file, server.js, that imports nothing but Node\'s own modules', () => {
    const source = readFileSync(join(out, 'server.js'), 'utf8');
    const specifiers = [...source.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
    for (const s of specifiers) expect(s.startsWith('node:'), s).toBe(true);
    expect(source).toContain('haunt-kit');
    expect(source).toContain('solve_level');
    expect(source).toContain('explain_failure');
  });

  it('T1.2: started as a child process it speaks MCP on stdio, lists its tools and answers a call, from any folder', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: [join(out, 'server.js')], cwd: tmpdir(), stderr: 'pipe' });
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['explain_failure', 'lint_spec', 'solve_level']);
    const result = await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'night4' } });
    expect(JSON.parse(textOf(result))).toMatchObject({ solutions: 7, total: 329 });
    await client.close();
  }, 30_000);

  it('T1.5: the workspace registers the server as haunt-kit, with node and the path of the live launcher (G12.3 replaces the built file, which answers from the levels it was built with)', () => {
    const config = JSON.parse(readFileSync(join(root, '.kiro/settings/mcp.json'), 'utf8'));
    const entry = config.mcpServers['haunt-kit'];
    expect(entry.command).toBe('node');
    expect(entry.args).toEqual(['scripts/mcp-live.mjs']);
    expect(Object.keys(config.mcpServers)).toEqual(['haunt-kit']);
  });

  it('T1.5: the registration has no secret and no absolute path', () => {
    const text = readFileSync(join(root, '.kiro/settings/mcp.json'), 'utf8');
    expect(text).not.toMatch(/\/Users\/|\/home\/|[A-Z]:\\|token|secret|password|api[_-]?key|"env"/i);
    expect(JSON.parse(text).mcpServers['haunt-kit'].args.every((a: string) => !a.startsWith('/'))).toBe(true);
  });
});
