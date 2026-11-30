import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { midnightWard } from '../src/apps';
import { EXPLAIN_DESCRIPTION, SOLVE_DESCRIPTION } from '../src/server';

const root = join(import.meta.dirname, '../../..');
const spec = (file: string): string => readFileSync(join(root, '.kiro/specs/full-game', file), 'utf8');
const text = (file: string): string => readFileSync(join(root, file), 'utf8');

/** Every test file of the workspace. */
function testFiles(): string[] {
  const files: string[] = [];
  for (const group of ['packages', 'apps']) {
    for (const dir of readdirSync(join(root, group))) {
      const tests = join(root, group, dir, 'test');
      if (existsSync(tests)) files.push(...readdirSync(tests).filter((f) => f.endsWith('.test.ts')).map((f) => join(tests, f)));
    }
  }
  return files;
}
/** The requirement ids that start the name of a test: `it('G5.3: ...'`. */
function testIds(source: string): string[] {
  return [...source.matchAll(/\b(?:it|test)(?:\.[a-z]+)?\(\s*[`'"](G\d+\.\d+)\b/g)].map((m) => m[1]!);
}

const required = [...spec('requirements.md').matchAll(/^- \*\*(G\d+\.\d+)\*\*/gm)].map((m) => m[1]!);

describe('the full-game spec is covered', () => {
  it('G11.4: every requirement id of the spec starts the name of at least one test', () => {
    expect(required.length).toBeGreaterThan(50);
    const have = new Set(testFiles().flatMap((f) => testIds(readFileSync(f, 'utf8'))));
    const missing = required.filter((id) => !have.has(id));
    expect(missing, `requirements without a test: ${missing.join(', ')}`).toEqual([]);
    const unknown = [...have].filter((id) => !required.includes(id));
    expect(unknown, `tests of ids that are not in requirements.md: ${unknown.join(', ')}`).toEqual([]);
  });

  it('G11.4: every task is ticked, names requirements that exist, and every requirement is named by a task', () => {
    const tasks = spec('tasks.md');
    expect(tasks).not.toMatch(/^- \[ \]/m);
    const referenced = new Set(
      [...tasks.matchAll(/_Requirements: ([^_\n]+)_/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())).filter((id) => id.startsWith('G')),
    );
    expect(required.filter((id) => !referenced.has(id)), 'requirements no task covers').toEqual([]);
    expect([...referenced].filter((id) => !required.includes(id)), 'tasks name unknown ids').toEqual([]);
  });

  it('G11.1: the older specs keep their own coverage tests, and the older tests of Night I and Night IV still exist', () => {
    for (const file of ['packages/haunt-kit/test/solver-coverage.test.ts', 'packages/haunt-kit/test/spec-coverage.test.ts', 'apps/midnight-ward/test/sound-spec.test.ts', 'apps/midnight-ward/test/oracle.test.ts', 'apps/midnight-ward/test/ui-polish-evidence.test.ts']) {
      expect(existsSync(join(root, file)), file).toBe(true);
    }
    // The tasks of this spec say which old tests were changed, and the commits that changed them say why.
    expect(spec('tasks.md')).toContain('Where a requirement replaces older test text');
  });

  it('G11.5: the five commands of the final check exist: build, test, verify and perf in package.json, and the audio preview script', () => {
    const scripts = (JSON.parse(text('package.json')) as { scripts: Record<string, string> }).scripts;
    for (const name of ['build', 'test', 'verify', 'perf']) expect(scripts[name], name).toBeTruthy();
    expect(existsSync(join(root, 'scripts/audio-preview.mjs'))).toBe(true);
  });

  it('G1.1: product.md puts Nights II and III in scope, names the five nights, the seals, the hint and the ending, and keeps the honesty rules and the non-goals', () => {
    const product = text('.kiro/steering/product.md');
    expect(product).toMatch(/five nights/);
    for (const word of ['Night II', 'Night III', 'seals', 'hint', 'ending']) expect(product, word).toContain(word);
    expect(product).not.toMatch(/Out of scope for this submission:[^\n]*Nights II and III/);
    expect(product).toContain('## Honesty rules');
    expect(product).toContain('Every number shown (solve counts, coverage, playtest results) must come from a real run. Never invent one.');
    expect(product).toContain('No accounts, leaderboards, level sharing, language switch, backend, or analytics.');
  });

  it('G1.2: structure.md names .kiro/agents and powers/haunt-kit, and ghost-grammar.md the clock, snuff and window words of Nights II and III', () => {
    const structure = text('.kiro/steering/structure.md');
    expect(structure).toContain('.kiro/agents/');
    expect(structure).toContain('powers/haunt-kit/');
    const grammar = text('.kiro/steering/ghost-grammar.md');
    for (const phrase of ['the clock has struck n', 'snuff the candle', 'walk toward the window']) expect(grammar, phrase).toContain(phrase);
  });

  it('G2.8: the hook, the MCP tools and their descriptions know all five levels', () => {
    const levels = ['prologue', 'night1', 'night2', 'night3', 'night4', 'night5'];
    expect(midnightWard.levels).toEqual([...levels, ...levels.map((id) => `${id}-challenge`), 'night5-ink', 'night4-challenge-ink']);
    const hook = text('.kiro/hooks/verify-and-repair.json');
    for (const level of levels) expect(hook, level).toContain(`\`${level}\``);
    expect(hook).toContain('night-2.md');
    expect(hook).toContain('night-3.md');
    for (const description of [SOLVE_DESCRIPTION]) expect(description).toContain('prologue, night1, night2, night3, night4, night5');
    expect(EXPLAIN_DESCRIPTION.length).toBeGreaterThan(40);
    expect(text('packages/haunt-kit-mcp/src/schemas.ts')).toContain('prologue, night1, night2, night3, night4, night5');
  });

  it('G10.6: docs/kiro-notes.md has a factual section each for the agent, the power and the hooks, and the README describes the agent and the power under How we used Kiro', () => {
    const notes = text('docs/kiro-notes.md');
    for (const heading of ['## The custom agent: `level-designer`', '## The power: `haunt-kit`', "## Hooks fire on the agent's edits"]) expect(notes, heading).toContain(heading);
    // Each section says what was not done, and none of them advertises.
    expect(notes.match(/\*\*Not (?:done|tried)\.\*\*|\*\*Limits\.\*\*/g)?.length).toBeGreaterThanOrEqual(3);
    expect(notes).not.toMatch(/\b(?:seamless|powerful|revolutionary|game-changing|effortless|robust|leverag\w+|cutting-edge)\b/i);
    const readme = text('README.md');
    const kiro = readme.slice(readme.indexOf('## How we used Kiro'));
    for (const part of ['.kiro/agents/level-designer.json', 'powers/haunt-kit/', 'kiro-cli powers install powers/haunt-kit', 'docs/kiro-notes.md']) expect(kiro, part).toContain(part);
  });
});
