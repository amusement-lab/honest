import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

// Load the test environment before any test module (or global setup) imports
// the app. `config()` also populates `process.env`, which globalSetup reads.
const testEnv = config({ path: '.env.test' }).parsed ?? {};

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
    // Make the test environment explicit for the worker processes.
    env: testEnv,
  },
});
