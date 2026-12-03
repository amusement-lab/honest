import { OpenAPIHono } from '@hono/zod-openapi'

import { AuthService } from './auth.service.ts'
import { AuthResponseSchema, LoginSchema, RegisterSchema } from './auth.entity.ts'
import { UserSchema, type User } from '../user/user.entity.ts'
import { CreateRouteUtil } from '../../utils/route.util.ts'
import type { AppEnv } from '../../middleware/auth.middleware.ts'
import { authMiddleware } from '../../middleware/auth.middleware.ts'

const app = new OpenAPIHono<AppEnv>()

const authRoute = new CreateRouteUtil(['Auth'])
const protectedAuthRoute = new CreateRouteUtil(['Auth'], [{ BearerAuth: [] }])

app.use('/me', authMiddleware)

app.openapi(
  authRoute.createRouteUtil({
    method: 'post',
    path: '/register',
    requestSchema: RegisterSchema,
    responseSchema: AuthResponseSchema,
    status: 201,
  }),
  async (c) => {
    const body = c.req.valid('json')
    const result = await AuthService.register(body)
    return c.json(result, 201)
  })

app.openapi(
  authRoute.createRouteUtil({
    method: 'post',
    path: '/login',
    requestSchema: LoginSchema,
    responseSchema: AuthResponseSchema,
  }),
  async (c) => {
    const body = c.req.valid('json')
    const result = await AuthService.login(body)
    return c.json(result, 200)
  })

app.openapi(
  protectedAuthRoute.createRouteUtil({
    method: 'get',
    path: '/me',
    responseSchema: UserSchema,
  }),
  async (c) => {
    const user: User = await AuthService.getCurrentUser(c.get('user').sub)
    return c.json(user, 200)
  })

export default app
