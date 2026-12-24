import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: {
    // node:sqlite is a Node builtin (experimental in Node 22); never bundle it.
    external: ['node:sqlite'],
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    server: {
      deps: {
        external: ['node:sqlite'],
      },
    },
  },
});
