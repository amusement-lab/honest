import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

import { requireEnv } from './src/utils/env.util.ts';

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'sqlite',
  dbCredentials: {
    url: requireEnv('DATABASE_URL'),
  },
});
