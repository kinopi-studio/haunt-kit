import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { USAGE, main } from '../src/cli';
import type { Io } from '../src/cli';
import { formatReport } from '../src/format';
import { lintRequirements } from '../src/lint';

const here = import.meta.dirname;
const root = join(here, '../../..');
const fixturePath = (name: string): string => join(here, 'fixtures', name);

/** Fake surroundings: files by path, stdin text, and what the command printed. */
function rig(files: Record<string, string> = {}, stdin = '') {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = {
    readFile: (path) => {
      if (!(path in files)) throw new Error(`ENOENT: no such file ${path}`);
      return files[path]!;
    },
    readStdin: () => stdin,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
  };
  return { io, out, err };
}

const SHADOWED = '### R\n- **R1** WHEN a user logs in, THE app SHALL show the menu.\n- **R2** WHEN a user logs in, THE app SHALL hide the menu.\n';
const CLEAN = '### R\n- **R1** THE app SHALL be fast.\n';

describe('the text report', () => {
  it('L7.4: each finding is `<file>:<line>  <severity>  <kind>`, its sentence, and the source text of the lines it names, then the summary', () => {
    const report = lintRequirements(SHADOWED);
    expect(formatReport('a.md', SHADOWED, report)).toBe(
      [
        'a.md:3  error  shadowed',
        '  Line 3 never takes effect: line 2 is true whenever line 3 is, and says the opposite.',
        '       2  - **R1** WHEN a user logs in, THE app SHALL show the menu.',
        '       3  - **R2** WHEN a user logs in, THE app SHALL hide the menu.',
        '',
        'a.md: 1 finding in 2 criteria: 1 shadowed.',
      ].join('\n'),
    );
  });

  it('L7.4: a file with no findings prints only its summary, and a long source line is cut', () => {
    expect(formatReport('a.md', CLEAN, lintRequirements(CLEAN))).toBe('a.md: No findings in 1 criterion.');
    const long = `### R\n- **R1** THE app SHALL ${'be fast '.repeat(40)}.\n- **R2** THE app SHALL NOT ${'be fast '.repeat(40)}.\n`;
    const text = formatReport('a.md', long, lintRequirements(long));
    expect(text.split('\n').every((line) => line.length < 140)).toBe(true);
    expect(text).toContain('...');
  });
});

describe('the command', () => {
  it('L9.1: it reads each file, prints the report of each, and a closing line', () => {
    const { io, out, err } = rig({ 'a.md': SHADOWED, 'b.md': CLEAN });
    expect(main(['a.md', 'b.md'], io)).toBe(1);
    expect(err).toEqual([]);
    expect(out).toHaveLength(3);
    expect(out[0]).toContain('a.md:3  error  shadowed');
    expect(out[1]).toBe('b.md: No findings in 1 criterion.\n');
    expect(out[2]).toBe('spec-lint: 1 finding in 2 files.');
  });

  it('L9.2: the exit code is 0 for no finding, 1 for a finding, and 2 for a usage error or a file that cannot be read, with the file named on stderr', () => {
    const clean = rig({ 'b.md': CLEAN });
    expect(main(['b.md'], clean.io)).toBe(0);
    expect(clean.out.at(-1)).toBe('spec-lint: no findings in 1 file.');
    expect(main(['a.md'], rig({ 'a.md': SHADOWED }).io)).toBe(1);

    const missing = rig();
    expect(main(['gone.md'], missing.io)).toBe(2);
    expect(missing.err[0]).toContain('gone.md');
    expect(missing.out).toEqual([]);

    const none = rig();
    expect(main([], none.io)).toBe(2);
    expect(none.err[0]).toContain('no file given');
    expect(none.err[0]).toContain(USAGE);
    const bad = rig();
    expect(main(['--nope', 'a.md'], bad.io)).toBe(2);
    expect(bad.err[0]).toContain('unknown option --nope');
    // nothing is printed for the files before a file that cannot be read
    const late = rig({ 'a.md': SHADOWED });
    expect(main(['a.md', 'gone.md'], late.io)).toBe(2);
    expect(late.out).toEqual([]);
  });

  it('L9.3: --json prints one document with the findings and the numbers of every file, and nothing else', () => {
    const { io, out } = rig({ 'a.md': SHADOWED, 'b.md': CLEAN });
    expect(main(['--json', 'a.md', 'b.md'], io)).toBe(1);
    expect(out).toHaveLength(1);
    const doc = JSON.parse(out[0]!);
    expect(doc.findings).toBe(1);
    expect(doc.files.map((f: { file: string }) => f.file)).toEqual(['a.md', 'b.md']);
    expect(doc.files[0]).toMatchObject({ criteria: 2, skipped: 0, systems: 1, requirements: 1, byKind: { shadowed: 1 } });
    expect(doc.files[0].findings[0]).toMatchObject({ kind: 'shadowed', line: 3, otherLine: 2, severity: 'error' });
    expect(doc.files[1].findings).toEqual([]);
  });

  it('L9.3: a dash reads the text from stdin and names it <stdin>', () => {
    const { io, out } = rig({}, SHADOWED);
    expect(main(['-'], io)).toBe(1);
    expect(out[0]).toContain('<stdin>:3  error  shadowed');
  });

  it('L9.4: the same file printed twice gives the same bytes', () => {
    const run = (): string => {
      const { io, out } = rig({ 'a.md': SHADOWED });
      main(['a.md'], io);
      return out.join('\n');
    };
    expect(run()).toBe(run());
  });

  it('L9.1: started as a child process with no build, it lints a fixture, prints the report on stdout and exits with the code of the findings', () => {
    const file = fixturePath('contradictions.md');
    const run = (...args: string[]) => spawnSync(process.execPath, [join(root, 'apps/spec-lint/cli.mjs'), ...args], { cwd: root, encoding: 'utf8' });
    const first = run(file);
    expect(first.status).toBe(1);
    expect(first.stderr).toBe('');
    expect(first.stdout).toContain(`${file}:14  error  contradiction`);
    expect(first.stdout.trimEnd().split('\n').at(-1)).toBe('spec-lint: 3 findings in 1 file.');
    expect(run(file).stdout).toBe(first.stdout);
    const clean = run(fixturePath('clean.md'));
    expect(clean.status).toBe(0);
    const json = run('--json', file);
    expect(JSON.parse(json.stdout).findings).toBe(3);
    const bad = run(join(here, 'fixtures/missing.md'));
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('missing.md');
    expect(readFileSync(join(root, 'apps/spec-lint/cli.mjs'), 'utf8')).toContain('createServer');
  }, 30_000);
});
