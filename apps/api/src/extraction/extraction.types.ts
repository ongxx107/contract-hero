export interface PageText {
  /** 1-based page number, as shown in a PDF viewer. */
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
