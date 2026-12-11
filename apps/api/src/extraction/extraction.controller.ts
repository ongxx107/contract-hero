import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ExtractionError, toHttpException } from './extraction.errors.js';
import { ExtractionService } from './extraction.service.js';
import type { ExtractionResult } from './extraction.types.js';

@Controller('extract')
export class ExtractionController {
  private readonly logger = new Logger(ExtractionController.name);

  constructor(private readonly extraction: ExtractionService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  async extract(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ExtractionResult> {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_MISSING',
        message: 'Attach a PDF in the "file" form field.',
      });
    }

    // Log metadata only. File names and contents are customer data and stay out of logs.
    const started = performance.now();
    const logContext = { requestId: res.locals.requestId as string, sizeBytes: file.size };
    const durationMs = () => Math.round(performance.now() - started);

    try {
      const result = await this.extraction.extract(file.buffer);
      this.logger.log({
        msg: 'PDF extracted',
        ...logContext,
        pageCount: result.pageCount,
        characterCount: result.characterCount,
        warnings: result.warnings.map(({ code }) => code),
        durationMs: durationMs(),
      });
      return result;
    } catch (error) {
      if (error instanceof ExtractionError) {
        this.logger.warn({
          msg: 'PDF rejected',
          ...logContext,
          code: error.code,
          durationMs: durationMs(),
        });
        throw toHttpException(error);
      }
      throw error;
    }
  }
}
