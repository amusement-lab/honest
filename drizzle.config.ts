import 'varlock/auto-load';
import { defineConfig } from 'drizzle-kit';

import { getEnv } from './src/env.ts';

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'sqlite',
  dbCredentials: {
    url: getEnv().DATABASE_URL,
  },
});
