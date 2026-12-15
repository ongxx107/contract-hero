import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { APP_OPTIONS, configureApp } from './setup.js';

const config = loadConfig();

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  ...APP_OPTIONS,
  // JSON lines in production (for CloudWatch & co.), readable output locally.
  logger: new ConsoleLogger({ json: config.logFormat === 'json' }),
});
configureApp(app);

await app.listen(config.port);
new Logger('Bootstrap').log(`Listening on http://localhost:${config.port}`);
