import { createMiddleware } from 'hono/factory'

import type { JwtPayload } from '../utils/jwt.util.ts'
import { verifyToken } from '../utils/jwt.util.ts'
import type { UserRole } from '../modules/user/user.entity.ts'
import { UserService } from '../modules/user/user.service.ts'

export type AppEnv = {
  Variables: {
    user: JwtPayload
  }
}

/**
 * Requires `Authorization: Bearer <token>` and exposes the token payload as
 * `c.get('user')`. Any verification failure is a 401 so callers never learn
 * whether the token was malformed, expired, or signed with the wrong key.
 *
 * The token only proves who the caller was when it was issued. Existence and
 * role are re-read from the database on every request so deleting or demoting
 * a user takes effect immediately instead of waiting for the token to expire.
 */
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const authorization = c.req.header('Authorization')
  const match = authorization?.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()

  if (!token) {
    c.header('WWW-Authenticate', 'Bearer')
    return c.json({ message: 'Unauthorized' }, 401)
  }

  let payload: JwtPayload

  try {
    payload = await verifyToken(token)
  } catch {
    c.header('WWW-Authenticate', 'Bearer')
    return c.json({ message: 'Unauthorized' }, 401)
  }

  const user = await UserService.findPublicById(payload.sub)

  if (!user) {
    c.header('WWW-Authenticate', 'Bearer')
    return c.json({ message: 'Unauthorized' }, 401)
  }

  c.set('user', {
    ...payload,
    sub: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
  })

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
