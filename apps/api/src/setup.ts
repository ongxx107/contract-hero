import type { NestExpressApplication } from '@nestjs/platform-express';

/** Shared by main.ts and the e2e tests, so tests run against the same app setup as production. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
