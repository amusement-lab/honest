import { HTTPException } from 'hono/http-exception'
import { eq } from 'drizzle-orm'

import { db } from '../../db/index.ts'
import { users } from '../../db/schema.ts'
import { normalizeEmail } from '../../utils/email.util.ts'
import type { User } from './user.entity.ts'

const publicColumns = {
  id: users.id,
  username: users.username,
  email: users.email,
}

function isUniqueViolation(err: unknown): boolean {
  return (
    (err instanceof Error && err.message.includes('UNIQUE constraint failed')) ||
    (typeof err === 'object' && err !== null && 'code' in err &&
      (err as { code: string }).code === 'SQLITE_CONSTRAINT_UNIQUE')
  )
}

class UserService {
  /** Internal lookup that includes the password hash for the login check. */
  static async findByEmail(email: string) {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizeEmail(email)))
      .limit(1)

    return result[0]
  }

  static async findPublicById(id: string): Promise<User | undefined> {
    const result = await db
      .select(publicColumns)
      .from(users)
      .where(eq(users.id, id))
      .limit(1)

    return result[0]
  }

  static async createUser(input: {
    username: string
    email: string
    passwordHash: string
  }): Promise<User> {
    const email = normalizeEmail(input.email)

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)

    if (existing.length > 0) {
      throw new HTTPException(409, { message: `User with email ${email} already exists` })
    }

    try {
      const result = await db
        .insert(users)
        .values({
          username: input.username,
          email,
          password: input.passwordHash,
        })
        .returning(publicColumns)

      return result[0]
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new HTTPException(409, { message: `User with email ${email} already exists` })
      }
      throw err
    }
  }
}

export { UserService }
