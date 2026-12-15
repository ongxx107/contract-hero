# PDF Text Extractor

> **As a** customer **I want** to be able to get the text content of a PDF **so that** I don't have to copy it by myself.

Upload a PDF in the browser and get its text back page by page, with one click to copy it all or download it as a `.txt` file.

- **Web:** React 19 + Vite 8 (`apps/web`)
- **API:** NestJS 12 + pdf.js (`apps/api`)
- **Quality:** Vitest in both apps, oxlint, Prettier, GitHub Actions, Docker

## Run it

Requires Node 24 (see `.nvmrc`; 22.18+ also works).

```bash
npm install
npm run dev            # web on http://localhost:5173 (proxies /api to the API on :3000)
```

Production build: one process that serves both the API and the web app.

```bash
npm run build && npm start                       # http://localhost:3000
# or
docker build -t pdf-text-extractor . && docker run -p 3000:3000 pdf-text-extractor
```

**Try it** with the files in [`samples/`](samples). Each one covers one case: a German contract, a contract with a scanned page, a scan-only PDF, a password-protected PDF, a damaged PDF and a text file named `.pdf`. They are generated, and `npm run samples` recreates them.

`npm run ci` runs the same checks as GitHub Actions: format, lint, typecheck, tests and build.

## API

### `POST /api/extract`

`multipart/form-data` with the PDF in the field `file`.

```json
{
  "pageCount": 3,
  "characterCount": 713,
  "pages": [
    { "page": 1, "text": "Dienstleistungsvertrag\nzwischen der Muster GmbH, …" },
    { "page": 2, "text": "§ 3 Laufzeit und Kündigung\n…" },
    { "page": 3, "text": "" }
  ],
  "warnings": [
    {
      "code": "PAGES_WITHOUT_TEXT",
      "pages": [3],
      "message": "Page 3 has no extractable text; it may be a scanned image."
    }
  ]
}
```

Warnings come back with a `200`, because the file was read fine:

- `NO_TEXT_LAYER`: there is no text anywhere in the file, so it is probably a scan.
- `PAGES_WITHOUT_TEXT`: some pages have no text.

Every error has the same shape, `{ "statusCode", "code", "message" }`. The `message` is written so it can be shown to the user as is.

| Status | `code`           | When                                                                  |
| ------ | ---------------- | --------------------------------------------------------------------- |
| 400    | `FILE_MISSING`   | No file in the upload                                                 |
| 400    | `BAD_REQUEST`    | Wrong field name, more than one file, a cut-off upload or a bad URL   |
| 404    | `NOT_FOUND`      | No such API route                                                     |
| 413    | `FILE_TOO_LARGE` | Larger than `MAX_FILE_SIZE_MB`                                        |
| 415    | `NOT_A_PDF`      | The bytes are not a PDF, whatever the file name or MIME type says     |
| 422    | `PDF_ENCRYPTED`  | A password is needed to open it                                       |
| 422    | `PDF_INVALID`    | The file is damaged                                                   |
| 422    | `TOO_MANY_PAGES` | More pages than `MAX_PAGES`                                           |
| 500    | `INTERNAL_ERROR` | A bug. The client gets a generic message; the details go to the logs. |

### `GET /api/health`

Returns `{ "status": "ok" }`, for the load balancer and the Docker `HEALTHCHECK`.

### Configuration

All settings are environment variables. Invalid values stop the app at startup.

| Variable           | Default | Notes                                                 |
| ------------------ | ------- | ----------------------------------------------------- |
| `PORT`             | `3000`  |                                                       |
| `MAX_FILE_SIZE_MB` | `20`    | Multer stops reading the upload once this is exceeded |
| `MAX_PAGES`        | `500`   |                                                       |
| `LOG_FORMAT`       | `text`  | `json` is the default when `NODE_ENV=production`      |

## How it works

```
Browser                          API (NestJS)
───────                          ────────────
drop / choose PDF
  │  POST /api/extract (multipart)
  └────────────────────────────▶ multer: memory only, size limit
                                 check %PDF- signature
                                 pdf.js: text items per page
                                 join on end-of-line markers, normalise whitespace
                                 warn about pages without text
  ◀──────────────────────────── JSON: pages + warnings
show pages · copy · download .txt
```

| Where                                                                                            | What                                                 |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| [`apps/api/src/extraction/extraction.service.ts`](apps/api/src/extraction/extraction.service.ts) | Loads the PDF with pdf.js, maps its errors, warnings |
| [`apps/api/src/extraction/pdf-text.ts`](apps/api/src/extraction/pdf-text.ts)                     | Text items → lines; the PDF signature check          |
| [`apps/api/src/common/`](apps/api/src/common)                                                    | Error format, request id + request logging           |
| [`apps/web/src/App.tsx`](apps/web/src/App.tsx)                                                   | Upload flow and states                               |
| [`apps/api/test/pdf-factory.ts`](apps/api/test/pdf-factory.ts)                                   | Builds the test PDFs in code                         |

## Decisions

- **Extraction runs on the server.** pdf.js could do this in the browser and the file would never leave the user's machine. I put it on the server anyway: that is where the rest of a real pipeline (OCR, LLM extraction, storage) has to live, results don't depend on the user's browser, and integrations can call the same API.
- **Nothing is stored.** The upload exists in memory only while the request runs: no disk, no database. Logs carry metadata only (size, page count, duration, request id). They don't carry the file name either, because a name like `Kündigung_Erika_Mustermann.pdf` is personal data. A test checks this.
- **Output is per page.** Copying the whole text is one click, and keeping page boundaries is the first step towards linking every extracted value back to where it came from.
- **Scans are detected, not OCR'd.** A page without a text layer returns a warning instead of an empty result that looks like a bug. OCR is the first item under next steps.
- **The file type is decided by its bytes.** Only the `%PDF-` signature counts (searched in the first KB, as PDF readers do). The browser's MIME type and the file extension are only used for instant feedback in the UI.
- **pdf.js** is Mozilla's PDF parser: maintained, pure JavaScript and tolerant of the broken files that turn up in real life. Font loading is switched off because only text is needed. Its end-of-line markers keep the line structure instead of returning one long string.
- **Permission flags are not enforced.** A PDF that opens without a password but says "copying not allowed" is still extracted, as most PDF tools do. Whether a contract platform should respect that flag is a product and legal question; respecting it would be a small change.
- **There is no authentication.** It isn't part of the story. In the product this endpoint would sit behind the existing session (an httpOnly cookie rather than a token in browser storage) and be scoped to the customer.
- **There is one deployable.** In production the API also serves the built web app: one container, same origin, no CORS setup. In development, Vite proxies `/api`.

## Tests

- **API, unit:** text assembly and normalisation, the signature check and the warnings. These run against real PDFs generated in code with PDFKit: German and French text, Polish, Czech, Hungarian, Romanian, Greek and Bulgarian text in an embedded font, multiple pages, image-only pages, password-protected, permission-restricted and damaged files, and the page limit.
- **API, configuration:** defaults, overrides and invalid values.
- **API, end to end:** supertest against the full Nest app with the production setup. Covers the happy path, every error code, request ids, 500s that don't leak internals, and file names never reaching the logs.
- **Web:** Testing Library. Covers upload to pages, copy to clipboard (and the clipboard refusing), the `.txt` download, a second upload replacing one that is still loading, the server's error message being shown, the server being unreachable, and a dropped non-PDF being rejected without an upload.

There are no binary fixtures and no real contracts in the repo. CI also builds the Docker image, starts it, extracts a sample PDF through it and checks that it serves the web app.

## Observability

- **Logs:** one JSON line per request (request id, method, path, status, duration) and one per extraction (size, pages, characters, warning codes, duration). They are ready for CloudWatch Logs Insights or similar.
- **Request ids:** `X-Request-Id` is taken from the caller or generated, and returned with the response, so a user's error report can be matched to its log lines.
- **Unexpected errors** are logged with their stack trace. The client gets a generic message.

## Known limitations

- Text comes out in the order the PDF stores it. Multi-column layouts and tables can be interleaved, and headers and footers repeat on every page.
- Scanned pages come back empty (with a warning) because there is no OCR.
- A scanned page is only detected if it has no text at all. If software has added a line to the scan, such as a page number or a DocuSign ID, only that line is returned, without a warning.
- pdf.js runs on the API's main thread. A typical contract takes milliseconds, but a very large PDF would hold up other requests while it is parsed.
- Some East Asian PDFs need pdf.js's CMap files, which aren't configured here.
- The whole result is returned in one response. Very large documents would want async processing.

## Next steps

In the order I would do them:

1. **OCR fallback,** only for pages without text or with very little text over a large image: for example AWS Textract in `eu-central-1` (data stays in the EU), or Tesseract with German, English and French models. Return a confidence score so the UI can flag uncertain text.
2. **Async processing** for large files: upload straight to S3 (presigned URL, EU region, encrypted), queue a job (SQS) and extract in a separate worker. This keeps the API responsive and makes retries possible.
3. **Positions, not just pages:** keep pdf.js's coordinates for each text run, so an extracted value can be highlighted in the original document.
4. **Persistence,** once there is a use case for it: Postgres with tenant isolation, a retention and deletion policy agreed with legal, and an audit log.
5. **Search and AI:** split the text into chunks with page and offset, store embeddings in pgvector (the existing Postgres, no new datastore), and have answers cite the page and passage.
6. **Layout:** detect tables and columns.
