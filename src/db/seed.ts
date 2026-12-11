import 'varlock/auto-load'

import { client, db } from './connection.ts'
import { users } from './schema.ts'
import { createHash } from '../utils/hash.util.ts'

// Run once during initial setup. Change these before using this outside local development.
const ADMIN = {
  username: 'admin',
  email: 'admin@example.com',
  password: 'admin12345',
}

await db.insert(users).values({
  username: ADMIN.username,
  email: ADMIN.email,
  password: await createHash(ADMIN.password),
  role: 'admin',
})

client.close()

console.log(`Admin ready: ${ADMIN.email} / ${ADMIN.password}. Please change the password after first login.`)
