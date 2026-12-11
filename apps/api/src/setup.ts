import type { NestExpressApplication } from '@nestjs/platform-express';
import { requestLogging } from './common/request-logging.middleware.js';

/** Shared by main.ts and the e2e tests, so tests run against the same app setup as production. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  app.use(requestLogging);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
