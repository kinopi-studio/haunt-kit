import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NIGHT_5 } from '../src/levels';
import { CHALLENGES } from '../src/levels-challenges';
import { levelSetups, standing } from '../src/pieces';
import { solveLevel } from '../src/solve';
import { LEVELS } from '../src/levels';

const repo = join(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(join(repo, file), 'utf8');
const spec = (file: string): string => read(`.kiro/specs/night-five/${file}`);
const fmt = (n: number): string => n.toLocaleString('en-US');

const testFiles = [join(repo, 'apps/midnight-ward/test'), join(repo, 'packages/haunt-kit/test'), join(repo, 'packages/haunt-kit-mcp/test')].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => readFileSync(join(dir, f), 'utf8')),
);

/** The requirement ids of the spec, such as `N2.3`. */
const ids = [...spec('requirements.md').matchAll(/^- \*\*(N\d+\.\d+)\*\*/gm)].map((m) => m[1]!);

describe('night-five: every requirement has a test and a task', () => {
  it('N6.4: the spec lists its requirements: 6 groups, N1.1 to N6.4, each id once', () => {
    expect(ids[0]).toBe('N1.1');
    expect(ids.at(-1)).toBe('N6.4');
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids.map((id) => id.split('.')[0])).size).toBe(6);
  });

  it('N6.4: every N id has a test whose name starts with it', () => {
    for (const id of ids) {
      const named = testFiles.some((source) => new RegExp(`\\b(?:it|test)\\(\\s*['"\`]${id.replace('.', '\\.')}[:\\s]`).test(source));
      expect(named, `${id} has no test`).toBe(true);
    }
  });

  it('N6.4: every task is ticked, and every N id is named by a task', () => {
    const tasks = spec('tasks.md');
    expect(tasks).not.toMatch(/^- \[ \]/m);
    for (const id of ids) expect(tasks, `${id} is in no task`).toMatch(new RegExp(`\\b${id.replace('.', '\\.')}(?!\\d)`));
  });

  it('N6.4: the five commands of the final check exist: build, test, verify and perf in package.json, and the new-player script', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    for (const name of ['build', 'test', 'verify', 'perf']) expect(scripts[name], name).toBeTruthy();
    expect(existsSync(join(repo, 'scripts/new-player.mjs'))).toBe(true);
  });
});

describe('night-five: the agent, the screenshots, the README and what is left', () => {
  it('N5.1: Finding 4 of the notes records the command, the task, the numbers of the solver, what it changed, and no local path', () => {
    const notes = read('docs/kiro-notes.md');
    const finding = notes.slice(notes.indexOf('### 4. '), notes.indexOf('## The power: `haunt-kit`'));
    expect(finding.length).toBeGreaterThan(1500);
    expect(finding).toContain('kiro-cli chat --agent-engine v3 --agent level-designer --no-interactive --trust-all-tools');
    expect(finding).toContain('It changed no file.');
    const night = solveLevel(NIGHT_5);
    const challenge = CHALLENGES.find((c) => c.id === 'night5-challenge')!;
    const asked = solveLevel(challenge);
    expect(finding).toContain(`${night.solutions} of ${fmt(night.total)}`);
    expect(finding).toContain(`${asked.solutions} of ${fmt(asked.total)}`);
    expect(finding).toContain(`| Night V | ${night.solutions} of ${fmt(night.total)} (0.10%) | ${levelSetups(NIGHT_5).minimum} |`);
    expect(finding).toContain(`| Night V challenge | ${asked.solutions} of ${fmt(asked.total)} (0.02%) | ${standing(challenge).minimum} |`);
    expect(((100 * night.solutions) / night.total).toFixed(2)).toBe('0.10');
    expect(((100 * asked.solutions) / asked.total).toFixed(2)).toBe('0.02');
    expect(finding).not.toMatch(/\/Users\/|\/home\/|\/tmp\/|C:\\/);
    expect(notes).toContain('four findings');
  });

  it('N5.2: the notes say what the run could not do and what went wrong, and that the targets are checked by pnpm verify', () => {
    const notes = read('docs/kiro-notes.md');
    const finding = notes.slice(notes.indexOf('### 4. '), notes.indexOf('## The power: `haunt-kit`'));
    for (const part of ['**What it could not do.**', '**What went wrong.**', '**Not shown.**', '`pnpm verify` gave the same two rows']) expect(finding, part).toContain(part);
  });

  it('N6.1: the screenshots script takes Night V planning and dawn, the level select with challenge seals, a challenge and the ending, and the files exist at both desktop sizes', () => {
    const script = read('scripts/screenshots.mjs');
    for (const scene of ['midnight-ward-${id}-plan', 'midnight-ward-night5-dawn', 'midnight-ward-nights-progress', 'midnight-ward-night3-challenge', 'midnight-ward-ending']) expect(script, scene).toContain(scene);
    for (const part of ['async function challengeSealsClear', 'async function night5Setup', "'.challenge-seal', view, 6", "'.idea', view, 6"]) expect(script, part).toContain(part);
    const dir = join(repo, 'docs/screenshots');
    for (const scene of ['midnight-ward-night5-plan', 'midnight-ward-night5-dawn', 'midnight-ward-nights-progress', 'midnight-ward-night3-challenge', 'midnight-ward-ending']) {
      for (const [name, width, height] of [['1920x1080', 1920, 1080], ['1280x720', 1280, 720]] as const) {
        const file = join(dir, `${scene}-${name}.png`);
        expect(existsSync(file), file).toBe(true);
        const bytes = readFileSync(file);
        expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], file).toEqual([width, height]);
      }
    }
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { problems: number; files: string[] };
    expect(manifest.problems).toBe(0);
    expect(manifest.files).toEqual(readdirSync(dir).filter((f) => f.endsWith('.png')).sort());
  });

  it('N6.2: the README names Night V, the six challenges and the agent run, and the numbers it gives for Night V are the solver\u2019s', () => {
    const readme = read('README.md');
    for (const part of ['`night-five`', 'Night V', 'Every night has a challenge', 'levels-challenges.ts', 'Finding 4']) expect(readme, part).toContain(part);
    const night = solveLevel(NIGHT_5);
    expect(readme).toContain(`${night.solutions} of ${fmt(night.total)} setups survive, the fewest pieces are ${levelSetups(NIGHT_5).minimum}`);
    expect(readme).toContain(`midnight-ward-night5-plan-1920x1080.png`);
    expect(CHALLENGES).toHaveLength(LEVELS.length);
  });

  it('N6.3: the last task says what could be improved', () => {
    const tasks = spec('tasks.md');
    const last = tasks.slice(tasks.indexOf('- [x] 7.1'));
    expect(last).toContain('**Still to improve.**');
    expect(last.slice(last.indexOf('**Still to improve.**')).length).toBeGreaterThan(300);
  });
});
