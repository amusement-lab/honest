import type { ServerType } from '@hono/node-server'

type ClosableDatabase = {
  close: () => void
}

/**
 * Stops accepting new connections and closes SQLite before the process exits.
 * `SIGTERM` is what production platforms send on deploy/restart; `SIGINT` is
 * the local-dev equivalent.
 */
export function registerShutdownHandlers(server: ServerType, database: ClosableDatabase) {
  let shuttingDown = false

  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return
    shuttingDown = true

    console.log(`Received ${signal}, shutting down`)

    // Stop accepting new connections, then close SQLite so WAL data is flushed.
    server.close((err) => {
      database.close()

      if (err) {
        console.error('Error while closing the server', err)
        process.exit(1)
      }

      process.exit(0)
    })

    // Do not let a stuck connection keep the process alive forever.
    setTimeout(() => {
      console.error('Forced shutdown after timeout')
      process.exit(1)
    }, 10_000).unref()
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}
