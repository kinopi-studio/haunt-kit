import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NIGHT_2 } from 'midnight-ward/src/levels';
import { solveLevel } from 'midnight-ward/src/solve';

const root = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const textOf = (result: unknown): string => ((result as { content: { text: string }[] }).content[0]!).text;

/**
 * A scratch copy of the workspace: the sources of the five packages, with their relative links to each other kept, so that
 * the copy resolves `haunt-kit` and `midnight-ward` to its own folders. Only the third-party `node_modules` is shared.
 * Nothing in the real tree is edited by these tests.
 */
function scratchCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'haunt-kit-live-'));
  const skip = (path: string): boolean => !/[\\/](test|dist|\.vite|\.vite-temp)([\\/]|$)/.test(path.slice(root.length));
  for (const pkg of ['packages/haunt-kit', 'packages/haunt-kit-mcp', 'apps/midnight-ward', 'apps/scare-cue', 'apps/spec-lint']) {
    cpSync(join(root, pkg), join(dir, pkg), { recursive: true, verbatimSymlinks: true, filter: skip });
  }
  for (const file of ['package.json', 'tsconfig.base.json', 'scripts/mcp-live.mjs']) cpSync(join(root, file), join(dir, file));
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
  return dir;
}

async function connect(cwd: string, script: string): Promise<{ client: Client; close: () => Promise<void> }> {
  const client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [script], cwd, stderr: 'pipe' }));
  return { client, close: () => client.close() };
}
const solveNight2 = async (client: Client): Promise<{ solutions: number; total: number }> =>
  JSON.parse(textOf(await client.callTool({ name: 'solve_level', arguments: { app: 'midnight-ward', level: 'night2' } })));

describe('the live source server', () => {
  let scratch: string;
  beforeAll(() => {
    scratch = scratchCopy();
  });
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it('G12.3: after a level is edited, the next solve_level answers for the edited level, with no rebuild and no restart', async () => {
    const file = join(scratch, 'apps/midnight-ward/src/levels.ts');
    const original = readFileSync(file, 'utf8');
    // The shade moves one column to the left (Night II as the level-designer agent left it has the bed, the shade and the window in
    // column 5). The counts the server must give are the solver's, run here on the same layout.
    const from = "'#....s..#', '#.......#', '#.......#', '#....B..#'";
    const to = "'#...s...#', '#.......#', '#.......#', '#....B..#'";
    expect(original, 'the edit this test makes applies to levels.ts').toContain(from);
    const rows = NIGHT_2.rows.map((r) => r.replace(/s/, '.'));
    rows[2] = rows[2]!.replace(/^(#...)\./, '$1s');
    const expectedBefore = solveLevel(NIGHT_2);
    const expectedAfter = solveLevel({ ...NIGHT_2, rows });
    expect(expectedAfter.solutions, 'the edit changes the solver\'s count, so that the test can see it').not.toBe(expectedBefore.solutions);

    const { client, close } = await connect(scratch, 'scripts/mcp-live.mjs');
    try {
      expect(await solveNight2(client)).toMatchObject({ solutions: expectedBefore.solutions, total: expectedBefore.total });
      writeFileSync(file, original.replace(from, to));
      expect(await solveNight2(client)).toMatchObject({ solutions: expectedAfter.solutions, total: expectedAfter.total });
      writeFileSync(file, original);
      expect(await solveNight2(client)).toMatchObject({ solutions: expectedBefore.solutions });
    } finally {
      await close();
    }
  }, 60_000);

  it('G12.3: it also follows an edit of a spec file (a ?raw import) and answers explain_failure from it', async () => {
    const file = join(scratch, 'apps/midnight-ward/specs/night-2.md');
    const original = readFileSync(file, 'utf8');
    const bell = async (client: Client): Promise<number> =>
      (JSON.parse(textOf(await client.callTool({ name: 'explain_failure', arguments: { app: 'midnight-ward', level: 'night2' } }))) as { bell: number }).bell;
    const { client, close } = await connect(scratch, 'scripts/mcp-live.mjs');
    try {
      const before = await bell(client);
      // Without its line that wakes it, the shade stands still at the window until she walks into it: the loss comes later.
      const wakes = 'WHEN the girl is near, THE shade SHALL move toward the girl.\n';
      expect(original).toContain(wakes);
      writeFileSync(file, original.replace(wakes, ''));
      const after = await bell(client);
      expect(after, 'the shade no longer comes to the bed, so the loss comes later').toBeGreaterThan(before);
      writeFileSync(file, original);
      expect(await bell(client)).toBe(before);
    } finally {
      await close();
    }
  }, 60_000);

  it('G12.3: the launcher is the server of the agent and of the workspace, and it keeps stdout for the protocol', () => {
    const agent = JSON.parse(read('.kiro/agents/level-designer.json')) as { mcpServers: Record<string, { command: string; args: string[] }> };
    const workspace = JSON.parse(read('.kiro/settings/mcp.json')) as { mcpServers: Record<string, { command: string; args: string[] }> };
    for (const entry of [agent.mcpServers['haunt-kit']!, workspace.mcpServers['haunt-kit']!]) {
      expect(entry.command).toBe('node');
      expect(entry.args).toEqual(['scripts/mcp-live.mjs']);
    }
    expect(existsSync(join(root, 'scripts/mcp-live.mjs'))).toBe(true);
    const launcher = read('scripts/mcp-live.mjs');
    expect(launcher).toContain("logLevel: 'silent'");
    expect(launcher).not.toMatch(/console\.log/);
    expect(read('packages/haunt-kit-mcp/src/live.ts')).not.toMatch(/console\.log/);
  });

  it('G12.3: the live server and the built one have the same tools with the same descriptions', async () => {
    const live = await connect(scratch, 'scripts/mcp-live.mjs');
    const built = await connect(root, join(root, 'powers/haunt-kit/server/haunt-kit-mcp.js'));
    try {
      const a = (await live.client.listTools()).tools;
      const b = (await built.client.listTools()).tools;
      expect(a.map((t) => t.name).sort()).toEqual(['explain_failure', 'lint_spec', 'solve_level']);
      expect(a.map((t) => [t.name, t.description, t.inputSchema])).toEqual(b.map((t) => [t.name, t.description, t.inputSchema]));
    } finally {
      await live.close();
      await built.close();
    }
  }, 60_000);
});

describe('the built servers keep working', () => {
  it('G12.4: the power\'s bundled server, started from another folder, gives the solver\'s counts for every night', async () => {
    const { client, close } = await connect(tmpdir(), join(root, 'powers/haunt-kit/server/haunt-kit-mcp.js'));
    try {
      expect(await solveNight2(client)).toMatchObject({ solutions: solveLevel(NIGHT_2).solutions, total: solveLevel(NIGHT_2).total });
    } finally {
      await close();
    }
  }, 30_000);

  it('G12.4: createServer still takes no argument for the built server, and the built entry point does not use the live loader', () => {
    expect(read('packages/haunt-kit-mcp/src/main.ts')).toContain('createServer()');
    expect(read('packages/haunt-kit-mcp/src/main.ts')).not.toContain('live');
    expect(read('powers/haunt-kit/mcp.json')).toContain('server/haunt-kit-mcp.js');
  });
});
