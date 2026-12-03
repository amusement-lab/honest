import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Native modules must stay external; bundling them breaks the build.
  deps: {
    neverBundle: ['better-sqlite3'],
  },
  // Keep deterministic output names for the `start` script.
  outExtensions: () => ({ js: '.js' }),
})
