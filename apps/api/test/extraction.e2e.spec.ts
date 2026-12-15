import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { APP_CONFIG, type AppConfig } from '../src/config.js';
import { ExtractionService } from '../src/extraction/extraction.service.js';
import { APP_OPTIONS, configureApp } from '../src/setup.js';
import { buildPdf, GERMAN_CONTRACT } from './pdf-factory.js';

/** Collects log output so tests can assert on it (and the test run stays quiet). */
class CapturingLogger implements LoggerService {
  readonly entries: string[] = [];
  private capture = (...args: unknown[]) => void this.entries.push(JSON.stringify(args));
  log = this.capture;
  error = this.capture;
  warn = this.capture;
  debug = this.capture;
  verbose = this.capture;
}

const config: AppConfig = {
  port: 0,
  maxFileSizeBytes: 1024 * 1024,
  maxPages: 50,
  logFormat: 'text',
};

describe('POST /api/extract', () => {
  let app: NestExpressApplication;
  let logger: CapturingLogger;
  let contractPdf: Buffer;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(config)
      .compile();

    logger = new CapturingLogger();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>({ ...APP_OPTIONS, logger }),
    );
    await app.init();

    contractPdf = await buildPdf(GERMAN_CONTRACT);
  });

  afterAll(() => app.close());
  afterEach(() => vi.restoreAllMocks());

  const upload = (data: Buffer, filename = 'contract.pdf', contentType = 'application/pdf') =>
    request(app.getHttpServer())
      .post('/api/extract')
      .attach('file', data, { filename, contentType });

  it('returns the text of each page', async () => {
    const res = await upload(contractPdf).expect(200);

    expect(res.body).toMatchObject({
      pageCount: 2,
      pages: [
        { page: 1, text: expect.stringContaining('Hauptstraße 1, 10115 Berlin') },
        { page: 2, text: expect.stringContaining('§ 3 Laufzeit und Kündigung') },
      ],
      warnings: [],
    });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps a caller-supplied request id for tracing', async () => {
    const res = await upload(contractPdf).set('X-Request-Id', 'support-ticket-42').expect(200);
    expect(res.headers['x-request-id']).toBe('support-ticket-42');
  });

  it('logs metadata but never the file name or content', async () => {
    logger.entries.length = 0;
    await upload(contractPdf, 'Kündigung_Erika_Mustermann.pdf').expect(200);

    const logs = logger.entries.join('\n');
    expect(logs).toContain('PDF extracted');
    expect(logs).not.toContain('Mustermann');
    expect(logs).not.toContain('Hauptstraße');
  });

  it('400s when no file is attached', async () => {
    const res = await request(app.getHttpServer()).post('/api/extract').expect(400);
    expect(res.body).toEqual({
      statusCode: 400,
      code: 'FILE_MISSING',
      message: 'Attach a PDF in the "file" form field.',
    });
  });

  describe('400s for a malformed upload', () => {
    const post = () => request(app.getHttpServer()).post('/api/extract');
    const cutOffBody = [
      '--boundary',
      'Content-Disposition: form-data; name="file"; filename="contract.pdf"',
      'Content-Type: application/pdf',
      '',
      '%PDF-1.7 and then the connection drops',
    ].join('\r\n');

    it.each([
      ['a wrong field name', () => post().attach('document', contractPdf, 'contract.pdf')],
      [
        'two files',
        () => post().attach('file', contractPdf, 'a.pdf').attach('file', contractPdf, 'b.pdf'),
      ],
      [
        'a body that is cut off',
        () => post().type('multipart/form-data; boundary=boundary').send(cutOffBody),
      ],
    ])('%s', async (_, send) => {
      const res = await send().expect(400);
      expect(res.body).toEqual({
        statusCode: 400,
        code: 'BAD_REQUEST',
        message: 'The upload could not be read. Send one PDF in the "file" form field.',
      });
    });
  });

  it('400s for a URL that cannot be decoded, without talking about uploads', async () => {
    const res = await request(app.getHttpServer()).get('/api/%E0%A4%A').expect(400);
    expect(res.body).toEqual({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'The request could not be understood.',
    });
  });

  it.each([
    ['broken JSON', 'application/json', '{bad'],
    ['a large JSON body', 'application/json', JSON.stringify('a'.repeat(300_000))],
    ['a large form body', 'application/x-www-form-urlencoded', 'a'.repeat(300_000)],
    ['an unknown charset', 'application/json; charset=foo', '{}'],
  ])('asks for a file when sent %s instead of an upload', async (_, contentType, body) => {
    const res = await request(app.getHttpServer())
      .post('/api/extract')
      .set('Content-Type', contentType)
      .send(body)
      .expect(400);
    expect(res.body.code).toBe('FILE_MISSING');
  });

  it('415s for a non-PDF, even when it claims to be one', async () => {
    const res = await upload(Buffer.from('not a pdf'), 'fake.pdf', 'application/pdf').expect(415);
    expect(res.body.code).toBe('NOT_A_PDF');
  });

  it('413s for files above the size limit', async () => {
    const tooBig = Buffer.concat([
      Buffer.from('%PDF-1.7\n'),
      Buffer.alloc(config.maxFileSizeBytes),
    ]);
    const res = await upload(tooBig).expect(413);
    expect(res.body).toEqual({
      statusCode: 413,
      code: 'FILE_TOO_LARGE',
      message: 'The file is larger than the 1 MB limit.',
    });
  });

  it('422s for password-protected PDFs', async () => {
    const encrypted = await buildPdf(GERMAN_CONTRACT, { userPassword: 'secret' });
    const res = await upload(encrypted).expect(422);
    expect(res.body.code).toBe('PDF_ENCRYPTED');
  });

  it('422s for damaged PDFs', async () => {
    const res = await upload(contractPdf.subarray(0, contractPdf.length / 3)).expect(422);
    expect(res.body.code).toBe('PDF_INVALID');
  });

  it('422s for PDFs above the page limit', async () => {
    const tooLong = await buildPdf(Array.from({ length: config.maxPages + 1 }, () => ['Seite']));
    const res = await upload(tooLong).expect(422);
    expect(res.body.code).toBe('TOO_MANY_PAGES');
  });

  it('500s without leaking internals when something unexpected breaks', async () => {
    vi.spyOn(ExtractionService.prototype, 'extract').mockRejectedValueOnce(
      new Error('db password is hunter2'),
    );

    const res = await upload(contractPdf).expect(500);

    expect(res.body).toEqual({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side. Please try again.',
    });
    expect(logger.entries.join('\n')).toContain('db password is hunter2');
  });

  it('uses the same error shape for unknown API routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/nope').expect(404);
    expect(res.body).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Cannot GET /api/nope',
    });
  });

  it('answers the health check', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' });
  });
});
