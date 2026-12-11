import { HttpException, HttpStatus } from '@nestjs/common';

export type ExtractionErrorCode = 'NOT_A_PDF' | 'PDF_ENCRYPTED' | 'PDF_INVALID' | 'TOO_MANY_PAGES';

/** A PDF we deliberately refuse to process. Anything else that goes wrong is a bug (500). */
export class ExtractionError extends Error {
  readonly code: ExtractionErrorCode;

  constructor(code: ExtractionErrorCode, message: string) {
    super(message);
    this.name = 'ExtractionError';
    this.code = code;
  }
}

const STATUS_BY_CODE: Record<ExtractionErrorCode, HttpStatus> = {
  NOT_A_PDF: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  PDF_ENCRYPTED: HttpStatus.UNPROCESSABLE_ENTITY,
  PDF_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  TOO_MANY_PAGES: HttpStatus.UNPROCESSABLE_ENTITY,
};

export function toHttpException(error: ExtractionError): HttpException {
  return new HttpException(
    { code: error.code, message: error.message },
    STATUS_BY_CODE[error.code],
  );
}
