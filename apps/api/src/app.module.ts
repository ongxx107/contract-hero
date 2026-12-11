import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { AppConfigModule } from './config.js';
import { ExtractionModule } from './extraction/extraction.module.js';
import { HealthController } from './health.controller.js';

// In production the API also serves the built web app, so there is one process,
// one port and no CORS. In development Vite serves the web app and proxies /api.
const WEB_DIST = join(import.meta.dirname, '..', '..', 'web', 'dist');
const webAppIsBuilt = existsSync(join(WEB_DIST, 'index.html'));

@Module({
  imports: [
    AppConfigModule,
    ExtractionModule,
    ...(webAppIsBuilt
      ? [ServeStaticModule.forRoot({ rootPath: WEB_DIST, exclude: ['/api/{*path}'] })]
      : []),
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
