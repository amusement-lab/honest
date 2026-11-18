import { HTTPException } from 'hono/http-exception'
import { eq } from 'drizzle-orm'

import { db } from '../../db/index.ts'
import { users } from '../../db/schema.ts'
import { hashPassword } from '../../utils/hash.util.ts'
import type { User, UserCreate, UserUpdate } from './user.entity.ts'

class UserService {
  static async getAllUsers() {
    return db.select({
      id: users.id,
      username: users.username,
      email: users.email,
    }).from(users)
  }

  static async getUserById(id: string) {
    const result = await db.select({
      id: users.id,
      username: users.username,
      email: users.email,
    }).from(users).where(eq(users.id, id)).limit(1)

    if (result.length === 0) throw new HTTPException(
      404,
      { message: `User with id ${id} is not found` }
    )

    return result[0]
  }

  static async createUser(user: UserCreate) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, user.email)).limit(1)
    if (existing.length > 0) throw new HTTPException(
      400,
      { message: `User with email ${user.email} already exists` }
    )

    const hashedPassword = await hashPassword(user.password)

    try {
      const result = await db.insert(users).values({
        username: user.username,
        email: user.email,
        password: hashedPassword,
      }).returning({
        id: users.id,
        username: users.username,
        email: users.email,
      })

      return result[0]
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.message.includes('UNIQUE constraint failed')) ||
        (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'SQLITE_CONSTRAINT_UNIQUE')
      ) {
        throw new HTTPException(400, { message: `User with email ${user.email} already exists` })
      }
      throw err
    }
  }

  static async updateUser(id: string, updatedUser: UserUpdate) {
    // Checked before the existence lookup so an empty payload always yields 400,
    // even for an unknown id.
    if (Object.keys(updatedUser).length === 0) {
      throw new HTTPException(400, { message: 'No fields to update' })
    }

    const existing = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, id)).limit(1)
    if (existing.length === 0) throw new HTTPException(
      404,
      { message: `User with id ${id} is not found` }
    )

    if (updatedUser.email && updatedUser.email !== existing[0].email) {
      const duplicate = await db.select({ id: users.id }).from(users).where(eq(users.email, updatedUser.email)).limit(1)
      if (duplicate.length > 0) throw new HTTPException(
        400,
        { message: `User with email ${updatedUser.email} already exists` }
      )
    }

    const values: Partial<typeof users.$inferInsert> = {}
    if (updatedUser.username !== undefined) values.username = updatedUser.username
    if (updatedUser.email !== undefined) values.email = updatedUser.email
    if (updatedUser.password !== undefined) values.password = await hashPassword(updatedUser.password)

    try {
      const result = await db.update(users).set(values).where(eq(users.id, id)).returning({
        id: users.id,
        username: users.username,
        email: users.email,
      })

      return result[0]
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.message.includes('UNIQUE constraint failed')) ||
        (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'SQLITE_CONSTRAINT_UNIQUE')
      ) {
        throw new HTTPException(400, { message: `User with email ${updatedUser.email} already exists` })
      }
      throw err
    }
  }

  static async deleteUser(id: string) {
    const result = await db.delete(users).where(eq(users.id, id)).returning({
      id: users.id,
      username: users.username,
      email: users.email,
    })

    if (result.length === 0) throw new HTTPException(
      404,
      { message: `User with id ${id} is not found` }
    )

    return result[0]
  }
}

export { UserService }
