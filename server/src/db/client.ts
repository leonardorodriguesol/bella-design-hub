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
  try {
    sqlite.pragma('foreign_keys = ON')
    // sem isto, o cliente excluído continua legível dentro do arquivo
    sqlite.pragma('secure_delete = ON')
  } catch (error) {
    sqlite.close()
    throw asCorruptDatabase(error)
  }
  return { sqlite, db: drizzle(sqlite, { schema }) }
}

export class CorruptDatabaseError extends Error {
  constructor(cause?: unknown) {
    super('O banco de dados está danificado.', { cause })
    this.name = 'CorruptDatabaseError'
  }
}

/** Recusa um banco danificado antes de migrar ou gravar nele. O `integrity_check` é mais lento e confere também os índices. */
export function checkIntegrity(sqlite: Database.Database, check: 'quick_check' | 'integrity_check' = 'quick_check') {
  let result: unknown
  try {
    result = sqlite.pragma(`${check}(1)`, { simple: true })
  } catch (error) {
    throw asCorruptDatabase(error)
  }
  if (result !== 'ok') throw new CorruptDatabaseError()
}

/** Banco em uso ou sem permissão continua com o erro original. */
function asCorruptDatabase(error: unknown) {
  const code = error instanceof Error && 'code' in error ? String(error.code) : ''
  return /^SQLITE_(NOTADB|CORRUPT)/.test(code) ? new CorruptDatabaseError(error) : error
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
