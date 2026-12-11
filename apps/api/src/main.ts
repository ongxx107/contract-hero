import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { configureApp } from './setup.js';

const config = loadConfig();

const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);

await app.listen(config.port);
new Logger('Bootstrap').log(`Listening on http://localhost:${config.port}`);
