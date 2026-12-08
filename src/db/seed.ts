import 'dotenv/config'

import { client, db } from './index.ts'
import { users } from './schema.ts'
import { createHash } from '../utils/hash.util.ts'

// Local development credentials. Change these before seeding anything real.
const ADMIN = {
  username: 'admin',
  email: 'admin@example.com',
  password: 'admin12345',
}

await db
  .insert(users)
  .values({
    username: ADMIN.username,
    email: ADMIN.email,
    password: await createHash(ADMIN.password),
    role: 'admin',
  })
  .onConflictDoUpdate({
    target: users.email,
    set: { role: 'admin' },
  })

client.close()

console.log(`Admin ready: ${ADMIN.email} / ${ADMIN.password}`)
