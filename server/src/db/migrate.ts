import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import type { openDatabase } from './client.ts'

/** Aplica só as migrações que o banco ainda não tem. */
export function runMigrations(db: ReturnType<typeof openDatabase>['db'], migrationsDir: string) {
  migrate(db, { migrationsFolder: migrationsDir })
}
