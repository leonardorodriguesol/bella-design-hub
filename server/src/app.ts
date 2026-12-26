import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import type { openDatabase } from './db/client.ts'

interface AppOptions {
  db: ReturnType<typeof openDatabase>['db']
}

export function createApp({ db }: AppOptions) {
  const app = new Hono()

  app.get('/health', (c) => {
    db.get(sql`select 1`)
    return c.text('Healthy')
  })

  return app
}
