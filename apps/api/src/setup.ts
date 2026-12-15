import type { NestApplicationOptions } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { requestLogging } from './common/request-logging.middleware.js';

/**
 * Options for creating the app, shared like {@link configureApp}. The API only takes
 * multipart uploads, which multer reads, so the JSON and form parsers (with their own
 * size limit and errors) stay off.
 */
export const APP_OPTIONS = { bodyParser: false } satisfies NestApplicationOptions;

/** Shared by main.ts and the e2e tests, so tests run against the same app setup as production. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  app.use(requestLogging);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
