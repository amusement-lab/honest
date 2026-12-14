import 'varlock/auto-load'
import { serve } from '@hono/node-server'

import { client } from './db/connection.ts'
import { getEnv } from './env.ts'
import app from './modules/app.module.ts'
import { registerShutdownHandlers } from './utils/shutdown.util.ts'

const port = getEnv().PORT

// Migrations are a deploy step (`pnpm db:migrate`), not a startup step.
const server = serve({
  fetch: app.fetch,
  port,
}, (info) => {
  console.log(`Server is running on http://0.0.0.0:${info.port}`)
})

registerShutdownHandlers(server, client)
