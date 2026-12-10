import { HTTPException } from 'hono/http-exception'
import { eq } from 'drizzle-orm'

import { db } from '../../db/connection.ts'
import { users } from '../../db/schema.ts'
import { createHash } from '../../utils/hash.util.ts'
import { normalizeEmail } from '../../utils/email.util.ts'
import type { User, UserRole, UserUpdate } from './user.entity.ts'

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
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1)

    return result[0]
  }

  static async getAllUsers(): Promise<User[]> {
    return await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
      })
      .from(users)
  }

  static async getUserById(id: string): Promise<User> {
    const user = await this.findPublicById(id)

    if (!user) {
      throw new HTTPException(404, { message: `User with id ${id} is not found` })
    }

    return user
  }

  static async createUser(input: {
    username: string
    email: string
    passwordHash: string
    role?: UserRole
  }): Promise<User> {
    const result = await db
      .insert(users)
      .values({
        username: input.username,
        email: normalizeEmail(input.email),
        password: input.passwordHash,
        role: input.role ?? 'user',
      })
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
      })

    return result[0]
  }

  static async updateUser(id: string, input: UserUpdate): Promise<User> {
    // `db.update().set({})` throws "No values to set", which would surface as a
    // 500. Reject an empty payload explicitly instead.
    if (Object.keys(input).length === 0) {
      throw new HTTPException(400, { message: 'No fields to update' })
    }

    const values: Partial<typeof users.$inferInsert> = {}

    if (input.username !== undefined) values.username = input.username
    if (input.email !== undefined) values.email = normalizeEmail(input.email)
    if (input.role !== undefined) values.role = input.role
    if (input.password !== undefined) values.password = await createHash(input.password)

    const result = await db
      .update(users)
      .set(values)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
      })

    if (result.length === 0) {
      throw new HTTPException(404, { message: `User with id ${id} is not found` })
    }

    return result[0]
  }

  static async deleteUser(id: string): Promise<User> {
    const result = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
      })

    if (result.length === 0) {
      throw new HTTPException(404, { message: `User with id ${id} is not found` })
    }

    return result[0]
  }
}

export { UserService }
