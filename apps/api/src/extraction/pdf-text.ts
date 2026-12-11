import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api.js';

/**
 * Turns pdf.js text items into plain text.
 *
 * pdf.js returns loose text runs. `hasEOL` marks where a visual line ends, so
 * joining on it keeps the line structure of the page instead of one long string.
 * Marked-content items (tags for structure, no text) are skipped.
 */
export function textFromItems(items: ReadonlyArray<TextItem | TextMarkedContent>): string {
  let raw = '';
  for (const item of items) {
    if (!('str' in item)) continue;
    raw += item.str;
    if (item.hasEOL) raw += '\n';
  }
  return normalizeText(raw);
}

export function normalizeText(raw: string): string {
  return (
    raw
      .replace(/\r\n?/g, '\n')
      // Broken font encodings can yield control characters; keep only newlines and tabs.
      .replace(/\p{Cc}/gu, (char) => (char === '\n' || char === '\t' ? char : ''))
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/**
 * The spec wants `%PDF-` at byte 0, but readers tolerate (and real files contain)
 * a little junk before it, so look in the first KB like Acrobat does.
 * This, not the client-supplied MIME type, decides whether we try to parse.
 */
export function looksLikePdf(data: Buffer): boolean {
  return data.subarray(0, 1024).includes('%PDF-');
}
