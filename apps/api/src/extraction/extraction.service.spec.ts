import { describe, expect, it } from 'vitest';
import {
  buildPdf,
  EUROPEAN_LANGUAGES_PAGE,
  FRENCH_PAGE,
  GERMAN_CONTRACT,
  UNICODE_FONT,
} from '../../test/pdf-factory.js';
import { loadConfig } from '../config.js';
import { ExtractionError } from './extraction.errors.js';
import { ExtractionService, warningsFor } from './extraction.service.js';

const service = new ExtractionService({ ...loadConfig({}), maxPages: 5 });

async function expectExtractionError(file: Buffer, code: ExtractionError['code']): Promise<void> {
  const error = await service.extract(file).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ExtractionError);
  expect((error as ExtractionError).code).toBe(code);
}

describe('ExtractionService', () => {
  it('extracts text page by page, keeping line breaks and German characters', async () => {
    const result = await service.extract(await buildPdf(GERMAN_CONTRACT));

    expect(result.pageCount).toBe(2);
    expect(result.pages.map(({ page }) => page)).toEqual([1, 2]);
    expect(result.pages[0].text).toContain(
      'Dienstleistungsvertrag\nzwischen der Muster GmbH, Hauptstraße 1, 10115 Berlin',
    );
    expect(result.pages[0].text).toContain('– nachfolgend „Auftraggeber“ –');
    expect(result.pages[0].text).toContain('beträgt 1.250,00 € zzgl. Umsatzsteuer.');
    expect(result.pages[1].text).toMatch(/^§ 3 Laufzeit und Kündigung\n/);
    expect(result.characterCount).toBe(result.pages[0].text.length + result.pages[1].text.length);
    expect(result.warnings).toEqual([]);
  });

  it('extracts accented characters in other European languages', async () => {
    const result = await service.extract(await buildPdf([FRENCH_PAGE]));
    expect(result.pages[0].text).toContain('Le préavis de résiliation est de trois mois.');
  });

  it('extracts Central and Eastern European, Greek and Cyrillic text from embedded fonts', async () => {
    const pdf = await buildPdf([EUROPEAN_LANGUAGES_PAGE], { font: UNICODE_FONT });
    const result = await service.extract(pdf);
    expect(result.pages[0].text).toBe(EUROPEAN_LANGUAGES_PAGE.join('\n'));
  });

  it('warns about pages without a text layer instead of silently returning nothing', async () => {
    const result = await service.extract(await buildPdf([GERMAN_CONTRACT[0], null]));

    expect(result.pages[1]).toEqual({ page: 2, text: '' });
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: 'PAGES_WITHOUT_TEXT', pages: [2] }),
    ]);
  });

  it('flags a document with no text at all as probably scanned', async () => {
    const result = await service.extract(await buildPdf([null, null]));

    expect(result.characterCount).toBe(0);
    expect(result.warnings).toEqual([expect.objectContaining({ code: 'NO_TEXT_LAYER' })]);
  });

  it('extracts text when only permissions are restricted (no password needed to open)', async () => {
    const pdf = await buildPdf([FRENCH_PAGE], {
      ownerPassword: 'owner',
      permissions: { copying: false },
    });
    const result = await service.extract(pdf);
    expect(result.pages[0].text).toContain('Contrat de prestation de services');
  });

  it('rejects password-protected PDFs', async () => {
    const pdf = await buildPdf([FRENCH_PAGE], { userPassword: 'secret', ownerPassword: 'owner' });
    await expectExtractionError(pdf, 'PDF_ENCRYPTED');
  });

  it('rejects damaged PDFs', async () => {
    const pdf = await buildPdf(GERMAN_CONTRACT);
    await expectExtractionError(pdf.subarray(0, pdf.length / 3), 'PDF_INVALID');
  });

  it('rejects files that are not PDFs, whatever their name or MIME type', async () => {
    await expectExtractionError(Buffer.from('Hello, I am a text file'), 'NOT_A_PDF');
  });

  it('rejects documents above the page limit', async () => {
    const pdf = await buildPdf(Array.from({ length: 6 }, (_, i) => [`Seite ${i + 1}`]));
    await expectExtractionError(pdf, 'TOO_MANY_PAGES');
  });
});

describe('warningsFor', () => {
  const page = (n: number, text: string) => ({ page: n, text });

  it('keeps the message short for long lists of empty pages', () => {
    const pages = [page(1, 'Text'), ...Array.from({ length: 14 }, (_, i) => page(i + 2, ''))];
    const [warning] = warningsFor(pages);
    expect(warning.message).toBe(
      'Pages 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 and 4 more have no extractable text; they may be scanned images.',
    );
  });

  it('uses the singular for one empty page', () => {
    expect(warningsFor([page(1, 'Text'), page(2, '')])[0].message).toMatch(/^Page 2 has no/);
  });
});
