import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'
import * as schema from './schema.ts'

/** Serve para a conexão e para a transação. */
export type Db = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>

/** Mantém o journal padrão (sem WAL) para o banco ser um arquivo só. */
export function openDatabase(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const sqlite = new Database(file)
  sqlite.pragma('foreign_keys = ON')
  return { sqlite, db: drizzle(sqlite, { schema }) }
}

/**
 * O RESTRICT chega como SQLITE_CONSTRAINT_TRIGGER, por isso vale a mensagem.
 * O Drizzle pode embrulhar o erro do driver em `cause`.
 */
export function isForeignKeyError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const code = 'code' in error ? String(error.code) : ''
  if (code.startsWith('SQLITE_CONSTRAINT') && error.message.includes('FOREIGN KEY constraint failed')) return true
  return isForeignKeyError(error.cause)
}
