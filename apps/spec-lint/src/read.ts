import { maskSpans, normalizeText } from './text';
import type { Clause, ClauseKeyword, Criterion, Finding, Reading, Skipped } from './types';

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(```|~~~)/;
const AC_LINE = /^[\s*_]*acceptance criteria[\s*_:]*$/i;
const NO_HEADING = '(no heading)';

/** Ids: `**R1.1**`, `**R1.1:**`, `[R1.1]`, or `R1.1:` at the start of the item. */
const ID_FORMS = [/^\*\*\[?([A-Za-z][\w-]*\d[\w.-]*?)\]?:?\*\*:?\s*/, /^\[([A-Za-z][\w-]*\d[\w.-]*)\]:?\s*/, /^([A-Z][A-Z0-9_-]*\d[\w-]*(?:\.\d+)*):\s+/];

const KEYWORD = '(?:when|if|while|where)';
const CLAUSE_START = new RegExp(`(^|[,;]\\s*)(${KEYWORD})\\b`, 'gi');
/**
 * A keyword after a comma that is followed by a comma, or by `or` or `and` and another keyword, is a word being talked about
 * (`WHEN, IF, WHILE or WHERE clause`) and starts no clause. The keyword at the very start always does.
 */
const MENTION = new RegExp(`^\\s*[,;]|^\\s+(?:or|and)\\s+${KEYWORD}\\b`, 'i');
const VAGUE = new Set(['always', 'at all times', 'true']);

const stripMarkup = (text: string): string => text.replace(/[`*_#]/g, '').replace(/\s+/g, ' ').trim();

interface RawItem {
  line: number;
  text: string;
  inAcceptance: boolean;
  requirement: string;
}

/** Walks the lines once and returns the list items with the section they sit in. */
function listItems(source: string): RawItem[] {
  const items: RawItem[] = [];
  let requirement = NO_HEADING;
  let inAcceptance = false;
  let fence: string | null = null;
  let open: { item: RawItem; indent: number } | null = null;

  source.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = index + 1;
    const fenced = FENCE.exec(raw);
    if (fenced) {
      if (fence === null) fence = fenced[1]!;
      else if (fenced[1] === fence) fence = null;
      open = null;
      return;
    }
    if (fence !== null) return;
    if (raw.trim() === '') {
      open = null;
      return;
    }
    const heading = HEADING.exec(raw);
    if (heading) {
      open = null;
      const title = stripMarkup(heading[1]!);
      if (/^acceptance criteria\b/i.test(title)) inAcceptance = true;
      else {
        requirement = title === '' ? NO_HEADING : title;
        inAcceptance = false;
      }
      return;
    }
    const entry = ITEM.exec(raw);
    if (entry) {
      const item: RawItem = { line, text: entry[3]!.trim(), inAcceptance, requirement };
      items.push(item);
      open = { item, indent: entry[1]!.length };
      return;
    }
    const indent = raw.length - raw.trimStart().length;
    if (open && indent > open.indent) {
      open.item.text += ` ${raw.trim()}`;
      return;
    }
    open = null;
    if (AC_LINE.test(raw)) inAcceptance = true;
  });
  return items;
}

function takeId(text: string): { id: string | null; rest: string } {
  for (const form of ID_FORMS) {
    const match = form.exec(text);
    if (match) return { id: match[1]!, rest: text.slice(match[0].length) };
  }
  return { id: null, rest: text };
}

const startsLikeSentence = (text: string): boolean => /^(?:when|if|while|where|the)\b/i.test(text);

interface Head {
  clauses: Clause[];
  /** `null` when the head names no system. */
  system: string | null;
  /** The keywords of the clauses that have no words. */
  empty: ClauseKeyword[];
  /** The first keyword as written, when it is not in capitals. */
  lowerStart: string | null;
}

/** A system is a short name: no comma, at most six words. */
const isSystemName = (name: string): boolean => name !== '' && !/[,;]/.test(name) && name.split(' ').length <= 6;

/**
 * Splits a head (what stands before SHALL) into its clauses and its system. Returns `null` when the head follows no EARS form:
 * it must be `THE <system>`, or clauses (WHEN, IF, WHILE, WHERE) and then `THE <system>` after a comma or THEN.
 */
function readHead(source: string): Head | null {
  // A parenthetical remark is not part of the trigger or of the system's name.
  const head = source.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const masked = maskSpans(head);
  const starts = [...masked.matchAll(CLAUSE_START)]
    .filter((m) => m.index === 0 || !MENTION.test(masked.slice(m.index + m[0].length)))
    .map((m) => ({ word: m[2]!, sep: m.index, end: m.index + m[0].length }));
  const none = { clauses: [], empty: [], lowerStart: null };

  if (starts.length === 0 || starts[0]!.sep !== 0) {
    if (/^(?:the)?$/i.test(head)) return { ...none, system: null };
    const bare = /^the\s+(.+)$/i.exec(head);
    const name = bare ? normalizeText(bare[1]!) : '';
    return isSystemName(name) ? { ...none, system: name } : null;
  }

  const clauses: Clause[] = [];
  const empty: ClauseKeyword[] = [];
  let system: string | null = null;
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i]!;
    const keyword = start.word.toUpperCase() as ClauseKeyword;
    let text = head.slice(start.end, starts[i + 1]?.sep ?? head.length);
    if (i === starts.length - 1) {
      // The last clause ends where `, THE <system>` or `THEN THE <system>` begins.
      const tail = maskSpans(text);
      const hit = /,\s*(?:then\s+)?the\s+([^,]+)$/i.exec(tail) ?? /\bthen\s+(?:the\s+)?([^,]+)$/i.exec(tail);
      if (hit) {
        const name = normalizeText(text.slice(hit.index + hit[0].length - hit[1]!.length));
        if (!isSystemName(name)) return null;
        system = name;
        text = text.slice(0, hit.index);
      } else if (tail.trim() === '' || /(?:,|\bthen|\bthe)\s*$/i.test(tail)) {
        text = text.replace(/(?:,\s*)?(?:\bthen\s*)?(?:\bthe\s*)?$/i, '');
      } else {
        return null;
      }
    }
    text = text.replace(/[,;\s]+$/, '').replace(/\s+then$/i, '').trim();
    if (text === '') empty.push(keyword);
    clauses.push({ keyword, text });
  }
  const lead = head.slice(0, starts[0]!.end);
  return { clauses, system, empty, lowerStart: lead === lead.toUpperCase() ? null : lead };
}

/** Reads a requirements file. Never throws, and gives the same result for the same text. */
export function readRequirements(source: string): Reading {
  const criteria: Criterion[] = [];
  const skipped: Skipped[] = [];
  const findings: Finding[] = [];
  const identified: { line: number; id: string | null; requirement: string; system: string }[] = [];

  for (const item of listItems(source)) {
    const { id, rest } = takeId(item.text);
    const masked = maskSpans(rest);
    if (!/\bshall\b/i.test(masked)) continue;
    if (!item.inAcceptance && !startsLikeSentence(rest)) continue;

    const words = [...masked.matchAll(/\bshall\b/gi)];
    const split = words[0]!;
    const head = rest.slice(0, split.index);
    const after = rest.slice(split.index + split[0].length);
    const negated = /^\s+not\b/i.test(maskSpans(after));
    const response = after.replace(/^\s+not\b/i, '').replace(/\s*\.\s*$/, '').trim();

    const read = readHead(head);
    if (!read) {
      skipped.push({ line: item.line, id, requirement: item.requirement, text: rest });
      identified.push({ line: item.line, id, requirement: item.requirement, system: '' });
      continue;
    }
    const add = (kind: Finding['kind'], sentence: string): void => {
      findings.push({ kind, severity: 'warning', line: item.line, system: read.system ?? '', requirement: item.requirement, sentence });
    };

    const lower = [...(read.lowerStart ? [read.lowerStart] : []), ...words.filter((w) => w[0] !== 'SHALL').map((w) => w[0])];
    if (lower.length > 0) {
      const once = [...new Set(lower)];
      const how = once.every((w) => w === w.toLowerCase()) ? 'in lower case' : 'without capitals';
      add('lowercase-keyword', `Line ${item.line} writes ${once.map((w) => `"${w}"`).join(' and ')} ${how}: EARS keywords are written in capitals (${once.map((w) => w.toUpperCase()).join(', ')}).`);
    }
    if (read.system === null) add('missing-system', `Line ${item.line} names no system: write THE <system> before SHALL.`);
    for (const keyword of read.empty) {
      add('empty-trigger', `Line ${item.line} has an empty ${keyword} clause: say what has to be true before the system acts.`);
    }
    for (const clause of read.clauses) {
      if (clause.text !== '' && VAGUE.has(normalizeText(clause.text))) {
        add('vague-trigger', `Line ${item.line} says ${clause.keyword} ${clause.text}: a trigger that is always true is no trigger, so write the criterion without the clause.`);
      }
    }
    if (read.system !== null) {
      criteria.push({ line: item.line, id, requirement: item.requirement, system: read.system, clauses: read.clauses.filter((c) => c.text !== ''), negated, response, text: rest });
    }
    identified.push({ line: item.line, id, requirement: item.requirement, system: read.system ?? '' });
  }

  // Ids: a criterion with none, among siblings that have them.
  const byRequirement = new Map<string, typeof identified>();
  for (const entry of identified) byRequirement.set(entry.requirement, [...(byRequirement.get(entry.requirement) ?? []), entry]);
  for (const entries of byRequirement.values()) {
    if (!entries.some((e) => e.id !== null)) continue;
    entries.forEach((entry, i) => {
      if (entry.id !== null) return;
      const above = entries.slice(0, i).reverse().find((e) => e.id !== null);
      const below = entries.slice(i + 1).find((e) => e.id !== null);
      const near = [above ? `${above.id} above` : '', below ? `${below.id} below` : ''].filter(Boolean).join(', ');
      findings.push({
        kind: 'missing-id',
        severity: 'warning',
        line: entry.line,
        system: entry.system,
        requirement: entry.requirement,
        sentence: `Line ${entry.line} has no id, and its neighbours do (${near}): give it one so that a test can name it.`,
      });
    });
  }

  return { criteria, skipped, findings };
}

