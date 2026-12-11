import { defineConfig } from 'vitest/config';

// Run tests via `NODE_ENV=test varlock run -- vitest`. Varlock resolves
// `.env.test` through the `@currentEnv` decorator in `.env.schema` and injects
// it into this process, so the global setup and workers inherit the values.

export default defineConfig({
  test: {
    // Tests live next to their module; shared helpers live in src/utils.
    include: ['src/**/*.test.ts'],
    globalSetup: ['./src/utils/test-setup.util.ts'],
    // Every test file shares one SQLite file, so files must not run in parallel.
    fileParallelism: false,
    // Keep module state per file. Nothing closes the shared connection between
    // files, so `--no-isolate` works as well; this is a hygiene choice.
    isolate: true,
  },
});
