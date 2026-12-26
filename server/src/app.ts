import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import type { Db } from './db/client.ts'
import { handleError } from './lib/errors.ts'
import { localOnly } from './lib/local-only.ts'

interface AppOptions {
  db: Db
  /** Origens aceitas além do próprio servidor. */
  allowedOrigins?: string[]
}

export function createApp({ db, allowedOrigins = [] }: AppOptions) {
  const app = new Hono()

  app.use(localOnly(allowedOrigins))
  app.onError(handleError)

  app.get('/health', (c) => {
    db.get(sql`select 1`)
    return c.text('Healthy')
  })

  return app
}
