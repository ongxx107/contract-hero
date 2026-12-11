import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { ExtractionController } from './extraction.controller.js';
import { ExtractionService } from './extraction.service.js';

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        // Uploads stay in memory and are never written to disk; the size limit
        // is what keeps that safe. Multer aborts the upload once it is exceeded.
        storage: memoryStorage(),
        limits: { fileSize: config.maxFileSizeBytes, files: 1 },
      }),
    }),
  ],
  controllers: [ExtractionController],
  providers: [ExtractionService],
})
export class ExtractionModule {}
