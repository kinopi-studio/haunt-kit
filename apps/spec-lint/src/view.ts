import type { BookActorView, BookLineView, BookView, LineMark } from 'haunt-kit';
import type { Report } from './lint';
import type { Finding, Reading } from './types';

/** The mark of a line, from the worst thing found about it. Each mark has its own text glyph in the kit's book (✓ ✗ ◐). */
export function markOf(findings: readonly Finding[]): LineMark {
  if (findings.some((f) => f.kind === 'contradiction')) return 'struck';
  if (findings.some((f) => f.kind === 'shadowed')) return 'shadowed';
  return findings.length > 0 ? 'false' : 'gold';
}

/** An item as it is read on the page: its id first, and the markdown marks (`code`, **bold**) left out. */
const shown = (id: string | null, text: string): string => `${id ? `${id} ` : ''}${text.replace(/[`*]/g, '')}`;

export interface PageView {
  book: BookView;
  /** The mark of the summary line: ✗ when a finding is an error, ◐ when there are only warnings or nothing was read, ✓ otherwise. */
  summaryGlyph: '✓' | '✗' | '◐';
}

/**
 * What the page shows for a text: a spec book page for each requirement and system, with the lines of the source file numbered as in the
 * file and each finding written under the line it is about; a last page for the items that follow no EARS form; and a page for the
 * lines that a finding names although the reader could not place them (a criterion with no system).
 */
export function pageView(text: string, reading: Reading, report: Report): PageView {
  const byLine = new Map<number, Finding[]>();
  for (const f of report.findings) byLine.set(f.line, [...(byLine.get(f.line) ?? []), f]);
  const marks = new Map<number, LineMark>();
  const line = (n: number, label: string): BookLineView => {
    const found = byLine.get(n) ?? [];
    marks.set(n, markOf(found));
    return { id: n, text: label, origin: 'spec', number: n, ...(found.length > 0 ? { note: found.map((f) => f.sentence).join(' ') } : {}) };
  };

  const actors: BookActorView[] = [];
  const pages = new Map<string, BookActorView>();
  for (const c of reading.criteria) {
    const key = `${c.requirement}\u0000${c.system}`;
    let page = pages.get(key);
    if (!page) {
      page = { id: key, title: c.system, badge: c.requirement, lines: [] };
      pages.set(key, page);
      actors.push(page);
    }
    page.lines.push(line(c.line, shown(c.id, c.text)));
  }

  const source = text.split(/\r\n|\r|\n/);
  const placed = new Set([...reading.criteria.map((c) => c.line), ...reading.skipped.map((s) => s.line)]);
  const unplaced = [...byLine.keys()].filter((n) => !placed.has(n)).sort((a, b) => a - b);
  if (unplaced.length > 0) {
    actors.push({ id: 'unplaced', title: 'No system named', badge: `${unplaced.length} ${unplaced.length === 1 ? 'line' : 'lines'}`, lines: unplaced.map((n) => line(n, (source[n - 1] ?? '').trim().replace(/^(?:[-*+]|\d+[.)])\s+/, '').replace(/[`*]/g, ''))) });
  }

  if (reading.skipped.length > 0) {
    const lines = reading.skipped.map((s): BookLineView => {
      const found = byLine.get(s.line) ?? [];
      marks.set(s.line, found.length > 0 ? markOf(found) : 'idle');
      const note = [...found.map((f) => f.sentence), 'Not read: it follows no EARS form.'].join(' ');
      return { id: s.line, text: shown(s.id, s.text), origin: 'spec', number: s.line, note };
    });
    actors.push({ id: 'skipped', title: 'Not read', badge: `${lines.length} ${lines.length === 1 ? 'item' : 'items'}`, lines });
  }

  const summaryGlyph = report.findings.some((f) => f.severity === 'error') ? '✗' : report.findings.length > 0 || (report.criteria === 0 && report.skipped === 0) ? '◐' : '✓';
  return { book: { actors, marks }, summaryGlyph };
}
