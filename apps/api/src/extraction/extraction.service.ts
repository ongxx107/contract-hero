import { Inject, Injectable } from '@nestjs/common';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { ExtractionError } from './extraction.errors.js';
import type { ExtractionResult, ExtractionWarning, PageText } from './extraction.types.js';
import { looksLikePdf, textFromItems } from './pdf-text.js';

@Injectable()
export class ExtractionService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async extract(file: Buffer): Promise<ExtractionResult> {
    if (!looksLikePdf(file)) {
      throw new ExtractionError('NOT_A_PDF', 'This file is not a PDF.');
    }

    const loadingTask = getDocument({
      // pdf.js wants a Uint8Array and may detach it, so give it a copy of the upload.
      data: new Uint8Array(file),
      // We only read text: skip font loading and system font lookups.
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: VerbosityLevel.ERRORS,
    });

    try {
      const document = await loadingTask.promise.catch(rethrowAsExtractionError);

      if (document.numPages > this.config.maxPages) {
        throw new ExtractionError(
          'TOO_MANY_PAGES',
          `This PDF has ${document.numPages} pages; the limit is ${this.config.maxPages}.`,
        );
      }

      const pages: PageText[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber).catch(rethrowAsExtractionError);
        const content = await page.getTextContent().catch(rethrowAsExtractionError);
        pages.push({ page: pageNumber, text: textFromItems(content.items) });
        page.cleanup();
      }

      return {
        pageCount: pages.length,
        characterCount: pages.reduce((sum, { text }) => sum + text.length, 0),
        pages,
        warnings: warningsFor(pages),
      };
    } finally {
      await loadingTask.destroy();
    }
  }
}

/** Maps the pdf.js exceptions we expect from bad input; anything else stays a 500. */
function rethrowAsExtractionError(error: unknown): never {
  const name = error instanceof Error ? error.name : undefined;
  if (name === 'PasswordException') {
    throw new ExtractionError(
      'PDF_ENCRYPTED',
      'This PDF is password-protected. Remove the password and upload it again.',
    );
  }
  if (
    name === 'InvalidPDFException' ||
    name === 'FormatError' ||
    name === 'UnknownErrorException'
  ) {
    throw new ExtractionError('PDF_INVALID', 'This PDF is damaged and could not be read.');
  }
  throw error;
}

/**
 * A page without any text almost always means a scanned image. We don't OCR
 * (yet), so say so instead of silently returning nothing.
 */
export function warningsFor(pages: PageText[]): ExtractionWarning[] {
  const emptyPages = pages.filter(({ text }) => text.length === 0).map(({ page }) => page);
  if (emptyPages.length === 0) return [];

  if (emptyPages.length === pages.length) {
    return [
      {
        code: 'NO_TEXT_LAYER',
        message:
          'This PDF contains no extractable text. It is probably a scanned document; ' +
          'reading text from images (OCR) is not supported yet.',
      },
    ];
  }

  const message =
    emptyPages.length === 1
      ? `Page ${emptyPages[0]} has no extractable text; it may be a scanned image.`
      : `Pages ${formatList(emptyPages)} have no extractable text; they may be scanned images.`;
  return [{ code: 'PAGES_WITHOUT_TEXT', pages: emptyPages, message }];
}

function formatList(numbers: number[], max = 10): string {
  const shown = numbers.slice(0, max).join(', ');
  return numbers.length > max ? `${shown} and ${numbers.length - max} more` : shown;
}
