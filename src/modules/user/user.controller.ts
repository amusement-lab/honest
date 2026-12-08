import { OpenAPIHono } from '@hono/zod-openapi'

import { UserService } from './user.service.ts'
import {
  UserSchema,
  UsersSchema,
  UserCreateSchema,
  UserUpdateSchema,
  type User,
  type UserUpdate,
} from './user.entity.ts'
import { CreateRouteUtil, IdParamSchema } from '../../utils/route.util.ts'
import type { AppEnv } from '../../middleware/auth.middleware.ts'
import { authMiddleware, requireRole } from '../../middleware/auth.middleware.ts'
import { createHash } from '../../utils/hash.util.ts'

const app = new OpenAPIHono<AppEnv>()

const userRoute = new CreateRouteUtil(['User'], [{ BearerAuth: [] }])

// The whole module is administrative: authentication first, then role check.
app.use('*', authMiddleware, requireRole('admin'))

app.openapi(
  userRoute.createRouteUtil({
    method: 'get',
    path: '/',
    responseSchema: UsersSchema,
  }),
  async (c) => {
    const users: User[] = await UserService.getAllUsers()
    return c.json(users, 200)
  })

app.openapi(
  userRoute.createRouteUtil({
    method: 'post',
    path: '/',
    requestSchema: UserCreateSchema,
    responseSchema: UserSchema,
    status: 201,
  }),
  async (c) => {
    const body = c.req.valid('json')

    const user: User = await UserService.createUser({
      username: body.username,
      email: body.email,
      passwordHash: await createHash(body.password),
      role: body.role,
    })

    return c.json(user, 201)
  })

app.openapi(
  userRoute.createRouteUtil({
    method: 'get',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    responseSchema: UserSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const user: User = await UserService.getUserById(id)
    return c.json(user, 200)
  })

app.openapi(
  userRoute.createRouteUtil({
    method: 'put',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    requestSchema: UserUpdateSchema,
    responseSchema: UserSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const body: UserUpdate = c.req.valid('json')
    const user: User = await UserService.updateUser(id, body)
    return c.json(user, 200)
  })

app.openapi(
  userRoute.createRouteUtil({
    method: 'delete',
    path: '/{id}',
    paramsSchema: IdParamSchema,
    responseSchema: UserSchema,
  }),
  async (c) => {
    const { id } = c.req.valid('param')
    const user: User = await UserService.deleteUser(id)
    return c.json(user, 200)
  })

export default app
