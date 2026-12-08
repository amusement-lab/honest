import 'dotenv/config'

import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'

import { client, db } from './index.ts'
import { users } from './schema.ts'
import { createHash } from '../utils/hash.util.ts'
import { normalizeEmail } from '../utils/email.util.ts'

const DEFAULT_ADMIN_EMAIL = 'admin@example.com'
const DEFAULT_ADMIN_USERNAME = 'admin'
const MIN_PASSWORD_LENGTH = 8

function generatePassword(): string {
  // 18 random bytes -> 24 URL-safe characters.
  return randomBytes(18).toString('base64url')
}

async function seedAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL)
  const username = process.env.ADMIN_USERNAME?.trim() || DEFAULT_ADMIN_USERNAME
  const providedPassword = process.env.ADMIN_PASSWORD
  const generatedPassword = providedPassword ? undefined : generatePassword()
  const password = providedPassword ?? generatedPassword!

  if (!email.includes('@')) {
    throw new Error(`Invalid ADMIN_EMAIL: ${email}`)
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`)
  }

  const [existing] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (existing) {
    if (existing.role !== 'admin') {
      await db.update(users).set({ role: 'admin' }).where(eq(users.id, existing.id))
      console.log(`Promoted existing user ${email} to admin.`)
    } else {
      console.log(`Admin ${email} already exists; nothing to do.`)
    }
    return
  }

  await db.insert(users).values({
    username,
    email,
    password: await createHash(password),
    role: 'admin',
  })

  console.log(`Created admin ${email} (username: ${username}).`)

  if (generatedPassword) {
    console.log(`Generated password (store it now, it is not saved anywhere else): ${generatedPassword}`)
  }
}

seedAdmin()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => {
    client.close()
  })
