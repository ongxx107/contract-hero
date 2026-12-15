import { Global, Module } from '@nestjs/common';

export interface AppConfig {
  port: number;
  maxFileSizeBytes: number;
  maxPages: number;
  logFormat: 'json' | 'text';
}

/** DI token for {@link AppConfig}. */
export const APP_CONFIG = Symbol('APP_CONFIG');

const MB = 1024 * 1024;

/** Reads configuration from the environment once at startup and fails fast on bad values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: readPositiveInt(env, 'PORT', 3000),
    maxFileSizeBytes: readPositiveInt(env, 'MAX_FILE_SIZE_MB', 20) * MB,
    maxPages: readPositiveInt(env, 'MAX_PAGES', 500),
    logFormat: readLogFormat(env),
  };
}

function readPositiveInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function readLogFormat(env: NodeJS.ProcessEnv): AppConfig['logFormat'] {
  const raw = env.LOG_FORMAT;
  if (raw === undefined || raw === '') return env.NODE_ENV === 'production' ? 'json' : 'text';
  if (raw !== 'json' && raw !== 'text') {
    throw new Error(`LOG_FORMAT must be "json" or "text", got "${raw}"`);
  }
  return raw;
}

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadConfig() }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
