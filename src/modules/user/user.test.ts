import { eq } from 'drizzle-orm'
import { describe, it, expect, beforeEach } from 'vitest'

import { db } from '../../db/connection.ts'
import { users } from '../../db/schema.ts'
import { verifyHash } from '../../utils/hash.util.ts'
import {
  app,
  createTestAdmin,
  createTestUser,
  jsonRequest,
  loginTestUser,
  readJson,
  resetDatabase,
} from '../../utils/test.util.ts'
import type { User, Users } from './user.entity.ts'

type ErrorBody = { message: string }

const userPayload = {
  username: 'janedoe',
  email: 'jane@example.com',
  password: 'secret123',
}

beforeEach(async () => {
  await resetDatabase()
})

describe('user module authorization', () => {
  it('should return 401 without a token', async () => {
    const res = await jsonRequest('GET', '/user')
    expect(res.status).toBe(401)
  })

  it('should return 403 for a regular user', async () => {
    const { headers } = await createTestUser()

    const res = await jsonRequest('GET', '/user', undefined, headers)
    expect(res.status).toBe(403)
    expect((await readJson<ErrorBody>(res)).message).toBe('Forbidden')
  })

  it('should return 403 when a regular user tries to create a user', async () => {
    const { headers } = await createTestUser()

    const res = await jsonRequest('POST', '/user', userPayload, headers)
    expect(res.status).toBe(403)
  })

  it('should allow an admin to list users', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('GET', '/user', undefined, headers)
    const body = await readJson<Users>(res)

    expect(res.status).toBe(200)
    expect(body).toHaveLength(1)
    expect(body[0]).toMatchObject({ role: 'admin' })
    expect(body[0]).not.toHaveProperty('password')
  })

  it('should reject a deleted admin token immediately', async () => {
    const { headers, body } = await createTestAdmin()

    const deleted = await jsonRequest('DELETE', `/user/${body.user.id}`, undefined, headers)
    expect(deleted.status).toBe(200)

    const res = await jsonRequest('GET', '/user', undefined, headers)
    expect(res.status).toBe(401)
  })

  it('should use the current database role instead of the token role', async () => {
    const { headers, body } = await createTestAdmin()

    const demoted = await jsonRequest('PUT', `/user/${body.user.id}`, { role: 'user' }, headers)
    expect(demoted.status).toBe(200)

    const res = await jsonRequest('GET', '/user', undefined, headers)
    expect(res.status).toBe(403)
  })
})

describe('POST /user', () => {
  it('should create a regular user with a hashed password', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('POST', '/user', userPayload, headers)
    const body = await readJson<User>(res)

    expect(res.status).toBe(201)
    expect(body).toMatchObject({ username: 'janedoe', email: 'jane@example.com', role: 'user' })
    expect(body).not.toHaveProperty('password')

    const [row] = await db.select().from(users).where(eq(users.id, body.id))
    expect(row.password).not.toBe(userPayload.password)
    await expect(verifyHash(userPayload.password, row.password)).resolves.toBe(true)
  })

  it('should create an admin when the role is explicitly requested', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('POST', '/user', { ...userPayload, role: 'admin' }, headers)
    const body = await readJson<User>(res)

    expect(res.status).toBe(201)
    expect(body.role).toBe('admin')

    const { headers: newAdminHeaders } = await loginTestUser(body.email)
    const list = await jsonRequest('GET', '/user', undefined, newAdminHeaders)
    expect(list.status).toBe(200)
  })

  it('should return 409 for a duplicate email (case-insensitive)', async () => {
    const { headers } = await createTestAdmin()

    await jsonRequest('POST', '/user', userPayload, headers)
    const res = await jsonRequest('POST', '/user', {
      ...userPayload,
      email: ' JANE@EXAMPLE.COM ',
    }, headers)

    expect(res.status).toBe(409)
    expect((await readJson<ErrorBody>(res)).message).toContain('already exists')
  })

  it('should return 400 for a short password', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('POST', '/user', { ...userPayload, password: 'short' }, headers)
    expect(res.status).toBe(400)
  })

  it('should return 400 for a malformed email', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('POST', '/user', { ...userPayload, email: 'nope' }, headers)
    expect(res.status).toBe(400)
  })

  it('should return 400 when there is no body', async () => {
    const { headers } = await createTestAdmin()

    const res = await app.request('/user', { method: 'POST', headers })
    expect(res.status).toBe(400)
  })
})

describe('GET /user/{id}', () => {
  it('should return a user by id', async () => {
    const { headers } = await createTestAdmin()
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('GET', `/user/${created.id}`, undefined, headers)
    const body = await readJson<User>(res)

    expect(res.status).toBe(200)
    expect(body).toEqual(created)
  })

  it('should return 404 for an unknown user', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('GET', `/user/${crypto.randomUUID()}`, undefined, headers)
    expect(res.status).toBe(404)
  })

  it('should return 400 for a malformed id', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('GET', '/user/not-a-uuid', undefined, headers)
    expect(res.status).toBe(400)
  })
})

describe('PUT /user/{id}', () => {
  it('should update username, email, and role', async () => {
    const { headers } = await createTestAdmin()
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('PUT', `/user/${created.id}`, {
      username: 'janet',
      email: 'janet@example.com',
      role: 'admin',
    }, headers)
    const body = await readJson<User>(res)

    expect(res.status).toBe(200)
    expect(body).toMatchObject({ username: 'janet', email: 'janet@example.com', role: 'admin' })
  })

  it('should return 400 for an empty payload', async () => {
    const { headers } = await createTestAdmin()
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('PUT', `/user/${created.id}`, {}, headers)
    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toBe('No fields to update')
  })

  it('should return 409 when changing to an email that already exists', async () => {
    const { headers } = await createTestAdmin()
    await createTestUser({ email: 'taken@example.com' })
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('PUT', `/user/${created.id}`, {
      email: 'taken@example.com',
    }, headers)

    expect(res.status).toBe(409)
  })

  it('should return 404 for an unknown user', async () => {
    const { headers } = await createTestAdmin()

    const res = await jsonRequest('PUT', `/user/${crypto.randomUUID()}`, {
      username: 'ghost',
    }, headers)

    expect(res.status).toBe(404)
  })

  it('should rehash the password and invalidate the old one', async () => {
    const { headers } = await createTestAdmin()
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('PUT', `/user/${created.id}`, {
      password: 'new-secret-123',
    }, headers)
    expect(res.status).toBe(200)

    const [row] = await db.select().from(users).where(eq(users.id, created.id))
    expect(row.password).not.toBe('new-secret-123')
    await expect(verifyHash('new-secret-123', row.password)).resolves.toBe(true)

    const oldLogin = await loginTestUser(created.email, userPayload.password)
    expect(oldLogin.res.status).toBe(401)

    const newLogin = await loginTestUser(created.email, 'new-secret-123')
    expect(newLogin.res.status).toBe(200)
  })
})

describe('DELETE /user/{id}', () => {
  it('should delete a user and return 404 on a second delete', async () => {
    const { headers } = await createTestAdmin()
    const created = await readJson<User>(await jsonRequest('POST', '/user', userPayload, headers))

    const res = await jsonRequest('DELETE', `/user/${created.id}`, undefined, headers)
    expect(res.status).toBe(200)
    expect(await readJson<User>(res)).toEqual(created)

    const second = await jsonRequest('DELETE', `/user/${created.id}`, undefined, headers)
    expect(second.status).toBe(404)
  })

  it('should invalidate a deleted user token', async () => {
    const { headers, body } = await createTestAdmin()

    const res = await jsonRequest('DELETE', `/user/${body.user.id}`, undefined, headers)
    expect(res.status).toBe(200)

    const me = await jsonRequest('GET', '/auth/me', undefined, headers)
    expect(me.status).toBe(401)
  })
})
