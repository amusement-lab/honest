import { HTTPException } from 'hono/http-exception'
import { createMiddleware } from 'hono/factory'

import type { JwtPayload } from '../utils/jwt.util.ts'
import { verifyToken } from '../utils/jwt.util.ts'
import type { UserRole } from '../modules/user/user.entity.ts'

export type AppEnv = {
  Variables: {
    user: JwtPayload
  }
}

/**
 * Requires `Authorization: Bearer <token>` and exposes the token payload as
 * `c.get('user')`. Any verification failure is a 401 so callers never learn
 * whether the token was malformed, expired, or signed with the wrong key.
 */
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const authorization = c.req.header('Authorization')
  const match = authorization?.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()

  if (!token) {
    c.header('WWW-Authenticate', 'Bearer')
    return c.json({ message: 'Unauthorized' }, 401)
  }

  try {
    c.set('user', await verifyToken(token))
  } catch {
    c.header('WWW-Authenticate', 'Bearer')
    return c.json({ message: 'Unauthorized' }, 401)
  }

  await next()
})

/**
 * Rejects authenticated users whose role is not in `roles` with 403. Must run
 * after `authMiddleware`, which populates `c.get('user')`.
 */
export function requireRole(...roles: UserRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const { role } = c.get('user')

    if (!roles.includes(role)) {
      return c.json({ message: 'Forbidden' }, 403)
    }

    await next()
  })
}
