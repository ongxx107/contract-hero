import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api.js';
import { describe, expect, it } from 'vitest';
import { looksLikePdf, normalizeText, textFromItems } from './pdf-text.js';

const item = (str: string, hasEOL = false): TextItem => ({
  str,
  hasEOL,
  dir: 'ltr',
  transform: [1, 0, 0, 1, 0, 0],
  width: 0,
  height: 0,
  fontName: 'f1',
});

const marked = (): TextMarkedContent => ({ type: 'beginMarkedContent', id: 'm1' });

describe('textFromItems', () => {
  it('breaks lines where pdf.js marks an end of line', () => {
    const items = [item('Dienstleistungs'), item('vertrag', true), item('§ 1 Gegenstand')];
    expect(textFromItems(items)).toBe('Dienstleistungsvertrag\n§ 1 Gegenstand');
  });

  it('skips marked-content items, which carry structure but no text', () => {
    expect(textFromItems([marked(), item('Text', true), marked()])).toBe('Text');
  });

  it('returns an empty string for a page without text', () => {
    expect(textFromItems([])).toBe('');
    expect(textFromItems([marked(), item('  ', true)])).toBe('');
  });
});

describe('normalizeText', () => {
  it('normalises line endings and trims trailing whitespace per line', () => {
    expect(normalizeText('a  \r\nb\t\rc')).toBe('a\nb\nc');
  });

  it('collapses runs of blank lines to one', () => {
    expect(normalizeText('a\n\n\n\n\nb')).toBe('a\n\nb');
  });

  it('drops control characters from broken font encodings but keeps tabs', () => {
    expect(normalizeText('Preis:\u0000\u0007\t100 €')).toBe('Preis:\t100 €');
  });
});

describe('looksLikePdf', () => {
  it('accepts the %PDF- signature at the start', () => {
    expect(looksLikePdf(Buffer.from('%PDF-1.7\n...'))).toBe(true);
  });

  it('accepts a signature after some leading junk, like PDF readers do', () => {
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(200, 0x20), Buffer.from('%PDF-1.4')]))).toBe(
      true,
    );
  });

  it('rejects files without the signature in the first KB', () => {
    expect(looksLikePdf(Buffer.from('Just some text'))).toBe(false);
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(2048, 0x20), Buffer.from('%PDF-1.4')]))).toBe(
      false,
    );
  });
});
