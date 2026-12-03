import 'dotenv/config'
import { serve } from '@hono/node-server'

import { client } from './db/index.ts'
import app from './modules/app.module.ts'
import { requireEnv } from './utils/env.util.ts'
import { registerShutdownHandlers } from './utils/shutdown.util.ts'

const port = Number(requireEnv('PORT'))

// Migrations are a deploy step (`pnpm db:migrate`), not a startup step.
const server = serve({
  fetch: app.fetch,
  port,
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})

registerShutdownHandlers(server, client)
