import { eq } from 'drizzle-orm'
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'

import { db } from '../../db/connection.ts'
import { notes, users } from '../../db/schema.ts'
import {
  app,
  createTestAdmin,
  createTestUser,
  jsonRequest,
  rawRequest,
  readJson,
  resetDatabase,
} from '../../utils/test.util.ts'
import type { Note } from './note.entity.ts'

const MISSING_ID = '550e8400-e29b-41d4-a716-446655440000'

/** The `{ message }` envelope produced by `app.onError`. */
type ErrorBody = { message: string }

let currentUser: Awaited<ReturnType<typeof createTestUser>>

/**
 * Hashing a password costs ~75 ms (600k PBKDF2 iterations). Register a single
 * user once and reuse its row and token for every test instead of paying that
 * cost in `beforeEach`.
 */
let seededUser: Awaited<ReturnType<typeof createTestUser>>
let seededUserRow: typeof users.$inferSelect

function notePayload(overrides: Record<string, unknown> = {}) {
  return {
    date: '2024-01-01',
    vendor: 'Test Vendor',
    name: 'Test Note',
    amount: 10,
    unit: 'pcs',
    price: 1000,
    category: 'Test',
    ...overrides,
  }
}

function request(method: string, path: string, body?: unknown) {
  return jsonRequest(method, path, body, currentUser.headers)
}

async function createNote(overrides: Record<string, unknown> = {}, headers = currentUser.headers) {
  const res = await jsonRequest('POST', '/note', notePayload(overrides), headers)
  return { res, body: await readJson<Note>(res) }
}

beforeAll(async () => {
  await resetDatabase()
  seededUser = await createTestUser()
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.id, seededUser.body.user.id))
  seededUserRow = row
})

beforeEach(async () => {
  // `resetDatabase()` clears the users table too, so restore the same seeded
  // row (id, password hash) rather than registering a new user.
  await resetDatabase()
  await db.insert(users).values(seededUserRow)
  currentUser = seededUser
})

describe('authentication', () => {
  it('should return 401 when listing notes without a token', async () => {
    const res = await jsonRequest('GET', '/note')
    expect(res.status).toBe(401)
  })

  it('should return 401 when creating a note without a token', async () => {
    const res = await jsonRequest('POST', '/note', notePayload())
    expect(res.status).toBe(401)
  })

  it('should return 401 for an invalid token', async () => {
    const res = await jsonRequest('GET', '/note', undefined, {
      Authorization: 'Bearer not-a-token',
    })
    expect(res.status).toBe(401)
  })

  it('should reject a deleted user token immediately', async () => {
    const admin = await createTestAdmin()
    const victim = await createTestUser({ email: 'victim@example.com' })

    const deleted = await jsonRequest(
      'DELETE',
      `/user/${victim.body.user.id}`,
      undefined,
      admin.headers,
    )
    expect(deleted.status).toBe(200)

    const res = await jsonRequest('GET', '/note', undefined, victim.headers)
    expect(res.status).toBe(401)
  })

  it('should only list notes owned by the authenticated user', async () => {
    await createNote()
    const other = await createTestUser({ email: 'other@example.com' })
    await createNote({ name: 'Other Note' }, other.headers)

    const res = await request('GET', '/note')
    const body = await readJson<Note[]>(res)

    expect(res.status).toBe(200)
    expect(body).toHaveLength(1)
    expect(body[0].name).toBe('Test Note')
    expect(body[0].userId).toBe(currentUser.body.user.id)
  })

  it('should not expose, update, or delete another user\'s note', async () => {
    const { body: owned } = await createNote()
    const other = await createTestUser({ email: 'other@example.com' })
    currentUser = other

    const get = await request('GET', `/note/${owned.id}`)
    const update = await request('PUT', `/note/${owned.id}`, { vendor: 'Hijacked' })
    const remove = await request('DELETE', `/note/${owned.id}`)

    expect(get.status).toBe(404)
    expect(update.status).toBe(404)
    expect(remove.status).toBe(404)

    const [row] = await db.select().from(notes).where(eq(notes.id, owned.id))
    expect(row.vendor).toBe('Test Vendor')
  })

  it('should ignore a client-supplied userId and use the token owner', async () => {
    const { body } = await createNote({ userId: MISSING_ID })

    expect(body.userId).toBe(currentUser.body.user.id)
  })
})

describe('POST /note', () => {
  it('should create a note with pending status', async () => {
    const { res, body } = await createNote()

    expect(res.status).toBe(201)
    expect(body).toMatchObject({
      vendor: 'Test Vendor',
      name: 'Test Note',
      status: 'pending',
    })
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.amount).toBe(10)
    expect(body.price).toBe(1000)
    expect(body.totalPrice).toBe(10_000)
  })

  it('should ignore a client-supplied status and force pending', async () => {
    const { body } = await createNote({ status: 'done' })
    expect(body.status).toBe('pending')
  })

  it('should ignore a client-supplied totalPrice and calculate it', async () => {
    const { body } = await createNote({ totalPrice: 1 })

    expect(body.totalPrice).toBe(10_000)

    const [row] = await db.select().from(notes).where(eq(notes.id, body.id))
    expect(row.totalPrice).toBe(10_000)
  })

  it('should return 400 when amount is not an integer', async () => {
    const { res } = await createNote({ amount: 1.5 })
    expect(res.status).toBe(400)
  })

  it('should return 400 when price is not an integer', async () => {
    const { res } = await createNote({ price: 1000.5 })
    expect(res.status).toBe(400)
  })

  it('should return 400 when amount * price exceeds the safe integer range', async () => {
    const res = await request('POST', '/note', notePayload({
      amount: Number.MAX_SAFE_INTEGER,
      price: 2,
    }))

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('too large')
  })

  it('should return 400 when a required field is missing', async () => {
    const res = await request('POST', '/note', { vendor: 'Only Vendor' })

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('date')
  })

  it('should return 400 when amount is not positive', async () => {
    const { res } = await createNote({ amount: 0 })
    expect(res.status).toBe(400)
  })

  it('should return 400 when price is negative', async () => {
    const { res } = await createNote({ price: -1 })
    expect(res.status).toBe(400)
  })

  it('should return 400 when the date is not ISO formatted', async () => {
    const { res } = await createNote({ date: '01-01-2024' })
    expect(res.status).toBe(400)
  })

  it('should return 415 when the content type is not JSON', async () => {
    const res = await rawRequest('POST', '/note', 'text/plain', 'not json', currentUser.headers)
    expect(res.status).toBe(415)
  })

  it('should return 400 when the JSON body is empty', async () => {
    const res = await request('POST', '/note', undefined)
    expect(res.status).toBe(400)
  })

  it('should return 400 when there is no body and no Content-Type header', async () => {
    // Regression: without `required: true` on the route body, zod-openapi
    // skipped validation and the empty object reached the database, which
    // surfaced as a 500 instead of a 400.
    const res = await app.request('/note', {
      method: 'POST',
      headers: currentUser.headers,
    })

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('date')
  })
})

describe('GET /note', () => {
  it('should return an empty list when there are no notes', async () => {
    const res = await request('GET', '/note')

    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual([])
  })

  it('should return all notes for the authenticated user', async () => {
    await createNote()
    await createNote({ name: 'Second Note', vendor: 'Vendor B' })

    const res = await request('GET', '/note')
    const body = await readJson<Note[]>(res)

    expect(res.status).toBe(200)
    expect(body).toHaveLength(2)
    expect(body.map(n => n.name).sort()).toEqual(['Second Note', 'Test Note'])
  })
})

describe('GET /note/{id}', () => {
  it('should return the requested note', async () => {
    const { body: created } = await createNote()

    const res = await request('GET', `/note/${created.id}`)
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body).toEqual(created)
  })

  it('should return 404 when the note does not exist', async () => {
    const res = await request('GET', `/note/${MISSING_ID}`)
    const body = await readJson<ErrorBody>(res)

    expect(res.status).toBe(404)
    expect(body.message).toContain(MISSING_ID)
  })

  it('should return 400 when the id is not a UUID', async () => {
    const res = await request('GET', '/note/not-a-uuid')

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('id')
  })
})

describe('PUT /note/{id}', () => {
  it('should update only the provided fields', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, { vendor: 'Updated Vendor' })
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body.vendor).toBe('Updated Vendor')
    expect(body.name).toBe('Test Note')
    expect(body.status).toBe('pending')
  })

  it('should accept a valid status', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, { status: 'done' })
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body.status).toBe('done')
  })

  it('should return 400 for an invalid status', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, { status: 'active' })

    expect(res.status).toBe(400)
  })

  it('should persist the update and recalculate totalPrice in the database', async () => {
    const { body: created } = await createNote()

    await request('PUT', `/note/${created.id}`, { amount: 42 })

    const [row] = await db.select().from(notes).where(eq(notes.id, created.id))
    expect(row.amount).toBe(42)
    expect(row.totalPrice).toBe(42_000)
  })

  it('should recalculate totalPrice when only price changes', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, { price: 500 })
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body.totalPrice).toBe(5_000)
  })

  it('should ignore a client-supplied totalPrice on update', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, {
      amount: 2,
      totalPrice: 1,
    })
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body.totalPrice).toBe(2_000)
  })

  it('should return 404 when the note does not exist', async () => {
    const res = await request('PUT', `/note/${MISSING_ID}`, { vendor: 'Ghost' })

    expect(res.status).toBe(404)
  })

  it('should return 400 when the body is invalid', async () => {
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, { amount: -5 })

    expect(res.status).toBe(400)
  })

  it('should return 400 when the body is empty', async () => {
    // Regression: `db.update().set({})` throws "No values to set", which used
    // to surface as a 500 instead of a 400.
    const { body: created } = await createNote()

    const res = await request('PUT', `/note/${created.id}`, {})
    const body = await readJson<ErrorBody>(res)

    expect(res.status).toBe(400)
    expect(body.message).toContain('No fields to update')
  })

  it('should return 400 for an empty body even when the note does not exist', async () => {
    const res = await request('PUT', `/note/${MISSING_ID}`, {})

    expect(res.status).toBe(400)
    expect((await readJson<ErrorBody>(res)).message).toContain('No fields to update')
  })

  it('should leave the row unchanged after an empty-body update', async () => {
    const { body: created } = await createNote()

    await request('PUT', `/note/${created.id}`, {})

    const [row] = await db.select().from(notes).where(eq(notes.id, created.id))
    expect(row).toEqual(created)
  })
})

describe('DELETE /note/{id}', () => {
  it('should delete the note and remove the row', async () => {
    const { body: created } = await createNote()

    const res = await request('DELETE', `/note/${created.id}`)
    const body = await readJson<Note>(res)

    expect(res.status).toBe(200)
    expect(body.id).toBe(created.id)

    const remaining = await db.select().from(notes).where(eq(notes.id, created.id))
    expect(remaining).toHaveLength(0)
  })

  it('should return 404 when deleting the same note twice', async () => {
    const { body: created } = await createNote()

    await request('DELETE', `/note/${created.id}`)
    const res = await request('DELETE', `/note/${created.id}`)

    expect(res.status).toBe(404)
  })

  it('should return 400 when the id is not a UUID', async () => {
    const res = await request('DELETE', '/note/123')

    expect(res.status).toBe(400)
  })
})
