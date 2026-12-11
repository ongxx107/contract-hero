import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ExtractionError, toHttpException } from './extraction.errors.js';
import { ExtractionService } from './extraction.service.js';
import type { ExtractionResult } from './extraction.types.js';

@Controller('extract')
export class ExtractionController {
  constructor(private readonly extraction: ExtractionService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  async extract(@UploadedFile() file: Express.Multer.File | undefined): Promise<ExtractionResult> {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_MISSING',
        message: 'Attach a PDF in the "file" form field.',
      });
    }

    try {
      return await this.extraction.extract(file.buffer);
    } catch (error) {
      if (error instanceof ExtractionError) throw toHttpException(error);
      throw error;
    }
  }
}
