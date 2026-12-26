import { serve, type ServerType } from '@hono/node-server'
import { createApp } from './app.ts'
import { openDatabase } from './db/client.ts'
import { runMigrations } from './db/migrate.ts'

const HOST = '127.0.0.1'

interface ServerOptions {
  databaseFile: string
  migrationsDir: string
  /** 0 usa uma porta livre. */
  port: number
  /** Origens aceitas além do próprio servidor. */
  allowedOrigins?: string[]
}

export async function startServer({ databaseFile, migrationsDir, port, allowedOrigins }: ServerOptions) {
  const { sqlite, db } = openDatabase(databaseFile)
  try {
    runMigrations(db, migrationsDir)
    const { server, port: realPort } = await listen(createApp({ db, allowedOrigins }).fetch, port)
    return {
      url: `http://${HOST}:${realPort}`,
      async close() {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()))
          if ('closeAllConnections' in server) server.closeAllConnections()
        })
        sqlite.close()
      },
    }
  } catch (error) {
    sqlite.close()
    throw error
  }
}

function listen(fetch: ReturnType<typeof createApp>['fetch'], port: number) {
  return new Promise<{ server: ServerType; port: number }>((resolve, reject) => {
    const server = serve({ fetch, port, hostname: HOST }, (info) => resolve({ server, port: info.port }))
    server.once('error', reject)
  })
}
