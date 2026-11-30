import type { Report } from './lint';
import type { Finding } from './types';

/** A source line for display: trimmed, one line, cut to a readable length. */
function excerpt(source: string[], line: number): string {
  const text = (source[line - 1] ?? '').trim().replace(/\s+/g, ' ');
  return text.length > 110 ? `${text.slice(0, 107)}...` : text;
}

/** The lines a finding names, lowest first, each with its source text. */
function lines(finding: Finding): number[] {
  return [...new Set([finding.otherLine ?? finding.line, finding.line])].sort((a, b) => a - b);
}

/**
 * The text report of one file: for each finding `<file>:<line>  <severity>  <kind>`, its sentence, and the source text of the lines it names,
 * then the summary sentence of the run. Plain text, the same bytes for the same input.
 */
export function formatReport(file: string, source: string, report: Report): string {
  const text = source.split(/\r\n|\r|\n/);
  const out: string[] = [];
  for (const finding of report.findings) {
    out.push(`${file}:${finding.line}  ${finding.severity}  ${finding.kind}`, `  ${finding.sentence}`);
    for (const n of lines(finding)) out.push(`    ${String(n).padStart(4)}  ${excerpt(text, n)}`);
    out.push('');
  }
  out.push(`${file}: ${report.summary}`);
  return out.join('\n');
}
