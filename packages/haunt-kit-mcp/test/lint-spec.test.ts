import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import fc from 'fast-check';
import { afterAll, describe, expect, it } from 'vitest';
import { main } from 'spec-lint/src/cli';
import { lintSpecHandler } from '../src/handlers';
import { createServer } from '../src/server';

const root = join(import.meta.dirname, '../../..');
const fixture = join(root, 'apps/spec-lint/test/fixtures/contradictions.md');
const textOf = (result: unknown): string => (result as { content: { text: string }[] }).content[0]!.text;
const MARKDOWN = '### R\n- **R1** WHEN a user logs in, THE app SHALL show the menu.\n- **R2** WHEN a user logs in, THE app SHALL hide the menu.\n';

const temp: string[] = [];
afterAll(() => temp.forEach((d) => rmSync(d, { recursive: true, force: true })));

async function connect(): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = createServer();
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, close: () => client.close() };
}

describe('lint_spec', () => {
  it('L10.1: the server lists lint_spec with a description and an input schema that takes path or markdown, and requires neither alone', async () => {
    const { client, close } = await connect();
    const tool = (await client.listTools()).tools.find((t) => t.name === 'lint_spec')!;
    expect(tool.description!.length).toBeGreaterThan(200);
    expect(tool.description).toMatch(/shadowed/);
    expect(tool.description).toMatch(/path/);
    expect(tool.inputSchema.type).toBe('object');
    expect(Object.keys(tool.inputSchema.properties!)).toEqual(['path', 'markdown']);
    expect(tool.inputSchema.required ?? []).toEqual([]);
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    await close();
  });

  it('L10.2: given markdown, the handler returns JSON that starts with a summary, then the numbers and the findings', () => {
    const result = lintSpecHandler({ markdown: MARKDOWN });
    expect(result.isError).toBeUndefined();
    const text = result.content[0]!.text;
    const doc = JSON.parse(text);
    expect(Object.keys(doc).slice(0, 2)).toEqual(['summary', 'criteria']);
    expect(doc.summary).toBe('1 finding in 2 criteria: 1 shadowed.');
    expect(doc).toMatchObject({ criteria: 2, skipped: 0, systems: 1, requirements: 1, byKind: { shadowed: 1 } });
    expect(doc.findings).toEqual([
      {
        kind: 'shadowed',
        severity: 'error',
        line: 3,
        otherLine: 2,
        system: 'app',
        requirement: 'R',
        sentence: 'Line 3 never takes effect: line 2 is true whenever line 3 is, and says the opposite.',
      },
    ]);
    expect(doc.file).toBeUndefined();
  });

  it('L10.2: given a path, it reads the file, names it, and gives the same findings as the command line', () => {
    const doc = JSON.parse(lintSpecHandler({ path: fixture }).content[0]!.text);
    expect(doc.file).toBe(fixture);
    const out: string[] = [];
    main(['--json', fixture], { readFile: (p) => readFileSync(p, 'utf8'), readStdin: () => '', out: (t) => void out.push(t), err: () => {} });
    expect(doc.findings).toEqual(JSON.parse(out[0]!).files[0].findings);
    expect(doc.findings.map((f: { line: number }) => f.line)).toEqual([14, 16, 19]);
  });

  it('L10.3: neither of path and markdown, both, a file that cannot be read and a path that is not markdown are errors that say which', () => {
    const message = (args: unknown): string => {
      const result = lintSpecHandler(args);
      expect(result.isError).toBe(true);
      return result.content[0]!.text;
    };
    expect(message({})).toBe('Give either `path` (a requirements.md file) or `markdown` (its text).');
    expect(message({ path: fixture, markdown: MARKDOWN })).toBe('Give either `path` or `markdown`, not both.');
    expect(message({ path: join(tmpdir(), 'no-such-file.md') })).toMatch(/^Cannot read ".*no-such-file\.md": ENOENT/);
    expect(message({ path: join(root, 'package.json') })).toBe(`"${join(root, 'package.json')}" is not a markdown file: the path must end in .md.`);
    expect(message({ markdown: 5 })).toMatch(/^Invalid arguments: markdown/);
  });

  it('L10.4: no arguments make the handler throw, it writes no file, and equal arguments give equal results', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lint-spec-'));
    temp.push(dir);
    const file = join(dir, 'requirements.md');
    writeFileSync(file, MARKDOWN);
    const before = [readdirSync(dir), statSync(file).mtimeMs, readFileSync(file, 'utf8')];
    fc.assert(
      fc.property(fc.anything(), fc.string(), (anything, text) => {
        for (const args of [anything, { markdown: text }, { path: text }, { path: file, markdown: text }]) {
          const first = lintSpecHandler(args);
          expect(Array.isArray(first.content)).toBe(true);
          expect(lintSpecHandler(args)).toEqual(first);
        }
      }),
      { numRuns: 200 },
    );
    expect(lintSpecHandler({ path: file })).toEqual(lintSpecHandler({ path: file }));
    expect([readdirSync(dir), statSync(file).mtimeMs, readFileSync(file, 'utf8')]).toEqual(before);
  });

  it('L10.2: a client calls lint_spec through the protocol and gets the handler\'s answer', async () => {
    const { client, close } = await connect();
    const result = await client.callTool({ name: 'lint_spec', arguments: { markdown: MARKDOWN } });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result)).findings).toHaveLength(1);
    const bad = await client.callTool({ name: 'lint_spec', arguments: {} });
    expect(bad.isError).toBe(true);
    await close();
  });

  it('L10.5: the live server and the power\'s copy list lint_spec and answer it the same way, and still answer solve_level', async () => {
    const answers: string[] = [];
    for (const [cwd, args] of [
      [root, ['scripts/mcp-live.mjs']],
      [tmpdir(), [join(root, 'powers/haunt-kit/server/haunt-kit-mcp.js')]],
    ] as const) {
      const client = new Client({ name: 'test', version: '0.0.0' });
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [...args], cwd, stderr: 'pipe' }));
      try {
        expect((await client.listTools()).tools.map((t) => t.name)).toContain('lint_spec');
        answers.push(textOf(await client.callTool({ name: 'lint_spec', arguments: { markdown: MARKDOWN } })));
        const solved = await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'night4' } });
        expect(JSON.parse(textOf(solved))).toMatchObject({ solutions: 7, total: 329 });
      } finally {
        await client.close();
      }
    }
    expect(answers[1]).toBe(answers[0]);
  }, 60_000);
});
