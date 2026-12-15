import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config.js';

/** Every error response has this shape, so the web app (and any API client) can rely on it. */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
}

const CODE_BY_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const body = this.toBody(exception, http.getRequest<Request>());

    if (body.statusCode >= 500) {
      this.logger.error(
        { msg: 'Unhandled error', requestId: res.locals.requestId },
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, req: Request): ApiErrorBody {
    if (!(exception instanceof HttpException)) {
      // Never leak internals to the client; the stack trace goes to the logs.
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our side. Please try again.',
      };
    }

    const statusCode = exception.getStatus();
    const response = exception.getResponse();

    // Our own exceptions already carry a code and a user-facing message.
    if (isCodedResponse(response)) {
      return { statusCode, code: response.code, message: response.message };
    }

    // Raised by multer when the upload exceeds the limit.
    if (statusCode === HttpStatus.PAYLOAD_TOO_LARGE) {
      const limitMb = Math.round(this.config.maxFileSizeBytes / (1024 * 1024));
      return {
        statusCode,
        code: 'FILE_TOO_LARGE',
        message: `The file is larger than the ${limitMb} MB limit.`,
      };
    }

    // For an upload, raised by multer: a wrong field name, several files or a body that was cut off.
    // Its own messages ("Multipart: Unexpected end of form") mean nothing to a user.
    // Otherwise the request itself is broken, for example a URL that can't be decoded.
    if (statusCode === HttpStatus.BAD_REQUEST) {
      return {
        statusCode,
        code: 'BAD_REQUEST',
        message: req.is('multipart/form-data')
          ? 'The upload could not be read. Send one PDF in the "file" form field.'
          : 'The request could not be understood.',
      };
    }

    return {
      statusCode,
      code: CODE_BY_STATUS[statusCode] ?? 'HTTP_ERROR',
      message: exception.message,
    };
  }
}

function isCodedResponse(value: unknown): value is { code: string; message: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { code?: unknown }).code === 'string' &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}
