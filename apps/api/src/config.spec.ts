import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses the documented defaults', () => {
    expect(loadConfig({})).toEqual({
      port: 3000,
      maxFileSizeBytes: 20 * 1024 * 1024,
      maxPages: 500,
      logFormat: 'text',
    });
  });

  it('reads overrides from the environment', () => {
    const env = { PORT: '8080', MAX_FILE_SIZE_MB: '5', MAX_PAGES: '10', LOG_FORMAT: 'json' };
    expect(loadConfig(env)).toEqual({
      port: 8080,
      maxFileSizeBytes: 5 * 1024 * 1024,
      maxPages: 10,
      logFormat: 'json',
    });
  });

  it('treats empty variables as not set', () => {
    const env = { PORT: '', MAX_FILE_SIZE_MB: '', MAX_PAGES: '', LOG_FORMAT: '' };
    expect(loadConfig(env)).toEqual(loadConfig({}));
  });

  describe.each(['PORT', 'MAX_FILE_SIZE_MB', 'MAX_PAGES'])('%s', (name) => {
    it.each(['abc', '0', '-1', '1.5'])('rejects "%s"', (value) => {
      expect(() => loadConfig({ [name]: value })).toThrow(
        `${name} must be a positive integer, got "${value}"`,
      );
    });
  });

  describe('LOG_FORMAT', () => {
    it('defaults to json in production', () => {
      expect(loadConfig({ NODE_ENV: 'production' }).logFormat).toBe('json');
    });

    it('can be set to text in production', () => {
      expect(loadConfig({ NODE_ENV: 'production', LOG_FORMAT: 'text' }).logFormat).toBe('text');
    });

    it('rejects unknown formats', () => {
      expect(() => loadConfig({ LOG_FORMAT: 'bogus' })).toThrow(
        'LOG_FORMAT must be "json" or "text", got "bogus"',
      );
    });
  });
});
