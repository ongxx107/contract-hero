// Mirrors apps/api/src/extraction/extraction.types.ts. Two small apps don't need
// a shared package yet; with a third consumer this would move to one.

export interface PageText {
  page: number;
  text: string;
}

export type ExtractionWarning =
  | { code: 'NO_TEXT_LAYER'; message: string }
  | { code: 'PAGES_WITHOUT_TEXT'; pages: number[]; message: string };

export interface ExtractionResult {
  pageCount: number;
  characterCount: number;
  pages: PageText[];
  warnings: ExtractionWarning[];
}

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
}
