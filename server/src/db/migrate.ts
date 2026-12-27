import type Database from 'better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import type { openDatabase } from './client.ts'

/** Aplica só as migrações que o banco ainda não tem. */
export function runMigrations(db: ReturnType<typeof openDatabase>['db'], migrationsDir: string) {
  migrate(db, { migrationsFolder: migrationsDir })
}

/** Versões das migrações que o programa conhece. */
export const knownVersions = (migrationsDir: string) =>
  readMigrationFiles({ migrationsFolder: migrationsDir }).map((migration) => migration.folderMillis)

/** Versões das migrações já aplicadas; vazio se o banco nunca foi migrado. */
export function appliedVersions(sqlite: Database.Database) {
  const table = sqlite.prepare("select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'")
  if (!table.get()) return []
  return sqlite.prepare('select created_at from __drizzle_migrations').pluck().all().map(Number)
}

/** Banco novo, ainda sem tabelas, não conta como pendente. */
export function hasPendingMigrations(sqlite: Database.Database, migrationsDir: string) {
  if (!sqlite.prepare('select 1 from sqlite_master limit 1').get()) return false
  const last = Math.max(0, ...appliedVersions(sqlite))
  return knownVersions(migrationsDir).some((version) => version > last)
}
