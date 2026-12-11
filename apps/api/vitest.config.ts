import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    // pdf.js runs on the main thread in Node; give slow CI machines some slack.
    testTimeout: 15_000,
  },
});
