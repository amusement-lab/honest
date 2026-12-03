import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { requireEnv } from '../utils/env.util.ts';
import * as schema from './schema.ts';

const databaseUrl = requireEnv('DATABASE_URL');

// Always resolve to an absolute path so the database does not depend on the
// directory the process happens to be started from.
const dbPath = path.resolve(databaseUrl);

// `db/data/` is gitignored, so it does not exist on a fresh clone or deploy.
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const client = new Database(dbPath);

client.pragma('journal_mode = WAL');
client.pragma('foreign_keys = ON');
client.pragma('busy_timeout = 5000');

export const db = drizzle(client, { schema });
