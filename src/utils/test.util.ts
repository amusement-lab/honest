import { eq } from 'drizzle-orm';

import app from '../modules/app.module.ts';
import { db } from '../db/connection.ts';
import { getEnv } from '../env.ts';
import { notes, users } from '../db/schema.ts';
import type { AuthResponse } from '../modules/auth/auth.entity.ts';

export { app };

/**
 * Sends a JSON request straight to the Hono app (no network, no server).
 * `app.request()` runs the full middleware chain: routing, zod validation,
 * handlers and `app.onError`.
 *
 * Pass `headers` to add or override request headers (for example auth tokens).
 */
export function jsonRequest(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Sends a request with an arbitrary (non-JSON) content type. */
export function rawRequest(
  method: string,
  path: string,
  contentType: string,
  body: string,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': contentType, ...headers },
    body,
  });
}

/** Reads a JSON response body. Pass the expected type explicitly. */
export async function readJson<T = unknown>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/** Registers a user through the public API and returns its JWT. */
export async function createTestUser(overrides: Record<string, unknown> = {}) {
  const payload = {
    username: 'testuser',
    email: `test-${crypto.randomUUID()}@example.com`,
    password: 'secret123',
    ...overrides,
  };

  const res = await jsonRequest('POST', '/auth/register', payload);
  const body = await readJson<AuthResponse & { message?: string }>(res);

  return { res, body, token: body.token, headers: authHeaders(body.token) };
}

/** Logs an existing user in and returns its JWT headers. */
export async function loginTestUser(email: string, password = 'secret123') {
  const res = await jsonRequest('POST', '/auth/login', { email, password });
  const body = await readJson<AuthResponse>(res);

  return { res, body, token: body.token, headers: authHeaders(body.token) };
}

/**
 * Registers a user, sets its role to admin directly in the database (there is
 * no public way to become an admin), then logs in again so the token carries
 * the role.
 */
export async function createTestAdmin(overrides: Record<string, unknown> = {}) {
  const registered = await createTestUser(overrides);

  await db
    .update(users)
    .set({ role: 'admin' })
    .where(eq(users.id, registered.body.user.id));

  const loggedIn = await loginTestUser(
    registered.body.user.email,
    String(overrides.password ?? 'secret123'),
  );

  return {
    ...registered,
    ...loggedIn,
    user: loggedIn.body.user,
  };
}

/**
 * Empties every table so each test starts from a clean slate.
 *
 * The database is the throwaway file created by `test-setup.util.ts`. This throws
 * if called outside a test run, so a stray script cannot empty the dev database.
 */
export async function resetDatabase() {
  if (getEnv().NODE_ENV !== 'test') {
    throw new Error('resetDatabase() must only run inside tests');
  }

  await db.delete(notes);
  await db.delete(users);
}
