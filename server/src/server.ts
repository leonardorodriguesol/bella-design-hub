import { serve, type ServerType } from '@hono/node-server'
import { createApp } from './app.ts'
import { checkIntegrity, openDatabase } from './db/client.ts'
import { runMigrations } from './db/migrate.ts'
import type { Log } from './lib/log.ts'

const HOST = '127.0.0.1'

interface ServerOptions {
  databaseFile: string
  migrationsDir: string
  /** 0 usa uma porta livre. */
  port: number
  /** Origens aceitas além do próprio servidor. */
  allowedOrigins?: string[]
  /** Pasta do build do React. Sem ela, só a API responde. */
  webDir?: string
  /** Recebe os erros inesperados, já sem dados de clientes. */
  log?: Log
}

export async function startServer({ databaseFile, migrationsDir, port, ...appOptions }: ServerOptions) {
  const { sqlite, db } = openDatabase(databaseFile)
  try {
    checkIntegrity(sqlite)
    runMigrations(db, migrationsDir)
    const { server, port: realPort } = await listen(createApp({ db, ...appOptions }).fetch, port)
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
