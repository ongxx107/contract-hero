/**
 * Builds test PDFs in memory, so the repo needs no binary fixtures and never
 * contains a real contract. Also used by scripts/generate-samples.ts, which runs
 * under plain `node` (type stripping), so keep this file to erasable TS syntax.
 */
import { createRequire } from 'node:module';
import PdfKitDocument from 'pdfkit';

/**
 * A TrueType font with Latin Extended, Greek and Cyrillic glyphs. It ships with
 * pdf.js, so the repo needs no font file of its own.
 */
export const UNICODE_FONT = createRequire(import.meta.url).resolve(
  'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
);

/** One entry per page: lines of text, or `null` for a page with only a drawing (stands in for a scan). */
export type PageSpec = string[] | null;

export interface PdfOptions {
  userPassword?: string;
  ownerPassword?: string;
  permissions?: PDFKit.DocumentPermissions;
  /**
   * Path of a TrueType font to embed, as Word and LibreOffice exports do. Without
   * it, text uses PDF's built-in Helvetica, which only covers Western European characters.
   */
  font?: string;
}

export function buildPdf(pages: PageSpec[], options: PdfOptions = {}): Promise<Buffer> {
  const { font, ...documentOptions } = options;
  return new Promise((resolve, reject) => {
    const doc = new PdfKitDocument({ autoFirstPage: false, ...documentOptions });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    for (const lines of pages) {
      doc.addPage({ size: 'A4', margin: 56 });
      if (font) doc.font(font);
      if (lines === null) drawImageOnlyPage(doc);
      else for (const line of lines) doc.fontSize(11).text(line, { paragraphGap: 4 });
    }
    doc.end();
  });
}

/** Grey bars where text lines would be: looks like a page, but has no text layer. */
function drawImageOnlyPage(doc: PDFKit.PDFDocument): void {
  doc.fillColor('#9ca3af');
  for (let i = 0; i < 18; i++) {
    const width = 380 + ((i * 37) % 100);
    doc.rect(56, 72 + i * 22, width, 9).fill();
  }
  doc.fillColor('black');
}

export const GERMAN_CONTRACT: PageSpec[] = [
  [
    'Dienstleistungsvertrag',
    'zwischen der Muster GmbH, Hauptstraße 1, 10115 Berlin',
    '– nachfolgend „Auftraggeber“ –',
    'und der Beispiel AG, Königsallee 5, 40212 Düsseldorf',
    '– nachfolgend „Auftragnehmer“ –',
    '§ 1 Vertragsgegenstand',
    'Der Auftragnehmer übernimmt die Wartung der Software des Auftraggebers.',
    '§ 2 Vergütung',
    'Die monatliche Vergütung beträgt 1.250,00 € zzgl. Umsatzsteuer.',
  ],
  [
    '§ 3 Laufzeit und Kündigung',
    'Der Vertrag beginnt am 01.01.2027 und läuft zwölf Monate.',
    'Er verlängert sich jeweils um zwölf Monate, wenn er nicht mit einer Frist von drei Monaten zum Ende der Laufzeit gekündigt wird.',
    'Berlin, den 15.12.2026',
  ],
];

export const FRENCH_PAGE: PageSpec = [
  'Contrat de prestation de services',
  'Le préavis de résiliation est de trois mois.',
  'Fait à Lyon, le 15 décembre 2026.',
];

/** The same clause in other EU languages; needs {@link UNICODE_FONT}. */
export const EUROPEAN_LANGUAGES_PAGE: string[] = [
  'PL: Umowa o świadczenie usług, okres wypowiedzenia: trzy miesiące.',
  'CS: Smlouva o poskytování služeb, výpovědní lhůta: tři měsíce.',
  'HU: Szolgáltatási szerződés, felmondási idő: három hónap.',
  'RO: Contractul încetează și prin acordul părților.',
  'EL: Σύμβαση παροχής υπηρεσιών, προθεσμία καταγγελίας: τρεις μήνες.',
  'BG: Договор за предоставяне на услуги, срок на предизвестие: три месеца.',
];
