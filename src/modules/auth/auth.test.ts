import { eq } from 'drizzle-orm'
import { describe, it, expect, beforeEach } from 'vitest'

import { db } from '../../db/connection.ts'
import { users } from '../../db/schema.ts'
import { verifyHash } from '../../utils/hash.util.ts'
import {
  app,
  authHeaders,
  createTestUser,
  jsonRequest,
  rawRequest,
  readJson,
  resetDatabase,
} from '../../utils/test.util.ts'
import type { AuthResponse } from './auth.entity.ts'
import type { User } from '../user/user.entity.ts'

type ErrorBody = { message: string }

const credentials = {
  username: 'johndoe',
  email: 'john@example.com',
  password: 'secret123',
}

beforeEach(async () => {
  await resetDatabase()
})

describe('POST /auth/register', () => {
  it('should create a user, return 201, and sign a token', async () => {
    const res = await jsonRequest('POST', '/auth/register', credentials)
    const body = await readJson<AuthResponse>(res)

    expect(res.status).toBe(201)
    expect(body.token).toEqual(expect.any(String))
    expect(body.user).toMatchObject({ username: 'johndoe', email: 'john@example.com' })
    expect(body.user.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.user).not.toHaveProperty('password')
    expect(body.user.role).toBe('user')
  })

  it('should always assign the user role and ignore a client-supplied role', async () => {
    const res = await jsonRequest('POST', '/auth/register', {
      ...credentials,
      role: 'admin',
    })
    const body = await readJson<AuthResponse>(res)

    const [row] = await db.select().from(users).where(eq(users.id, body.user.id))

    expect(body.user.role).toBe('user')
    expect(row.role).toBe('user')
  })

  it('should store the password hashed and normalized email', async () => {
    const res = await jsonRequest('POST', '/auth/register', {
      ...credentials,
      email: ' John@Example.COM ',
    })
    const body = await readJson<AuthResponse>(res)

    const [row] = await db.select().from(users).where(eq(users.id, body.user.id))

    expect(body.user.email).toBe('john@example.com')
    expect(row.email).toBe('john@example.com')
    expect(row.password).not.toBe(credentials.password)
    await expect(verifyHash(credentials.password, row.password)).resolves.toBe(true)
  })

  it('should return 409 when the email is already registered (case-insensitive)', async () => {
    await jsonRequest('POST', '/auth/register', credentials)

    const res = await jsonRequest('POST', '/auth/register', {
      ...credentials,
      email: 'JOHN@example.com',
    })
    const body = await readJson<ErrorBody>(res)

    expect(res.status).toBe(409)
    expect(body.message).toContain('already exists')
  })

  it('should return 400 when the email is malformed', async () => {
    const res = await jsonRequest('POST', '/auth/register', {
      ...credentials,
      email: 'not-an-email',
    })

    expect(res.status).toBe(400)
  })

  it('should return 400 when the password is shorter than 8 characters', async () => {
    const res = await jsonRequest('POST', '/auth/register', {
      ...credentials,
      password: 'short',
    })

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('password')
  })

  it('should return 400 when a required field is missing', async () => {
    const res = await jsonRequest('POST', '/auth/register', {
      email: 'a@b.com',
      password: 'secret123',
    })

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('username')
  })

  it('should return 415 when the content type is not JSON', async () => {
    const res = await rawRequest('POST', '/auth/register', 'text/plain', 'not json')
    expect(res.status).toBe(415)
  })

  it('should return 400 when there is no body', async () => {
    const res = await app.request('/auth/register', { method: 'POST' })
    expect(res.status).toBe(400)
  })
})

describe('POST /auth/login', () => {
  beforeEach(async () => {
    await jsonRequest('POST', '/auth/register', credentials)
  })

  it('should return a token and the public user for valid credentials', async () => {
    const res = await jsonRequest('POST', '/auth/login', {
      email: credentials.email,
      password: credentials.password,
    })
    const body = await readJson<AuthResponse>(res)

    expect(res.status).toBe(200)
    expect(body.token).toEqual(expect.any(String))
    expect(body.user).toMatchObject({ username: 'johndoe', email: 'john@example.com', role: 'user' })
    expect(body.user).not.toHaveProperty('password')
  })

  it('should normalize the email before looking the user up', async () => {
    const res = await jsonRequest('POST', '/auth/login', {
      email: ' JOHN@EXAMPLE.COM ',
      password: credentials.password,
    })

    expect(res.status).toBe(200)
  })

  it('should return 401 for a wrong password', async () => {
    const res = await jsonRequest('POST', '/auth/login', {
      email: credentials.email,
      password: 'wrong-password',
    })

    expect(res.status).toBe(401)
    expect((await readJson<ErrorBody>(res)).message).toBe('Invalid email or password')
  })

  it('should return 401 for an unknown email', async () => {
    const res = await jsonRequest('POST', '/auth/login', {
      email: 'nobody@example.com',
      password: credentials.password,
    })

    expect(res.status).toBe(401)
    expect((await readJson<ErrorBody>(res)).message).toBe('Invalid email or password')
  })
})

describe('GET /auth/me', () => {
  it('should return the authenticated user', async () => {
    const { token, body: registered } = await createTestUser()

    const res = await jsonRequest('GET', '/auth/me', undefined, authHeaders(token))
    const body = await readJson<User>(res)

    expect(res.status).toBe(200)
    expect(body).toEqual(registered.user)
    expect(body).not.toHaveProperty('password')
  })

  it('should return 401 without a token', async () => {
    const res = await jsonRequest('GET', '/auth/me')
    expect(res.status).toBe(401)
  })

  it('should return 401 for a malformed token', async () => {
    const res = await jsonRequest('GET', '/auth/me', undefined, {
      Authorization: 'Bearer not-a-token',
    })
    expect(res.status).toBe(401)
  })
})
