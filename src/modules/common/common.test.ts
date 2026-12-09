import { describe, it, expect } from 'vitest'

import { app } from '../../utils/test.util.ts'

describe('GET /', () => {
  it('should return the API greeting', async () => {
    const res = await app.request('/')

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    await expect(res.json()).resolves.toEqual({ message: 'Hono API is starting' })
  })
})

describe('OpenAPI docs', () => {
  it('should serve the OpenAPI document', async () => {
    const res = await app.request('/doc')

    expect(res.status).toBe(200)
    const doc = await res.json() as { openapi: string; info: { title: string }; paths: Record<string, unknown> }

    expect(doc.openapi).toBe('3.0.0')
    expect(doc.info.title).toBe('honest')
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining([
        '/',
        '/auth/register',
        '/auth/login',
        '/auth/me',
        '/note',
        '/note/{id}',
      ]),
    )
  })

  it('should serve the Swagger UI page', async () => {
    const res = await app.request('/doc-ui')

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
  })
})

describe('Request body limit', () => {
  it('should reject a JSON body larger than 100 KB with 413', async () => {
    const body = JSON.stringify({ payload: 'x'.repeat(101 * 1024) })

    const res = await app.request('/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })

    expect(res.status).toBe(413)
    await expect(res.json()).resolves.toEqual({ message: 'Payload too large' })
  })

  it('should let a normal-sized body reach the route', async () => {
    const res = await app.request('/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendor: 'Test' }),
    })

    // The body is small, so it passes the limit and hits auth instead.
    expect(res.status).toBe(401)
  })
})

describe('Unknown routes', () => {
  it('should return 404 for an unregistered path', async () => {
    const res = await app.request('/does-not-exist')
    expect(res.status).toBe(404)
  })

  it('should return 404 for an unsupported method on a known path', async () => {
    const res = await app.request('/auth/register', { method: 'PATCH' })
    expect(res.status).toBe(404)
  })

  it('should return a JSON body for unknown routes', async () => {
    const res = await app.request('/does-not-exist')

    expect(res.status).toBe(404)
    await expect(res.json()).resolves.toEqual({ message: 'Not Found' })
  })
})
