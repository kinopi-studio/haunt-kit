/** Words that carry no meaning when two phrases are compared. */
const ARTICLES = new Set(['the', 'a', 'an']);

/**
 * Lower case, with markup, quotes and punctuation removed, the articles `the`, `a` and `an` dropped and the spaces collapsed.
 * Two phrases that read the same to a person compare equal after this.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_"\u201C\u201D]/g, '')
    .replace(/[,;:!?()[\]]/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^[.']+|[.']+$/g, ''))
    .filter((word) => word !== '' && !ARTICLES.has(word))
    .join(' ');
}

const SPAN = /`[^`]*`|"[^"]*"|\u201C[^\u201D]*\u201D/g;

/** The text with every code span and quotation overwritten by `x`, so that a search for words does not look inside them. Same length. */
export function maskSpans(text: string): string {
  return text.replace(SPAN, (span) => 'x'.repeat(span.length));
}
