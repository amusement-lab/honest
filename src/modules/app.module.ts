import { OpenAPIHono } from '@hono/zod-openapi'
import { bodyLimit } from 'hono/body-limit'
import { swaggerUI } from '@hono/swagger-ui'

import { handleValidationError, handleError } from './common/error.handler.ts'
import common from './common/common.controller.ts'
import auth from './auth/auth.controller.ts'
import user from './user/user.controller.ts'
import note from './note/note.controller.ts'
import type { AppEnv } from '../middleware/auth.middleware.ts'

const app = new OpenAPIHono<AppEnv>({
  defaultHook: handleValidationError,
})

// The API is JSON-only, so 100 KB is already generous for a request body.
// This must be registered before the routes below to cover every endpoint.
app.use('*', bodyLimit({
  maxSize: 100 * 1024,
  onError: (c) => c.json({ message: 'Payload too large' }, 413),
}))

app.openAPIRegistry.registerComponent('securitySchemes', 'BearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
})

app.doc('/doc', {
  openapi: '3.0.0',
  info: {
    version: '1.0.0',
    title: 'My API',
  },
})
app.get('/doc-ui', swaggerUI({ url: '/doc' }))

app.route('/auth', auth)
app.route('/user', user)
app.route('/note', note)
app.route('/', common)

app.notFound((c) => c.json({ message: 'Not Found' }, 404))

app.onError(handleError)

export default app
