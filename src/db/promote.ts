import 'dotenv/config'

import { eq } from 'drizzle-orm'

import { client, db } from './index.ts'
import { users } from './schema.ts'
import { normalizeEmail } from '../utils/email.util.ts'

const email = process.argv[2]

if (!email) {
  console.error('Usage: pnpm db:promote <email>')
  process.exit(1)
}

const [promoted] = await db
  .update(users)
  .set({ role: 'admin' })
  .where(eq(users.email, normalizeEmail(email)))
  .returning({ id: users.id, email: users.email, role: users.role })

client.close()

if (!promoted) {
  console.error(`No user found with email ${email}`)
  process.exit(1)
}

console.log(`Promoted ${promoted.email} (${promoted.id}) to ${promoted.role}`)
