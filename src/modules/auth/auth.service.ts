import { HTTPException } from 'hono/http-exception'

import { UserService } from '../user/user.service.ts'
import type { User } from '../user/user.entity.ts'
import { createHash, verifyHash } from '../../utils/hash.util.ts'
import { createToken } from '../../utils/jwt.util.ts'
import type { AuthResponse, Login, Register } from './auth.entity.ts'

class AuthService {
  static async register(input: Register): Promise<AuthResponse> {
    const user = await UserService.createUser({
      username: input.username,
      email: input.email,
      passwordHash: await createHash(input.password),
    })

    return {
      token: await createToken(user),
      user,
    }
  }

  static async login(input: Login): Promise<AuthResponse> {
    const row = await UserService.findByEmail(input.email)

    if (!row || !(await verifyHash(input.password, row.password))) {
      throw new HTTPException(401, { message: 'Invalid email or password' })
    }

    const user: User = {
      id: row.id,
      username: row.username,
      email: row.email,
      role: row.role,
    }

    return {
      token: await createToken(user),
      user,
    }
  }

  /** Used by `GET /auth/me`; a token for a deleted user is not valid anymore. */
  static async getCurrentUser(id: string): Promise<User> {
    const user = await UserService.findPublicById(id)

    if (!user) {
      throw new HTTPException(401, { message: 'Unauthorized' })
    }

    return user
  }
}

export { AuthService }
