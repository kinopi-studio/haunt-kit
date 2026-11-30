import { formatReport } from './format';
import { lintRequirements } from './lint';

/** What the command needs from its surroundings. The launcher gives Node's, the tests give fakes. */
export interface Io {
  /** Reads a file as text. Throws when it cannot. */
  readFile(path: string): string;
  readStdin(): string;
  out(text: string): void;
  err(text: string): void;
}

export const USAGE = [
  'Usage: node apps/spec-lint/cli.mjs [--json] <requirements.md>... | -',
  '',
  'Lints Kiro requirements files: shadowed criteria, contradictions, empty or repeated triggers,',
  'EARS keywords written wrongly, and criteria with no id among siblings that have ids.',
  '',
  '  --json   print one JSON document and nothing else',
  '  -        read the text from stdin',
  '',
  'Exit code: 0 no findings, 1 findings, 2 usage error or a file that cannot be read.',
].join('\n');

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Runs the command. Returns the exit code. Never throws. */
export function main(argv: readonly string[], io: Io): number {
  const json = argv.includes('--json');
  const options = argv.filter((a) => a.startsWith('-') && a !== '-');
  const unknown = options.filter((a) => a !== '--json' && a !== '--help' && a !== '-h');
  if (options.includes('--help') || options.includes('-h')) {
    io.out(USAGE);
    return 0;
  }
  const files = argv.filter((a) => !options.includes(a));
  if (unknown.length > 0) {
    io.err(`spec-lint: unknown option ${unknown[0]}\n${USAGE}`);
    return 2;
  }
  if (files.length === 0) {
    io.err(`spec-lint: no file given\n${USAGE}`);
    return 2;
  }

  const results: { file: string; source: string; report: ReturnType<typeof lintRequirements> }[] = [];
  for (const file of files) {
    let source: string;
    try {
      source = file === '-' ? io.readStdin() : io.readFile(file);
    } catch (error) {
      io.err(`spec-lint: cannot read ${file === '-' ? 'stdin' : file}: ${error instanceof Error ? error.message : String(error)}`);
      return 2;
    }
    results.push({ file: file === '-' ? '<stdin>' : file, source, report: lintRequirements(source) });
  }

  const findings = results.reduce((n, r) => n + r.report.findings.length, 0);
  if (json) {
    io.out(JSON.stringify({ findings, files: results.map((r) => ({ file: r.file, ...r.report })) }, null, 2));
  } else {
    for (const r of results) io.out(`${formatReport(r.file, r.source, r.report)}\n`);
    io.out(findings === 0 ? `spec-lint: no findings in ${plural(files.length, 'file')}.` : `spec-lint: ${plural(findings, 'finding')} in ${plural(files.length, 'file')}.`);
  }
  return findings === 0 ? 0 : 1;
}
